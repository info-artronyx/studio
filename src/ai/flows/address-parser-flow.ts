
'use server';
/**
 * @fileOverview An AI flow to parse customer address information from a single string
 * and check their fraud history.
 *
 * - parseAddress - A function that handles the address parsing and fraud checking process.
 * - AddressInput - The input type for the parseAddress function.
 * - AddressOutput - The return type for the parseAddress function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getIntegration } from '@/lib/integrations';


const AddressInputSchema = z.object({
  text: z.string().describe('The unstructured text containing customer and address information. This could include name, phone, and full address.'),
});
export type AddressInput = z.infer<typeof AddressInputSchema>;

const CourierFraudDetailSchema = z.object({
    orders: z.number(),
    delivered: z.number(),
    cancelled: z.number(),
    cancelRate: z.number(),
});

const FraudCheckResultSchema = z.object({
    phone: z.string().optional(),
    status: z.enum(['queued', 'processing', 'completed', 'failed']).optional(),
    overall: z.object({
        totalOrders: z.number(),
        delivered: z.number(),
        cancelled: z.number(),
        successRate: z.number(),
    }).optional(),
    couriers: z.record(z.string(), CourierFraudDetailSchema).optional(),
    indicator: z.enum(['green', 'yellow', 'red', 'neutral']).optional(),
    fetchedAt: z.string().optional(),
    expiresAt: z.string().optional(),
});


const AddressOutputSchema = z.object({
  customerName: z.string().optional().describe('The extracted full name of the customer.'),
  customerContact: z.string().optional().describe('The extracted phone number of the customer.'),
  address: z.string().optional().describe('The extracted full street address, cleaned and formatted.'),
  fraudCheck: FraudCheckResultSchema.optional().describe('The fraud check result for the customer\'s phone number.'),
});
export type AddressOutput = z.infer<typeof AddressOutputSchema>;

export async function parseAddress(input: AddressInput): Promise<AddressOutput> {
  return addressParserFlow(input);
}

const prompt = ai.definePrompt({
  name: 'addressParserPrompt',
  input: {schema: AddressInputSchema},
  output: {schema: AddressOutputSchema},
  prompt: `You are an expert at parsing unstructured text to extract customer and address information.

From the following text, extract the customer's name, phone number, and a cleaned, well-formatted full street address.

The phone number should be a standard Bangladeshi mobile number.
The customer name is usually at the beginning.
The address may contain landmarks, but focus on the core address components for matching. The final address field should be a clean, usable street address.

**Input Text:**
\`\`\`
{{{text}}}
\`\`\`
`,
});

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

function getIndicator(rate: number): 'green' | 'yellow' | 'red' | 'neutral' {
    if (rate >= 90) return 'green';
    if (rate >= 70) return 'yellow';
    if (rate > 0) return 'red';
    return 'neutral';
}

async function fetchFromFraudChecker(phone: string): Promise<z.infer<typeof FraudCheckResultSchema>> {
    const config = await getIntegration('fraudchecker');
    const apiKey = config?.apiKey;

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

    const couriersData: { [key: string]: z.infer<typeof CourierFraudDetailSchema> } = {};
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

    const report: z.infer<typeof FraudCheckResultSchema> = {
        phone,
        status: 'completed' as const,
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

const addressParserFlow = ai.defineFlow(
  {
    name: 'addressParserFlow',
    inputSchema: AddressInputSchema,
    outputSchema: AddressOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);

    if (output?.customerContact) {
        const phone = normalizePhone(output.customerContact);
        const docRef = doc(db, 'fraudChecks', phone);
        
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (new Date(data.expiresAt) > new Date()) {
                output.fraudCheck = data as z.infer<typeof FraudCheckResultSchema>;
                return output!;
            }
        }
        
        try {
            await setDoc(docRef, { phone, status: 'processing', fetchedAt: new Date().toISOString() }, { merge: true });
            const report = await fetchFromFraudChecker(phone);
            await setDoc(docRef, report, { merge: true });
            output.fraudCheck = report;
        } catch (error: any) {
            console.error("Fraud check in flow failed:", error);
            await setDoc(docRef, { phone, status: 'failed', fetchedAt: new Date().toISOString(), error: error.message }, { merge: true });
            output.fraudCheck = { status: 'failed' };
        }
    }

    return output!;
  }
);
