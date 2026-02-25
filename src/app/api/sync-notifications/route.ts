
'use server';

import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, updateDoc, serverTimestamp, limit, orderBy } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';

const BASE_URL = "https://portal.packzy.com/api/v1";

export async function POST() {
    try {
        const config = await getIntegration('steadfast');
        if (!config?.apiKey || !config?.secretKey) {
            return NextResponse.json({ error: 'Steadfast API not configured.' }, { status: 400 });
        }

        // Query orders needing status checks (not delivered, recent)
        const q = query(
            collection(db, "orders"),
            where("courier", "==", "Steadfast"),
            where("deliveryStatus", "not-in", ["Delivered", "Cancelled", "Walk-in Customer"]),
            limit(20)
        );

        const snap = await getDocs(q);
        const results = [];

        for (const orderDoc of snap.docs) {
            const order = orderDoc.data();
            const invoice = order.invoiceId;
            const tracking = order.trackingCode || order.trackingId;

            if (!tracking) continue;

            try {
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
                    const status = data.delivery_status;
                    const note = data.note || "";

                    // Idempotent notification ID
                    const notifId = `steadfast:consignment:${data.consignment_id || tracking || invoice}`;
                    const notifRef = doc(db, "notifications", notifId);

                    // Check if notification already exists with this status
                    const notifSnap = await getDocs(query(collection(db, "notifications"), where("notificationId", "==", notifId)));
                    const exists = !notifSnap.empty;
                    const prevStatus = exists ? notifSnap.docs[0].data().deliveryStatus : null;

                    if (!exists || prevStatus !== status) {
                        await setDoc(notifRef, {
                            notificationId: notifId,
                            source: "steadfast",
                            orderId: orderDoc.id,
                            invoice: String(invoice),
                            consignmentId: data.consignment_id || null,
                            trackingCode: tracking,
                            customerName: order.customerName || data.recipient_name || "Unknown",
                            customerPhone: order.customerContact || data.recipient_phone || "",
                            deliveryStatus: status,
                            steadfastNote: note,
                            read: false,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp(),
                            metadata: { detectedBy: "poller" }
                        }, { merge: true });

                        // Log audit
                        await addDoc(collection(db, "logs"), {
                            actor: "system",
                            action: "steadfast_notification_created",
                            payload: { orderId: orderDoc.id, status, invoice },
                            createdAt: serverTimestamp()
                        });

                        results.push({ invoice, status, updated: true });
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

async function addDoc(colRef: any, data: any) {
    const newDoc = doc(colRef);
    await setDoc(newDoc, data);
}
