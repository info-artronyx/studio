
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
            return 'pending'; // Or maps to your existing "Processing" or a new "In Review" status
        case 'returned_to_merchant':
            return 'Returned';
        case 'pending':
            return 'Processing';
        case 'shipped':
            return 'Sent to Courier';
        default:
            return null; // Ignore statuses we don't handle explicitly for major status updates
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

    let amountToAdd: number = orderData.sellPrice - (orderData.codCharge || 0);
    if (orderData.deductDeliveryCost) {
        amountToAdd -= (orderData.deliveryCost || 0);
    }
    const memo = `Revenue from Invoice ID: ${orderData.invoiceId}`;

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
        
        // 2. Find the order(s) in Firestore using the invoice ID
        if (!invoice) {
             console.warn(`Packzy webhook: Invoice ID is missing.`);
             return NextResponse.json({status: 'error', message: 'Invalid invoice ID'}, {status: 400});
        }
        
        const ordersRef = collection(db, 'orders');
        // Invoice ID can be a number or a string from Steadfast, but we store it as a number.
        const parsedInvoiceId = parseInt(String(invoice).replace(/\D/g, ''), 10);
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
        let statusUpdated = false;
        
        for (const orderDoc of querySnapshot.docs) {
             const order = { id: orderDoc.id, ...orderDoc.data() } as Order;
             
             const updateData: Partial<Order> = {};
             
             // Update notes with tracking message if available
             if (tracking_message) {
                 updateData.notes = order.notes ? `${order.notes} | Packzy: ${tracking_message}` : `Packzy: ${tracking_message}`;
             }

             // Handle status update only if notification_type is delivery_status
             if (notification_type === 'delivery_status' && status) {
                 const mappedStatus = mapSteadfastStatusToDeliveryStatus(status);
                 if (mappedStatus && order.deliveryStatus !== mappedStatus) {
                    // We need to handle the custom statuses that are not in DeliveryStatus type
                    // For simplicity, we cast to any. In a real app, you might want to add these to the DeliveryStatus type or handle them differently.
                     updateData.deliveryStatus = mappedStatus as any;
                     statusUpdated = true;

                     if (mappedStatus === 'Delivered') {
                         await updateCashFlowForDeliveredOrder(batch, orderDoc.ref, order);
                     }
                 }
             }
             
             if (Object.keys(updateData).length > 0) {
                 batch.update(orderDoc.ref, updateData);
                 console.log(`Order ${invoice} will be updated.`);
             }
        }

        // 3. Commit the changes to Firestore
        await batch.commit();
        
        return NextResponse.json({status: "success", message: "Webhook received successfully."}, {status: 200});

    } catch (error: any) {
        console.error('Error processing Packzy webhook:', error);
        return NextResponse.json({status: 'error', message: 'Failed to process webhook', details: error.message}, {status: 500});
    }
}
