
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {doc, writeBatch, getDoc, updateDoc} from 'firebase/firestore';
import type {Order, Courier, WhatsAppStatus} from '@/types';
import {getIntegration} from '@/lib/integrations';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { getPathaoAccessToken } from '@/lib/pathao';

// --- Placeholder Functions for Courier APIs ---
// Replace these with actual API calls to Pathao and Steadfast

async function sendToPathao(order: Order, config: any) {
  console.log(`Sending order ${order.orderId} to Pathao...`);

  if (!order.recipientCity || !order.recipientZone) {
      throw new Error('City and Zone are required for Pathao delivery.');
  }

  const accessToken = await getPathaoAccessToken(config.clientId, config.clientSecret);

  // This is a placeholder payload. You will need to construct the actual
  // payload according to the Pathao API documentation.
  const payload = {
      store_id: config.shopId,
      merchant_order_id: order.orderId,
      recipient_name: order.customerName,
      recipient_phone: order.customerContact,
      recipient_address: order.customerAddress,
      recipient_city: order.recipientCity,
      recipient_zone: order.recipientZone,
      recipient_area: order.recipientArea,
      delivery_type: 48, // 48 for standard, 24 for on-demand
      item_type: 2, // 2 for parcel
      special_instruction: order.notes,
      item_quantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
      item_weight: 0.5, // Example weight
      amount_to_collect: order.sellPrice,
      item_description: order.items.map(i => `${i.name} (x${i.quantity})`).join(', '),
  };

  console.log('Pathao Payload:', JSON.stringify(payload, null, 2));

  
  const response = await fetch('https://api-hermes.pathao.com/aladdin/api/v1/orders', { // Use the correct Pathao API endpoint
    method: 'POST',
    headers: { 
      'Authorization': `Bearer ${accessToken}`, 
      'Content-Type': 'application/json', 
      'Accept': 'application/json' 
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json();

  if (!response.ok) {
    console.error('Pathao API Error Response:', data);
    throw new Error(data.message || 'Pathao API Error');
  }

  const trackingId = data.consignment_id;
  const trackingUrl = `https://tracking.pathao.com/tracking?id=${trackingId}`;
  
  return { trackingId, trackingUrl };
  

}

async function sendToSteadfast(order: Order, apiKey: string, secretKey: string) {
    console.log(`Sending order ${order.orderId} to Steadfast...`);

    const payload = new URLSearchParams({
        invoice: order.orderId,
        recipient_name: order.customerName,
        recipient_phone: order.customerContact,
        recipient_address: order.customerAddress,
        cod_amount: order.sellPrice.toString(),
        note: order.notes || '',
    });

    console.log('Steadfast Payload:', payload.toString());

    const response = await fetch('https://portal.steadfast.com.bd/api/v1/create_order', {
        method: 'POST',
        headers: {
            'Api-Key': apiKey,
            'Secret-Key': secretKey,
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: payload,
    });
    
    // Check if the response is successful and has a JSON content type
    const contentType = response.headers.get('content-type');
    if (response.ok && contentType && contentType.includes('application/json')) {
        const data = await response.json();
        
        if (data.status === 200) {
            const trackingId = data.consignment.consignment_id;
            const trackingUrl = `https://steadfast.com.bd/track/${data.consignment.tracking_code}`;
            return { trackingId, trackingUrl };
        } else {
            // The API returned a JSON object, but with an error status
            console.error('Steadfast API Error (JSON):', data);
            throw new Error(data.message || `Steadfast API returned status ${data.status}`);
        }
    } else {
        // The response was not successful or not JSON
        const responseText = await response.text();
        console.error("Steadfast API returned a non-JSON or error response. Status:", response.status);
        console.error("Response Body:", responseText);

        const cleanText = responseText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const errorMessage = cleanText.substring(0, 200);

        // Create a more user-friendly error
        throw new Error(`Steadfast returned an invalid response. Please check your API keys and ensure their server is operational. Details: ${errorMessage}...`);
    }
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

    if (courier === 'Pathao' && (!pathaoConfig?.clientId || !pathaoConfig?.clientSecret || !pathaoConfig?.shopId)) {
        return NextResponse.json({ error: 'Pathao API is not fully configured in settings.' }, { status: 400 });
    }
    if (courier === 'Steadfast' && (!steadfastConfig?.apiKey || !steadfastConfig?.secretKey)) {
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
            courierResponse = await sendToPathao(order, pathaoConfig);
        } else if (courier === 'Steadfast') {
            courierResponse = await sendToSteadfast(order, steadfastConfig.apiKey, steadfastConfig.secretKey);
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
