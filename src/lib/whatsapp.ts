
'use server';

import type { Order } from '@/types';
import { getIntegration } from './integrations';

export async function sendWhatsAppMessage(order: Order) {
  const whatsAppConfig = await getIntegration('whatsapp');

  if (!whatsAppConfig?.enabled) {
    console.log('WhatsApp integration is not enabled.');
    return;
  }

  const { apiKey, phoneId, vendor } = whatsAppConfig;

  if (!apiKey || !phoneId) {
    throw new Error('WhatsApp API Key or Phone ID is not configured.');
  }
  
  if (!order.customerContact) {
      throw new Error(`Customer contact for order ${order.orderId} is missing.`);
  }
  
  // Basic phone number formatting for international standard
  // This might need to be more robust depending on your input format
  const to = order.customerContact.replace(/[^0-9]/g, '');

  const template = `Hello ${order.customerName},
Your order #${order.orderId} containing ${order.items.map(i => i.name).join(', ')} is now ${order.deliveryStatus}.
${order.trackingId ? `Tracking ID: ${order.trackingId}` : ''}
${order.trackingUrl ? `Track your order here: ${order.trackingUrl}` : ''}

Thank you for shopping with ARTRONYX.`;

  // --- Placeholder for actual API call ---
  console.log('--- SIMULATING WHATSAPP MESSAGE ---');
  console.log(`To: ${to}`);
  console.log(`Message Body:\n${template}`);
  console.log('------------------------------------');
  
  // In a real implementation, you would make an API call here.
  // Example for Twilio (you would need to install the 'twilio' package):
  /*
  try {
    const twilio = require('twilio');
    const client = twilio(apiKey, apiSecret); // Assuming apiKey is accountSid and you store apiSecret
    
    await client.messages.create({
      from: `whatsapp:${phoneId}`, // Twilio number
      to: `whatsapp:${to}`,
      body: template,
    });
    
    console.log(`WhatsApp message sent to ${to} for order ${order.orderId}`);
  } catch (error) {
    console.error('Failed to send WhatsApp message:', error);
    throw new Error('Twilio API request failed.');
  }
  */

  await new Promise(resolve => setTimeout(resolve, 200)); // Simulate network delay

  return { success: true, message: 'Message sent successfully (simulated).' };
}
