'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {doc, writeBatch, getDoc, updateDoc, collection, getDocs} from 'firebase/firestore';
import type {Order, Courier, WhatsAppStatus, SMSStatus, Reseller} from '@/types';
import {getIntegration} from '@/lib/integrations';
import { sendSms } from '@/lib/communication';


function formatSteadfastPhone(phone: string): string {
    let cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('880')) {
        cleaned = cleaned.substring(2);
    }
    if (!cleaned.startsWith('0')) {
        cleaned = `0${cleaned}`;
    }
    return cleaned.substring(0, 11);
}

async function sendToSteadfast(order: Order, apiKey: string, secretKey: string, storeName?: string) {
    
    // COD Logic: 
    // If delivery cost is NOT deducted from profit, it means customer pays it.
    // So COD = Sell Price + Delivery Cost - Advance.
    // If delivery cost IS deducted from profit, merchant pays it.
    // So COD = Sell Price - Advance.
    
    let amountToCollect = (order.sellPrice || 0);

    if (!order.deductDeliveryCost) {
        amountToCollect += (order.deliveryCost || 0);
    }
    amountToCollect -= (order.advancePayment || 0);

    // Ensure amountToCollect is not negative
    amountToCollect = Math.max(0, amountToCollect);

    let productDetails = (order.items || []).map(item => `${item.name}${item.color ? ` (${item.color})` : ''} (x${item.quantity})`).join('; ');

    if (storeName) {
        productDetails = `${productDetails} - ${storeName}`;
    }

    const steadfastOrder = {
        invoice: String(order.invoiceId),
        recipient_name: order.customerName,
        recipient_phone: formatSteadfastPhone(order.customerContact),
        recipient_address: order.customerAddress,
        cod_amount: amountToCollect,
        note: order.notes,
        is_exchange: order.isExchange ? 1 : 0, // 1 for exchange, 0 for regular
        item_description: productDetails,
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
    
    const responseText = await response.text();

    if (!responseText) {
        console.error("Steadfast API returned an empty response. Status:", response.status);
        throw new Error(`Steadfast API returned an empty response. Status: ${response.status}.`);
    }

    let data;
    try {
        data = JSON.parse(responseText);
    } catch (e) {
        console.error("Steadfast API did not return valid JSON:", responseText);
        throw new Error(`Steadfast API returned a non-JSON response. Status: ${response.status}.`);
    }


    if (response.ok && data.status === 200 && data.consignment) {
        const consignment = data.consignment;
        return { 
            trackingId: consignment.consignment_id,
            trackingCode: consignment.tracking_code,
            trackingUrl: `https://steadfast.com.bd/t/${consignment.tracking_code}`
        };
    } else {
        console.error('Steadfast API Error:', data);
        throw new Error(data.message || `Steadfast API returned status ${data.status || response.status}`);
    }
}

const cleanMessageForDropship = (message: string) => {
    return message
        .replace(/(flash sale|best deal)[^,\n]*/gi, '') 
        .replace(/https?:\/\/[^\s]+(flash-sale|best-deal|deal|sale)[^\s]*/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
};

// --- Main API Route ---

export async function POST(req: NextRequest) {
  try {
    const {orderIds} = (await req.json()) as {
      orderIds: string[];
    };
    const courier: Courier = 'Steadfast';


    if (!orderIds || orderIds.length === 0) {
      return NextResponse.json(
        {error: 'Missing order IDs.'},
        {status: 400}
      );
    }
    
    const mainSteadfastConfig = await getIntegration('steadfast');
    const resellerSteadfastConfig = await getIntegration('steadfast-reseller');
    
    const resellersSnapshot = await getDocs(collection(db, 'dropshippers'));
    const resellers = resellersSnapshot.docs.map(doc => doc.data() as Reseller);

    const batch = writeBatch(db);
    const results = [];
    const ordersForNotifications: Order[] = [];

    for (const orderId of orderIds) {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await getDoc(orderRef);

      if (!orderSnap.exists()) {
        results.push({orderId, success: false, error: 'Order not found.'});
        continue;
      }

      const order = { id: orderSnap.id, ...orderSnap.data() } as Order;
      
      const allowedStatuses = ['Processing', 'Unapproved', 'Confirmed'];
      if (!allowedStatuses.includes(order.deliveryStatus)) {
          results.push({ orderId: String(order.invoiceId), success: false, error: `Order status is "${order.deliveryStatus}", not eligible for courier.` });
          continue;
      }

      try {
        let courierResponse;
        if (courier === 'Steadfast') {
            const isResellerOrder = order.type === 'dropship';
            const reseller = isResellerOrder ? resellers.find(r => r.userId === order.resellerId) : null;

            const steadfastConfig = isResellerOrder && resellerSteadfastConfig?.enabled 
                ? resellerSteadfastConfig 
                : mainSteadfastConfig;

            if (!steadfastConfig?.apiKey || !steadfastConfig?.secretKey) {
                const configType = isResellerOrder ? 'Reseller Steadfast' : 'Main Steadfast';
                throw new Error(`${configType} API is not configured in settings.`);
            }
            
            courierResponse = await sendToSteadfast(order, steadfastConfig.apiKey, steadfastConfig.secretKey, reseller?.storeName);
        } else {
             throw new Error(`Unsupported courier: ${courier}`);
        }

        const updatedOrderData: Partial<Order> = {
          deliveryStatus: 'Sent to Courier',
          courier: courier,
          trackingId: String(courierResponse.trackingId),
          trackingCode: courierResponse.trackingCode, 
          trackingUrl: courierResponse.trackingUrl,
          whatsAppStatus: 'Pending',
          smsStatus: 'Pending',
        };
        
        batch.update(orderRef, updatedOrderData);
        results.push({orderId: String(order.invoiceId), success: true, trackingId: courierResponse.trackingId});
        ordersForNotifications.push({ ...order, ...updatedOrderData });

      } catch (error: any) {
        console.error(`Failed to send order ${order.invoiceId} to ${courier}:`, error);
        results.push({orderId: String(order.invoiceId), success: false, error: error.message});
      }
    }

    await batch.commit();

     // Send notifications after the batch commit has succeeded
    for (const order of ordersForNotifications) {
        // Skip automatic SMS for dropshipper orders
        if (order.type === 'dropship') continue;

        try {
            const smsConfig = await getIntegration('sms');
            // This is the payable amount for the customer.
            let codAmount = (order.sellPrice || 0);
            if (!order.deductDeliveryCost) {
                codAmount += (order.deliveryCost || 0);
            }
            codAmount -= (order.advancePayment || 0);
            codAmount = Math.max(0, codAmount);

            const reseller = resellers.find(r => r.userId === order.resellerId);
            const brandName = reseller?.storeName || smsConfig?.brandName || 'ARTRONYX';
            
            // Create a brief product list, shortening long names.
            const productList = (order.items || []).map(item => {
                const nameWords = item.name.split(' ');
                if (nameWords.length > 4) {
                    return `${nameWords.slice(0, 4).join(' ')}...`;
                }
                return item.name;
            }).join(', ');

            let message = (smsConfig?.template || '')
                .replace(/{{name}}/g, order.customerName)
                .replace(/{{phone}}/g, order.customerContact)
                .replace(/{{order_id}}/g, String(order.invoiceId))
                .replace(/{{product_list}}/g, productList)
                .replace(/{{tracking_code}}/g, order.trackingCode || 'N/A')
                .replace(/{{trackingUrl}}/g, order.trackingUrl || 'N/A')
                .replace(/{{tracking_link}}/g, order.trackingUrl || 'N/A')
                .replace(/{{cod_amount}}/g, String(codAmount))
                .replace(/{{status}}/g, order.deliveryStatus)
                .replace(/{{brand}}/g, brandName);

            await sendSms({
              name: order.customerName,
              phone: order.customerContact,
              message: message,
            });
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Sent' as SMSStatus });
        } catch (e) {
            console.error(`SMS failed for order ${order.invoiceId}`, e);
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Failed' as SMSStatus });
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
