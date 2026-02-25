
'use server';

import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, updateDoc, serverTimestamp, limit, getDoc, addDoc } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import type { DeliveryStatus, Order } from '@/types';

const BASE_URL = "https://portal.packzy.com/api/v1";

// Mapping based on Steadfast V1 Documentation (GET Status API)
const mapSteadfastStatus = (sfStatus: string): DeliveryStatus => {
    const s = sfStatus.toLowerCase();
    if (s === 'delivered') return 'Delivered';
    if (s === 'delivered_approval_pending') return 'Delivered (Pending Verification)';
    if (s === 'partial_delivered') return 'Delivered';
    if (s === 'partial_delivered_approval_pending') return 'Partial Delivered (Pending Verification)';
    if (s === 'cancelled') return 'Cancelled';
    if (s === 'cancelled_approval_pending') return 'Cancelled (Pending Verification)';
    if (s === 'hold') return 'Processing';
    if (s === 'in_review') return 'Processing';
    if (s === 'pending') return 'Processing';
    if (s.includes('assigned')) return 'Assigned to Delivery Man';
    return 'Processing';
};

async function updateCashFlowForDeliveredOrder(orderDocId: string, orderData: Order) {
    const sellPrice = Number(orderData.sellPrice) || 0;
    const deliveryCost = Number(orderData.deliveryCost) || 0;
    const advancePayment = Number(orderData.advancePayment) || 0;
    const deductDeliveryCost = orderData.deductDeliveryCost;

    let amountToCollect = sellPrice;
    if (!deductDeliveryCost) amountToCollect += deliveryCost;
    amountToCollect -= advancePayment;
    amountToCollect = Math.max(0, amountToCollect);

    const codCharge = orderData.applyCodCharge !== false ? Math.round(amountToCollect * 0.01) : 0;
    let finalAmountToAdd = sellPrice - codCharge;
    if (deductDeliveryCost) finalAmountToAdd -= deliveryCost;

    if (finalAmountToAdd <= 0) return;

    const cashRef = doc(db, 'cashTransactions', `reserve_${orderDocId}`);
    await setDoc(cashRef, {
        date: new Date().toISOString().split('T')[0],
        amount: finalAmountToAdd,
        type: 'reserve',
        memo: `Revenue from Order: #${orderData.invoiceId}`,
        orderId: orderDocId,
    }, { merge: true });
}

export async function POST() {
    try {
        const config = await getIntegration('steadfast');
        if (!config?.apiKey || !config?.secretKey) {
            return NextResponse.json({ error: 'Steadfast API not configured.' }, { status: 400 });
        }

        // Optimized query to fetch active Steadfast orders
        const q = query(
            collection(db, "orders"),
            where("courier", "==", "Steadfast"),
            where("deliveryStatus", "not-in", ["Delivered", "Cancelled", "Walk-in Customer", "Returned", "Failed", "Cancelled (Pending Verification)"]),
            limit(20)
        );

        let snap;
        try {
            snap = await getDocs(q);
        } catch (indexError: any) {
            console.error("Firestore Index Error:", indexError.message);
            return NextResponse.json({ 
                error: 'Firestore Index Required', 
                message: 'The system is deploying a new index. Please wait a few minutes and try again.',
                link: indexError.message.match(/https:\/\/console\.firebase\.google\.com[^\s]*/)?.[0]
            }, { status: 412 });
        }

        const results = [];

        for (const orderDoc of snap.docs) {
            const order = { id: orderDoc.id, ...orderDoc.data() } as Order;
            const tracking = order.trackingCode || order.trackingId;
            const invoice = order.invoiceId;

            if (!tracking && !invoice) continue;

            try {
                const endpoint = tracking 
                    ? `/status_by_trackingcode/${tracking}` 
                    : `/status_by_invoice/${invoice}`;
                
                const resp = await fetch(`${BASE_URL}${endpoint}`, {
                    headers: {
                        "Api-Key": config.apiKey,
                        "Secret-Key": config.secretKey,
                        "Content-Type": "application/json"
                    }
                });

                const data = await resp.json();
                
                if (data.status === 200 && data.delivery_status) {
                    const sfStatus = data.delivery_status;
                    const internalStatus = mapSteadfastStatus(sfStatus);

                    // Idempotent notification ID including status to ensure feed updates
                    const notifId = `steadfast:consignment:${tracking || invoice}:${sfStatus.replace(/\s+/g, '_')}`;
                    const notifRef = doc(db, "notifications", notifId);
                    const notifSnap = await getDoc(notifRef);
                    
                    if (!notifSnap.exists()) {
                        await setDoc(notifRef, {
                            notificationId: notifId,
                            source: "steadfast",
                            orderId: order.id,
                            invoice: String(invoice),
                            consignmentId: data.consignment_id || null,
                            trackingCode: tracking || data.tracking_code || null,
                            customerName: order.customerName || "Recipient",
                            customerPhone: order.customerContact || "",
                            deliveryStatus: sfStatus,
                            steadfastNote: data.note || `Auto-detected status: ${sfStatus}`,
                            read: false,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp(),
                            metadata: { detectedBy: "poller", rawStatus: sfStatus }
                        }, { merge: true });

                        await addDoc(collection(db, "logs"), {
                            actor: "system",
                            action: "steadfast_status_update",
                            payload: { orderId: order.id, sfStatus, internalStatus, invoice },
                            createdAt: serverTimestamp()
                        });

                        if (order.deliveryStatus !== internalStatus) {
                            await updateDoc(orderDoc.ref, {
                                deliveryStatus: internalStatus,
                                updatedAt: new Date().toISOString()
                            });

                            if (internalStatus === 'Delivered') {
                                await updateCashFlowForDeliveredOrder(order.id, order);
                            } else if (internalStatus === 'Cancelled' || internalStatus === 'Returned') {
                                // If previously was something else, handle removal if needed
                            }
                        }

                        results.push({ invoice, sfStatus });
                    }
                }
            } catch (err: any) {
                console.error(`Sync error for order ${order.id}:`, err);
            }
        }

        return NextResponse.json({ success: true, processed: results.length });

    } catch (error: any) {
        console.error('Steadfast Poller Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
