
import {NextRequest, NextResponse} from 'next/server';
import type { InventoryItem } from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, limit, orderBy } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';


async function verifySignature(req: NextRequest, secret: string | undefined): Promise<{isValid: boolean; body: any}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    const bodyBuffer = await req.text();
    
    // Always parse the body to return it, regardless of signature verification
    let body;
    try {
        body = JSON.parse(bodyBuffer);
    } catch (e) {
        console.error("Failed to parse webhook body:", e);
        return { isValid: false, body: {} };
    }

    if (!signature || !secret) {
        console.warn('Webhook received without a signature or secret. Skipping verification.');
        // Allow processing without verification if secret is not set, but log a warning.
        return { isValid: true, body };
    }

    try {
        const hash = crypto.createHmac('sha256', secret).update(bodyBuffer, 'utf8').digest('base64');
        const isValid = hash === signature;
        if (!isValid) {
            console.warn('Invalid webhook signature received.');
        }
        return { isValid, body };

    } catch (error) {
        console.error('Error during signature verification:', error);
        return { isValid: false, body };
    }
}

export async function POST(req: NextRequest) {
  // Clone the request so we can read the body in `verifySignature` and still have it available here.
  const reqClone = req.clone();
  try {
    const topic = reqClone.headers.get('x-wc-webhook-topic');
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;

    const { isValid, body: productData } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }
    
    console.log(`Received WooCommerce Product Webhook (${topic}):`, JSON.stringify(productData, null, 2));

    const inventoryCollection = collection(db, 'inventory');
    const q = query(inventoryCollection, where("sku", "==", productData.sku));
    const querySnapshot = await getDocs(q);
    
    const sellPrice = productData.on_sale ? parseFloat(productData.sale_price) : parseFloat(productData.regular_price);
    
    const newProductData: Partial<Omit<InventoryItem, 'id'>> = {
        name: productData.name?.substring(0, 50) || '',
        sku: productData.sku || '',
        quantity: productData.stock_quantity ?? 0,
        purchasePrice: parseFloat(productData.regular_price) || 0, // Default to regular_price
        sellPrice: sellPrice || 0,
        imageUrl: productData.images?.[0]?.src || 'https://placehold.co/400x400.png',
        websiteUrl: productData.permalink || '',
    };
    
    if ((topic === 'product.created' || topic === 'product.updated')) {
        if (!newProductData.name || !newProductData.sku) {
             return NextResponse.json({ error: 'Product name and SKU are required from webhook.' }, { status: 400 });
        }
        
        if (querySnapshot.empty) {
            // Product doesn't exist, create it
            newProductData.barcode = productData.sku || `ART${Date.now().toString().slice(-6)}`;
            const docRef = await addDoc(inventoryCollection, newProductData);
            return NextResponse.json({ message: 'Product created successfully', productId: docRef.id }, { status: 201 });
        } else {
            // Product exists, update it
            const docId = querySnapshot.docs[0].id;
            const existingData = querySnapshot.docs[0].data();
            // Ensure barcode is set if it doesn't exist
            if(!newProductData.barcode && !existingData.barcode) {
                 newProductData.barcode = productData.sku || `ART${Date.now().toString().slice(-6)}`;
            }
            await updateDoc(doc(db, 'inventory', docId), newProductData);
            return NextResponse.json({ message: 'Product updated successfully', productId: docId }, { status: 200 });
        }
    }
    
    return NextResponse.json({ message: 'Webhook received but no action taken for this topic.', topic }, { status: 200 });

  } catch (error) {
    console.error('Error processing WooCommerce product webhook:', error);
    return NextResponse.json({ error: 'Failed to process webhook' }, { status: 500 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from WooCommerce products only."});
}
