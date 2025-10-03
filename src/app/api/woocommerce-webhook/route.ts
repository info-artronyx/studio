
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
            return { isValid: true, body: JSON.parse(bodyText) };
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
        return { isValid: true, body: JSON.parse(bodyText) };
    } catch (error: any) {
        console.error('Error during signature verification:', error.message);
        return { isValid: false, body: null, error: error.message };
    }
}

async function autoCreateOrUpdateCustomer(orderData: { customerName: string, customerContact: string, customerAddress: string, customerEmail?: string }, batch: any): Promise<string> {
    if (!orderData.customerContact) {
        return '';
    }

    const customersRef = collection(db, 'customers');
    const q = query(customersRef, where("phone", "==", orderData.customerContact));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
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
        const customerDoc = querySnapshot.docs[0];
        const customerData = customerDoc.data() as Customer;
        const updatedData: Partial<Customer> = {};
        
        if (orderData.customerAddress && customerData.address !== orderData.customerAddress) {
            updatedData.address = orderData.customerAddress;
        }
        if (orderData.customerEmail && customerData.email !== orderData.customerEmail) {
            updatedData.email = orderData.customerEmail;
        }

        if (Object.keys(updatedData).length > 0) {
             batch.update(customerDoc.ref, updatedData);
             console.log(`Customer updated: ${orderData.customerName}`);
        }
        return customerDoc.id;
    }
}


export async function POST(req: NextRequest) {
  try {
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;
    
    const { isValid, body: wooCommerceOrder, error: verificationError } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: verificationError || 'Invalid webhook signature' }, { status: 401 });
    }
    
    console.log("Received WooCommerce Order:", JSON.stringify(wooCommerceOrder, null, 2));


    let totalPurchasePrice = 0;
    const inventoryCollection = collection(db, 'inventory');

    const lineItems: OrderItem[] = await Promise.all(
        (wooCommerceOrder.line_items || []).map(async (item: any): Promise<OrderItem> => {
            let itemPurchasePrice = 0;

            if (item.sku) {
                const q = query(inventoryCollection, where("sku", "==", item.sku));
                const querySnapshot = await getDocs(q);
                if (!querySnapshot.empty) {
                    const inventoryDoc = querySnapshot.docs[0].data() as InventoryItem;
                    itemPurchasePrice = inventoryDoc.purchasePrice || 0;
                } else {
                    console.warn(`SKU ${item.sku} from WC order not found. Purchase price set to 0.`);
                }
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
        })
    );
    
    const billing = wooCommerceOrder.billing || {};
    const shipping = wooCommerceOrder.shipping || {};
    const customerAddressString = [shipping.address_1, shipping.address_2, shipping.city, shipping.state, shipping.postcode, shipping.country].filter(Boolean).join(', ');
    
    const customerName = `${billing.first_name || ''} ${billing.last_name || ''}`.trim();
    const customerContact = billing.phone || '';
    const customerEmail = billing.email || '';

    const sellPrice = parseFloat(wooCommerceOrder.total) || 0;
    const deliveryCost = parseFloat(wooCommerceOrder.shipping_total) || 0;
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

    const batch = writeBatch(db);
    const customerId = await autoCreateOrUpdateCustomer({ customerName, customerContact, customerAddress: customerAddressString, customerEmail }, batch);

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
        deliveryStatus: 'Unapproved',
        codCharge: codCharge, 
        profit: sellPrice - totalPurchasePrice - deliveryCost - codCharge, 
        profitRatio: sellPrice > 0 ? ((sellPrice - totalPurchasePrice - deliveryCost - codCharge) / sellPrice) * 100 : 0, 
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
        if (aiParsedData.customerContact) updateData.customerContact = aiParsedData.customerContact;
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
