
'use server'
import { db } from './firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const SETTINGS_DOC_ID = 'integrations';

type PathaoToken = {
    access_token: string;
    expires_in: number;
    token_type: string;
    refresh_token: string;
    expiry_time?: number; // Added to store calculated expiry timestamp
};

// Function to get a new access token from Pathao
async function getNewPathaoToken(clientId: string, clientSecret: string): Promise<PathaoToken> {
    const response = await fetch('https://api-hermes.pathao.com/aladdin/api/v1/issue-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
            client_id: clientId,
            client_secret: clientSecret,
            username: process.env.PATHAO_USERNAME, // You might need to add these to your .env or settings
            password: process.env.PATHAO_PASSWORD, // You might need to add these to your .env or settings
            grant_type: 'password',
        })
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || 'Failed to fetch Pathao access token');
    }

    // Calculate expiry time (current time + expires_in seconds - 60s buffer)
    data.expiry_time = Date.now() + (data.expires_in - 60) * 1000;
    return data;
}


// Main function to get access token, handling caching and refreshing
export async function getPathaoAccessToken(clientId: string, clientSecret: string, forceNew: boolean = false): Promise<string> {
    const docRef = doc(db, 'app-settings', SETTINGS_DOC_ID);
    
    if (!forceNew) {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            const settings = docSnap.data();
            const pathaoData = settings.pathao;
            // Check if token exists and is not expired
            if (pathaoData?.token && pathaoData.token.expiry_time && pathaoData.token.expiry_time > Date.now()) {
                return pathaoData.token.access_token;
            }
        }
    }

    // If no valid token, get a new one
    const newToken = await getNewPathaoToken(clientId, clientSecret);
    
    // Save the new token to Firestore
    await setDoc(docRef, { 
        pathao: { 
            clientId, 
            clientSecret,
            token: newToken 
        } 
    }, { merge: true });

    return newToken.access_token;
}
