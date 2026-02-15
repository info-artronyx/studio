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


export async function sendWhatsAppMessage(order: Order) {
  const whatsAppConfig = await getIntegration('whatsapp');

  if (!whatsAppConfig?.enabled) {
    console.log('WhatsApp integration is not enabled.');
    return;
  }

  const { apiKey, phoneId, vendor, accountSid, authToken, template, statusTemplates } = whatsAppConfig;

  if (vendor === 'twilio') {
      if (!accountSid || !authToken || !phoneId) {
          throw new Error('Twilio Account SID, Auth Token, or Phone Number is not configured.');
      }
  } else { 
      if (!apiKey || !phoneId) {
          throw new Error('WhatsApp API Key or Phone ID is not configured.');
      }
  }

  if (!order.customerContact) {
      throw new Error(`Customer contact for order ${order.invoiceId} is missing.`);
  }
  
  const to = formatPhoneNumber(order.customerContact);
  const brand = whatsAppConfig.brandName || 'ARTRONYX';
  const productList = order.items.map(i => i.name).join(', ');
  const codAmount = order.sellPrice + (order.deductDeliveryCost ? 0 : order.deliveryCost) - (order.advancePayment || 0);

  // Use status-specific template if available, fallback to master template
  let templateText = statusTemplates?.[order.deliveryStatus] || template || "Hello {{name}}, your order #{{order_id}} is {{status}}.";

  // Process placeholders
  templateText = templateText
    .replace(/{{name}}/g, order.customerName)
    .replace(/{{order_id}}/g, String(order.invoiceId))
    .replace(/{{product_list}}/g, productList)
    .replace(/{{status}}/g, order.deliveryStatus)
    .replace(/{{brand}}/g, brand)
    .replace(/{{cod_amount}}/g, String(codAmount))
    .replace(/{{tracking_code}}/g, order.trackingCode || 'N/A')
    .replace(/{{tracking_link}}/g, order.trackingUrl || 'N/A');


  if (vendor === 'twilio') {
     try {
        const twilio = require('twilio');
        const client = twilio(accountSid, authToken);
        
        let fromNumber = whatsAppConfig.phoneId.replace(/\D/g, '');
        if (!fromNumber.startsWith('whatsapp:')) {
          fromNumber = `whatsapp:+${fromNumber}`;
        }
        
        await client.messages.create({
          from: fromNumber,
          to: `whatsapp:+${to}`,
          body: templateText,
        });
      } catch (error: any) {
        console.error('Failed to send WhatsApp message via Twilio:', error);
        throw new Error(`Twilio API request failed: ${error.message}`);
      }
  } else { 
      const messagePayload = {
          messaging_product: 'whatsapp',
          to: to,
          type: 'text',
          text: {
              body: templateText,
          },
      };

      const response = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
          method: 'POST',
          headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
          },
          body: JSON.stringify(messagePayload),
      });
      
      const responseData = await response.json();

      if (!response.ok) {
          console.error(`Failed to send WhatsApp message via ${vendor}:`, responseData);
          throw new Error(responseData.error?.message || `WhatsApp API request failed with status ${response.status}.`);
      }
  }

  return { success: true, message: `Message sent to ${to} via ${vendor}.` };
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
