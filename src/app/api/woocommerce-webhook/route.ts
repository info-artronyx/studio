
import {NextRequest, NextResponse} from 'next/server';
import type {Order, OrderItem, InventoryItem} from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, addDoc, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import { parseAddress } from '@/ai/flows/address-parser-flow';


async function verifySignature(req: NextRequest, secret: string | undefined): Promise<{isValid: boolean; body: any; error?: string}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    const bodyText = await req.text();
    
    if (!secret) {
        console.warn('Webhook received without a secret. Skipping verification. Ensure a secret is set in both WooCommerce and here for security.');
        try {
            return { isValid: true, body: JSON.parse(bodyText) };
        } catch (e: any) {
            console.error("Failed to parse webhook body:", e.message);
            return { isValid: false, body: {}, error: "Invalid JSON body." };
        }
    }
    
    if (!signature) {
        console.error('Webhook received without a signature.');
        return { isValid: false, body: {}, error: "Missing signature." };
    }

    try {
        const hash = crypto.createHmac('sha256', secret).update(bodyText, 'utf8').digest('base64');
        const isValid = hash === signature;
        if (!isValid) {
            console.warn('Invalid webhook signature received.');
            return { isValid: false, body: {}, error: "Invalid signature." };
        }
        // Parse body only after successful validation
        return { isValid: true, body: JSON.parse(bodyText) };
    } catch (error: any) {
        console.error('Error during signature verification:', error.message);
        return { isValid: false, body: {}, error: error.message };
    }
}


export async function POST(req: NextRequest) {
  try {
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;
    
    const { isValid, body: wooCommerceOrder, error: verificationError } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature', details: verificationError }, { status: 401 });
    }
    
    console.log("Received WooCommerce Order:", JSON.stringify(wooCommerceOrder, null, 2));

    const ordersCollection = collection(db, "orders");
    const q = query(ordersCollection, orderBy("invoiceId", "desc"), limit(1));
    const querySnapshot = await getDocs(q);

    let newInvoiceId = 2021;
    if (!querySnapshot.empty) {
        const lastInvoiceId = querySnapshot.docs[0].data().invoiceId;
        if (lastInvoiceId) {
            newInvoiceId = lastInvoiceId + 1;
        }
    }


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
                    console.warn(`SKU ${item.sku} from WooCommerce order not found in local inventory.`);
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

    const customerNote = wooCommerceOrder.customer_note || '';
    const wooCommerceOrderId = wooCommerceOrder.id.toString();
    const combinedNotes = `[WC Order #${wooCommerceOrderId}] ${customerNote}`.trim();


    const sellPrice = parseFloat(wooCommerceOrder.total) || 0;
    const deliveryCost = parseFloat(wooCommerceOrder.shipping_total) || 0;
    const codCharge = 0; // COD handled later based on payment method logic

    const newOrder: Omit<Order, 'id'> = {
        date: new Date(wooCommerceOrder.date_created_gmt + 'Z').toISOString().split('T')[0],
        invoiceId: newInvoiceId,
        customerName: customerName,
        customerContact: customerContact,
        customerAddress: customerAddressString,
        orderSource: 'WooCommerce',
        items: lineItems,
        purchasePrice: totalPurchasePrice,
        sellPrice: sellPrice,
        deliveryCost: deliveryCost,
        deliveryStatus: 'Unapproved',
        codCharge: codCharge, // Recalculated later
        profit: sellPrice - totalPurchasePrice - deliveryCost - codCharge, // Recalculated later
        profitRatio: sellPrice > 0 ? ((sellPrice - totalPurchasePrice - deliveryCost - codCharge) / sellPrice) * 100 : 0, // Recalculated later
        supplierName: '', // Supplier is not known from WooCommerce, user can set it manually.
        notes: combinedNotes,
        applyCodCharge: true,
    };

    const docRef = await addDoc(collection(db, 'orders'), newOrder);

    return NextResponse.json({ message: 'Order received successfully', orderId: docRef.id }, { status: 200 });
  } catch (error) {
    console.error('Error processing WooCommerce webhook:', error);
    return NextResponse.json({ error: 'Failed to process webhook' }, { status: 500 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from WooCommerce only."});
}
