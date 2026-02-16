
'use server';
import {NextRequest, NextResponse} from 'next/server';
import type {Order, OrderItem, InventoryItem, Customer} from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, addDoc, query, where, getDocs, orderBy, limit, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import { checkSingleNumber } from '@/lib/fraud-checker';
import { sendSms } from '@/lib/communication';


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
    if (!orderData.customerContact?.trim()) {
        console.log("Skipping customer creation: No phone number provided.");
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


export async function POST(req: NextRequest) {
  try {
    const wooCommerceConfig = await getIntegration('woocommerce');
    const smsConfig = await getIntegration('sms');
    const secret = wooCommerceConfig?.webhookSecret;
    const topic = req.headers.get('x-wc-webhook-topic');
    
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
    
    const inventorySnapshot = await getDocs(collection(db, 'inventory'));
    const allInventoryItems: InventoryItem[] = inventorySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem));
    const inventoryMapBySku = new Map(allInventoryItems.map(item => [item.sku, item]));

    let totalPurchasePrice = 0;

    const lineItems: OrderItem[] = (wooCommerceOrder.line_items || []).map((item: any): OrderItem => {
        const sku = item.sku || `WC-ITEM-${item.id || Date.now()}`;
        let itemPurchasePrice = 0;
        const inventoryItem = inventoryMapBySku.get(sku);
        
        if (inventoryItem && inventoryItem.purchasePrice) {
            itemPurchasePrice = inventoryItem.purchasePrice;
        }

        const quantity = Number(item.quantity) || 1;
        totalPurchasePrice += itemPurchasePrice * quantity;

        return {
            id: `wc-item-${item.id || Date.now()}`,
            name: item.name || 'Unknown Product',
            quantity: quantity,
            price: parseFloat(item.price) || 0,
            purchasePrice: itemPurchasePrice,
            discount: Math.abs(parseFloat(item.total) - parseFloat(item.subtotal)) || 0,
        };
    });
    
    const billing = wooCommerceOrder.billing || {};
    const shipping = wooCommerceOrder.shipping || {};
    const customerAddressString = [shipping.address_1, shipping.address_2, shipping.city, shipping.state, shipping.postcode, shipping.country].filter(Boolean).join(', ');
    
    const customerName = `${billing.first_name || ''} ${billing.last_name || ''}`.trim() || 'N/A';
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
    
    const wooCommerceNote = wooCommerceOrder.id ? `WooCommerce Order ID: #${wooCommerceOrder.id}`: 'WooCommerce Order';
    const customerNote = wooCommerceOrder.customer_note || '';
    const combinedNotes = [wooCommerceNote, customerNote].filter(Boolean).join(' | ');

    const batch = writeBatch(db);
    let customerId = '';
    
    if (customerContact) {
        const customersSnapshot = await getDocs(collection(db, 'customers'));
        const allCustomers: Customer[] = customersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
        customerId = await autoCreateOrUpdateCustomer({ customerName, customerContact, customerAddress: customerAddressString, customerEmail }, allCustomers, batch);
    }
    
    const profit = sellPrice - totalPurchasePrice - deliveryCost;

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

    await batch.commit();

    // --- AUTOMATION: Fraud Check & Auto SMS ---
    if (customerContact) {
        // 1. Trigger Fraud Check
        try {
            const fraudData = await checkSingleNumber(customerContact);
            if (fraudData) {
                await updateDoc(newOrderRef, { fraudCheck: fraudData });
            }
        } catch (e) { console.error("Webhook Auto Fraud Check Failed:", e); }

        // 2. Trigger Auto SMS
        if (smsConfig?.enabled) {
            try {
                const brand = smsConfig.brandName || 'ARTRONYX';
                const productList = lineItems.map(i => i.name.split(' ').slice(0, 3).join(' ')).join(', ');
                const codAmountToSms = sellPrice - advancePayment;
                const template = smsConfig.statusTemplates?.['Unapproved'] || smsConfig.template || '';
                
                const message = template
                    .replace(/{{name}}/g, customerName)
                    .replace(/{{order_id}}/g, String(newInvoiceId))
                    .replace(/{{product_list}}/g, productList)
                    .replace(/{{cod_amount}}/g, String(Math.round(codAmountToSms)))
                    .replace(/{{status}}/g, 'Unapproved')
                    .replace(/{{brand}}/g, brand);

                await sendSms({ name: customerName, phone: customerContact, message });
                await updateDoc(newOrderRef, { smsStatus: 'Sent' });
            } catch (e) {
                await updateDoc(newOrderRef, { smsStatus: 'Failed' });
                console.error("Webhook Auto SMS Failed:", e);
            }
        }
    }

    return NextResponse.json({ message: 'Order received successfully', orderId: newOrderRef.id }, { status: 200 });
  } catch (error: any) {
    console.error('CRITICAL ERROR processing WooCommerce webhook:', error);
    return NextResponse.json({ error: 'Webhook processed with an error, but accepted.', details: error.message }, { status: 200 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from WooCommerce only."});
}
