'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '@/lib/firebase';
import type {
  StaffInvite,
  StoreSettings,
  TenantMember,
  UserProfile,
} from '@/lib/types';

export const DEFAULT_STORE_SETTINGS: Omit<StoreSettings, 'updatedAt'> = {
  name: 'LaundryPro Express',
  tagline: 'Layanan Cuci Premium & Higienis',
  address: 'Jl. Jend. Sudirman No. 88, Jakarta Pusat',
  phone: '0812-0000-0000',
  branchName: 'Cabang Utama',
  receiptFooter:
    'Terima kasih telah mempercayakan pakaian Anda kepada kami. Simpan nota ini untuk pengambilan.',
  qrisImageBase64: '',
  logoBase64: '',
  ownerEmail: '',
};

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  tenantId: string | null;
  storeSettings: StoreSettings;
  pendingInvite: StaffInvite | null;
  authLoading: boolean;
  authError: string | null;
  hasPendingSync: boolean;
  reportPendingSync: (key: string, pending: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  acceptPendingInvite: () => Promise<void>;
  dismissPendingInvite: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  tenantId: null,
  storeSettings: { ...DEFAULT_STORE_SETTINGS, updatedAt: null },
  pendingInvite: null,
  authLoading: true,
  authError: null,
  hasPendingSync: false,
  reportPendingSync: () => {},
  signInWithGoogle: async () => {},
  signOutUser: async () => {},
  acceptPendingInvite: async () => {},
  dismissPendingInvite: async () => {},
});

function buildSafeDisplayName(user: User): string {
  const raw = user.displayName || user.email?.split('@')[0] || 'Pemilik Toko';
  return raw.trim().slice(0, 120) || 'Pemilik Toko';
}

function buildPersonalStoreName(user: User): string {
  const base = user.displayName?.trim() || user.email?.split('@')[0] || 'LaundryPro';
  return `Laundry ${base}`.slice(0, 120);
}

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userDocProfile, setUserDocProfile] = useState<UserProfile | null>(null);
  const [memberDocProfile, setMemberDocProfile] = useState<TenantMember | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    ...DEFAULT_STORE_SETTINGS,
    updatedAt: null,
  });
  const [pendingInvite, setPendingInvite] = useState<StaffInvite | null>(null);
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
    let unsubMember: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;
    let unsubInvite: (() => void) | null = null;
    let activeTenantWatched: string | null = null;

    const cleanupTenantListeners = () => {
      if (unsubMember) {
        unsubMember();
        unsubMember = null;
      }
      if (unsubSettings) {
        unsubSettings();
        unsubSettings = null;
      }
      activeTenantWatched = null;
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubInvite) {
        unsubInvite();
        unsubInvite = null;
      }
      cleanupTenantListeners();

      setFirebaseUser(user);
      setAuthError(null);
      setPendingInvite(null);
      setMemberDocProfile(null);

      if (!user) {
        setUserDocProfile(null);
        setStoreSettings({ ...DEFAULT_STORE_SETTINGS, updatedAt: null });
        setAuthLoading(false);
        return;
      }

      const email = (user.email || '').trim();
      const emailLower = email.toLowerCase();
      const displayName = buildSafeDisplayName(user);
      const photoURL = (user.photoURL || '').slice(0, 500);
      const userRef = doc(db, 'users', user.uid);

      try {
        const snap = await getDoc(userRef);

        if (!snap.exists()) {
          // Check if this Gmail already has a staff invite from a store owner
          let inviteData: StaffInvite | null = null;
          if (emailLower) {
            try {
              const inviteSnap = await getDoc(doc(db, 'invites', emailLower));
              if (inviteSnap.exists()) {
                inviteData = inviteSnap.data() as StaffInvite;
              }
            } catch {
              inviteData = null;
            }
          }

          if (inviteData) {
            const batch = writeBatch(db);
            batch.set(doc(db, 'tenants', inviteData.tenantId, 'members', user.uid), {
              uid: user.uid,
              email,
              displayName,
              photoURL,
              role: inviteData.role,
              status: 'approved',
              branchName: (inviteData.branchName || 'Cabang Utama').slice(0, 100),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(userRef, {
              uid: user.uid,
              email,
              displayName,
              photoURL,
              tenantId: inviteData.tenantId,
              role: inviteData.role,
              status: 'approved',
              branchName: (inviteData.branchName || 'Cabang Utama').slice(0, 100),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            await deleteDoc(doc(db, 'invites', emailLower)).catch(() => {});
          } else {
            // Auto-provision an isolated tenant workspace for every new Gmail user
            const personalTenantId = user.uid;
            const storeName = buildPersonalStoreName(user);
            const batch = writeBatch(db);
            batch.set(doc(db, 'tenants', personalTenantId), {
              id: personalTenantId,
              ownerUid: user.uid,
              ownerEmail: email,
              name: storeName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'tenants', personalTenantId, 'members', user.uid), {
              uid: user.uid,
              email,
              displayName,
              photoURL,
              role: 'owner',
              status: 'approved',
              branchName: 'Cabang Utama',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'tenants', personalTenantId, 'settings', 'store_default'), {
              ...DEFAULT_STORE_SETTINGS,
              name: storeName,
              ownerEmail: email,
              updatedAt: serverTimestamp(),
            });
            batch.set(userRef, {
              uid: user.uid,
              email,
              displayName,
              photoURL,
              tenantId: personalTenantId,
              role: 'owner',
              status: 'approved',
              branchName: 'Cabang Utama',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
          }
        } else {
          const existing = snap.data() as Partial<UserProfile>;
          // Migrate legacy Stage 1 users (who lack tenantId) into their own isolated tenant
          if (!existing.tenantId) {
            const personalTenantId = user.uid;
            const storeName = buildPersonalStoreName(user);
            const batch = writeBatch(db);
            const tenantSnap = await getDoc(doc(db, 'tenants', personalTenantId)).catch(() => null);
            if (!tenantSnap || !tenantSnap.exists()) {
              batch.set(doc(db, 'tenants', personalTenantId), {
                id: personalTenantId,
                ownerUid: user.uid,
                ownerEmail: email,
                name: storeName,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'tenants', personalTenantId, 'members', user.uid), {
                uid: user.uid,
                email,
                displayName,
                photoURL,
                role: 'owner',
                status: 'approved',
                branchName: existing.branchName || 'Cabang Utama',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'tenants', personalTenantId, 'settings', 'store_default'), {
                ...DEFAULT_STORE_SETTINGS,
                name: storeName,
                ownerEmail: email,
                updatedAt: serverTimestamp(),
              });
            }
            batch.update(userRef, {
              tenantId: personalTenantId,
              role: 'owner',
              status: 'approved',
              displayName,
              photoURL,
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
          } else if (existing.tenantId === user.uid) {
            // Ensure personal tenant doc exists even if interrupted previously
            const memberSnap = await getDoc(
              doc(db, 'tenants', user.uid, 'members', user.uid)
            ).catch(() => null);
            if (!memberSnap || !memberSnap.exists()) {
              const storeName = buildPersonalStoreName(user);
              const batch = writeBatch(db);
              batch.set(doc(db, 'tenants', user.uid), {
                id: user.uid,
                ownerUid: user.uid,
                ownerEmail: email,
                name: storeName,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'tenants', user.uid, 'members', user.uid), {
                uid: user.uid,
                email,
                displayName,
                photoURL,
                role: 'owner',
                status: 'approved',
                branchName: existing.branchName || 'Cabang Utama',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'tenants', user.uid, 'settings', 'store_default'), {
                ...DEFAULT_STORE_SETTINGS,
                name: storeName,
                ownerEmail: email,
                updatedAt: serverTimestamp(),
              });
              await batch.commit();
            }
          } else {
            // If user belonged to another tenant but was removed from its members list, restore their own personal workspace
            const teamMemberSnap = await getDoc(
              doc(db, 'tenants', existing.tenantId, 'members', user.uid)
            ).catch(() => null);
            if (teamMemberSnap && !teamMemberSnap.exists() && !teamMemberSnap.metadata.fromCache) {
              const personalTenantId = user.uid;
              const storeName = buildPersonalStoreName(user);
              const batch = writeBatch(db);
              const personalTenantSnap = await getDoc(
                doc(db, 'tenants', personalTenantId)
              ).catch(() => null);
              if (!personalTenantSnap || !personalTenantSnap.exists()) {
                batch.set(doc(db, 'tenants', personalTenantId), {
                  id: personalTenantId,
                  ownerUid: user.uid,
                  ownerEmail: email,
                  name: storeName,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                batch.set(doc(db, 'tenants', personalTenantId, 'members', user.uid), {
                  uid: user.uid,
                  email,
                  displayName,
                  photoURL,
                  role: 'owner',
                  status: 'approved',
                  branchName: 'Cabang Utama',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                batch.set(doc(db, 'tenants', personalTenantId, 'settings', 'store_default'), {
                  ...DEFAULT_STORE_SETTINGS,
                  name: storeName,
                  ownerEmail: email,
                  updatedAt: serverTimestamp(),
                });
              }
              batch.update(userRef, {
                tenantId: personalTenantId,
                role: 'owner',
                status: 'approved',
                displayName,
                photoURL,
                updatedAt: serverTimestamp(),
              });
              await batch.commit();
            }
          }
        }
      } catch (err) {
        console.warn('Inisialisasi workspace Gmail:', err);
      }

      if (emailLower) {
        unsubInvite = onSnapshot(
          doc(db, 'invites', emailLower),
          (invSnap) => {
            if (invSnap.exists()) {
              setPendingInvite(invSnap.data() as StaffInvite);
            } else {
              setPendingInvite(null);
            }
          },
          () => setPendingInvite(null)
        );
      }

      unsubProfile = onSnapshot(
        userRef,
        { includeMetadataChanges: true },
        (docSnap) => {
          reportPendingSync('user_profile', docSnap.metadata.hasPendingWrites);
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            setUserDocProfile(data);

            const targetTenantId = data.tenantId;
            if (targetTenantId && activeTenantWatched !== targetTenantId) {
              cleanupTenantListeners();
              activeTenantWatched = targetTenantId;

              const memberRef = doc(db, 'tenants', targetTenantId, 'members', user.uid);
              unsubMember = onSnapshot(
                memberRef,
                { includeMetadataChanges: true },
                (mSnap) => {
                  reportPendingSync('tenant_member', mSnap.metadata.hasPendingWrites);
                  if (mSnap.exists()) {
                    setMemberDocProfile(mSnap.data() as TenantMember);
                  } else {
                    setMemberDocProfile(null);
                  }
                },
                () => setMemberDocProfile(null)
              );

              const settingsRef = doc(db, 'tenants', targetTenantId, 'settings', 'store_default');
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
                        name: buildPersonalStoreName(user),
                        ownerEmail: email,
                        updatedAt: serverTimestamp(),
                      });
                    } catch {
                      // ignore if offline
                    }
                  }
                },
                (err) =>
                  handleFirestoreError(
                    err,
                    OperationType.GET,
                    `tenants/${targetTenantId}/settings/store_default`
                  )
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
      if (unsubInvite) unsubInvite();
      cleanupTenantListeners();
    };
  }, [reportPendingSync]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Jendela login Google ditutup sebelum selesai.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up login diblokir browser. Izinkan pop-up lalu coba lagi.');
      } else {
        setAuthError('Gagal masuk dengan Gmail. Periksa koneksi internet Anda.');
      }
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const acceptPendingInvite = async () => {
    if (!firebaseUser || !pendingInvite) return;
    const email = (firebaseUser.email || '').trim();
    const emailLower = email.toLowerCase();
    const displayName = buildSafeDisplayName(firebaseUser);
    const photoURL = (firebaseUser.photoURL || '').slice(0, 500);

    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', pendingInvite.tenantId, 'members', firebaseUser.uid), {
      uid: firebaseUser.uid,
      email,
      displayName,
      photoURL,
      role: pendingInvite.role,
      status: 'approved',
      branchName: (pendingInvite.branchName || 'Cabang Utama').slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', firebaseUser.uid), {
      tenantId: pendingInvite.tenantId,
      role: pendingInvite.role,
      status: 'approved',
      branchName: (pendingInvite.branchName || 'Cabang Utama').slice(0, 100),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await deleteDoc(doc(db, 'invites', emailLower)).catch(() => {});
    setPendingInvite(null);
  };

  const dismissPendingInvite = async () => {
    if (!firebaseUser) return;
    const emailLower = (firebaseUser.email || '').trim().toLowerCase();
    if (!emailLower) return;
    await deleteDoc(doc(db, 'invites', emailLower));
    setPendingInvite(null);
  };

  const profile: UserProfile | null = useMemo(() => {
    if (!userDocProfile) return null;
    if (!memberDocProfile) return userDocProfile;
    return {
      ...userDocProfile,
      role: memberDocProfile.role,
      status: memberDocProfile.status,
      branchName: memberDocProfile.branchName,
    };
  }, [userDocProfile, memberDocProfile]);

  const tenantId = profile?.tenantId || null;
  const hasPendingSync = Object.values(pendingMap).some(Boolean);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        tenantId,
        storeSettings,
        pendingInvite,
        authLoading,
        authError,
        hasPendingSync,
        reportPendingSync,
        signInWithGoogle,
        signOutUser,
        acceptPendingInvite,
        dismissPendingInvite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
