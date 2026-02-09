
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, doc} from 'firebase/firestore';
import type {Order, DeliveryStatus, CashTransaction, Supplier} from '@/types';
import {getIntegration} from '@/lib/integrations';

// This function maps Steadfast's status strings to our internal DeliveryStatus type
const mapSteadfastStatusToDeliveryStatus = (steadfastStatus: string): DeliveryStatus | 'Partial Delivered' | 'Delivered (Pending Verification)' | 'Partial Delivered (Pending Verification)' | 'Cancelled (Pending Verification)' | null => {
    const status = steadfastStatus.toLowerCase();
    switch (status) {
        case 'delivered':
            return 'Delivered';
        case 'delivered_approval_pending':
            return 'Delivered (Pending Verification)';
        case 'partial_delivered':
            return 'Partial Delivered';
        case 'partial_delivered_approval_pending':
            return 'Partial Delivered (Pending Verification)';
        case 'cancelled':
            return 'Cancelled';
        case 'cancelled_approval_pending':
            return 'Cancelled (Pending Verification)';
        case 'in_review':
            return 'Processing'; 
        case 'returned_to_merchant':
            return 'Returned';
        case 'pending':
            return 'Processing';
        case 'shipped':
            return 'Sent to Courier';
        default:
            return null; 
    }
};

async function updateCashFlowForDeliveredOrder(batch: any, orderDocRef: any, orderData: Order) {
    // First, check if a reserve transaction for this order already exists to prevent duplicates.
    const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", orderDocRef.id), where("type", "==", "reserve"));
    const existingCashTransactions = await getDocs(cashQuery);
    
    if (!existingCashTransactions.empty) {
        console.log(`Cash transaction for order ${orderData.invoiceId} already exists. Skipping.`);
        return;
    }

    // Calculation logic for receivable from courier
    const sellPrice = Number(orderData.sellPrice) || 0;
    const deliveryCost = Number(orderData.deliveryCost) || 0;
    const advancePayment = Number(orderData.advancePayment) || 0;
    const deductDeliveryCost = orderData.deductDeliveryCost;

    let amountToCollect = sellPrice;
    if (!deductDeliveryCost) {
        amountToCollect += deliveryCost;
    }
    amountToCollect -= advancePayment;
    amountToCollect = Math.max(0, amountToCollect);

    const codCharge = amountToCollect * 0.01;

    // What courier actually pays us back (The net new money entering our hands)
    // Merchant gets: Collected - Charge - (Merchant pays DC ? DC : 0)
    // Actually, if customer pays DC, courier keeps the DC but merchant doesn't lose anything.
    // Logic: Net Money from Courier = amountToCollect - codCharge.
    
    const amountReceivedFromCourier = amountToCollect - codCharge;

    let finalAmountToAdd = 0;
    let memo = '';

    if (orderData.type === 'dropship') {
        // For dropship, we add the portion belonging to ARTRONYX
        // Formula: ResellerPrice - CODCharge - (Merchant pays DC ? DC : 0)
        const resellerPriceTotal = (orderData.items || []).reduce((sum, item) => sum + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
        finalAmountToAdd = resellerPriceTotal - codCharge - (deductDeliveryCost ? deliveryCost : 0);
        memo = `Revenue from Dropship Order: ${orderData.invoiceId}`;
    } else {
        // For retail, we add the money coming from courier (collected - fee)
        finalAmountToAdd = amountReceivedFromCourier;
        memo = `Revenue from Order: ${orderData.invoiceId}`;
    }

    if (finalAmountToAdd <= 0) return;

    const cashTransactionData: Omit<CashTransaction, 'id'> = {
        date: new Date().toISOString().split('T')[0],
        amount: finalAmountToAdd,
        type: 'reserve',
        memo: memo,
        orderId: orderDocRef.id,
    };
    const newCashRef = doc(collection(db, 'cashTransactions'));
    batch.set(newCashRef, cashTransactionData);
}

export async function POST(req: NextRequest) {
    try {
        const steadfastConfig = await getIntegration('steadfast');
        const authTokenHeader = req.headers.get('Authorization');
        const authToken = authTokenHeader?.startsWith('Bearer ') ? authTokenHeader.split(' ')[1] : null;

        // 1. Verify the request is from Steadfast/Packzy
        if (steadfastConfig?.webhookAuthToken && authToken !== steadfastConfig.webhookAuthToken) {
            console.warn('Unauthorized Packzy webhook attempt received.');
            return NextResponse.json({status: 'error', message: 'Unauthorized'}, {status: 401});
        }

        const body = await req.json();
        console.log("Packzy Webhook Payload Received:", JSON.stringify(body, null, 2));

        const { invoice, status, tracking_message, notification_type } = body;
        
        if (!invoice) {
             console.warn(`Packzy webhook: Invoice ID is missing.`);
             return NextResponse.json({status: 'error', message: 'Invalid invoice ID'}, {status: 400});
        }
        
        const ordersRef = collection(db, 'orders');
        const invoiceStr = String(invoice).replace(/\D/g, '');
        const parsedInvoiceId = parseInt(invoiceStr, 10);
        
        if (isNaN(parsedInvoiceId)) {
            console.warn(`Packzy webhook: Could not parse invoice ID ${invoice}.`);
            return NextResponse.json({status: 'error', message: 'Invalid invoice ID format'}, {status: 400});
        }

        const q = query(ordersRef, where('invoiceId', '==', parsedInvoiceId));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            console.warn(`Packzy webhook: Order with invoice ID ${invoice} not found.`);
            return NextResponse.json({status: 'error', message: 'Order not found'}, {status: 404});
        }
        
        const batch = writeBatch(db);
        
        for (const orderDoc of querySnapshot.docs) {
             const order = { id: orderDoc.id, ...orderDoc.data() } as Order;
             
             const updateData: Partial<Order> = {};
             
             if (tracking_message) {
                 updateData.notes = order.notes ? `${order.notes} | Packzy: ${tracking_message}` : `Packzy: ${tracking_message}`;
             }

             if (notification_type === 'delivery_status' && status) {
                 const mappedStatus = mapSteadfastStatusToDeliveryStatus(status);
                 if (mappedStatus && order.deliveryStatus !== mappedStatus) {
                     updateData.deliveryStatus = mappedStatus as any;

                     if (mappedStatus === 'Delivered') {
                         await updateCashFlowForDeliveredOrder(batch, orderDoc.ref, order);
                     }
                 }
             }
             
             if (Object.keys(updateData).length > 0) {
                 batch.update(orderDoc.ref, updateData);
                 console.log(`Order ${invoice} updated.`);
             }
        }

        await batch.commit();
        
        return NextResponse.json({status: "success", message: "Webhook received successfully."}, {status: 200});

    } catch (error: any) {
        console.error('Error processing Packzy webhook:', error);
        return NextResponse.json({status: 'error', message: 'Failed to process webhook', details: error.message}, {status: 500});
    }
}
