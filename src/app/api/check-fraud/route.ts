
'use server';
import { NextResponse } from 'next/server';
import { checkSingleNumber } from '@/lib/fraud-checker';
import { db } from '@/lib/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import type { FraudCheckResult } from '@/types';

function calculateIndicator(successRate: number): 'green' | 'yellow' | 'red' {
    if (successRate >= 80) return 'green';
    if (successRate >= 50) return 'yellow';
    return 'red';
}

export async function POST(req: Request) {
    try {
        const { orderId, phone } = await req.json();

        if (!orderId || !phone) {
            return NextResponse.json({ error: 'Order ID and phone number are required.' }, { status: 400 });
        }

        const orderRef = doc(db, 'orders', orderId);

        // Set initial status to processing
        const initialFraudData: Partial<FraudCheckResult> = {
            status: 'processing',
            lastCheckedAt: new Date().toISOString(),
        };
        await updateDoc(orderRef, { fraudCheck: initialFraudData });
        
        const fraudData = await checkSingleNumber(phone);
        
        if (fraudData && typeof fraudData.total_parcels !== 'undefined') {
            const totalParcels = fraudData.total_parcels;
            const deliveredParcels = fraudData.total_delivered;
            const successRate = totalParcels > 0 ? (deliveredParcels / totalParcels) * 100 : 0;

            const finalFraudData: FraudCheckResult = {
                status: 'completed',
                totalParcelCount: totalParcels,
                successfulParcelCount: deliveredParcels,
                successRate: successRate,
                indicator: calculateIndicator(successRate),
                lastCheckedAt: new Date().toISOString(),
            };

            await updateDoc(orderRef, { fraudCheck: finalFraudData });

            return NextResponse.json(finalFraudData);
        } else {
             const failedData: Partial<FraudCheckResult> = {
                status: 'failed',
                lastCheckedAt: new Date().toISOString(),
            };
             await updateDoc(orderRef, { fraudCheck: failedData });
            throw new Error(fraudData.message || 'Invalid response from Fraud Checker API');
        }

    } catch (error: any) {
        console.error('Error checking fraud status:', error);
        // We don't need to update Firestore here as it was handled before the throw
        return NextResponse.json({ error: error.message || 'Failed to check fraud status.' }, { status: 500 });
    }
}
