'use server';
import { NextRequest, NextResponse } from 'next/server';
import { getIntegration } from '@/lib/integrations';

// This is a simplified version of the sendSms payload for marketing purposes.
type MarketingPayload = {
    name: string;
    phone: string;
    message: string;
};

// Re-implementing a simplified sendSms for marketing to avoid circular dependencies
// and to keep it focused on this specific task.
async function sendMarketingSms(payload: MarketingPayload, brandName: string, apiKey: string, senderId: string, apiUrl: string) {
    const to = payload.phone; // Assuming phone number is already formatted
    let message = payload.message.replace(/{{name}}/g, payload.name).replace(/{{brand}}/g, brandName);

    const params = new URLSearchParams({
        api_key: apiKey,
        type: 'text',
        number: to,
        senderid: senderId,
        message: message
    });

    try {
        const response = await fetch(`${apiUrl}?${params.toString()}`);
        const result = await response.json();
        
        if (result.response_code !== 202) {
            console.error(`Failed to send SMS to ${to}. API Response:`, result);
            return { phone: to, success: false, error: result.error_message || 'Unknown API error' };
        }
        return { phone: to, success: true };

    } catch (error: any) {
        console.error(`Error sending SMS to ${to}:`, error);
        return { phone: to, success: false, error: error.message };
    }
}


export async function POST(req: NextRequest) {
    try {
        const { phones, message } = await req.json();

        if (!phones || phones.length === 0 || !message) {
            return NextResponse.json({ error: 'Customer phone numbers and a message are required.' }, { status: 400 });
        }

        const smsConfig = await getIntegration('sms');
        if (!smsConfig?.enabled || !smsConfig.apiKey || !smsConfig.senderId) {
            return NextResponse.json({ error: 'SMS integration is not enabled or fully configured.' }, { status: 500 });
        }
        
        const { apiKey, senderId, brandName } = smsConfig;
        const apiUrl = smsConfig.apiUrl || 'http://bulksmsbd.net/api/smsapi';

        const results = await Promise.all(
            phones.map((phone: { name: string; phone: string }) => sendMarketingSms({ name: phone.name, phone: phone.phone, message }, brandName, apiKey, senderId, apiUrl))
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