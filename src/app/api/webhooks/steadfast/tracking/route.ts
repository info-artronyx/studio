
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';
import type { DeliveryStatus, Order } from '@/types';
import { getIntegration } from '@/lib/integrations';

// Map Steadfast statuses to internal statuses
const statusMap: { [key: string]: DeliveryStatus } = {
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    pending: 'Processing',
    // Add other mappings as needed, e.g., 'partial_delivered'
};

export async function POST(req: NextRequest) {
  try {
    // 1. Verify Authentication Token
    const steadfastConfig = await getIntegration('steadfast');
    const expectedToken = steadfastConfig?.webhookAuthToken;
    const receivedToken = req.headers.get('Authorization')?.split(' ')[1]; // Assuming "Bearer <token>"

    if (expectedToken && receivedToken !== expectedToken) {
        console.warn('Unauthorized Steadfast webhook attempt received.');
        return NextResponse.json({ status: 'error', message: 'Unauthorized.' }, { status: 401 });
    }

    const payload = await req.json();
    console.log('Received Steadfast Webhook:', JSON.stringify(payload, null, 2));

    // 2. Basic payload validation
    if (!payload.consignment_id || !payload.status) {
        return NextResponse.json({ status: 'error', message: 'Invalid payload.' }, { status: 400 });
    }

    const { consignment_id, status, note } = payload;
    const trackingId = consignment_id;

    // 3. Find the order by tracking ID
    const ordersRef = collection(db, 'orders');
    // Note: Steadfast sends consignment_id, not invoice/orderId in webhook
    const q = query(ordersRef, where('trackingId', '==', trackingId));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
        console.warn(`Webhook received for unknown Tracking ID (consignment_id): ${trackingId}`);
        // Steadfast expects a 200 OK to stop retrying, so we don't return an error status here.
        return NextResponse.json({ status: 'success', message: 'Webhook received for unknown ID, ignored.' }, { status: 200 });
    }

    const orderDoc = querySnapshot.docs[0];
    const orderData = orderDoc.data() as Order;
    const orderId = orderData.orderId;

    const updates: Partial<Order> = {};

    // 4. Update delivery status
    const newStatus = statusMap[status.toLowerCase()];
    if (newStatus && newStatus !== orderData.deliveryStatus) {
        updates.deliveryStatus = newStatus;
    }

    // 5. Update notes with tracking message
    if (note) {
        const newNote = `[${new Date().toLocaleString()}] Steadfast: ${note}`;
        updates.notes = orderData.notes ? `${orderData.notes}\n${newNote}` : newNote;
    }

    // 6. Commit updates to Firestore if there are any
    if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, 'orders', orderDoc.id), updates);
        console.log(`Order ${orderId} (Tracking ID: ${trackingId}) updated with:`, updates);
    } else {
        console.log(`No updates required for order ${orderId} (Tracking ID: ${trackingId}).`);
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
