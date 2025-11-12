
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import type { PreOrder } from '@/types';

// Security validation arguments from JetFormBuilder
const REQUEST_KEY = '47Sfo3';
const REQUEST_VALUE = 'rR759XMmQ373';


export async function POST(req: NextRequest) {
    try {
        let payload: any;
        const contentType = req.headers.get('content-type') || '';
        
        if (contentType.includes('application/json')) {
            payload = await req.json();
        } else if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
            const formData = await req.formData();
            const formObject: { [key: string]: any } = {};
            formData.forEach((value, key) => {
                formObject[key] = value;
            });
            payload = formObject;
        } else {
             return NextResponse.json({ ok: false, message: 'Unsupported Content-Type.' }, { status: 415 });
        }
        
        // --- Security Check ---
        if (payload[REQUEST_KEY] !== REQUEST_VALUE) {
            console.warn('Webhook security check failed. Invalid request key or value.');
            return NextResponse.json({ ok: false, message: 'Unauthorized: Invalid security token.' }, { status: 401 });
        }
        
        const submissionId = payload.submissionId || payload.SUBMISSION_ID || `jetform-${Date.now()}`;
        const productId = payload.productId || payload.product_id || 'N/A';
        const productName = payload.productName || payload.product_name || 'N/A';
        const qty = payload.qty || payload.quantity || payload.Quantity || 1;
        
        // Correctly map simple and nested customer fields, prioritizing simple ones
        const customerName = payload.name || payload.customer?.name || payload.customer_name || payload['Name *'] || 'N/A';
        const customerPhone = payload.phone || payload.Phone_Number || payload.customer?.phone || payload.customer_phone || payload['Phone Number *'];
        const customerAddress = payload.address || payload.customer?.address || payload.customer_address || payload['Address *'] || '';
        const customerEmail = payload.email || payload.customer?.email || payload.customer_email || '';
        const notes = payload.notes || payload.message || payload.notes_or_message || payload['Notes / Message'] || '';


        if (!productId || !qty || !customerPhone) {
            return NextResponse.json({ ok: false, message: 'Missing required fields (productId, qty, phone).' }, { status: 400 });
        }
        
        const preordersRef = collection(db, 'preorders');
        const q = query(preordersRef, where("submissionId", "==", submissionId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            return NextResponse.json({ ok: true, message: 'Preorder already exists.' }, { status: 200 });
        }

        const newPreOrder: Omit<PreOrder, 'id'> = {
            submissionId: submissionId,
            productId: productId,
            productName: productName,
            qty: Number(qty) || 1,
            price: Number(payload.price) || 0,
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
        return NextResponse.json({ ok: false, message: 'Internal Server Error' }, { status: 500 });
    }
}
