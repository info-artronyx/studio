'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/marketing-insights-generator.ts';
import '@/ai/flows/address-parser-flow.ts';
