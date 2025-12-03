
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBr8w23zYkamQrc_7EX1UnaqvpjgnKJaoY",
    authDomain: "artronyx-vision.firebaseapp.com",
    projectId: "artronyx-vision",
    storageBucket: "artronyx-vision.appspot.com",
    messagingSenderId: "317244014855",
    appId: "1:317244014855:web:3f7f6f20492d66c42d85a2"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

export { app, auth, db, storage };
