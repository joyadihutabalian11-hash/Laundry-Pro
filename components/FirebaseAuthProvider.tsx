'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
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
  signingIn: boolean;
  workspaceLoading: boolean;
  authError: string | null;
  authErrorCode: string | null;
  hasPendingSync: boolean;
  reportPendingSync: (key: string, pending: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  retryWorkspaceSetup: () => Promise<void>;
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
  signingIn: false,
  workspaceLoading: false,
  authError: null,
  authErrorCode: null,
  hasPendingSync: false,
  reportPendingSync: () => {},
  signInWithGoogle: async () => {},
  signInWithGoogleRedirect: async () => {},
  retryWorkspaceSetup: async () => {},
  signOutUser: async () => {},
  acceptPendingInvite: async () => {},
  dismissPendingInvite: async () => {},
});

function resolveUserEmail(user: User): string {
  const direct = (user.email || '').trim();
  if (direct) return direct;
  const fromProvider = user.providerData?.find((p) => p.email)?.email || '';
  return fromProvider.trim();
}

function buildSafeDisplayName(user: User): string {
  const email = resolveUserEmail(user);
  const raw = user.displayName || email.split('@')[0] || 'Pemilik Toko';
  return raw.trim().slice(0, 120) || 'Pemilik Toko';
}

function buildPersonalStoreName(user: User): string {
  const email = resolveUserEmail(user);
  const base = user.displayName?.trim() || email.split('@')[0] || 'LaundryPro';
  return `Laundry ${base}`.slice(0, 120);
}

function isFirestoreTimestamp(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  );
}

async function getDocFresh(ref: DocumentReference): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (
      code === 'unavailable' ||
      code === 'failed-precondition' ||
      msg.includes('offline') ||
      msg.includes('unavailable')
    ) {
      return await getDoc(ref);
    }
    throw err;
  }
}

function formatFirebaseAuthError(err: unknown): { code: string; message: string } {
  const code = (err as { code?: string })?.code || 'auth/unknown';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : 'domain-aplikasi';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          'Jendela login Google ditutup sebelum proses masuk selesai. Klik tombol masuk lagi untuk melanjutkan.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'Permintaan pop-up login sebelumnya dibatalkan. Silakan klik tombol masuk sekali lagi.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Pop-up login Google diblokir oleh browser. Izinkan pop-up untuk situs ini atau gunakan tombol alternatif di bawah.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Domain "${hostname}" belum terdaftar di Authorized Domains Firebase Console (Authentication → Settings → Authorized domains). Tambahkan "${hostname}" lalu coba lagi.`,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Provider Login Google belum diaktifkan di Firebase Console (Authentication → Sign-in method → Google). Aktifkan terlebih dahulu lalu coba lagi.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Gagal terhubung ke server autentikasi Google/Firebase. Periksa koneksi internet Anda lalu coba lagi.',
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message:
          'Browser memblokir cookie atau penyimpanan lokal untuk login Google. Aktifkan cookie atau buka di tab browser biasa.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'Alamat Gmail ini sudah terdaftar dengan metode masuk yang berbeda di Firebase Auth.',
      };
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
    case 'auth/configuration-not-found':
      return {
        code,
        message: `Konfigurasi Firebase Auth tidak valid atau belum lengkap (${code}). Periksa konfigurasi project Firebase Anda.`,
      };
    case 'auth/internal-error':
      return {
        code,
        message: `Terjadi kendala internal Google Sign-In (${code}). Jika membuka lewat iframe pratinjau atau cookie pihak ketiga diblokir, buka di tab baru dan pastikan domain "${hostname}" ada di Authorized Domains Firebase.`,
      };
    default:
      return {
        code,
        message: `Gagal masuk dengan Gmail (${code}): ${rawMessage || 'Silakan coba lagi.'}`,
      };
  }
}

function formatWorkspaceError(err: unknown): { code: string; message: string } {
  const code = (err as { code?: string })?.code || 'firestore/error';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const lower = rawMessage.toLowerCase();

  if (code === 'permission-denied' || lower.includes('permission')) {
    return {
      code,
      message:
        'Izin Firestore ditolak saat menyiapkan workspace toko Gmail Anda. Pastikan aturan keamanan Firestore terbaru sudah terpasang dan akun Gmail memiliki email terverifikasi.',
    };
  }
  if (lower.includes('quota exceeded')) {
    return {
      code,
      message:
        'Kuota baca/tulis harian database Firestore telah tercapai (Quota exceeded). Coba lagi besok atau tingkatkan paket Firebase.',
    };
  }
  if (code === 'unavailable' || lower.includes('offline')) {
    return {
      code,
      message:
        'Database Firestore sedang tidak terjangkau (offline). Periksa koneksi internet Anda lalu klik Coba Sambungkan Ulang.',
    };
  }
  return {
    code,
    message: `Gagal menyiapkan workspace akun di Firestore (${code}): ${rawMessage || 'Silakan coba lagi.'}`,
  };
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
  const [signingIn, setSigningIn] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});

  const inFlightSetupRef = useRef<{ uid: string; promise: Promise<boolean> } | null>(null);

  const reportPendingSync = useCallback((key: string, pending: boolean) => {
    setPendingMap((prev) => {
      if (prev[key] === pending) return prev;
      return { ...prev, [key]: pending };
    });
  }, []);

  const ensureUserWorkspace = useCallback(async (user: User): Promise<boolean> => {
    if (inFlightSetupRef.current && inFlightSetupRef.current.uid === user.uid) {
      return inFlightSetupRef.current.promise;
    }

    const setupPromise = (async (): Promise<boolean> => {
      setWorkspaceLoading(true);
      const email = resolveUserEmail(user);
      const emailLower = email.toLowerCase();
      const displayName = buildSafeDisplayName(user);
      const photoURL = (user.photoURL || '').slice(0, 500);

      if (!email) {
        setAuthErrorCode('auth/missing-email');
        setAuthError(
          'Akun Google ini tidak memiliki alamat email yang terbaca. Gunakan akun Gmail lain.'
        );
        return false;
      }

      if (!user.emailVerified) {
        setAuthErrorCode('auth/email-not-verified');
        setAuthError(
          'Email pada akun ini belum terverifikasi oleh Google. Gunakan akun Gmail yang sudah terverifikasi.'
        );
        return false;
      }

      const userRef = doc(db, 'users', user.uid);

      const ensurePersonalTenantBatch = async (
        batch: ReturnType<typeof writeBatch>,
        branchName: string
      ) => {
        const personalTenantId = user.uid;
        const storeName = buildPersonalStoreName(user);
        const tenantRef = doc(db, 'tenants', personalTenantId);
        const memberRef = doc(db, 'tenants', personalTenantId, 'members', user.uid);
        const settingsRef = doc(
          db,
          'tenants',
          personalTenantId,
          'settings',
          'store_default'
        );

        const [tenantSnap, memberSnap, settingsSnap] = await Promise.all([
          getDocFresh(tenantRef),
          getDocFresh(memberRef),
          getDocFresh(settingsRef),
        ]);

        let writesAdded = 0;

        if (!tenantSnap.exists()) {
          batch.set(tenantRef, {
            id: personalTenantId,
            ownerUid: user.uid,
            ownerEmail: email,
            name: storeName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writesAdded++;
        }

        if (!memberSnap.exists()) {
          batch.set(memberRef, {
            uid: user.uid,
            email,
            displayName,
            photoURL,
            role: 'owner',
            status: 'approved',
            branchName: branchName.slice(0, 100) || 'Cabang Utama',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writesAdded++;
        }

        if (!settingsSnap.exists()) {
          batch.set(settingsRef, {
            ...DEFAULT_STORE_SETTINGS,
            name: storeName,
            ownerEmail: email,
            updatedAt: serverTimestamp(),
          });
          writesAdded++;
        }

        return writesAdded;
      };

      try {
        const snap = await getDocFresh(userRef);

        if (!snap.exists()) {
          let inviteData: StaffInvite | null = null;
          if (emailLower) {
            try {
              const inviteSnap = await getDocFresh(doc(db, 'invites', emailLower));
              if (inviteSnap.exists()) {
                inviteData = inviteSnap.data() as StaffInvite;
              }
            } catch {
              inviteData = null;
            }
          }

          if (inviteData) {
            const branchName = (inviteData.branchName || 'Cabang Utama').slice(0, 100);
            const batch = writeBatch(db);
            batch.set(doc(db, 'tenants', inviteData.tenantId, 'members', user.uid), {
              uid: user.uid,
              email,
              displayName,
              photoURL,
              role: inviteData.role,
              status: 'approved',
              branchName,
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
              branchName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            await deleteDoc(doc(db, 'invites', emailLower)).catch(() => {});
          } else {
            const personalTenantId = user.uid;
            const batch = writeBatch(db);
            await ensurePersonalTenantBatch(batch, 'Cabang Utama');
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
          const existing = snap.data() as Partial<UserProfile> & { createdAt?: unknown };
          const existingBranch =
            typeof existing.branchName === 'string' && existing.branchName.trim()
              ? existing.branchName.trim().slice(0, 100)
              : 'Cabang Utama';

          if (typeof existing.tenantId !== 'string' || !existing.tenantId.trim()) {
            // Migrate legacy Stage 1 user cleanly to an isolated personal tenant
            const personalTenantId = user.uid;
            const batch = writeBatch(db);
            await ensurePersonalTenantBatch(batch, existingBranch);
            batch.set(userRef, {
              uid: user.uid,
              email:
                typeof existing.email === 'string' && existing.email.trim()
                  ? existing.email.trim()
                  : email,
              displayName,
              photoURL,
              tenantId: personalTenantId,
              role: 'owner',
              status: 'approved',
              branchName: existingBranch,
              createdAt: isFirestoreTimestamp(existing.createdAt)
                ? existing.createdAt
                : serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
          } else if (existing.tenantId === user.uid) {
            const batch = writeBatch(db);
            const writesAdded = await ensurePersonalTenantBatch(batch, existingBranch);
            if (writesAdded > 0) {
              await batch.commit();
            }
          } else {
            // If user belonged to another tenant but was removed from its members list, restore personal workspace
            const teamMemberSnap = await getDocFresh(
              doc(db, 'tenants', existing.tenantId, 'members', user.uid)
            ).catch(() => null);

            if (
              teamMemberSnap &&
              !teamMemberSnap.exists() &&
              !teamMemberSnap.metadata.fromCache
            ) {
              const personalTenantId = user.uid;
              const batch = writeBatch(db);
              await ensurePersonalTenantBatch(batch, 'Cabang Utama');
              batch.update(userRef, {
                tenantId: personalTenantId,
                role: 'owner',
                status: 'approved',
                displayName,
                photoURL,
                branchName: 'Cabang Utama',
                updatedAt: serverTimestamp(),
              });
              await batch.commit();
            }
          }
        }

        setAuthError(null);
        setAuthErrorCode(null);
        return true;
      } catch (err) {
        console.error('Gagal inisialisasi workspace Gmail:', err);
        const formatted = formatWorkspaceError(err);
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
        return false;
      } finally {
        setWorkspaceLoading(false);
        if (inFlightSetupRef.current?.uid === user.uid) {
          inFlightSetupRef.current = null;
        }
      }
    })();

    inFlightSetupRef.current = { uid: user.uid, promise: setupPromise };
    return setupPromise;
  }, []);

  useEffect(() => {
    testConnection();

    // Capture any redirect sign-in errors (if fallback redirect login was triggered)
    getRedirectResult(auth).catch((err) => {
      const formatted = formatFirebaseAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
    });

    let unsubProfile: (() => void) | null = null;
    let unsubMember: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;
    let unsubInvite: (() => void) | null = null;
    let activeTenantWatched: string | null = null;
    let cancelled = false;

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
      setPendingInvite(null);
      setMemberDocProfile(null);

      if (!user) {
        setUserDocProfile(null);
        setStoreSettings({ ...DEFAULT_STORE_SETTINGS, updatedAt: null });
        setAuthLoading(false);
        return;
      }

      await ensureUserWorkspace(user);
      if (cancelled) return;

      const email = resolveUserEmail(user);
      const emailLower = email.toLowerCase();
      const userRef = doc(db, 'users', user.uid);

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

              const settingsRef = doc(
                db,
                'tenants',
                targetTenantId,
                'settings',
                'store_default'
              );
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
                (err) => {
                  const formatted = formatWorkspaceError(err);
                  setAuthErrorCode(formatted.code);
                  setAuthError(formatted.message);
                  handleFirestoreError(
                    err,
                    OperationType.GET,
                    `tenants/${targetTenantId}/settings/store_default`
                  );
                }
              );
            }
          } else {
            setUserDocProfile(null);
          }
          setAuthLoading(false);
        },
        (err) => {
          const formatted = formatWorkspaceError(err);
          setAuthErrorCode(formatted.code);
          setAuthError(formatted.message);
          setAuthLoading(false);
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      );
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubInvite) unsubInvite();
      cleanupTenantListeners();
    };
  }, [ensureUserWorkspace, reportPendingSync]);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred?.user) {
        await ensureUserWorkspace(cred.user);
      }
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
    } finally {
      setSigningIn(false);
    }
  };

  const signInWithGoogleRedirect = async () => {
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
      setSigningIn(false);
    }
  };

  const retryWorkspaceSetup = async () => {
    const current = auth.currentUser;
    if (!current) {
      await signInWithGoogle();
      return;
    }
    setAuthError(null);
    setAuthErrorCode(null);
    await ensureUserWorkspace(current);
  };

  const signOutUser = async () => {
    setAuthError(null);
    setAuthErrorCode(null);
    await signOut(auth);
  };

  const acceptPendingInvite = async () => {
    if (!firebaseUser || !pendingInvite) return;
    const email = resolveUserEmail(firebaseUser);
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
    const emailLower = resolveUserEmail(firebaseUser).toLowerCase();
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
        signingIn,
        workspaceLoading,
        authError,
        authErrorCode,
        hasPendingSync,
        reportPendingSync,
        signInWithGoogle,
        signInWithGoogleRedirect,
        retryWorkspaceSetup,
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
