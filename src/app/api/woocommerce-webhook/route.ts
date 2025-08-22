
import {NextRequest, NextResponse} from 'next/server';
import type {Order} from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, addDoc } from 'firebase/firestore';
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

    const newOrder: Omit<Order, 'id'> = {
        date: new Date(wooCommerceOrder.date_created).toISOString().split('T')[0],
        orderId: wooCommerceOrder.id.toString(),
        customerName: `${wooCommerceOrder.billing?.first_name || ''} ${wooCommerceOrder.billing?.last_name || ''}`.trim(),
        customerContact: wooCommerceOrder.billing?.phone || '',
        customerAddress: `${wooCommerceOrder.billing?.address_1 || ''}, ${wooCommerceOrder.billing?.city || ''}`.trim(),
        orderSource: 'WooCommerce',
        items: wooCommerceOrder.line_items.map((item: any) => ({
            id: `wc-item-${item.id}`,
            name: item.name,
            quantity: item.quantity,
            price: parseFloat(item.price) || 0,
            purchasePrice: 0, 
            discount: parseFloat(item.total) - parseFloat(item.subtotal) || 0,
        })),
        sellPrice: parseFloat(wooCommerceOrder.total) || 0,
        deliveryCost: parseFloat(wooCommerceOrder.shipping_total) || 0,
        deliveryStatus: 'Unapproved', // Set status to Unapproved
        purchasePrice: 0, 
        adsCost: 0,
        codCharge: 0,
        profit: 0,
        profitRatio: 0,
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
