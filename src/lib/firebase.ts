/// <reference types="vite/client" />
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const env: Record<string, any> = import.meta.env ?? {};
export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || 'unconfigured',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'unconfigured.invalid',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'unconfigured',
  appId: env.VITE_FIREBASE_APP_ID,
});
export const auth = getAuth(app);
export const db = env.VITE_FIRESTORE_DATABASE_ID ? getFirestore(app, env.VITE_FIRESTORE_DATABASE_ID) : getFirestore(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
export const configuredAdminEmail = env.VITE_ADMIN_EMAIL?.trim().toLowerCase() ?? '';
export default app;

