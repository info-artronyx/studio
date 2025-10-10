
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
  console.log(`Sending order ${order.invoiceId} to Pathao...`);

  if (!order.recipientCity || !order.recipientZone) {
      throw new Error('City and Zone are required for Pathao delivery.');
  }

  const accessToken = await getPathaoAccessToken(config.clientId, config.clientSecret);

  const amountToCollect = (order.sellPrice || 0) - (order.advancePayment || 0);

  const payload = {
      store_id: config.shopId,
      merchant_order_id: order.invoiceId.toString(),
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
      amount_to_collect: amountToCollect,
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
    console.log(`Sending order ${order.invoiceId} to Steadfast...`);
    
    // Default COD amount is sell price + delivery charge.
    let codAmount = (order.sellPrice || 0) + (order.deliveryCost || 0);
    
    // If 'Deduct From Profit' is checked, COD is just the sell price.
    if (order.deductDeliveryCost) {
        codAmount = (order.sellPrice || 0);
    }
    
    // Subtract any advance payment from the final COD amount.
    const amountToCollect = codAmount - (order.advancePayment || 0);

    const itemsDescription = order.items.map(item => `${item.name} (Qty: ${item.quantity}, Price: ৳${item.price})`).join(', ');

    const steadfastOrder = {
        invoice: order.invoiceId.toString(),
        recipient_name: order.customerName,
        recipient_phone: order.customerContact,
        recipient_address: order.customerAddress,
        cod_amount: amountToCollect.toString(),
        note: order.notes || '',
        item_descriptions: itemsDescription,
    };

    console.log('Steadfast Payload:', JSON.stringify(steadfastOrder, null, 2));

    const response = await fetch('https://portal.packzy.com/api/v1/create_order', {
        method: 'POST',
        headers: {
            'Api-Key': apiKey,
            'Secret-Key': secretKey,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(steadfastOrder),
    });
    
    const data = await response.json();

    if (response.ok && data.status === 200 && data.consignment) {
        const consignment = data.consignment;
        const trackingId = consignment.consignment_id;
        const trackingUrl = `https://steadfast.com.bd/track/${consignment.tracking_code}`;
        return { trackingId, trackingUrl };
    } else {
        console.error('Steadfast API Error:', data);
        throw new Error(data.message || `Steadfast API returned status ${data.status || response.status}`);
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
          results.push({ orderId: order.invoiceId, success: false, error: `Order status is "${order.deliveryStatus}", not eligible for courier.` });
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
        results.push({orderId: order.invoiceId, success: true, trackingId: courierResponse.trackingId});
        ordersForWhatsApp.push({ ...order, ...updatedOrderData });

      } catch (error: any) {
        console.error(`Failed to send order ${order.invoiceId} to ${courier}:`, error);
        results.push({orderId: order.invoiceId, success: false, error: error.message});
      }
    }

    await batch.commit();

     // Send WhatsApp messages after the batch commit has succeeded
    for (const order of ordersForWhatsApp) {
        try {
            await sendWhatsAppMessage(order);
            await updateDoc(doc(db, 'orders', order.id), { whatsAppStatus: 'Sent' as WhatsAppStatus });
        } catch (e) {
            console.error(`WhatsApp failed for order ${order.invoiceId}`, e);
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
