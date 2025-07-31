
import {NextRequest, NextResponse} from 'next/server';
import type {Order} from '@/types';

// This is a placeholder for a real database or state management solution.
// In a real application, you would use Firebase Firestore or another database
// to store and retrieve orders globally.
let orders: Order[] = []; 

export async function POST(req: NextRequest) {
  try {
    // NOTE: For a production app, you MUST validate the webhook signature
    // to ensure the request is genuinely from WooCommerce. This requires
    // using a secret key configured in your WooCommerce webhook settings.
    // Example:
    // const signature = req.headers.get('x-wc-webhook-signature');
    // const body = await req.text();
    // const hash = crypto.createHmac('sha256', YOUR_SECRET_KEY).update(body, 'utf8').digest('base64');
    // if (hash !== signature) {
    //   return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    // }
    // const wooCommerceOrder = JSON.parse(body);

    const wooCommerceOrder = await req.json();

    console.log("Received WooCommerce Order:", JSON.stringify(wooCommerceOrder, null, 2));

    // This is a simplified transformation. You would need to map the
    // detailed WooCommerce order structure to your application's Order type.
    const newOrder: Order = {
        id: `wc-${wooCommerceOrder.id}`,
        date: new Date(wooCommerceOrder.date_created).toISOString().split('T')[0],
        orderId: wooCommerceOrder.id.toString(),
        customerName: `${wooCommerceOrder.billing.first_name} ${wooCommerceOrder.billing.last_name}`,
        customerContact: wooCommerceOrder.billing.phone,
        customerAddress: `${wooCommerceOrder.billing.address_1}, ${wooCommerceOrder.billing.city}`,
        orderSource: 'WooCommerce',
        items: wooCommerceOrder.line_items.map((item: any) => ({
            id: `wc-item-${item.id}`,
            name: item.name,
            quantity: item.quantity,
            price: parseFloat(item.price),
            purchasePrice: 0, // This would need to come from your product meta or a separate system
            discount: parseFloat(item.total) - parseFloat(item.subtotal),
        })),
        sellPrice: parseFloat(wooCommerceOrder.total),
        deliveryCost: parseFloat(wooCommerceOrder.shipping_total),
        delivered: false, // Default status
        // These fields would need to be derived or set manually later
        purchasePrice: 0, 
        adsCost: 0,
        codCharge: 0,
        profit: 0,
        profitRatio: 0,
        supplierName: 'WooCommerce',
    };

    // Here, you would save the newOrder to your database.
    // For now, we'll just log it and add to an in-memory array.
    orders.push(newOrder);

    return NextResponse.json({ message: 'Order received successfully', orderId: newOrder.id }, { status: 200 });
  } catch (error) {
    console.error('Error processing WooCommerce webhook:', error);
    return NextResponse.json({ error: 'Failed to process webhook' }, { status: 500 });
  }
}

// A simple endpoint to check the orders received (for debugging)
export async function GET() {
    return NextResponse.json(orders);
}
