
'use client';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, doc, serverTimestamp} from 'firebase/firestore';
import type {Order, DeliveryStatus, CashTransaction} from '@/types';
import {getIntegration} from '@/lib/integrations';

const mapSteadfastWebhookStatus = (status: string): DeliveryStatus | null => {
    const s = status.toLowerCase();
    switch (s) {
        case 'delivered':
            return 'Delivered';
        case 'partial_delivered':
            return 'Delivered'; 
        case 'cancelled':
            return 'Cancelled';
        case 'pending':
            return 'Processing';
        case 'unknown':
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

    const codCharge = orderData.applyCodCharge !== false ? Math.round(amountToCollect * 0.01) : 0;
    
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
    
    const cashRef = doc(db, 'cashTransactions', `reserve_${orderDocId}`);
    batch.set(cashRef, cashTransactionData);
}

export async function POST(req: NextRequest) {
    try {
        const steadfastConfig = await getIntegration('steadfast');
        const authHeader = req.headers.get('Authorization');
        const token = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

        // Security check
        if (steadfastConfig?.apiKey && token !== steadfastConfig.apiKey) {
            console.warn("Steadfast Webhook: Unauthorized access attempt.");
            return NextResponse.json({status: 'error', message: 'Unauthorized'}, {status: 401});
        }

        const body = await req.json();
        const { notification_type, consignment_id, invoice, status, tracking_message, updated_at } = body;
        
        if (!invoice && !consignment_id) {
            return NextResponse.json({status: 'error', message: 'Invalid payload'}, {status: 400});
        }
        
        // Match by invoice ID (numeric) or consignment ID
        let orderRef;
        let orderData: Order | null = null;
        
        const invoiceStr = String(invoice).replace(/\D/g, '');
        const parsedInvoiceId = parseInt(invoiceStr, 10);
        
        const q = query(collection(db, 'orders'), where('invoiceId', '==', parsedInvoiceId));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            // Fallback: search by trackingCode or trackingId
            const q2 = query(collection(db, 'orders'), where('trackingId', '==', String(consignment_id)));
            const snap2 = await getDocs(q2);
            if (!snap2.empty) {
                orderData = { id: snap2.docs[0].id, ...snap2.docs[0].data() } as Order;
                orderRef = snap2.docs[0].ref;
            } else {
                return NextResponse.json({status: 'error', message: 'Order not found'}, {status: 404});
            }
        } else {
            orderData = { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } as Order;
            orderRef = querySnapshot.docs[0].ref;
        }
        
        const batch = writeBatch(db);
        
        // Handle based on notification type
        if (notification_type === 'delivery_status' && status) {
            const mappedStatus = mapSteadfastWebhookStatus(status);
            
            if (mappedStatus && orderData.deliveryStatus !== mappedStatus) {
                batch.update(orderRef, { 
                    deliveryStatus: mappedStatus,
                    updatedAt: new Date().toISOString()
                });

                if (mappedStatus === 'Delivered') {
                    await updateCashFlowForDeliveredOrder(batch, orderData.id, orderData);
                } else if (mappedStatus === 'Cancelled' || mappedStatus === 'Returned') {
                    batch.delete(doc(db, 'cashTransactions', `reserve_${orderData.id}`));
                }
            }
        }

        // Create a universal notification entry for the feed
        const notifId = `steadfast:consignment:${consignment_id || invoice}:${notification_type}:${status || 'update'}:${updated_at?.replace(/[:\s-]/g, '')}`;
        const notifRef = doc(db, "notifications", notifId);
        
        batch.set(notifRef, {
            notificationId: notifId,
            source: "steadfast",
            orderId: orderData.id,
            invoice: String(invoice || orderData.invoiceId),
            consignmentId: consignment_id || null,
            trackingCode: orderData.trackingCode || null,
            customerName: orderData.customerName,
            customerPhone: orderData.customerContact,
            deliveryStatus: status || (notification_type === 'tracking_update' ? 'In Transit' : 'Update'),
            steadfastNote: tracking_message || "No message provided.",
            read: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            metadata: { 
                detectedBy: "webhook", 
                notificationType: notification_type,
                rawStatus: status
            }
        }, { merge: true });

        await batch.commit();
        return NextResponse.json({status: "success", message: "Webhook processed successfully."});

    } catch (error: any) {
        console.error("Webhook Error:", error);
        return NextResponse.json({status: 'error', details: error.message}, {status: 500});
    }
}
