
import {NextRequest, NextResponse} from 'next/server';
import type { InventoryItem } from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, limit, orderBy } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';


async function verifySignature(req: NextRequest, secret: string | undefined): Promise<{isValid: boolean; body: any, error?: string}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    const bodyText = await req.text();

    if (!secret) {
        console.warn('Webhook received without a secret. Skipping verification. Ensure a secret is set in both WooCommerce and here for security.');
        try {
            return { isValid: true, body: JSON.parse(bodyText) };
        } catch (e: any) {
            console.error("Failed to parse webhook body:", e.message);
            return { isValid: false, body: {}, error: "Invalid JSON body." };
        }
    }
    
    if (!signature) {
        console.error('Webhook received without a signature.');
        return { isValid: false, body: {}, error: "Missing signature." };
    }

    try {
        const hash = crypto.createHmac('sha256', secret).update(bodyText, 'utf8').digest('base64');
        const isValid = hash === signature;
        if (!isValid) {
            console.warn('Invalid webhook signature received.');
            return { isValid: false, body: {}, error: "Invalid signature." };
        }
        // Parse body only after successful validation
        return { isValid: true, body: JSON.parse(bodyText) };
    } catch (error: any) {
        console.error('Error during signature verification:', error.message);
        return { isValid: false, body: {}, error: error.message };
    }
}

export async function POST(req: NextRequest) {
  try {
    const topic = req.headers.get('x-wc-webhook-topic');
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;

    const { isValid, body: productData, error: verificationError } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature', details: verificationError }, { status: 401 });
    }
    
    console.log(`Received WooCommerce Product Webhook (${topic}):`, JSON.stringify(productData, null, 2));

    if ((topic === 'product.created' || topic === 'product.updated')) {
        if (!productData.name || !productData.sku) {
             return NextResponse.json({ error: 'Product name and SKU are required from webhook.' }, { status: 400 });
        }

        const inventoryCollection = collection(db, 'inventory');
        const q = query(inventoryCollection, where("sku", "==", productData.sku));
        const querySnapshot = await getDocs(q);
        
        const sellPrice = productData.on_sale && productData.sale_price ? parseFloat(productData.sale_price) : parseFloat(productData.regular_price);
        
        const newProductData: Partial<Omit<InventoryItem, 'id'>> = {
            name: productData.name?.substring(0, 50) || '',
            sku: productData.sku || '',
            quantity: productData.stock_quantity ?? 0,
            purchasePrice: parseFloat(productData.regular_price) || 0, // Default to regular_price
            sellPrice: sellPrice || 0,
            imageUrl: productData.images?.[0]?.src || 'https://placehold.co/400x400.png',
            websiteUrl: productData.permalink || '',
        };
        
        if (querySnapshot.empty) {
            // Product doesn't exist, create it
            newProductData.barcode = productData.sku || `ART${Date.now().toString().slice(-6)}`;
            const docRef = await addDoc(inventoryCollection, newProductData);
            return NextResponse.json({ message: 'Product created successfully', productId: docRef.id }, { status: 201 });
        } else {
            // Product exists, update it
            const docId = querySnapshot.docs[0].id;
            const existingData = querySnapshot.docs[0].data() as InventoryItem;
            const dataToUpdate = { ...newProductData };
            
            // Retain purchasePrice and barcode if not provided in the webhook
            if (dataToUpdate.purchasePrice === 0 && existingData.purchasePrice > 0) {
                dataToUpdate.purchasePrice = existingData.purchasePrice;
            }
             if(!dataToUpdate.barcode) {
                dataToUpdate.barcode = existingData.barcode || productData.sku || `ART${Date.now().toString().slice(-6)}`;
            }
            
            await updateDoc(doc(db, 'inventory', docId), dataToUpdate);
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
