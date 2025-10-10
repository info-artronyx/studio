
'use server';
import {NextRequest, NextResponse} from 'next/server';
import type {Order, OrderItem, InventoryItem, Customer} from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, addDoc, query, where, getDocs, orderBy, limit, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import { parseAddress, AddressOutput } from '@/ai/flows/address-parser-flow';


async function verifySignature(req: NextRequest, secret: string | undefined): Promise<{isValid: boolean; body: any; error?: string}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    const bodyText = await req.text();
    
    if (!secret) {
        console.warn('WooCommerce Order Webhook received, but no secret is configured. Skipping verification.');
        try {
             const body = bodyText ? JSON.parse(bodyText) : {};
            return { isValid: true, body };
        } catch (e: any) {
            console.error("Failed to parse webhook body:", e.message);
            return { isValid: false, body: null, error: "Invalid JSON body." };
        }
    }
    
    if (!signature) {
        return { isValid: false, body: null, error: "Webhook received without a signature." };
    }

    try {
        const hash = crypto.createHmac('sha256', secret).update(bodyText, 'utf8').digest('base64');
        const isValid = hash === signature;
        if (!isValid) {
            console.warn('Invalid WooCommerce order webhook signature received.');
            return { isValid: false, body: null, error: "Invalid signature." };
        }
        const body = bodyText ? JSON.parse(bodyText) : {};
        return { isValid: true, body };
    } catch (error: any) {
        console.error('Error during signature verification:', error.message);
        return { isValid: false, body: null, error: error.message };
    }
}

async function autoCreateOrUpdateCustomer(orderData: { customerName: string, customerContact: string, customerAddress: string, customerEmail?: string }, allCustomers: Customer[], batch: any): Promise<string> {
    if (!orderData.customerContact) {
        return '';
    }

    const existingCustomer = allCustomers.find(c => c.phone === orderData.customerContact);

    if (!existingCustomer) {
        const newCustomer: Omit<Customer, 'id'> = {
            name: orderData.customerName,
            phone: orderData.customerContact,
            address: orderData.customerAddress,
            email: orderData.customerEmail || '',
            tags: ['WooCommerce'],
            orderHistory: [],
        };
        const customerDocRef = doc(collection(db, 'customers'));
        batch.set(customerDocRef, newCustomer);
        console.log(`New customer created: ${orderData.customerName}`);
        return customerDocRef.id;
    } else {
        const customerData = existingCustomer;
        const customerDocRef = doc(db, 'customers', customerData.id);
        const updatedData: Partial<Customer> = {};
        
        if (orderData.customerAddress && customerData.address !== orderData.customerAddress) {
            updatedData.address = orderData.customerAddress;
        }
        if (orderData.customerEmail && customerData.email !== orderData.customerEmail) {
            updatedData.email = orderData.customerEmail;
        }

        if (Object.keys(updatedData).length > 0) {
             batch.update(customerDocRef, updatedData);
             console.log(`Customer updated: ${orderData.customerName}`);
        }
        return customerData.id;
    }
}

function formatPhoneNumber(phone: string): string {
    if (!phone) return '';
    let cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('880')) {
        cleaned = cleaned.substring(2);
    }
    if (cleaned.length === 10 && !cleaned.startsWith('0')) {
        return '0' + cleaned;
    }
    return cleaned;
}


export async function POST(req: NextRequest) {
  try {
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;
    const topic = req.headers.get('x-wc-webhook-topic');
    
    // WooCommerce sends a test ping when a webhook is saved.
    // The topic header is not present on this initial request.
    if (!topic) {
        console.log("WooCommerce webhook ping received and validated.");
        return NextResponse.json({ message: 'Webhook endpoint validated successfully.' }, { status: 200 });
    }

    const { isValid, body: wooCommerceOrder, error: verificationError } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: verificationError || 'Invalid webhook signature' }, { status: 401 });
    }
    
    console.log(`Received WooCommerce Webhook (${topic}):`, JSON.stringify(wooCommerceOrder, null, 2));

    if (topic !== 'order.created') {
        return NextResponse.json({ message: 'Webhook received but no action taken for this topic.', topic }, { status: 200 });
    }
    
    // Fetch all inventory items once
    const inventorySnapshot = await getDocs(collection(db, 'inventory'));
    const allInventoryItems: InventoryItem[] = inventorySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem));
    const inventoryMapBySku = new Map(allInventoryItems.map(item => [item.sku, item]));

    let totalPurchasePrice = 0;

    const lineItems: OrderItem[] = (wooCommerceOrder.line_items || []).map((item: any): OrderItem => {
        let itemPurchasePrice = 0;
        const inventoryItem = item.sku ? inventoryMapBySku.get(item.sku) : undefined;
        
        if (inventoryItem && inventoryItem.purchasePrice) {
            itemPurchasePrice = inventoryItem.purchasePrice;
        } else {
            console.warn(`SKU ${item.sku} from WC order not found in inventory or has no purchase price. Purchase price set to 0.`);
            itemPurchasePrice = 0;
        }

        totalPurchasePrice += itemPurchasePrice * item.quantity;

        return {
            id: `wc-item-${item.id}`,
            name: item.name || 'Unknown Product',
            quantity: item.quantity || 1,
            price: parseFloat(item.price) || 0,
            purchasePrice: itemPurchasePrice,
            discount: Math.abs(parseFloat(item.total) - parseFloat(item.subtotal)) || 0,
        };
    });
    
    const billing = wooCommerceOrder.billing || {};
    const shipping = wooCommerceOrder.shipping || {};
    const customerAddressString = [shipping.address_1, shipping.address_2, shipping.city, shipping.state, shipping.postcode, shipping.country].filter(Boolean).join(', ');
    
    const customerName = `${billing.first_name || ''} ${billing.last_name || ''}`.trim();
    const customerContact = billing.phone || '';
    const customerEmail = billing.email || '';

    const sellPrice = parseFloat(wooCommerceOrder.total) || 0;
    const deliveryCost = parseFloat(wooCommerceOrder.shipping_total) || 0;
    const advancePayment = wooCommerceOrder.payment_method !== 'cod' ? sellPrice : 0;
    const codCharge = 0; 
    
    const ordersRef = collection(db, 'orders');
    const q = query(ordersRef, orderBy("invoiceId", "desc"), limit(1));
    const querySnapshot = await getDocs(q);
    let newInvoiceId = 2021; 
    if (!querySnapshot.empty) {
      const lastOrder = querySnapshot.docs[0].data();
      if(lastOrder.invoiceId && !isNaN(Number(lastOrder.invoiceId))) {
        newInvoiceId = Number(lastOrder.invoiceId) + 1;
      }
    }
    
    const wooCommerceNote = `WooCommerce Order ID: #${wooCommerceOrder.id}`;
    const customerNote = wooCommerceOrder.customer_note || '';
    const combinedNotes = [wooCommerceNote, customerNote].filter(Boolean).join(' | ');

    // Fetch all customers once
    const customersSnapshot = await getDocs(collection(db, 'customers'));
    const allCustomers: Customer[] = customersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));

    const batch = writeBatch(db);
    const customerId = await autoCreateOrUpdateCustomer({ customerName, customerContact, customerAddress: customerAddressString, customerEmail }, allCustomers, batch);
    
    const profit = (sellPrice - advancePayment) - totalPurchasePrice - deliveryCost - codCharge;

    const newOrder: Omit<Order, 'id'> = {
        date: new Date(wooCommerceOrder.date_created_gmt + 'Z').toISOString().split('T')[0],
        invoiceId: newInvoiceId,
        customerName: customerName,
        customerContact: customerContact,
        customerEmail: customerEmail,
        customerId: customerId,
        customerAddress: customerAddressString,
        orderSource: 'WooCommerce',
        items: lineItems,
        purchasePrice: totalPurchasePrice,
        sellPrice: sellPrice,
        deliveryCost: deliveryCost,
        advancePayment: advancePayment,
        deliveryStatus: 'Unapproved',
        codCharge: codCharge, 
        profit: profit, 
        profitRatio: sellPrice > 0 ? (profit / sellPrice) * 100 : 0, 
        supplierName: '', 
        notes: combinedNotes,
        applyCodCharge: true,
    };
    
    const newOrderRef = doc(collection(db, 'orders'));
    batch.set(newOrderRef, newOrder);
    
    // AI Parsing can be done after initial save.
    let aiParsedData: AddressOutput | null = null;
    try {
        const fullTextForParsing = [customerName, customerContact, customerAddressString].filter(Boolean).join(' - ');
        if (fullTextForParsing) {
            aiParsedData = await parseAddress({ text: fullTextForParsing });
        }
    } catch (aiError) {
        console.error(`AI address parsing failed for WC order ${wooCommerceOrder.id}, but the order will be created. Error:`, aiError);
    }
    
    if (aiParsedData) {
        const updateData: Partial<Order> = {};
        if (aiParsedData.customerName) updateData.customerName = aiParsedData.customerName;
        if (aiParsedData.customerContact) updateData.customerContact = formatPhoneNumber(aiParsedData.customerContact);
        if (aiParsedData.address) updateData.customerAddress = aiParsedData.address;
        if (aiParsedData.recipientCityId) updateData.recipientCity = aiParsedData.recipientCityId;
        if (aiParsedData.recipientZoneId) updateData.recipientZone = aiParsedData.recipientZoneId;
        if (aiParsedData.recipientAreaId) updateData.recipientArea = aiParsedData.recipientAreaId;
        
        if (Object.keys(updateData).length > 0) {
            batch.update(newOrderRef, updateData);
        }
    }

    await batch.commit();

    return NextResponse.json({ message: 'Order received successfully', orderId: newOrderRef.id }, { status: 200 });
  } catch (error) {
    console.error('Error processing WooCommerce webhook:', error);
    return NextResponse.json({ error: 'Failed to process webhook' }, { status: 500 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from WooCommerce only."});
}

    

    