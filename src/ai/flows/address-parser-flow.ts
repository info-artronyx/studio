
'use server';
/**
 * @fileOverview An AI flow to parse customer address information from a single string.
 *
 * - parseAddress - A function that handles the address parsing process.
 * - AddressInput - The input type for the parseAddress function.
 * - AddressOutput - The return type for the parseAddress function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { CITIES, ZONES, AREAS } from '@/lib/pathao-locations';

const AddressInputSchema = z.object({
  text: z.string().describe('The unstructured text containing customer and address information. This could include name, phone, and full address.'),
});
export type AddressInput = z.infer<typeof AddressInputSchema>;


const AddressOutputSchema = z.object({
  customerName: z.string().optional().describe('The extracted full name of the customer.'),
  customerContact: z.string().optional().describe('The extracted phone number of the customer.'),
  address: z.string().optional().describe('The extracted full street address.'),
  recipientCityId: z.number().optional().describe('The ID of the city from the provided list.'),
  recipientCityName: z.string().optional().describe('The name of the city from the provided list.'),
  recipientZoneId: z.number().optional().describe('The ID of the zone/thana from the provided list.'),
  recipientZoneName: z.string().optional().describe('The name of the zone/thana from the provided list.'),
  recipientAreaId: z.number().optional().describe('The ID of the area from the provided list.'),
  recipientAreaName: z.string().optional().describe('The name of the area from the provided list.'),
});
export type AddressOutput = z.infer<typeof AddressOutputSchema>;

export async function parseAddress(input: AddressInput): Promise<AddressOutput> {
  return addressParserFlow(input);
}

const cityList = CITIES.map(c => `${c.city_id}: ${c.city_name}`).join('\n');
const zoneList = ZONES.map(z => `${z.zone_id}: ${z.zone_name} (under city ${z.city_id})`).join('\n');
const areaList = AREAS.map(a => `${a.area_id}: ${a.area_name} (under zone ${a.zone_id})`).join('\n');

const prompt = ai.definePrompt({
  name: 'addressParserPrompt',
  input: {schema: AddressInputSchema},
  output: {schema: AddressOutputSchema},
  prompt: `You are an expert at parsing unstructured text to extract customer and address information for deliveries in Bangladesh.

From the following text, extract the customer's name, phone number, and address details. Then, identify the correct City, Zone (Thana), and Area from the lists provided below. Your primary goal is to find the most accurate City, Zone, and Area IDs.

The phone number should be a standard Bangladeshi mobile number.
The customer name is usually at the beginning.
The address may contain landmarks, but focus on the core address components for matching.

If a zone/thana is mentioned, use its corresponding city ID from the zone list to determine the correct city. For example, if the address says "Badda", the zone list shows "Badda (under city 1)", so you must select City ID 1 (Dhaka).

If you are highly confident about a match, provide its corresponding ID. If you cannot find a confident match for a city, zone, or area, leave its ID and name fields empty.

**Input Text:**
\`\`\`
{{{text}}}
\`\`\`

---
**Available Cities (city_id: city_name):**
${cityList}
---
**Available Zones (zone_id: zone_name):**
${zoneList}
---
**Available Areas (area_id: area_name):**
${areaList}
---
`,
});

const addressParserFlow = ai.defineFlow(
  {
    name: 'addressParserFlow',
    inputSchema: AddressInputSchema,
    outputSchema: AddressOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
