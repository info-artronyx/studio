
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: "artronyx-vision.firebaseapp.com",
  projectId: "artronyx-vision",
  storageBucket: "artronyx-vision.firebasestorage.app",
  messagingSenderId: "317244014855",
  appId: "1:317244014855:web:dd554ef22f34a88a2d85a2",
  measurementId: ""
};


const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);


let analytics;
if (typeof window !== 'undefined') {
  analytics = getAnalytics(app);
}

export { app, auth, db, analytics };
