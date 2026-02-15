
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {doc, writeBatch, getDoc, collection, getDocs} from 'firebase/firestore';
import type {Order, Reseller} from '@/types';
import {getIntegration} from '@/lib/integrations';
import { sendSms } from '@/lib/communication';

function formatSteadfastPhone(phone: string): string {
    let cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('880')) {
        cleaned = cleaned.substring(3);
    }
    // Ensure it starts with 0
    if (!cleaned.startsWith('0')) {
        cleaned = `0${cleaned}`;
    }
    // Return exactly 11 digits
    return cleaned.substring(0, 11);
}

async function sendToSteadfast(order: Order, apiKey: string, secretKey: string, storeName?: string) {
    // 400 Error Fix: COD Amount must be an integer
    let amountToCollect = (Number(order.sellPrice) || 0);
    if (!order.deductDeliveryCost) {
        amountToCollect += (Number(order.deliveryCost) || 0);
    }
    amountToCollect -= (Number(order.advancePayment) || 0);
    amountToCollect = Math.round(Math.max(0, amountToCollect));

    const productDetails = (order.items || []).map(item => `${item.name}${item.color ? ` (${item.color})` : ''} (x${item.quantity})`).join('; ');
    const brandLabel = storeName ? ` - ${storeName}` : '';
    
    // Steadfast limit is usually around 250 chars for item_description
    const description = `${productDetails}${brandLabel}`.substring(0, 250);

    const steadfastOrder = {
        invoice: String(order.invoiceId),
        recipient_name: order.customerName,
        recipient_phone: formatSteadfastPhone(order.customerContact),
        recipient_address: order.customerAddress,
        cod_amount: amountToCollect,
        note: order.notes || '',
        is_exchange: order.isExchange ? 1 : 0,
        item_description: description,
    };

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
        return { 
            trackingId: data.consignment.consignment_id,
            trackingCode: data.consignment.tracking_code,
            trackingUrl: `https://steadfast.com.bd/t/${data.consignment.tracking_code}`
        };
    } else {
        // Log detailed error for debugging 400/422 responses
        console.error("Steadfast API Error Details:", data);
        throw new Error(data.message || `Steadfast API Error: ${data.status}`);
    }
}

export async function POST(req: NextRequest) {
  try {
    const {orderIds} = (await req.json()) as { orderIds: string[] };
    if (!orderIds || orderIds.length === 0) return NextResponse.json({error: 'Missing order IDs.'}, {status: 400});
    
    const mainSteadfastConfig = await getIntegration('steadfast');
    const resellerSteadfastConfig = await getIntegration('steadfast-reseller');
    const smsConfig = await getIntegration('sms');
    
    const resellersSnapshot = await getDocs(collection(db, 'dropshippers'));
    const resellers = resellersSnapshot.docs.map(doc => doc.data() as Reseller);

    const batch = writeBatch(db);
    const results = [];

    for (const orderId of orderIds) {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await getDoc(orderRef);

      if (!orderSnap.exists()) {
        results.push({orderId, success: false, error: 'Order not found.'});
        continue;
      }

      const order = { id: orderSnap.id, ...orderSnap.data() } as Order;
      
      try {
        const isResellerOrder = order.type === 'dropship';
        const reseller = isResellerOrder ? resellers.find(r => r.userId === order.resellerId) : null;
        const config = isResellerOrder && resellerSteadfastConfig?.enabled ? resellerSteadfastConfig : mainSteadfastConfig;

        if (!config?.apiKey || !config?.secretKey) throw new Error(`Steadfast API not configured.`);
        
        const courierResponse = await sendToSteadfast(order, config.apiKey, config.secretKey, reseller?.storeName);

        const updatedOrderData: Partial<Order> = {
          deliveryStatus: 'Sent to Courier',
          courier: 'Steadfast',
          trackingId: String(courierResponse.trackingId),
          trackingCode: courierResponse.trackingCode, 
          trackingUrl: courierResponse.trackingUrl,
          smsStatus: 'Pending',
        };
        
        batch.update(orderRef, updatedOrderData);
        results.push({orderId: String(order.invoiceId), success: true});

        // Send Notification if configured
        if (smsConfig?.enabled) {
            let codAmount = (Number(order.sellPrice) || 0);
            if (!order.deductDeliveryCost) codAmount += (Number(order.deliveryCost) || 0);
            codAmount -= (Number(order.advancePayment) || 0);
            codAmount = Math.max(0, codAmount);

            const brandName = reseller?.storeName || smsConfig?.brandName || 'ARTRONYX';
            const productList = (order.items || []).map(i => i.name.split(' ').slice(0, 3).join(' ')).join(', ');
            const templateText = smsConfig?.statusTemplates?.['Sent to Courier'] || smsConfig?.template || '';
            
            const message = templateText
                .replace(/{{name}}/g, order.customerName)
                .replace(/{{order_id}}/g, String(order.invoiceId))
                .replace(/{{product_list}}/g, productList)
                .replace(/{{tracking_link}}/g, courierResponse.trackingUrl)
                .replace(/{{cod_amount}}/g, String(codAmount))
                .replace(/{{brand}}/g, brandName);

            sendSms({ name: order.customerName, phone: order.customerContact, message }).catch(e => console.error("SMS Error", e));
        }

      } catch (error: any) {
        results.push({orderId: String(order.invoiceId), success: false, error: error.message});
      }
    }

    await batch.commit();
    return NextResponse.json({results});

  } catch (error: any) {
    return NextResponse.json({error: 'Critical dispatch error.', details: error.message}, {status: 500});
  }
}
