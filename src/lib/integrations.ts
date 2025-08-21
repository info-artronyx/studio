
import { db } from './firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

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
