
'use server';
import { NextRequest, NextResponse } from 'next/server';
import { getIntegration } from '@/lib/integrations';
import { sendSms } from '@/lib/communication';

type MarketingPayload = {
    name: string;
    phone: string;
    message: string;
};

async function sendMarketingSms(payload: MarketingPayload) {
    const smsConfig = await getIntegration('sms');
    if (!smsConfig?.enabled || !smsConfig.apiKey || !smsConfig.senderId) {
        throw new Error('SMS integration is not enabled or fully configured.');
    }

    const brand = smsConfig.brandName || 'ARTRONYX';
    const message = payload.message
        .replace(/{{name}}/g, payload.name)
        .replace(/{{brand}}/g, brand);

    try {
        await sendSms({
            name: payload.name,
            phone: payload.phone,
            message: message,
        });
        return { phone: payload.phone, success: true };
    } catch (error: any) {
        console.error(`Error sending SMS to ${payload.phone}:`, error);
        return { phone: payload.phone, success: false, error: error.message };
    }
}


export async function POST(req: NextRequest) {
    try {
        const { phones, message } = await req.json();

        if (!phones || phones.length === 0 || !message) {
            return NextResponse.json({ error: 'Customer phone numbers and a message are required.' }, { status: 400 });
        }
        
        const results = await Promise.all(
            phones.map((phone: { name: string; phone: string }) => sendMarketingSms({ name: phone.name, phone: phone.phone, message }))
        );

        const successCount = results.filter(r => r.success).length;
        const failureCount = results.length - successCount;
        
        return NextResponse.json({
            message: `Bulk SMS job completed.`,
            successCount,
            failureCount,
            results,
        });

    } catch (error: any) {
        console.error('CRITICAL ERROR in bulk SMS API:', error);
        return NextResponse.json({ error: 'Failed to process bulk SMS request.', details: error.message }, { status: 500 });
    }
}
