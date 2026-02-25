
'use server';

import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, updateDoc, serverTimestamp, limit, addDoc } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import type { DeliveryStatus } from '@/types';

const BASE_URL = "https://portal.packzy.com/api/v1";

// Status mapping based on official Steadfast documentation
const mapSteadfastStatus = (sfStatus: string): DeliveryStatus => {
    switch (sfStatus) {
        case 'delivered': return 'Delivered';
        case 'partial_delivered': return 'Delivered';
        case 'cancelled': return 'Cancelled';
        case 'delivered_approval_pending': return 'Delivered (Pending Verification)';
        case 'partial_delivered_approval_pending': return 'Partial Delivered (Pending Verification)';
        case 'cancelled_approval_pending': return 'Cancelled (Pending Verification)';
        case 'hold': return 'Processing';
        case 'in_review': return 'Processing';
        case 'pending': return 'Processing';
        default: return 'Processing';
    }
};

export async function POST() {
    try {
        const config = await getIntegration('steadfast');
        if (!config?.apiKey || !config?.secretKey) {
            return NextResponse.json({ error: 'Steadfast API not configured.' }, { status: 400 });
        }

        // Query orders that are booked but not yet delivered/cancelled
        const q = query(
            collection(db, "orders"),
            where("courier", "==", "Steadfast"),
            where("deliveryStatus", "not-in", ["Delivered", "Cancelled", "Walk-in Customer", "Failed"]),
            limit(25)
        );

        const snap = await getDocs(q);
        const results = [];

        for (const orderDoc of snap.docs) {
            const order = orderDoc.data();
            const invoice = order.invoiceId;
            const tracking = order.trackingCode || order.trackingId;

            if (!tracking) continue;

            try {
                // Using Tracking Code as per documentation for reliable status pulling
                const endpoint = `/status_by_trackingcode/${tracking}`;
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

                    // Idempotent notification ID: deterministic per consignment and status change
                    const notifId = `steadfast:consignment:${tracking}:${sfStatus}`;
                    const notifRef = doc(db, "notifications", notifId);

                    // Check if this specific status notification already exists
                    const notifSnap = await getDocs(query(collection(db, "notifications"), where("notificationId", "==", notifId)));
                    
                    if (notifSnap.empty) {
                        await setDoc(notifRef, {
                            notificationId: notifId,
                            source: "steadfast",
                            orderId: orderDoc.id,
                            invoice: String(invoice),
                            consignmentId: null, // CID not always available in status call
                            trackingCode: tracking,
                            customerName: order.customerName || "Recipient",
                            customerPhone: order.customerContact || "",
                            deliveryStatus: sfStatus, // Original SF status for detailed display
                            steadfastNote: data.note || "No courier notes provided.",
                            read: false,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp(),
                            metadata: { detectedBy: "poller", rawStatus: sfStatus }
                        }, { merge: true });

                        // Log activity
                        await addDoc(collection(db, "logs"), {
                            actor: "system",
                            action: "steadfast_status_detected",
                            payload: { orderId: orderDoc.id, sfStatus, internalStatus, invoice },
                            createdAt: serverTimestamp()
                        });

                        // Optionally update the order itself if needed for global stats
                        if (order.deliveryStatus !== internalStatus) {
                            await updateDoc(orderDoc.ref, {
                                deliveryStatus: internalStatus,
                                updatedAt: new Date().toISOString()
                            });
                        }

                        results.push({ invoice, sfStatus, updated: true });
                    }
                }
            } catch (err: any) {
                console.error(`Sync error for order ${orderDoc.id}:`, err);
            }
        }

        return NextResponse.json({ success: true, processed: results.length });

    } catch (error: any) {
        console.error('Steadfast Poller Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
