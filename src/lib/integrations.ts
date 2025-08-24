
import { db } from './firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getPathaoAccessToken } from './pathao';

const SETTINGS_DOC_ID = 'integrations';

export async function getIntegration(service: string) {
    try {
        const docRef = doc(db, 'app-settings', SETTINGS_DOC_ID);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            return data[service] || null;
        }
        return null;
    } catch (error) {
        console.error(`Error getting ${service} integration: `, error);
        throw error;
    }
}

export async function saveIntegration(service: string, settings: any) {
    try {
        const docRef = doc(db, 'app-settings', SETTINGS_DOC_ID);
        await setDoc(docRef, { [service]: settings }, { merge: true });
    } catch (error) {
        console.error(`Error saving ${service} integration: `, error);
        throw error;
    }
}

export async function testPathaoConnection(settings: { clientId: string; clientSecret: string }) {
    if (!settings.clientId || !settings.clientSecret) {
        return { connected: false, message: 'Client ID and Client Secret are required.' };
    }
    try {
        const tokenData = await getPathaoAccessToken(settings.clientId, settings.clientSecret, true);
        if (tokenData.access_token) {
            return { connected: true, message: 'Connection successful!' };
        }
        return { connected: false, message: 'Failed to retrieve access token. Check credentials.' };
    } catch (error: any) {
        console.error("Pathao connection test failed:", error);
        return { connected: false, message: error.message || "An unknown error occurred." };
    }
}
