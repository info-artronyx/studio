
import {NextRequest, NextResponse} from 'next/server';
import type { InventoryItem } from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, doc } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';


async function verifySignature(req: NextRequest, secret: string): Promise<{isValid: boolean; body: any}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    // IMPORTANT: We need the raw body for signature verification, not the parsed JSON
    const bodyBuffer = await req.text();
    
    if (!signature) {
        console.warn('Webhook received without a signature.');
        return { isValid: false, body: JSON.parse(bodyBuffer) };
    }

    try {
        const hash = crypto.createHmac('sha256', secret).update(bodyBuffer, 'utf8').digest('base64');
        const isValid = hash === signature;
        if (!isValid) {
            console.warn('Invalid webhook signature received.');
        }
        return { isValid, body: JSON.parse(bodyBuffer) };

    } catch (error) {
        console.error('Error during signature verification:', error);
        return { isValid: false, body: JSON.parse(bodyBuffer) };
    }
}

export async function POST(req: NextRequest) {
  try {
    const topic = req.headers.get('x-wc-webhook-topic');
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;

    if (!secret) {
        console.error('WooCommerce webhook secret is not set in the database.');
        return NextResponse.json({ error: 'Webhook secret not configured.' }, { status: 500 });
    }

    const { isValid, body: productData } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }
    
    console.log(`Received WooCommerce Product Webhook (${topic}):`, JSON.stringify(productData, null, 2));

    const inventoryCollection = collection(db, 'inventory');
    const q = query(inventoryCollection, where("sku", "==", productData.sku));
    const querySnapshot = await getDocs(q);

    const newProduct: Omit<InventoryItem, 'id'> = {
        name: productData.name,
        sku: productData.sku,
        barcode: productData.sku, // Default barcode to SKU, can be updated manually
        quantity: productData.stock_quantity ?? 0,
        purchasePrice: parseFloat(productData.regular_price) || 0, // Assuming regular_price is purchase price
        sellPrice: parseFloat(productData.price) || 0,
        imageUrl: productData.images?.[0]?.src || 'https://placehold.co/400x400.png',
        websiteUrl: productData.permalink,
    };
    
    if (querySnapshot.empty) {
      // Product doesn't exist, create it
      if (topic === 'product.created' || topic === 'product.updated') {
        const docRef = await addDoc(inventoryCollection, newProduct);
        return NextResponse.json({ message: 'Product created successfully', productId: docRef.id }, { status: 201 });
      }
    } else {
      // Product exists, update it
       if (topic === 'product.updated') {
        const docId = querySnapshot.docs[0].id;
        await updateDoc(doc(db, 'inventory', docId), newProduct);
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
