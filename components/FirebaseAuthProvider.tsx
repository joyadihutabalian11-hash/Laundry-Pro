'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '@/lib/firebase';
import {
  BOOTSTRAP_OWNER_EMAIL,
  type StoreSettings,
  type UserProfile,
} from '@/lib/types';

export const DEFAULT_STORE_SETTINGS: Omit<StoreSettings, 'updatedAt'> = {
  name: 'LaundryPro Express',
  tagline: 'Layanan Cuci Premium & Higienis',
  address: 'Jl. Jend. Sudirman No. 88, Jakarta Pusat',
  phone: '0812-0000-0000',
  branchName: 'Cabang Utama',
  receiptFooter: 'Terima kasih telah mempercayakan pakaian Anda kepada kami. Simpan nota ini untuk pengambilan.',
  qrisImageBase64: '',
  logoBase64: '',
  ownerEmail: BOOTSTRAP_OWNER_EMAIL,
};

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  storeSettings: StoreSettings;
  authLoading: boolean;
  authError: string | null;
  hasPendingSync: boolean;
  reportPendingSync: (key: string, pending: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  storeSettings: { ...DEFAULT_STORE_SETTINGS, updatedAt: null },
  authLoading: true,
  authError: null,
  hasPendingSync: false,
  reportPendingSync: () => {},
  signInWithGoogle: async () => {},
  signOutUser: async () => {},
});

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    ...DEFAULT_STORE_SETTINGS,
    updatedAt: null,
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});

  const reportPendingSync = useCallback((key: string, pending: boolean) => {
    setPendingMap((prev) => {
      if (prev[key] === pending) return prev;
      return { ...prev, [key]: pending };
    });
  }, []);

  useEffect(() => {
    testConnection();
    let unsubProfile: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubSettings) {
        unsubSettings();
        unsubSettings = null;
      }

      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setAuthLoading(false);
        return;
      }

      const userRef = doc(db, 'users', user.uid);
      const isBootstrap = (user.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const newProfile = {
            uid: user.uid,
            email: user.email || '',
            displayName: (user.displayName || user.email?.split('@')[0] || 'Pengguna').slice(0, 120),
            photoURL: (user.photoURL || '').slice(0, 500),
            role: isBootstrap ? 'owner' : 'pending',
            status: isBootstrap ? 'approved' : 'pending',
            branchName: 'Cabang Utama',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
        }
      } catch (err) {
        // Offline or initial read error — listener below handles local cache
        console.warn('Inisialisasi profil pengguna:', err);
      }

      unsubProfile = onSnapshot(
        userRef,
        { includeMetadataChanges: true },
        (docSnap) => {
          reportPendingSync('user_profile', docSnap.metadata.hasPendingWrites);
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            setProfile(data);

            if (data.status === 'approved' && !unsubSettings) {
              const settingsRef = doc(db, 'settings', 'store_default');
              unsubSettings = onSnapshot(
                settingsRef,
                { includeMetadataChanges: true },
                async (settingsSnap) => {
                  reportPendingSync('store_settings', settingsSnap.metadata.hasPendingWrites);
                  if (settingsSnap.exists()) {
                    setStoreSettings(settingsSnap.data() as StoreSettings);
                  } else if (data.role === 'owner' || data.role === 'admin') {
                    try {
                      await setDoc(settingsRef, {
                        ...DEFAULT_STORE_SETTINGS,
                        updatedAt: serverTimestamp(),
                      });
                    } catch {
                      // ignore if offline
                    }
                  }
                },
                (err) => handleFirestoreError(err, OperationType.GET, 'settings/store_default')
              );
            }
          }
          setAuthLoading(false);
        },
        (err) => {
          setAuthLoading(false);
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubSettings) unsubSettings();
    };
  }, [reportPendingSync]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Jendela login Google ditutup sebelum selesai.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up login diblokir browser. Izinkan pop-up lalu coba lagi.');
      } else {
        setAuthError('Gagal masuk dengan Google. Periksa koneksi internet Anda.');
      }
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const hasPendingSync = Object.values(pendingMap).some(Boolean);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        storeSettings,
        authLoading,
        authError,
        hasPendingSync,
        reportPendingSync,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
