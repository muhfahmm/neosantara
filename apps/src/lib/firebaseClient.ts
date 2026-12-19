'use client';

import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
    browserLocalPersistence,
    getAuth,
    GoogleAuthProvider,
    onAuthStateChanged,
    setPersistence,
    signInWithCredential,
    signInWithPopup,
    signOut,
    type Auth,
    type Unsubscribe,
    type User,
} from 'firebase/auth';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { setGameStateActiveUser } from '@/app/logic/gameStateStorage';
import type { TranslationKey } from '@/app/page/paused_menu/terjemahan_paused_menu/types';
import { isDesktopOrAppEnvironment } from './clientEnv';

declare global {
    interface Window {
        neosantaraDesktopAuth?: {
            signInWithGoogle: (clientId: string) => Promise<{ idToken: string; accessToken?: string }>;
        };
    }
}

const desktopGoogleClientId = process.env.NEXT_PUBLIC_GOOGLE_DESKTOP_CLIENT_ID?.trim() ||
    process.env.GOOGLE_DESKTOP_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PLAY_GAMES_WEB_CLIENT_ID?.trim() || '';

// PAY-502: client_secret tidak boleh di-inline via NEXT_PUBLIC_* ke bundle klien;
// Electron main process & Tauri Rust backend membaca GOOGLE_DESKTOP_CLIENT_SECRET secara native.
const desktopGoogleClientSecret = '';

export type FirebaseAuthErrorCode =
    | 'googleClientIdMissing'
    | 'googleTokenMissing'
    | 'googleLoginTimeout'
    | 'googleLoginCancelled'
    | 'desktopAuthUnavailable'
    | 'googleLoginFailed';

export class FirebaseAuthFlowError extends Error {
    constructor(readonly code: FirebaseAuthErrorCode) {
        super(code);
        this.name = 'FirebaseAuthFlowError';
    }
}

const firebaseConfig: FirebaseOptions = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

const androidFirebaseAppId = process.env.NEXT_PUBLIC_FIREBASE_ANDROID_APP_ID?.trim();
const androidFirebaseApiKey = process.env.NEXT_PUBLIC_FIREBASE_ANDROID_API_KEY?.trim();
const playGamesServerClientId = process.env.NEXT_PUBLIC_FIREBASE_PLAY_GAMES_WEB_CLIENT_ID?.trim();
const playGamesProjectId = process.env.NEXT_PUBLIC_PLAY_GAMES_PROJECT_ID?.trim();

export const isFirebaseConfigured = Boolean(
    firebaseConfig.apiKey?.trim() &&
    firebaseConfig.authDomain?.trim() &&
    firebaseConfig.projectId?.trim() &&
    firebaseConfig.appId?.trim()
);

export const isPlayGamesConfigured = Boolean(
    isFirebaseConfigured &&
    firebaseConfig.messagingSenderId?.trim() &&
    androidFirebaseAppId &&
    androidFirebaseApiKey &&
    playGamesServerClientId &&
    playGamesProjectId
);

export interface NativePlayGamesAuthConfig {
    firebaseApiKey: string;
    firebaseAndroidAppId: string;
    firebaseProjectId: string;
    firebaseMessagingSenderId: string;
    serverClientId: string;
    playGamesProjectId: string;
}

export function getNativePlayGamesAuthConfig(): NativePlayGamesAuthConfig {
    const { projectId, messagingSenderId } = firebaseConfig;
    const webAppId = androidFirebaseAppId;

    if (
        !projectId?.trim() ||
        !messagingSenderId?.trim() ||
        !webAppId ||
        !androidFirebaseApiKey ||
        !playGamesServerClientId ||
        !playGamesProjectId
    ) {
        throw new Error('Firebase Android and Play Games configuration is incomplete.');
    }

    return {
        firebaseApiKey: androidFirebaseApiKey,
        firebaseAndroidAppId: webAppId,
        firebaseProjectId: projectId,
        firebaseMessagingSenderId: messagingSenderId,
        serverClientId: playGamesServerClientId,
        playGamesProjectId,
    };
}

function getFirebaseAuth(): Auth {
    if (!isFirebaseConfigured) {
        throw new Error('Firebase client configuration is incomplete.');
    }

    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    return getAuth(app);
}

export function observeFirebaseAuth(
    onUserChanged: (user: User | null) => void,
    onError: (error: Error) => void,
): Unsubscribe {
    try {
        return onAuthStateChanged(getFirebaseAuth(), onUserChanged, onError);
    } catch (error) {
        const authError = error instanceof Error ? error : new Error(String(error));
        queueMicrotask(() => onError(authError));
        return () => {};
    }
}

export async function signInWithGoogle(): Promise<void> {
    if (!isFirebaseConfigured) {
        throw new AuthRequiredError();
    }

    const auth = getFirebaseAuth();
    await setPersistence(auth, browserLocalPersistence);

    // 1. Cabang Tauri Desktop (Windows .exe / macOS / Linux)
    if (isTauri() && typeof navigator !== 'undefined' && !/android/i.test(navigator.userAgent)) {
        if (!desktopGoogleClientId) {
            throw new FirebaseAuthFlowError('googleClientIdMissing');
        }

        try {
            const result = await invoke<{ idToken: string; accessToken?: string }>('google_oauth_login', {
                clientId: desktopGoogleClientId,
                clientSecret: desktopGoogleClientSecret || undefined,
            });

            if (!result || !result.idToken) {
                throw new FirebaseAuthFlowError('googleTokenMissing');
            }

            const credential = GoogleAuthProvider.credential(result.idToken, result.accessToken);
            await signInWithCredential(auth, credential);
            return;
        } catch (error) {
            console.error('Desktop Google Sign-In error:', error);
            if (error instanceof FirebaseAuthFlowError) throw error;
            const msg = error instanceof Error ? error.message : String(error || '');
            if (msg.toLowerCase().includes('timeout')) {
                throw new FirebaseAuthFlowError('googleLoginTimeout');
            }
            if (msg.toLowerCase().includes('cancel')) {
                throw new FirebaseAuthFlowError('googleLoginCancelled');
            }
            throw new FirebaseAuthFlowError('googleLoginFailed');
        }
    }

    if (isDesktopOrAppEnvironment()) {
        if (!desktopGoogleClientId) {
            throw new FirebaseAuthFlowError('googleClientIdMissing');
        }

        const desktopAuth = typeof window !== 'undefined' ? window.neosantaraDesktopAuth : undefined;
        if (!desktopAuth) {
            throw new FirebaseAuthFlowError('desktopAuthUnavailable');
        }

        try {
            const result = await desktopAuth.signInWithGoogle(desktopGoogleClientId);
            if (!result?.idToken) {
                throw new FirebaseAuthFlowError('googleTokenMissing');
            }

            const credential = GoogleAuthProvider.credential(result.idToken, result.accessToken);
            await signInWithCredential(auth, credential);
            return;
        } catch (error) {
            console.error('Electron Google Sign-In error:', error);
            if (error instanceof FirebaseAuthFlowError) throw error;
            const message = error instanceof Error ? error.message : String(error || '');
            if (message.toLowerCase().includes('timeout')) {
                throw new FirebaseAuthFlowError('googleLoginTimeout');
            }
            if (message.toLowerCase().includes('cancel')) {
                throw new FirebaseAuthFlowError('googleLoginCancelled');
            }
            throw new FirebaseAuthFlowError('googleLoginFailed');
        }
    }

    // 2. Cabang Web Browser biasa (signInWithPopup standar)
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
}

export async function signOutFromFirebase(): Promise<void> {
    if (isTauri() && typeof navigator !== 'undefined' && !/android/i.test(navigator.userAgent)) {
        try {
            await invoke('google_oauth_logout');
        } catch (e) {
            console.warn('Failed to clean stored desktop token:', e);
        }
    }
    await signOut(getFirebaseAuth());
    setGameStateActiveUser(null);
}

export class AuthRequiredError extends Error {
    constructor() {
        super('AUTH_REQUIRED');
        this.name = 'AuthRequiredError';
    }
}

const AUTH_ERROR_TRANSLATION_KEYS: Record<FirebaseAuthErrorCode, TranslationKey> = {
    googleClientIdMissing: 'common.authErrors.googleClientIdMissing',
    googleTokenMissing: 'common.authErrors.googleTokenMissing',
    googleLoginTimeout: 'common.authErrors.googleLoginTimeout',
    googleLoginCancelled: 'common.authErrors.googleLoginCancelled',
    desktopAuthUnavailable: 'common.authErrors.desktopAuthUnavailable',
    googleLoginFailed: 'common.authErrors.googleLoginFailed',
};

export function getFirebaseAuthErrorTranslationKey(error: unknown): TranslationKey | null {
    if (error instanceof AuthRequiredError) return 'common.authErrors.required';
    if (error instanceof FirebaseAuthFlowError) return AUTH_ERROR_TRANSLATION_KEYS[error.code];
    if (typeof error === 'object' && error !== null && 'name' in error) {
        const errorName = (error as { name?: unknown }).name;
        if (errorName === 'AuthRequiredError') return 'common.authErrors.required';
    }
    return null;
}

export function isAuthRequiredError(error: unknown): boolean {
    if (error instanceof AuthRequiredError) return true;
    if (typeof error === 'object' && error !== null && 'name' in error) {
        const errorName = (error as { name?: unknown }).name;
        if (errorName === 'AuthRequiredError') return true;
    }
    return error instanceof Error && error.message === 'AUTH_REQUIRED';
}

export async function checkIsUserAuthenticated(): Promise<boolean> {
    if (isTauri() && typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) {
        try {
            const state = await invoke<{ uid?: string; idToken?: string }>('play_games_id_token', {
                config: getNativePlayGamesAuthConfig(),
            });
            return Boolean(state.uid && state.idToken);
        } catch {
            return false;
        }
    }
    if (!isFirebaseConfigured) return false;
    try {
        if (!isFirebaseConfigured) {
        throw new AuthRequiredError();
    }

    const auth = getFirebaseAuth();
        if (auth.currentUser) return true;

        // Coba pulihkan sesi Desktop Tauri jika ada token di OS Keychain
        if (isTauri() && typeof navigator !== 'undefined' && !/android/i.test(navigator.userAgent) && desktopGoogleClientId) {
            try {
                const refreshed = await invoke<{ idToken: string; accessToken?: string }>('google_oauth_refresh', {
                    clientId: desktopGoogleClientId,
                    clientSecret: desktopGoogleClientSecret || undefined,
                });
                if (refreshed && refreshed.idToken) {
                    const credential = GoogleAuthProvider.credential(refreshed.idToken, refreshed.accessToken);
                    const userCredential = await signInWithCredential(auth, credential);
                    if (userCredential?.user) {
                        setGameStateActiveUser(userCredential.user.uid);
                        return true;
                    }
                }
            } catch (e) {
                // Refresh token tidak ada atau kadaluarsa, lanjutkan ke onAuthStateChanged biasa
            }
        }

        const user = await new Promise<User | null>((resolve) => {
            const timeout = setTimeout(() => resolve(null), 1500);
            const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
                clearTimeout(timeout);
                unsubscribe();
                resolve(currentUser);
            }, () => {
                clearTimeout(timeout);
                unsubscribe();
                resolve(null);
            });
        });
        return Boolean(user);
    } catch {
        return false;
    }
}

export async function getFirebaseAccessToken(): Promise<{ uid: string; token: string }> {
    if (isTauri() && typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) {
        const state = await invoke<{ uid?: string; idToken?: string }>('play_games_id_token', {
            config: getNativePlayGamesAuthConfig(),
        });
        if (!state.uid || !state.idToken) {
            throw new AuthRequiredError();
        }
        setGameStateActiveUser(state.uid);
        return { uid: state.uid, token: state.idToken };
    }

    if (!isFirebaseConfigured) {
        throw new AuthRequiredError();
    }

    const auth = getFirebaseAuth();
    const user = auth.currentUser ?? await new Promise<User | null>((resolve, reject) => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            unsubscribe();
            resolve(currentUser);
        }, (error) => {
            unsubscribe();
            reject(error);
        });
    });
    if (!user) {
        throw new AuthRequiredError();
    }
    setGameStateActiveUser(user.uid);
    return { uid: user.uid, token: await user.getIdToken() };
}

export function isGooglePopupCancellation(error: unknown): boolean {
    if (error instanceof FirebaseAuthFlowError && error.code === 'googleLoginCancelled') return true;
    if (typeof error !== 'object' || error === null || !('code' in error)) return false;
    return (error as { code: string }).code === 'auth/popup-closed-by-user' ||
        (error as { code: string }).code === 'auth/cancelled-popup-request';
}

export async function fetchWithFirebaseAuth(
    input: RequestInfo | URL,
    init: RequestInit = {},
): Promise<Response> {
    const { token } = await getFirebaseAccessToken();
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
}
