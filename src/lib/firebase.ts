import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const googleAuthProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => {
  googleAuthProvider.addScope(scope);
});
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token (never written to localStorage/sessionStorage)
let cachedWorkspaceToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function setWorkspaceTokenInternal(token: string | null) {
  cachedWorkspaceToken = token;
  tokenListeners.forEach((cb) => cb(token));
}

// Clear cached access token automatically whenever Firebase auth signs out
onAuthStateChanged(auth, (user) => {
  if (!user) {
    setWorkspaceTokenInternal(null);
  }
});

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearWorkspaceAccessToken(): void {
  setWorkspaceTokenInternal(null);
}

export function subscribeWorkspaceToken(listener: (token: string | null) => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

export async function signInWithGoogle(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const result = await signInWithPopup(auth, googleAuthProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  if (accessToken) {
    setWorkspaceTokenInternal(accessToken);
  }
  return { user: result.user, accessToken };
}

export async function logOut(): Promise<void> {
  setWorkspaceTokenInternal(null);
  await signOut(auth);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user: User | null = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to sync with your account.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
