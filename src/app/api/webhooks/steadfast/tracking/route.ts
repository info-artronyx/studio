
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';
import type { DeliveryStatus, Order } from '@/types';

// Map Steadfast statuses to internal statuses
const statusMap: { [key: string]: DeliveryStatus } = {
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    pending: 'Processing',
    // Add other mappings as needed, e.g., 'partial_delivered'
};

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    console.log('Received Steadfast Webhook:', JSON.stringify(payload, null, 2));

    // Basic validation
    if (!payload.notification_type || !payload.invoice) {
        return NextResponse.json({ status: 'error', message: 'Invalid payload.' }, { status: 400 });
    }

    // In a real application, you would verify an API key or signature here
    // const apiKey = req.headers.get('Authorization')?.split(' ')[1];
    // if (apiKey !== 'YOUR_SECRET_API_KEY') {
    //     return NextResponse.json({ status: 'error', message: 'Unauthorized.' }, { status: 401 });
    // }

    const { notification_type, invoice, status, tracking_message } = payload;
    const orderId = invoice; // Steadfast 'invoice' is our 'orderId'

    const ordersRef = collection(db, 'orders');
    const q = query(ordersRef, where('orderId', '==', orderId));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
        console.warn(`Webhook received for unknown Order ID: ${orderId}`);
        return NextResponse.json({ status: 'error', message: 'Invalid invoice ID.' }, { status: 404 });
    }

    const orderDoc = querySnapshot.docs[0];
    const orderData = orderDoc.data() as Order;

    const updates: Partial<Order> = {};

    if (notification_type === 'delivery_status' && status) {
        const newStatus = statusMap[status.toLowerCase()];
        if (newStatus && newStatus !== orderData.deliveryStatus) {
            updates.deliveryStatus = newStatus;
        }
    }

    if (tracking_message) {
        // You might want to add a new field to your Order type to store tracking history
        const newNote = `[${new Date().toLocaleString()}] Steadfast: ${tracking_message}`;
        updates.notes = orderData.notes ? `${orderData.notes}\n${newNote}` : newNote;
    }

    if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, 'orders', orderDoc.id), updates);
        console.log(`Order ${orderId} updated with:`, updates);
    } else {
        console.log(`No updates required for order ${orderId}.`);
    }

    return NextResponse.json({ status: 'success', message: 'Webhook received successfully.' }, { status: 200 });

  } catch (error) {
    console.error('Error processing Steadfast webhook:', error);
    return NextResponse.json({ status: 'error', message: 'Internal server error.' }, { status: 500 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from Steadfast webhooks only."});
}
