
'use server';
import { NextResponse } from 'next/server';
import { checkSingleNumber } from '@/lib/fraud-checker';
import { db } from '@/lib/firebase';
import { doc, updateDoc, setDoc } from 'firebase/firestore';
import type { FraudCheckResult } from '@/types';

function calculateIndicator(successRate: number): 'green' | 'yellow' | 'red' | 'neutral' {
    if (successRate >= 90) return 'green';
    if (successRate >= 70) return 'yellow';
    if (successRate > 0) return 'red';
    return 'neutral';
}

export async function POST(req: Request) {
    let orderId: string | null = null;
    try {
        const body = await req.json();
        orderId = body.orderId;
        const phone = body.phone;

        if (!orderId || !phone) {
            return NextResponse.json({ error: 'Order ID and phone number are required.' }, { status: 400 });
        }

        const orderRef = doc(db, 'orders', orderId);

        // Set initial status to processing
        // Use setDoc with merge to create the doc if it doesn't exist (for temp orders)
        const initialFraudData: Partial<FraudCheckResult> = {
            status: 'processing',
            lastCheckedAt: new Date().toISOString(),
        };
        await setDoc(orderRef, { fraudCheck: initialFraudData }, { merge: true });
        
        const fraudData = await checkSingleNumber(phone);
        
        if (fraudData && typeof fraudData.total_parcels !== 'undefined') {
            const totalParcels = fraudData.total_parcels || 0;
            const deliveredParcels = fraudData.total_delivered || 0;
            const successRate = totalParcels > 0 ? (deliveredParcels / totalParcels) * 100 : 0;

            const courierDetails: FraudCheckResult['courierDetails'] = {};
            if (fraudData.apis) {
                for (const key in fraudData.apis) {
                    const courierApiData = fraudData.apis[key];
                    courierDetails[key] = {
                        total_parcels: courierApiData.total_parcels || 0,
                        total_delivered: courierApiData.total_delivered || 0,
                        total_cancel: courierApiData.total_cancel || 0,
                    };
                }
            }


            const finalFraudData: FraudCheckResult = {
                status: 'completed',
                totalParcelCount: totalParcels,
                successfulParcelCount: deliveredParcels,
                successRate: successRate,
                indicator: calculateIndicator(successRate),
                lastCheckedAt: new Date().toISOString(),
                courierDetails: courierDetails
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
        if (orderId) {
            const orderRef = doc(db, 'orders', orderId);
            const failedData: Partial<FraudCheckResult> = {
                status: 'failed',
                lastCheckedAt: new Date().toISOString(),
            };
            // Use setDoc with merge to avoid errors if the doc doesn't exist
            await setDoc(orderRef, { fraudCheck: failedData }, { merge: true }).catch(console.error);
        }
        console.error('Error checking fraud status:', error);
        return NextResponse.json({ error: error.message || 'Failed to check fraud status.' }, { status: 500 });
    }
}
