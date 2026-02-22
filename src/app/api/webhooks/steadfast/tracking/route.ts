
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, doc} from 'firebase/firestore';
import type {Order, DeliveryStatus, CashTransaction} from '@/types';
import {getIntegration} from '@/lib/integrations';

// Mapping Steadfast's status to our internal DeliveryStatus
const mapSteadfastStatusToDeliveryStatus = (steadfastStatus: string): DeliveryStatus | null => {
    const status = steadfastStatus.toLowerCase();
    switch (status) {
        case 'delivered':
            return 'Delivered';
        case 'partial_delivered':
            return 'Delivered'; 
        case 'cancelled':
            return 'Cancelled';
        case 'in_review':
            return 'Processing'; 
        case 'returned_to_merchant':
            return 'Returned';
        case 'pending':
            return 'Processing';
        case 'shipped':
            return 'Booked';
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

    const codCharge = amountToCollect * 0.01;
    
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

        if (steadfastConfig?.webhookAuthToken && authToken !== steadfastConfig.webhookAuthToken) {
            return NextResponse.json({status: 'error', message: 'Unauthorized'}, {status: 401});
        }

        const bodyText = await req.text();
        if (!bodyText) return NextResponse.json({status: 'error', message: 'Empty body'}, {status: 400});
        
        let body;
        try {
            body = JSON.parse(bodyText);
        } catch (e) {
            return NextResponse.json({status: 'error', message: 'Invalid JSON'}, {status: 400});
        }

        const { invoice, status } = body;
        
        if (!invoice) return NextResponse.json({status: 'error', message: 'Invalid invoice'}, {status: 400});
        
        const invoiceStr = String(invoice).replace(/\D/g, '');
        const parsedInvoiceId = parseInt(invoiceStr, 10);
        
        const q = query(collection(db, 'orders'), where('invoiceId', '==', parsedInvoiceId));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) return NextResponse.json({status: 'error', message: 'Not found'}, {status: 404});
        
        const batch = writeBatch(db);
        
        for (const orderDoc of querySnapshot.docs) {
             const order = { id: orderDoc.id, ...orderDoc.data() } as Order;
             const mappedStatus = mapSteadfastStatusToDeliveryStatus(status);
             
             if (mappedStatus && order.deliveryStatus !== mappedStatus) {
                 batch.update(orderDoc.ref, { 
                    deliveryStatus: mappedStatus,
                    updatedAt: new Date().toISOString()
                 });
                 if (mappedStatus === 'Delivered') {
                     await updateCashFlowForDeliveredOrder(batch, orderDoc.id, order);
                 } else {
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
