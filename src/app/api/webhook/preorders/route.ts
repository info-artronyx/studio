
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import type { PreOrder } from '@/types';
import { getIntegration } from '@/lib/integrations';

export async function POST(req: NextRequest) {
    try {
        const preorderConfig = await getIntegration('preorders');
        const REQUEST_KEY = preorderConfig?.requestKey;
        const REQUEST_VALUE = preorderConfig?.requestValue;

        let payload: any;
        const contentType = req.headers.get('content-type') || '';
        
        if (contentType.includes('application/json')) {
            payload = await req.json();
        } else if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
            const formData = await req.formData();
            payload = Object.fromEntries(formData.entries());
        } else {
             return NextResponse.json({ ok: false, message: 'Unsupported Content-Type.' }, { status: 415 });
        }
        
        // --- Security Check (if configured) ---
        if (REQUEST_KEY && REQUEST_VALUE) {
            if (payload[REQUEST_KEY] !== REQUEST_VALUE) {
                console.warn('Webhook security check failed. Invalid request key or value.');
                return NextResponse.json({ ok: false, message: 'Unauthorized: Invalid security token.' }, { status: 401 });
            }
        }
        
        const submissionId = payload.submissionId || payload.SUBMISSION_ID || payload.jet_form_submission_id || `jetform-${Date.now()}`;
        
        // Check for duplicate submission
        const preordersRef = collection(db, 'preorders');
        const q = query(preordersRef, where("submissionId", "==", submissionId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            return NextResponse.json({ ok: true, message: 'Preorder already exists.' }, { status: 200 });
        }
        
        const productId = payload.productId || payload.product_id || 'N/A';
        const productName = payload.productName || payload.product_name || 'N/A';
        const qty = payload.qty || payload.quantity || payload.Quantity || 1;
        const advancePayment = payload.advancePayment || payload.advance || payload.advance_payment || 0;
        
        const customerName = payload.name || payload['Name *'] || payload.customer_name || 'N/A';
        const customerPhone = payload.phone || payload['Phone Number *'] || payload.customer_phone;
        const customerAddress = payload.address || payload['Address *'] || payload.customer_address || '';
        const customerEmail = payload.email || payload.customer_email || '';
        const notes = payload.notes || payload['Notes / Message'] || payload.message || '';


        if (!productId || !qty || !customerPhone) {
            console.error("Webhook missing required fields:", { productId, qty, customerPhone, payload });
            return NextResponse.json({ ok: false, message: 'Missing required fields (productId, qty, phone).' }, { status: 400 });
        }

        const newPreOrder: Omit<PreOrder, 'id'> = {
            submissionId: submissionId,
            productId: productId,
            productName: productName,
            qty: Number(qty) || 1,
            price: Number(payload.price) || 0,
            advancePayment: Number(advancePayment) || 0,
            customer: {
                name: customerName,
                email: customerEmail,
                phone: customerPhone,
                address: customerAddress,
            },
            notes: notes,
            status: 'new',
            source: 'website',
            createdAt: serverTimestamp() as any,
            receivedAt: new Date().toISOString(),
            rawPayload: payload,
        };

        await addDoc(preordersRef, newPreOrder);

        return NextResponse.json({ ok: true, message: 'Preorder saved' }, { status: 200 });

    } catch (error: any) {
        console.error('Error processing preorder webhook:', error);
        return NextResponse.json({ ok: false, message: 'Internal Server Error', error: error.message }, { status: 500 });
    }
}
