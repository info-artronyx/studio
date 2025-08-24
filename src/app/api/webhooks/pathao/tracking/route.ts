
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';
import type { DeliveryStatus, Order } from '@/types';
import { getIntegration } from '@/lib/integrations';
import crypto from 'crypto';

// Map Pathao statuses to internal statuses
const statusMap: { [key: string]: DeliveryStatus } = {
    'Delivered': 'Delivered',
    'On The Way': 'Sent to Courier',
    'Cancelled': 'Cancelled',
    'Return': 'Returned',
    // Add other relevant Pathao statuses and their corresponding internal statuses
};

// Function to verify the signature from Pathao
const verifySignature = (signature: string, secret: string, body: string): boolean => {
    const hash = crypto.createHmac('sha256', secret).update(body).digest('hex');
    return hash === signature;
};

export async function POST(req: NextRequest) {
  const signature = req.headers.get('x-pathao-signature');
  const rawBody = await req.text();

  try {
    const pathaoConfig = await getIntegration('pathao');
    const webhookSecret = pathaoConfig?.webhookSecret;

    // Handle Pathao's initial webhook integration check BEFORE signature validation
    // because the integration payload might not be signed in the same way.
    // The presence of the secret is what matters.
    if (webhookSecret) {
        try {
            const payloadCheck = JSON.parse(rawBody);
            if (payloadCheck.event === 'webhook_integration') {
                console.log('Received Pathao webhook_integration event. Responding with 202.');
                const responseHeaders = new Headers();
                responseHeaders.set('X-Pathao-Merchant-Webhook-Integration-Secret', webhookSecret);
                return new NextResponse(null, { status: 202, headers: responseHeaders });
            }
        } catch (e) {
            // Not a valid JSON, probably a regular webhook. Proceed.
        }
    }

    if (!webhookSecret || !signature) {
        console.warn('Pathao webhook received without secret or signature. Ignoring.');
        return NextResponse.json({ message: 'Configuration error.' }, { status: 400 });
    }

    if (!verifySignature(signature, webhookSecret, rawBody)) {
        console.warn('Invalid Pathao webhook signature.');
        return NextResponse.json({ message: 'Invalid signature.' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    
    console.log('Received Authenticated Pathao Webhook:', JSON.stringify(payload, null, 2));

    const {
        merchant_order_id: orderId,
        order_status: pathaoStatus,
        reason,
        consignment_id: trackingId
    } = payload;

    if (!orderId || !pathaoStatus) {
        return NextResponse.json({ message: 'Invalid payload, missing required fields.' }, { status: 400 });
    }

    // Find the order by merchant_order_id
    const ordersRef = collection(db, 'orders');
    const q = query(ordersRef, where('orderId', '==', orderId));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
        console.warn(`Webhook received for unknown Order ID: ${orderId}`);
        // Respond with 200 to acknowledge receipt and prevent retries from Pathao
        return NextResponse.json({ message: 'Webhook received for unknown ID, ignored.' }, { status: 200 });
    }

    const orderDoc = querySnapshot.docs[0];
    const orderData = orderDoc.data() as Order;
    const updates: Partial<Order> = {};

    // 1. Update delivery status
    const newStatus = statusMap[pathaoStatus];
    if (newStatus && newStatus !== orderData.deliveryStatus) {
        updates.deliveryStatus = newStatus;
    }

    // 2. Update tracking ID if it wasn't there before
    if (trackingId && !orderData.trackingId) {
        updates.trackingId = trackingId;
    }
    
    // 3. Add reason to notes
    if (reason) {
        const newNote = `[${new Date().toLocaleString()}] Pathao: ${reason}`;
        updates.notes = orderData.notes ? `${orderData.notes}\n${newNote}` : newNote;
    }

    // 4. Commit updates to Firestore if there are any
    if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, 'orders', orderDoc.id), updates);
        console.log(`Order ${orderId} updated with:`, updates);
    } else {
        console.log(`No updates required for order ${orderId}.`);
    }

    return NextResponse.json({ message: 'Webhook processed successfully' }, { status: 200 });

  } catch (error) {
    console.error('Error processing Pathao webhook:', error);
    if (error instanceof SyntaxError) {
      return NextResponse.json({ message: 'Invalid JSON payload.' }, { status: 400 });
    }
    return NextResponse.json({ message: 'Internal server error.' }, { status: 500 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from Pathao webhooks only." });
}
