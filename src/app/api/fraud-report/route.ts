
'use server';
import { NextResponse } from 'next/server';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getIntegration } from '@/lib/integrations';

const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function normalizePhone(phone: string): string {
    let cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('880')) {
        return cleaned;
    }
    if (cleaned.length === 11 && cleaned.startsWith('0')) {
        return `88${cleaned}`;
    }
    if (cleaned.length === 10) {
        return `880${cleaned}`;
    }
    return phone;
}

function getIndicator(rate: number): 'green' | 'yellow' | 'red' {
    if (rate >= 90) return 'green';
    if (rate >= 70) return 'yellow';
    return 'red';
}

async function fetchFromFraudChecker(phone: string) {
    const config = await getIntegration('fraudchecker');
    const apiKey = config?.apiKey || process.env.FRAUD_CHECKER_API_KEY;

    if (!apiKey) {
        throw new Error('FraudChecker API key is not configured.');
    }

    const formData = new FormData();
    formData.append('phone', phone);

    const response = await fetch('https://fraudchecker.link/api/v1/qc/', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}` },
        body: formData,
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'API request failed' }));
        throw new Error(errorData.message || `API error: ${response.status}`);
    }

    const data = await response.json();
    
    if (!data || typeof data.total_parcels === 'undefined') {
        throw new Error('Invalid response from FraudChecker API.');
    }
    
    const totalOrders = data.total_parcels || 0;
    const delivered = data.total_delivered || 0;
    const cancelled = data.total_cancel || 0;
    const successRate = totalOrders > 0 ? (delivered / totalOrders) * 100 : 0;

    const couriersData: { [key: string]: any } = {};
    if(data.apis) {
        for (const key in data.apis) {
            const courier = data.apis[key];
            const courierTotalParcels = courier.total_parcels || 0;
            couriersData[key] = {
                orders: courierTotalParcels,
                delivered: courier.total_delivered || 0,
                cancelled: courier.total_cancel || 0,
                cancelRate: courierTotalParcels > 0 ? ((courier.total_cancel || 0) / courierTotalParcels) * 100 : 0,
            };
        }
    }


    const report = {
        phone,
        status: 'completed',
        overall: {
            totalOrders,
            delivered,
            cancelled,
            successRate,
        },
        couriers: couriersData,
        indicator: getIndicator(successRate),
        fetchedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + TTL_MS).toISOString(),
    };
    
    return report;
}


export async function POST(req: Request) {
    try {
        const { phone: rawPhone, forceRefresh = false } = await req.json();
        
        if (!rawPhone) {
            return NextResponse.json({ error: 'Phone number is required.' }, { status: 400 });
        }
        
        const phone = normalizePhone(rawPhone);
        const docRef = doc(db, 'fraudChecks', phone);
        
        if (!forceRefresh) {
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const data = docSnap.data();
                if (new Date(data.expiresAt) > new Date()) {
                    return NextResponse.json({ cached: true, data });
                }
            }
        }
        
        await setDoc(docRef, { phone, status: 'processing', fetchedAt: new Date().toISOString() }, { merge: true });

        const report = await fetchFromFraudChecker(phone);
        
        await setDoc(docRef, report, { merge: true });

        return NextResponse.json({ cached: false, data: report });

    } catch (error: any) {
        console.error("Fraud Report API Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
