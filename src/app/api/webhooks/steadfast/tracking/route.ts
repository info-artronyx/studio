
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, doc, serverTimestamp} from 'firebase/firestore';
import type {Order, DeliveryStatus, CashTransaction} from '@/types';
import {getIntegration} from '@/lib/integrations';

// Comprehensive mapping based on official Steadfast V1 Statuses
const mapSteadfastStatus = (sfStatus: string): DeliveryStatus | null => {
    const status = sfStatus.toLowerCase();
    switch (status) {
        case 'delivered':
            return 'Delivered';
        case 'partial_delivered':
            return 'Delivered'; 
        case 'cancelled':
            return 'Cancelled';
        case 'delivered_approval_pending':
            return 'Delivered (Pending Verification)';
        case 'partial_delivered_approval_pending':
            return 'Partial Delivered (Pending Verification)';
        case 'cancelled_approval_pending':
            return 'Cancelled (Pending Verification)';
        case 'hold':
            return 'Processing'; 
        case 'in_review':
            return 'Processing';
        case 'pending':
            return 'Processing';
        default:
            return null; 
    }
};

async function updateCashFlowForDeliveredOrder(batch: any, orderDocId: string, orderData: Order) {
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

    const codCharge = Math.round(amountToCollect * 0.01);
    
    let finalAmountToAdd = sellPrice - codCharge;
    if (deductDeliveryCost) finalAmountToAdd -= deliveryCost;

    if (finalAmountToAdd <= 0) return;

    const cashTransactionData: Omit<CashTransaction, 'id'> = {
        date: new Date().toISOString().split('T')[0],
        amount: finalAmountToAdd,
        type: 'reserve',
        memo: `Revenue from Order: #${orderData.invoiceId}`,
        orderId: orderDocId,
    };
    
    // DETERMINISTIC ID TO PREVENT DOUBLE ENTRY
    const cashRef = doc(db, 'cashTransactions', `reserve_${orderDocId}`);
    batch.set(cashRef, cashTransactionData);
}

export async function POST(req: NextRequest) {
    try {
        const steadfastConfig = await getIntegration('steadfast');
        const authTokenHeader = req.headers.get('Authorization');
        const authToken = authTokenHeader?.startsWith('Bearer ') ? authTokenHeader.split(' ')[1] : null;

        // Security check
        if (steadfastConfig?.webhookAuthToken && authToken !== steadfastConfig.webhookAuthToken) {
            return NextResponse.json({status: 'error', message: 'Unauthorized'}, {status: 401});
        }

        const body = await req.json();
        const { invoice, status, consignment_id, note } = body;
        
        if (!invoice) return NextResponse.json({status: 'error', message: 'Invalid invoice'}, {status: 400});
        
        const invoiceStr = String(invoice).replace(/\D/g, '');
        const parsedInvoiceId = parseInt(invoiceStr, 10);
        
        const q = query(collection(db, 'orders'), where('invoiceId', '==', parsedInvoiceId));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) return NextResponse.json({status: 'error', message: 'Not found'}, {status: 404});
        
        const batch = writeBatch(db);
        
        for (const orderDoc of querySnapshot.docs) {
             const order = { id: orderDoc.id, ...orderDoc.data() } as Order;
             const mappedStatus = mapSteadfastStatus(status);
             
             if (mappedStatus && order.deliveryStatus !== mappedStatus) {
                 batch.update(orderDoc.ref, { 
                    deliveryStatus: mappedStatus,
                    updatedAt: new Date().toISOString()
                 });

                 // Create a corresponding notification for this status change
                 const notifId = `steadfast:consignment:${consignment_id || order.trackingCode || invoice}:${status}`;
                 const notifRef = doc(db, "notifications", notifId);
                 batch.set(notifRef, {
                    notificationId: notifId,
                    source: "steadfast",
                    orderId: orderDoc.id,
                    invoice: String(invoice),
                    consignmentId: consignment_id || null,
                    trackingCode: order.trackingCode || null,
                    customerName: order.customerName,
                    customerPhone: order.customerContact,
                    deliveryStatus: status,
                    steadfastNote: note || "Status updated via webhook.",
                    read: false,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                    metadata: { detectedBy: "webhook" }
                 }, { merge: true });

                 if (mappedStatus === 'Delivered') {
                     await updateCashFlowForDeliveredOrder(batch, orderDoc.id, order);
                 } else if (mappedStatus === 'Cancelled' || mappedStatus === 'Returned') {
                     batch.delete(doc(db, 'cashTransactions', `reserve_${orderDoc.id}`));
                 }
             }
        }

        await batch.commit();
        return NextResponse.json({status: "success"});

    } catch (error: any) {
        return NextResponse.json({status: 'error', details: error.message}, {status: 500});
    }
}
