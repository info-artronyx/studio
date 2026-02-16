
'use server';

import type { Order, DeliveryStatus } from '@/types';
import { getIntegration } from './integrations';

function formatPhoneNumber(phoneNumber: string): string {
    let cleaned = phoneNumber.replace(/\D/g, '');
    if (cleaned.startsWith('880') && cleaned.length > 11) {
        return cleaned.replace(/^\+/, '');
    }
    if (cleaned.length === 11 && cleaned.startsWith('0')) {
        return `88${cleaned}`;
    }
    if (cleaned.length === 10) {
        return `880${cleaned}`;
    }
    return cleaned;
}

type SmsPayload = {
    name: string;
    phone: string;
    message: string;
};

export async function sendSms(payload: SmsPayload) {
  const smsConfig = await getIntegration('sms');
  if (!smsConfig?.enabled || !smsConfig.apiKey) {
    throw new Error('SMS integration is not enabled or API key is missing.');
  }

  if (!smsConfig.senderId?.trim()) {
    throw new Error('SMS Sender ID is not configured.');
  }
  
  if (!payload.phone) {
      throw new Error(`Customer contact for ${payload.name} is missing.`);
  }
  
  const to = formatPhoneNumber(payload.phone);
  const apiUrl = smsConfig.apiUrl || 'http://bulksmsbd.net/api/smsapi';
  
  const params = new URLSearchParams();
    params.append('api_key', smsConfig.apiKey);
    params.append('type', 'text');
    params.append('number', to);
    params.append('senderid', smsConfig.senderId);
    params.append('message', payload.message);

  try {
    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params
    });
    const result = await response.json();

    if (result.response_code === 202) {
      return { success: true, ...result };
    } else {
      console.error(`Failed to send SMS. API Response:`, result);
      throw new Error(`SMS API Error: ${result.error_message || result.response || 'Unknown error'}`);
    }
  } catch (error: any) {
    console.error('Error sending SMS:', error);
    throw new Error(`Failed to send SMS: ${error.message}`);
  }
}
