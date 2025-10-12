
import {NextRequest, NextResponse} from 'next/server';
import type { InventoryItem } from '@/types';
import crypto from 'crypto';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { getIntegration } from '@/lib/integrations';


async function verifySignature(req: NextRequest, secret: string | undefined): Promise<{isValid: boolean; body: any, error?: string}> {
    const signature = req.headers.get('x-wc-webhook-signature');
    const bodyText = await req.text();

    if (!secret) {
        console.warn('WooCommerce Product Webhook received, but no secret is configured. Skipping verification.');
        try {
            return { isValid: true, body: JSON.parse(bodyText) };
        } catch (e: any) {
            console.error("Failed to parse webhook body:", e.message);
            return { isValid: false, body: null, error: "Invalid JSON body." };
        }
    }
    
    if (!signature) {
        return { isValid: false, body: null, error: "Webhook received without a signature." };
    }

    try {
        const hash = crypto.createHmac('sha256', secret).update(bodyText, 'utf8').digest('base64');
        const isValid = hash === signature;
        if (!isValid) {
            console.warn('Invalid WooCommerce product webhook signature received.');
            return { isValid: false, body: null, error: "Invalid signature." };
        }
        return { isValid: true, body: JSON.parse(bodyText) };
    } catch (error: any) {
        console.error('Error during signature verification:', error.message);
        return { isValid: false, body: null, error: error.message };
    }
}

export async function POST(req: NextRequest) {
  try {
    const topic = req.headers.get('x-wc-webhook-topic');
    const wooCommerceConfig = await getIntegration('woocommerce');
    const secret = wooCommerceConfig?.webhookSecret;

    const { isValid, body: productData, error: verificationError } = await verifySignature(req, secret);
    
    if (!isValid) {
      return NextResponse.json({ error: verificationError || 'Invalid webhook signature' }, { status: 401 });
    }
    
    console.log(`Received WooCommerce Product Webhook (${topic}):`, JSON.stringify(productData, null, 2));

    if ((topic === 'product.created' || topic === 'product.updated')) {
        const name = productData.name || 'Unnamed Product';
        const sku = productData.sku || `WC-${productData.id || Date.now()}`;
        
        const inventoryCollection = collection(db, 'inventory');
        const q = query(inventoryCollection, where("sku", "==", sku));
        const querySnapshot = await getDocs(q);
        
        const regularPrice = parseFloat(productData.regular_price) || 0;
        const salePrice = parseFloat(productData.sale_price) || 0;
        const sellPrice = productData.on_sale && salePrice > 0 ? salePrice : regularPrice;
        
        const newProductData: Partial<Omit<InventoryItem, 'id'>> = {
            name: name.substring(0, 50),
            sku: sku,
            quantity: productData.stock_quantity ?? 0,
            purchasePrice: regularPrice, // Assuming regular_price is the purchase/cost price
            sellPrice: sellPrice,
            imageUrl: productData.images?.[0]?.src || 'https://placehold.co/400x400.png',
            websiteUrl: productData.permalink || '',
        };
        
        if (querySnapshot.empty) {
            // Product doesn't exist, create it
            newProductData.barcode = sku; // Use SKU as barcode for new products
            const docRef = await addDoc(inventoryCollection, newProductData);
            return NextResponse.json({ message: 'Product created successfully', productId: docRef.id }, { status: 201 });
        } else {
            // Product exists, update it
            const docId = querySnapshot.docs[0].id;
            const existingData = querySnapshot.docs[0].data() as InventoryItem;
            const dataToUpdate = { ...newProductData };
            
            // Retain purchasePrice if not provided in the webhook (or if it is zero)
            if (dataToUpdate.purchasePrice === 0 && existingData.purchasePrice > 0) {
                dataToUpdate.purchasePrice = existingData.purchasePrice;
            }
            // Retain barcode if it already exists, otherwise create it from SKU
            dataToUpdate.barcode = existingData.barcode || sku;
            
            await updateDoc(doc(db, 'inventory', docId), dataToUpdate);
            return NextResponse.json({ message: 'Product updated successfully', productId: docId }, { status: 200 });
        }
    }
    
    if (topic === 'product.deleted') {
        const sku = productData.sku || `WC-${productData.id}`;
        if (sku) {
            const inventoryCollection = collection(db, 'inventory');
            const q = query(inventoryCollection, where("sku", "==", sku));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const docId = querySnapshot.docs[0].id;
                await deleteDoc(doc(db, 'inventory', docId));
                return NextResponse.json({ message: 'Product deleted successfully', productId: docId }, { status: 200 });
            }
        }
    }
    
    return NextResponse.json({ message: 'Webhook received but no action taken for this topic.', topic }, { status: 200 });

  } catch (error: any) {
    console.error('Error processing WooCommerce product webhook:', error);
    // Respond with 200 OK to prevent WooCommerce from retrying, but log the error.
    return NextResponse.json({ error: 'Webhook processed with an error, but accepted.', details: error.message }, { status: 200 });
  }
}

export async function GET() {
    return NextResponse.json({ message: "This endpoint is for POST requests from WooCommerce products only."});
}
