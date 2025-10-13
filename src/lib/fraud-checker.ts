
'use server';
import { getIntegration } from './integrations';


async function getFraudCheckerConfig() {
    const config = await getIntegration('fraudchecker');
    return {
        apiKey: config?.apiKey || process.env.FRAUD_CHECKER_API_KEY || 'YOUR_API_KEY',
        baseUrl: 'https://fraudchecker.link/api/v1/qc/'
    };
}


export async function checkSingleNumber(phone: string) {
    const { apiKey, baseUrl } = await getFraudCheckerConfig();

    if (apiKey === 'YOUR_API_KEY') {
        console.warn("Fraud Checker API Key is not configured.");
        throw new Error("Fraud Checker API is not configured.");
    }
    
    const formData = new FormData();
    formData.append('phone', phone);

    const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
        },
        body: formData
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown API error' }));
        throw new Error(errorData.message || `Fraud Checker API request failed with status ${response.status}`);
    }

    return await response.json();
}
