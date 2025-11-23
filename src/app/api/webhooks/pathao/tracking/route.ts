
'use server';
import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/firebase';
import {collection, query, where, getDocs, writeBatch, doc} from 'firebase/firestore';
import type {Order, DeliveryStatus, CashTransaction, Supplier} from '@/types';
import {getIntegration} from '@/lib/integrations';

// This function maps Pathao's status strings to our internal DeliveryStatus type
const mapPathaoStatusToDeliveryStatus = (pathaoStatus: string): DeliveryStatus | null => {
    const status = pathaoStatus.toLowerCase();
    switch (status) {
        case 'delivered':
            return 'Delivered';
        case 'cancelled':
            return 'Cancelled';
        // Other statuses like 'pending', 'partial_delivered', 'unknown' will be ignored for status change
        // but their tracking messages will be logged.
        default:
            return null; // Ignore statuses we don't handle explicitly for major status updates
    }
};

async function updateCashFlowForDeliveredOrder(batch: any, orderDocRef: any, orderData: Order, suppliers: Supplier[]) {
    // First, check if a reserve transaction for this order already exists to prevent duplicates
    const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", orderDocRef.id), where("type", "==", "reserve"));
    const existingCashTransactions = await getDocs(cashQuery);
    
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
         if (orderData.deductDeliveryCost) {
            amountToAdd -= (orderData.deliveryCost || 0);
        }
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
        const pathaoConfig = await getIntegration('pathao');
        const authTokenHeader = req.headers.get('Authorization');
        const authToken = authTokenHeader?.startsWith('Bearer ') ? authTokenHeader.split(' ')[1] : null;

        // 1. Verify the request is from Pathao
        if (!pathaoConfig?.webhookSecret || authToken !== pathaoConfig.webhookSecret) {
            console.warn('Unauthorized Pathao webhook attempt received.');
            return NextResponse.json({status: 'error', message: 'Unauthorized'}, {status: 401});
        }

        const body = await req.json();
        console.log("Pathao Webhook Payload Received:", JSON.stringify(body, null, 2));

        const { invoice, status, tracking_message, notification_type, consignment_id } = body;

        // 2. Find the order in Firestore using the invoice ID
        if (!invoice) {
             console.warn(`Pathao webhook: Invoice ID is missing.`);
             return NextResponse.json({status: 'error', message: 'Invalid invoice ID'}, {status: 400});
        }
        
        const ordersRef = collection(db, 'orders');
        const q = query(ordersRef, where('invoiceId', '==', parseInt(invoice.replace('INV-', ''), 10)));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            console.warn(`Pathao webhook: Order with invoice ID ${invoice} not found.`);
            return NextResponse.json({status: 'error', message: 'Order not found'}, {status: 404});
        }
        
        const orderDoc = querySnapshot.docs[0];
        const order = { id: orderDoc.id, ...orderDoc.data() } as Order;

        // 3. Process the update
        const batch = writeBatch(db);
        const updateData: Partial<Order> = {
            notes: order.notes ? `${order.notes} | Pathao: ${tracking_message}` : `Pathao: ${tracking_message}`
        };

        if (notification_type === 'delivery_status') {
            const mappedStatus = mapPathaoStatusToDeliveryStatus(status);
            if (mappedStatus && order.deliveryStatus !== mappedStatus) {
                updateData.deliveryStatus = mappedStatus;

                if (mappedStatus === 'Delivered') {
                    const suppliersSnapshot = await getDocs(collection(db, 'suppliers'));
                    const suppliers = suppliersSnapshot.docs.map(doc => doc.data() as Supplier);
                    await updateCashFlowForDeliveredOrder(batch, orderDoc.ref, order, suppliers);
                }
                 console.log(`Order ${invoice} status will be updated to: ${mappedStatus}`);
            }
        }
        
        batch.update(orderDoc.ref, updateData);
        await batch.commit();
        
        return NextResponse.json({status: "success", message: "Webhook received successfully."}, {status: 200});

    } catch (error: any) {
        console.error('Error processing Pathao webhook:', error);
        return NextResponse.json({status: 'error', message: 'Failed to process webhook', details: error.message}, {status: 500});
    }
}
