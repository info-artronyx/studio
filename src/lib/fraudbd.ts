
'use server';
// This is a placeholder for your actual FraudBD credentials
// It's recommended to store these in environment variables
const FRAUDBD_CONFIG = {
    apiKey: process.env.FRAUDBD_API_KEY || 'YOUR_API_KEY',
    username: process.env.FRAUDBD_USERNAME || 'YOUR_USERNAME',
    password: process.env.FRAUDBD_PASSWORD || 'YOUR_PASSWORD',
    baseUrl: 'https://fraudbd.com/api'
};

export async function checkSingleNumber(phone: string) {
    const { apiKey, username, password, baseUrl } = FRAUDBD_CONFIG;

    if (apiKey === 'YOUR_API_KEY') {
        console.warn("FraudBD API Key is not configured.");
        throw new Error("FraudBD API is not configured.");
    }
    
    const response = await fetch(`${baseUrl}/checknumber`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'api_key': apiKey,
            'user_name': username,
            'password': password,
        },
        body: JSON.stringify({ number: phone })
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown API error' }));
        throw new Error(errorData.message || `FraudBD API request failed with status ${response.status}`);
    }

    return await response.json();
}

// You can add more functions here to interact with other FraudBD endpoints as needed.
// For example, for bulk checks:
/*
export async function startBulkCheck(numbers: string[]) {
    // ... implementation for /api/bulk/check
}

export async function getBulkCheckStatus(processId: string) {
    // ... implementation for /api/bulk/check-process-status
}
*/
