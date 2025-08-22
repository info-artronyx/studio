
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {doc, writeBatch, getDoc, updateDoc} from 'firebase/firestore';
import type {Order, Courier, WhatsAppStatus} from '@/types';
import {getIntegration} from '@/lib/integrations';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

// --- Placeholder Functions for Courier APIs ---
// Replace these with actual API calls to Pathao and Steadfast

async function sendToPathao(order: Order, apiKey: string, shopId: string) {
  console.log(`Simulating sending order ${order.orderId} to Pathao...`);
  // In a real implementation:
  // const response = await fetch('https://api.pathao.com/...', {
  //   method: 'POST',
  //   headers: { 'Authorization': `Bearer ${apiKey}`, ... },
  //   body: JSON.stringify({ ...order_details... })
  // });
  // const data = await response.json();
  // if (!response.ok) throw new Error(data.message || 'Pathao API Error');
  // return { trackingId: data.tracking_id, trackingUrl: data.tracking_url };

  await new Promise(resolve => setTimeout(resolve, 50)); // Simulate network delay
  const trackingId = `P-${Math.floor(100000 + Math.random() * 900000)}`;
  return { trackingId, trackingUrl: `https://tracking.pathao.com/?tracking_id=${trackingId}` };
}

async function sendToSteadfast(order: Order, clientId: string, clientSecret: string) {
  console.log(`Simulating sending order ${order.orderId} to Steadfast...`);
  // In a real implementation:
  // const response = await fetch('https://api.steadfast.com.bd/...', {
  //   method: 'POST',
  //   headers: { 'X-Api-Key': clientId, 'X-Api-Secret': clientSecret, ... },
  //   body: JSON.stringify({ ...order_details... })
  // });
  // const data = await response.json();
  // if (!response.ok) throw new Error(data.message || 'Steadfast API Error');
  // return { trackingId: data.consignment_id, trackingUrl: data.tracking_url };

  await new Promise(resolve => setTimeout(resolve, 50)); // Simulate network delay
  const trackingId = `SF-${Math.floor(1000000 + Math.random() * 9000000)}`;
  return { trackingId, trackingUrl: `https://steadfast.com.bd/track/${trackingId}` };
}

// --- Main API Route ---

export async function POST(req: NextRequest) {
  try {
    const {orderIds, courier} = (await req.json()) as {
      orderIds: string[];
      courier: Courier;
    };

    if (!orderIds || orderIds.length === 0 || !courier) {
      return NextResponse.json(
        {error: 'Missing order IDs or courier selection.'},
        {status: 400}
      );
    }

    const pathaoConfig = await getIntegration('pathao');
    const steadfastConfig = await getIntegration('steadfast');

    if (courier === 'Pathao' && (!pathaoConfig?.apiKey || !pathaoConfig?.shopId)) {
        return NextResponse.json({ error: 'Pathao API is not configured in settings.' }, { status: 400 });
    }
    if (courier === 'Steadfast' && (!steadfastConfig?.clientId || !steadfastConfig?.clientSecret)) {
        return NextResponse.json({ error: 'Steadfast API is not configured in settings.' }, { status: 400 });
    }


    const batch = writeBatch(db);
    const results = [];
    const ordersForWhatsApp: Order[] = [];

    for (const orderId of orderIds) {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await getDoc(orderRef);

      if (!orderSnap.exists()) {
        results.push({orderId, success: false, error: 'Order not found.'});
        continue;
      }

      const order = { id: orderSnap.id, ...orderSnap.data() } as Order;
      
      if (order.deliveryStatus !== 'Processing' && order.deliveryStatus !== 'Unapproved') {
          results.push({ orderId: order.orderId, success: false, error: `Order status is "${order.deliveryStatus}", not eligible for courier.` });
          continue;
      }

      try {
        let courierResponse;
        if (courier === 'Pathao') {
            courierResponse = await sendToPathao(order, pathaoConfig.apiKey, pathaoConfig.shopId);
        } else if (courier === 'Steadfast') {
            courierResponse = await sendToSteadfast(order, steadfastConfig.clientId, steadfastConfig.clientSecret);
        } else {
             throw new Error(`Unsupported courier: ${courier}`);
        }

        const updatedOrderData: Partial<Order> = {
          deliveryStatus: 'Sent to Courier',
          courier: courier,
          trackingId: courierResponse.trackingId,
          trackingUrl: courierResponse.trackingUrl,
          whatsAppStatus: 'Pending',
        };
        
        batch.update(orderRef, updatedOrderData);
        results.push({orderId: order.orderId, success: true, trackingId: courierResponse.trackingId});
        ordersForWhatsApp.push({ ...order, ...updatedOrderData });

      } catch (error: any) {
        console.error(`Failed to send order ${order.orderId} to ${courier}:`, error);
        results.push({orderId: order.orderId, success: false, error: error.message});
      }
    }

    await batch.commit();

     // Send WhatsApp messages after the batch commit has succeeded
    for (const order of ordersForWhatsApp) {
        try {
            await sendWhatsAppMessage(order);
            await updateDoc(doc(db, 'orders', order.id), { whatsAppStatus: 'Sent' as WhatsAppStatus });
        } catch (e) {
            console.error(`WhatsApp failed for order ${order.orderId}`, e);
            await updateDoc(doc(db, 'orders', order.id), { whatsAppStatus: 'Failed' as WhatsAppStatus });
        }
    }


    return NextResponse.json({results});

  } catch (error: any) {
    console.error('Error processing courier request:', error);
    return NextResponse.json(
      {error: 'Failed to process courier request.', details: error.message},
      {status: 500}
    );
  }
}
