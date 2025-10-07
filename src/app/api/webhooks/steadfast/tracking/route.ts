
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, doc} from 'firebase/firestore';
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
        case 'returned to merchant':
            return 'Returned';
        case 'in review':
        case 'pending':
            return 'Processing';
        // You can add more mappings here as you discover more Steadfast statuses
        // e.g., 'on_hold', 'in_transit', etc.
        default:
            return null; // Ignore statuses we don't handle explicitly
    }
};

async function updateCashFlowForDeliveredOrder(batch: any, orderDocRef: any, orderData: Order, suppliers: Supplier[]) {
    // First, check if a reserve transaction for this order already exists
    const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", orderDocRef.id), where("type", "==", "reserve"));
    const existingCashTransactions = await getDocs(cashQuery);
    
    // If a transaction already exists, do nothing to prevent duplicates.
    if (!existingCashTransactions.empty) {
        console.log(`Cash transaction for order ${orderData.invoiceId} already exists. Skipping.`);
        return;
    }

    const supplier = suppliers.find(s => s.name === orderData.supplierName);
    
    let amountToAdd: number;
    let memo: string;

    if (supplier && supplier.sourceType === 'Dropshipping/Reselling') {
        amountToAdd = orderData.profit;
        memo = `Profit from Dropship Order ID: ${orderData.invoiceId}`;
    } else {
        amountToAdd = orderData.sellPrice - (orderData.codCharge || 0);
        memo = `Revenue from Invoice ID: ${orderData.invoiceId}`;
    }


    const cashTransactionData: Omit<CashTransaction, 'id'> = {
        date: new Date().toISOString().split('T')[0],
        amount: amountToAdd,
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

        // Fetch all suppliers once to avoid repeated reads inside loop
        const suppliersSnapshot = await getDocs(collection(db, 'suppliers'));
        const suppliers = suppliersSnapshot.docs.map(doc => doc.data() as Supplier);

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
                 // Pass the full order data and suppliers list to the function
                 await updateCashFlowForDeliveredOrder(batch, orderDoc.ref, order, suppliers);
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
