'use server';

/**
 * @fileOverview Generates marketing insights based on sales, CRM, and WooCommerce data.
 *
 * - generateMarketingInsights - A function that generates marketing insights.
 * - MarketingInsightsInput - The input type for the generateMarketingInsights function.
 * - MarketingInsightsOutput - The return type for the generateMarketingInsights function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const MarketingInsightsInputSchema = z.object({
  salesData: z.string().describe('Sales data from POS activities.'),
  crmData: z.string().describe('CRM interaction data.'),
  wooCommerceData: z.string().describe('WooCommerce order data.'),
});
export type MarketingInsightsInput = z.infer<typeof MarketingInsightsInputSchema>;

const MarketingInsightsOutputSchema = z.object({
  insights: z.string().describe('Practical marketing insights and suggestions.'),
});
export type MarketingInsightsOutput = z.infer<typeof MarketingInsightsOutputSchema>;

export async function generateMarketingInsights(input: MarketingInsightsInput): Promise<MarketingInsightsOutput> {
  return marketingInsightsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'marketingInsightsPrompt',
  input: {schema: MarketingInsightsInputSchema},
  output: {schema: MarketingInsightsOutputSchema},
  prompt: `You are an expert marketing consultant. Analyze the provided sales, CRM, and WooCommerce data to provide practical marketing insights.

Sales Data: {{{salesData}}}
CRM Data: {{{crmData}}}
WooCommerce Data: {{{wooCommerceData}}}

Based on this data, provide actionable suggestions for improving marketing ROI, such as optimizing ad spend for underperforming products.
Focus only on information provided in the data.`,
});

const marketingInsightsFlow = ai.defineFlow(
  {
    name: 'marketingInsightsFlow',
    inputSchema: MarketingInsightsInputSchema,
    outputSchema: MarketingInsightsOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
