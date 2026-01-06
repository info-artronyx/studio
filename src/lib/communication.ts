
'use server';

import type { Order, DeliveryStatus } from '@/types';
import { getIntegration } from './integrations';

function formatPhoneNumber(phoneNumber: string): string {
    // Remove all non-digit characters
    let cleaned = phoneNumber.replace(/\D/g, '');

    // Case 1: Already in international format (e.g., 8801712345678 or +8801712345678)
    if (cleaned.startsWith('880') && cleaned.length > 11) {
        // Ensure it starts with just '880' for API calls, without the leading '+'
        return cleaned.replace(/^\+/, '');
    }

    // Case 2: Standard local format (e.g., 01712345678) -> 11 digits
    if (cleaned.length === 11 && cleaned.startsWith('0')) {
        // Replace leading 0 with 88
        return `88${cleaned}`;
    }
    
    // Case 3: Local format without leading 0 (e.g., 1712345678) -> 10 digits
    if (cleaned.length === 10) {
        // Prepend 880
        return `880${cleaned}`;
    }
    
    // Fallback for numbers that don't match common patterns but might be correct
    return cleaned;
}


export async function sendWhatsAppMessage(order: Order) {
  const whatsAppConfig = await getIntegration('whatsapp');

  if (!whatsAppConfig?.enabled) {
    console.log('WhatsApp integration is not enabled.');
    return;
  }

  const { apiKey, phoneId, vendor, accountSid, authToken } = whatsAppConfig;

  if (vendor === 'twilio') {
      if (!accountSid || !authToken || !phoneId) {
          throw new Error('Twilio Account SID, Auth Token, or Phone Number is not configured.');
      }
  } else { // For 360dialog, Meta etc.
      if (!apiKey || !phoneId) {
          throw new Error('WhatsApp API Key or Phone ID is not configured.');
      }
  }

  
  if (!order.customerContact) {
      throw new Error(`Customer contact for order ${order.invoiceId} is missing.`);
  }
  
  const to = formatPhoneNumber(order.customerContact);

  let templateText;

  if (order.deliveryStatus === 'Walk-in Customer') {
     templateText = `Hello ${order.customerName},\n\nThank you for purchasing from ARTRONYX. We appreciate your business!`;
  } else {
     templateText = `Hello ${order.customerName},\nYour order #${order.invoiceId} containing ${order.items.map(i => i.name).join(', ')} is now ${order.deliveryStatus}.\n\n${order.trackingId ? `Tracking ID: ${order.trackingId}\n` : ''}${order.trackingUrl ? `Track your order here: ${order.trackingUrl}\n` : ''}\nThank you for shopping with ARTRONYX.\nPlease keep an unboxing video for any future support.`;
  }


  if (vendor === 'twilio') {
     try {
        const twilio = require('twilio');
        const client = twilio(accountSid, authToken);
        
        let fromNumber = whatsAppConfig.phoneId.replace(/\D/g, ''); // Clean the number
        if (!fromNumber.startsWith('whatsapp:')) {
          fromNumber = `whatsapp:+${fromNumber}`;
        }
        
        await client.messages.create({
          from: fromNumber,
          to: `whatsapp:+${to}`,
          body: templateText,
        });
        
        console.log(`WhatsApp message sent to ${to} for order ${order.invoiceId} via Twilio.`);
      } catch (error: any) {
        console.error('Failed to send WhatsApp message via Twilio:', error);
        // Re-throw the original error to get more details in the logs
        throw new Error(`Twilio API request failed: ${error.message}`);
      }
  } else { // Default to WhatsApp Cloud API (for 360dialog, Meta)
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

      console.log(`WhatsApp message sent to ${to} for order ${order.invoiceId} via ${vendor}.`);
  }

  return { success: true, message: `Message sent to ${to} via ${vendor}.` };
}

type SmsPayload = {
    name: string;
    phone: string;
    message?: string;
    orderId?: string;
    trackingCode?: string;
    trackingUrl?: string;
    codAmount?: number;
    deliveryStatus?: DeliveryStatus;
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
      console.warn(`Skipping SMS for ${payload.name}: Missing customer contact.`);
      throw new Error(`Customer contact for ${payload.name} is missing.`);
  }
  
  const to = formatPhoneNumber(payload.phone);
  const brandName = smsConfig.brandName || 'ARTRONYX';
  const whatsappLink = 'https://wa.me/8801615923340';
  const websiteLink = 'https://artronyx.com';
  
  let template;

  switch(payload.deliveryStatus) {
    case 'Unapproved':
      template = `Dear {{name}}, we have received your order #{{order_id}}. We are awaiting confirmation. To confirm, please contact us on WhatsApp: ${whatsappLink}\n- ${brandName}`;
      break;
    case 'Processing':
       template = `Dear {{name}}, your order #{{order_id}} is being packaged and will be handed over to the courier soon.\n- ${brandName}`;
       break;
    case 'Cancelled':
      template = `Dear {{name}}, we are sorry to inform you that your order #{{order_id}} has been cancelled. If you wish to reconfirm, please contact us on WhatsApp: ${whatsappLink} or visit ${websiteLink}\n- ${brandName}`;
      break;
    case 'Sent to Courier':
      template = `Dear {{name}},\nYour order #{{order_id}} has been shipped 🚚\nTrack here:\n{{tracking_link}}\n\nThanks,\n- ${brandName}`;
      break;
    default:
      template = payload.message || `Dear {{name}},\nYour order #{{order_id}} status is now: {{status}}.\n- ${brandName}`;
      break;
  }
  

  let statusText = payload.deliveryStatus || '';
  if (statusText === 'Sent to Courier') {
      statusText = 'Booked to Courier';
  }

  let message = template
    .replace(/{{name}}/g, payload.name)
    .replace(/{{phone}}/g, payload.phone)
    .replace(/{{brand}}/g, brandName)
    .replace(/{{status}}/g, statusText);

  if (payload.orderId) {
    message = message.replace(/{{order_id}}/g, payload.orderId);
  }
  if (payload.trackingCode) {
    message = message.replace(/{{tracking_code}}/g, payload.trackingCode);
  }
  if (payload.trackingUrl) {
     message = message.replace(/{{tracking_link}}/g, payload.trackingUrl);
  } else if (payload.trackingCode) {
    message = message.replace(/{{tracking_link}}/g, `https://steadfast.com.bd/track/${payload.trackingCode}`);
  }
  if (payload.codAmount !== undefined) {
    message = message.replace(/{{cod_amount}}/g, payload.codAmount.toFixed(0));
  }


  const apiUrl = smsConfig.apiUrl || 'http://bulksmsbd.net/api/smsapi';
  
  const params = new URLSearchParams();
    params.append('api_key', smsConfig.apiKey);
    params.append('type', 'text');
    params.append('number', to);
    params.append('senderid', smsConfig.senderId);
    params.append('message', message);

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
      console.log(`SMS sent successfully to ${to}.`);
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
