
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, getDoc} from 'firebase/firestore';
import type {Order, DeliveryStatus, CashTransaction, Supplier} from '@/types';
import {getIntegration} from '@/lib/integrations';

// This function maps Steadfast's status strings to our internal DeliveryStatus type
const mapSteadfastStatusToDeliveryStatus = (steadfastStatus: string): DeliveryStatus | null => {
    const status = steadfastStatus.toLowerCase();
    switch (status) {
        case 'delivered':
            return 'Delivered';
        case 'cancelled':
            return 'Cancelled';
        case 'returned_to_merchant':
            return 'Returned';
        case 'in_review':
        case 'pending':
            return 'Processing';
        // You can add more mappings here as you discover more Steadfast statuses
        // e.g., 'on_hold', 'in_transit', etc.
        default:
            return null; // Ignore statuses we don't handle explicitly
    }
};

async function updateCashFlowForDeliveredOrder(batch: any, order: Order) {
    if (order.deliveryStatus === 'Delivered') return; // Already processed

    const newOrderState: Order = { ...order, deliveryStatus: 'Delivered' };

    const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", newOrderState.id));
    const existingCashTransactions = await getDocs(cashQuery);
    
    // Delete any previous transaction for this order to avoid duplicates
    if (!existingCashTransactions.empty) {
        existingCashTransactions.forEach(doc => {
            batch.delete(doc.ref);
        });
    }

    let amountToAdd = newOrderState.sellPrice - (newOrderState.codCharge || 0);
    let memo = `Revenue from Invoice ID: ${newOrderState.invoiceId}`;

    if (newOrderState.supplierName) {
        const suppliersQuery = query(collection(db, 'suppliers'), where('name', '==', newOrderState.supplierName));
        const suppliersSnapshot = await getDocs(suppliersQuery);
        if (!suppliersSnapshot.empty) {
            const supplier = suppliersSnapshot.docs[0].data() as Supplier;
            if (supplier.sourceType === 'Dropshipping/Reselling') {
                amountToAdd = newOrderState.profit;
                memo = `Profit from Dropship Order ID: ${newOrderState.invoiceId}`;
            }
        }
    }


    const cashTransactionData: Omit<CashTransaction, 'id'> = {
        date: new Date().toISOString().split('T')[0],
        amount: amountToAdd,
        type: 'reserve',
        memo: memo,
        orderId: newOrderState.id,
    };
    const cashRef = collection(db, 'cashTransactions');
    batch.set(cashRef.doc(), cashTransactionData);
}


export async function POST(req: NextRequest) {
    try {
        const steadfastConfig = await getIntegration('steadfast');
        const authToken = req.headers.get('Authentication');

        // 1. Verify the request is from Steadfast
        if (!steadfastConfig?.webhookAuthToken || authToken !== steadfastConfig.webhookAuthToken) {
            console.warn('Unauthorized Steadfast webhook attempt received.');
            return NextResponse.json({error: 'Unauthorized'}, {status: 401});
        }

        const body = await req.json();
        console.log("Steadfast Webhook Payload Received:", JSON.stringify(body, null, 2));

        const {invoice, status, note} = body;
        const mappedStatus = mapSteadfastStatusToDeliveryStatus(status);

        if (!invoice || !mappedStatus) {
            console.log(`Webhook ignored for invoice ${invoice} with unhandled status: ${status}`);
            return NextResponse.json({message: `Webhook for status "${status}" ignored.`}, {status: 200});
        }

        // 2. Find the order in Firestore using the invoice ID
        const ordersRef = collection(db, 'orders');
        const q = query(ordersRef, where('invoiceId', '==', parseInt(invoice, 10)));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            console.warn(`Steadfast webhook: Order with invoice ID ${invoice} not found.`);
            return NextResponse.json({error: 'Order not found'}, {status: 404});
        }

        const batch = writeBatch(db);
        
        for (const orderDoc of querySnapshot.docs) {
             const order = { id: orderDoc.id, ...orderDoc.data() } as Order;
             
             // Avoid redundant updates
             if (order.deliveryStatus === mappedStatus) {
                 console.log(`Order ${invoice} is already in "${mappedStatus}" state. No update needed.`);
                 continue;
             }

             const updateData: Partial<Order> = {
                 deliveryStatus: mappedStatus,
                 notes: order.notes ? `${order.notes} | Steadfast: ${note}` : `Steadfast: ${note}`
             };

             if (mappedStatus === 'Delivered') {
                 await updateCashFlowForDeliveredOrder(batch, order);
             }

             batch.update(orderDoc.ref, updateData);
             console.log(`Order ${invoice} status updated to: ${mappedStatus}`);
        }

        // 3. Commit the changes to Firestore
        await batch.commit();

        return NextResponse.json({message: 'Webhook processed successfully.'}, {status: 200});

    } catch (error: any) {
        console.error('Error processing Steadfast webhook:', error);
        return NextResponse.json({error: 'Failed to process webhook', details: error.message}, {status: 500});
    }
}
