
import {NextRequest, NextResponse} from 'next/server';
import type {Order, OrderItem, InventoryItem} from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, addDoc, query, where, getDocs } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';


async function verifySignature(req: NextRequest, secret: string): Promise<{isValid: boolean; body: any}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    const body = await req.json();
    const bodyString = JSON.stringify(body);
    
    if (!signature) {
        return { isValid: false, body };
    }

    const hash = crypto.createHmac('sha256', secret).update(bodyString, 'utf8').digest('base64');
    
    return { isValid: hash === signature, body };
}


export async function POST(req: NextRequest) {
  try {
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;

    if (!secret) {
        console.error('WooCommerce webhook secret is not set in the database.');
        return NextResponse.json({ error: 'Webhook secret not configured.' }, { status: 500 });
    }
    
    const { isValid, body: wooCommerceOrder } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }
    
    console.log("Received WooCommerce Order:", JSON.stringify(wooCommerceOrder, null, 2));

    let totalPurchasePrice = 0;
    const inventoryCollection = collection(db, 'inventory');

    const lineItems: OrderItem[] = await Promise.all(
        wooCommerceOrder.line_items.map(async (item: any): Promise<OrderItem> => {
            let itemPurchasePrice = 0;

            if (item.sku) {
                const q = query(inventoryCollection, where("sku", "==", item.sku));
                const querySnapshot = await getDocs(q);
                if (!querySnapshot.empty) {
                    const inventoryDoc = querySnapshot.docs[0].data() as InventoryItem;
                    itemPurchasePrice = inventoryDoc.purchasePrice || 0;
                }
            }

            totalPurchasePrice += itemPurchasePrice * item.quantity;

            return {
                id: `wc-item-${item.id}`,
                name: item.name,
                quantity: item.quantity,
                price: parseFloat(item.price) || 0,
                purchasePrice: itemPurchasePrice,
                discount: parseFloat(item.total) - parseFloat(item.subtotal) || 0,
            };
        })
    );

    const sellPrice = parseFloat(wooCommerceOrder.total) || 0;
    const deliveryCost = parseFloat(wooCommerceOrder.shipping_total) || 0;
    // COD charge is 1% of sellPrice if applicable, handled in frontend logic later
    const codCharge = sellPrice * 0.01; 
    const profit = sellPrice - totalPurchasePrice - deliveryCost - codCharge;
    const profitRatio = sellPrice > 0 ? (profit / sellPrice) * 100 : 0;


    const newOrder: Omit<Order, 'id'> = {
        date: new Date(wooCommerceOrder.date_created).toISOString().split('T')[0],
        orderId: wooCommerceOrder.id.toString(),
        customerName: `${wooCommerceOrder.billing?.first_name || ''} ${wooCommerceOrder.billing?.last_name || ''}`.trim(),
        customerContact: wooCommerceOrder.billing?.phone || '',
        customerAddress: `${wooCommerceOrder.billing?.address_1 || ''}, ${wooCommerceOrder.billing?.city || ''}`.trim(),
        orderSource: 'WooCommerce',
        items: lineItems,
        purchasePrice: totalPurchasePrice,
        sellPrice: sellPrice,
        deliveryCost: deliveryCost,
        deliveryStatus: 'Unapproved',
        codCharge: codCharge,
        profit: profit,
        profitRatio: profitRatio,
        supplierName: 'WooCommerce',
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
