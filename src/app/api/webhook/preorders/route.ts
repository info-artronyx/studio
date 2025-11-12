
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';
import crypto from 'crypto';
import type { PreOrder } from '@/types';

async function verifySignature(req: NextRequest, secret: string): Promise<{ isValid: boolean; body?: any; error?: string }> {
    const signature = req.headers.get('x-signature');
    if (!signature) {
        return { isValid: false, error: 'Signature header missing.' };
    }

    const bodyText = await req.text();
    const hash = crypto.createHmac('sha256', secret).update(bodyText).digest('hex');
    const expectedSignature = `sha256=${hash}`;

    if (signature !== expectedSignature) {
        return { isValid: false, error: 'Invalid signature.' };
    }
    
    try {
        return { isValid: true, body: JSON.parse(bodyText) };
    } catch (e) {
        return { isValid: false, error: 'Invalid JSON body.'};
    }
}

export async function POST(req: NextRequest) {
    try {
        const preorderConfig = await getIntegration('preorders');
        const signatureKey = preorderConfig?.signatureKey;
        const bearerToken = preorderConfig?.bearerToken;
        
        // 1. Bearer Token Authentication
        const authHeader = req.headers.get('authorization');
        if (!authHeader || authHeader !== `Bearer ${bearerToken}`) {
            return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
        }

        // 2. HMAC Signature Verification
        if (!signatureKey) {
            return NextResponse.json({ ok: false, message: 'Webhook secret not configured.' }, { status: 500 });
        }
        const { isValid, body: payload, error: sigError } = await verifySignature(req, signatureKey);
        if (!isValid) {
            return NextResponse.json({ ok: false, message: sigError }, { status: 403 });
        }

        // 3. Validate required fields
        const { submissionId, productId, qty, customer } = payload;
        if (!submissionId || !productId || !qty || !customer?.phone) {
            return NextResponse.json({ ok: false, message: 'Missing required fields.' }, { status: 400 });
        }
        
        // 4. Prevent duplicate inserts
        const preordersRef = collection(db, 'preorders');
        const q = query(preordersRef, where("submissionId", "==", submissionId));
        const existing = await getDocs(q);
        if (!existing.empty) {
            return NextResponse.json({ ok: true, message: 'Preorder already exists.' }, { status: 200 });
        }

        // 5. Prepare and insert data
        const newPreOrder: Omit<PreOrder, 'id'> = {
            submissionId: submissionId,
            productId: productId,
            productName: payload.productName || 'N/A',
            qty: Number(qty) || 1,
            price: Number(payload.price) || 0,
            customer: {
                name: customer.name || 'N/A',
                email: customer.email || '',
                phone: customer.phone,
                address: customer.address || '',
            },
            notes: payload.notes || '',
            status: 'new',
            source: 'website',
            createdAt: serverTimestamp() as any, // Firestore will convert this
            receivedAt: new Date().toISOString(),
            rawPayload: payload,
        };

        await addDoc(preordersRef, newPreOrder);

        // 6. Log success (optional, could be in a separate collection)

        return NextResponse.json({ ok: true, message: 'Preorder saved' }, { status: 200 });

    } catch (error: any) {
        console.error('Error processing preorder webhook:', error);
        return NextResponse.json({ ok: false, message: 'Internal Server Error' }, { status: 500 });
    }
}
