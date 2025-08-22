
'use server';

import type { Order } from '@/types';
import { getIntegration } from './integrations';

function formatPhoneNumber(phoneNumber: string): string {
    // Remove all non-digit characters
    let cleaned = phoneNumber.replace(/\D/g, '');

    // Case 1: Already in international format (e.g., 8801712345678 or +8801712345678)
    if (cleaned.startsWith('880') && cleaned.length > 11) {
        // Ensure it starts with a single '+', not '++' or just '880'
        return `+${cleaned.replace(/^\+/, '')}`;
    }

    // Case 2: Standard local format (e.g., 01712345678) -> 11 digits
    if (cleaned.length === 11 && cleaned.startsWith('0')) {
        // Replace leading 0 with +88
        return `+88${cleaned}`;
    }
    
    // Case 3: Local format without leading 0 (e.g., 1712345678) -> 10 digits
    if (cleaned.length === 10) {
        // Prepend +880
        return `+880${cleaned}`;
    }
    
    // Fallback for numbers that don't match common patterns but might be correct
    return `+${cleaned}`;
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
  } else {
      if (!apiKey || !phoneId) {
          throw new Error('WhatsApp API Key or Phone ID is not configured.');
      }
  }

  
  if (!order.customerContact) {
      throw new Error(`Customer contact for order ${order.orderId} is missing.`);
  }
  
  const to = formatPhoneNumber(order.customerContact);

  let template;

  if (order.deliveryStatus === 'Walk-in Customer') {
     template = `Hello ${order.customerName},\n\nThank you for purchasing from ARTRONYX. We appreciate your business!`;
  } else {
     template = `Hello ${order.customerName},\nYour order #${order.orderId} containing ${order.items.map(i => i.name).join(', ')} is now ${order.deliveryStatus}.\n\n${order.trackingId ? `Tracking ID: ${order.trackingId}\n` : ''}${order.trackingUrl ? `Track your order here: ${order.trackingUrl}\n` : ''}\nThank you for shopping with ARTRONYX.\nPlease keep an unboxing video for any future support.`;
  }


  // --- Placeholder for actual API call ---
  console.log('--- SIMULATING WHATSAPP MESSAGE ---');
  console.log(`To: whatsapp:${to}`);
  console.log(`From (Twilio Number): whatsapp:${phoneId}`);
  console.log(`Message Body:\n${template}`);
  console.log('------------------------------------');
  
  // In a real implementation, you would make an API call here.
  // Example for Twilio (you would need to install the 'twilio' package):
  /*
  try {
    const twilio = require('twilio');
    const client = twilio(accountSid, authToken);
    
    await client.messages.create({
      from: `whatsapp:${phoneId}`, // Your Twilio WhatsApp Number
      to: `whatsapp:${to}`,      // Customer's number, formatted with country code
      body: template,
    });
    
    console.log(`WhatsApp message sent to ${to} for order ${order.orderId}`);
  } catch (error) {
    console.error('Failed to send WhatsApp message via Twilio:', error);
    throw new Error('Twilio API request failed.');
  }
  */

  await new Promise(resolve => setTimeout(resolve, 200)); // Simulate network delay

  return { success: true, message: 'Message sent successfully (simulated).' };
}
