import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'

export const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string) || 'AIzaSyCyP0_nG0oiU75yzX7pkY1F6siBe8K6UrE',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string) || 'guesthouse-5a1ff.firebaseapp.com',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string) || 'guesthouse-5a1ff',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string) || 'guesthouse-5a1ff.firebasestorage.app',
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string) || '647984315754',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string) || '1:647984315754:web:5fe9f77f817c7a022b3913',
  measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string) || 'G-M0D9ZKQT2F',
}

export const app: FirebaseApp = initializeApp(firebaseConfig)
export const auth: Auth = getAuth(app)
export const db: Firestore = getFirestore(app)

if (typeof window !== 'undefined' && import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined
if (typeof window !== 'undefined' && recaptchaSiteKey) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  })
}

let analyticsInstance: Analytics | null = null

export async function initAnalytics(): Promise<Analytics | null> {
  if (analyticsInstance) return analyticsInstance
  if (typeof window === 'undefined') return null

  const supported = await isSupported()
  if (!supported) return null

  analyticsInstance = getAnalytics(app)
  return analyticsInstance
}

export function trackEvent(name: string, params?: Record<string, string | number | boolean>) {
  initAnalytics()
    .then((instance) => {
      if (instance) {
        logEvent(instance, name, params)
      }
    })
    .catch(() => {})
}
