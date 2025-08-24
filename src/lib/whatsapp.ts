
'use server';

import type { Order } from '@/types';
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
      throw new Error(`Customer contact for order ${order.orderId} is missing.`);
  }
  
  const to = formatPhoneNumber(order.customerContact);

  let templateText;

  if (order.deliveryStatus === 'Walk-in Customer') {
     templateText = `Hello ${order.customerName},\n\nThank you for purchasing from ARTRONYX. We appreciate your business!`;
  } else {
     templateText = `Hello ${order.customerName},\nYour order #${order.orderId} containing ${order.items.map(i => i.name).join(', ')} is now ${order.deliveryStatus}.\n\n${order.trackingId ? `Tracking ID: ${order.trackingId}\n` : ''}${order.trackingUrl ? `Track your order here: ${order.trackingUrl}\n` : ''}\nThank you for shopping with ARTRONYX.\nPlease keep an unboxing video for any future support.`;
  }


  if (vendor === 'twilio') {
     try {
        const twilio = require('twilio');
        const client = twilio(accountSid, authToken);
        
        // Ensure the 'from' number also has the 'whatsapp:' prefix
        const fromNumber = whatsAppConfig.phoneId.startsWith('whatsapp:')
          ? whatsAppConfig.phoneId
          : `whatsapp:${whatsAppConfig.phoneId}`;

        await client.messages.create({
          from: fromNumber,
          to: `whatsapp:+${to}`,
          body: templateText,
        });
        
        console.log(`WhatsApp message sent to ${to} for order ${order.orderId} via Twilio.`);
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

      console.log(`WhatsApp message sent to ${to} for order ${order.orderId} via ${vendor}.`);
  }

  return { success: true, message: `Message sent to ${to} via ${vendor}.` };
}
