
'use server';

import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, updateDoc, serverTimestamp, limit, getDoc, addDoc } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import type { DeliveryStatus, Order, CashTransaction } from '@/types';

const BASE_URL = "https://portal.packzy.com/api/v1";

const mapSteadfastStatus = (sfStatus: string): DeliveryStatus => {
    const status = sfStatus.toLowerCase();
    if (status.includes('delivered') && !status.includes('pending')) return 'Delivered';
    if (status.includes('cancelled') && !status.includes('pending')) return 'Cancelled';
    if (status.includes('returned')) return 'Returned';
    if (status.includes('hold')) return 'Processing';
    if (status.includes('review')) return 'Processing';
    if (status.includes('pending')) return 'Processing';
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

    const codCharge = Math.round(amountToCollect * 0.01);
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

        const q = query(
            collection(db, "orders"),
            where("courier", "==", "Steadfast"),
            where("deliveryStatus", "not-in", ["Delivered", "Cancelled", "Walk-in Customer", "Returned", "Failed"]),
            limit(50)
        );

        const snap = await getDocs(q);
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

                    const notifId = `steadfast:consignment:${tracking || invoice}:${sfStatus}`;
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
                            steadfastNote: data.note || "Auto-detected by poller.",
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
