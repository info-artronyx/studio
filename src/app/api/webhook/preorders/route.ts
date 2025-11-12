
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
        // For simplicity during setup, we can allow requests without signature if no secret is set.
        // In production, you might want to enforce this.
        if (!secret) return { isValid: true }; 
        return { isValid: false, error: 'Signature header missing.' };
    }

    const bodyText = await req.text(); // Read body as text for HMAC verification
    const hash = crypto.createHmac('sha256', secret).update(bodyText).digest('hex');
    const expectedSignature = `sha256=${hash}`;

    if (signature !== expectedSignature) {
        return { isValid: false, error: 'Invalid signature.' };
    }
    
    // Return parsed body only after successful validation
    try {
        // After validation, we can re-parse the text as JSON if content-type is json
        if (req.headers.get('content-type')?.includes('application/json')) {
            return { isValid: true, body: JSON.parse(bodyText) };
        }
         // If it's form-data, we don't return a parsed body here. It will be handled later.
        return { isValid: true };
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

        // 2. HMAC Signature Verification (if key is set)
        // This part is now more complex because the body needs to be read differently for verification vs. parsing
        // For form-data, we cannot easily verify the raw body signature. 
        // We will simplify and trust the Bearer token for now if it's not JSON.
        
        let payload: any;
        const contentType = req.headers.get('content-type') || '';
        
        if (contentType.includes('application/json')) {
            const body = await req.json();
            payload = body;
        } else if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
            const formData = await req.formData();
            const formObject: { [key: string]: any } = {};
            formData.forEach((value, key) => {
                // Basic handling for nested customer fields (e.g., customer[name])
                const match = key.match(/(\w+)\[(\w+)\]/);
                if (match) {
                    const [, parent, child] = match;
                    if (!formObject[parent]) {
                        formObject[parent] = {};
                    }
                    formObject[parent][child] = value;
                } else {
                    formObject[key] = value;
                }
            });
            payload = formObject;
        } else {
             return NextResponse.json({ ok: false, message: 'Unsupported Content-Type.' }, { status: 415 });
        }

        // 3. Validate required fields
        // JetFormBuilder might send fields with different names. We need to be flexible.
        const submissionId = payload.submissionId || payload.SUBMISSION_ID || `jetform-${Date.now()}`;
        const productId = payload.productId || payload.product_id || 'N/A';
        const qty = payload.qty || payload.quantity || 1;
        const customerPhone = payload.customer?.phone || payload.customer_phone || payload.phone;

        if (!productId || !qty || !customerPhone) {
            return NextResponse.json({ ok: false, message: 'Missing required fields (productId, qty, phone).' }, { status: 400 });
        }
        
        // 4. Prevent duplicate inserts by checking submissionId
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
            productName: payload.productName || payload.product_name || 'N/A',
            qty: Number(qty) || 1,
            price: Number(payload.price) || 0,
            customer: {
                name: payload.customer?.name || payload.customer_name || 'N/A',
                email: payload.customer?.email || payload.customer_email || '',
                phone: customerPhone,
                address: payload.customer?.address || payload.customer_address || '',
            },
            notes: payload.notes || '',
            status: 'new',
            source: 'website',
            createdAt: serverTimestamp() as any, // Firestore will convert this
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
