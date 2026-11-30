'use client';

import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Check, Shield, Trash2, UserCheck, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  BOOTSTRAP_OWNER_EMAIL,
  ROLE_LABELS,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '@/lib/types';

export function UsersView() {
  const { profile, reportPendingSync } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isOwner =
    profile?.role === 'owner' ||
    profile?.email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(60));
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('users_list', snap.metadata.hasPendingWrites);
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'users');
      }
    );
    return () => {
      reportPendingSync('users_list', false);
      unsub();
    };
  }, [reportPendingSync]);

  const handleUpdateUser = async (
    target: UserProfile,
    updates: { role?: UserRole; status?: UserStatus; branchName?: string }
  ) => {
    setSavingUid(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
    } finally {
      setSavingUid(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'users', deleteTarget.uid));
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${deleteTarget.uid}`);
    } finally {
      setDeleting(false);
    }
  };

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const activeUsers = users.filter((u) => u.status !== 'pending');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Manajemen Peran &amp; Persetujuan Pengguna
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Setujui akun Google baru dan tetapkan hak akses (Owner, Admin, Kasir, Petugas Produksi, Kurir)
        </p>
      </div>

      {/* Pending Approvals Section */}
      {pendingUsers.length > 0 && (
        <div className="lp-card-3d rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-700 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
              Menunggu Persetujuan ({pendingUsers.length} pengguna)
            </h2>
          </div>

          <div className="space-y-2.5">
            {pendingUsers.map((u) => (
              <div
                key={u.uid}
                className="rounded-xl bg-white dark:bg-[#0E1B33] border border-amber-200 dark:border-amber-800 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {u.displayName}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {u.email}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['kasir', 'produksi', 'kurir', 'admin'] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={savingUid === u.uid}
                      onClick={() => handleUpdateUser(u, { role: r, status: 'approved' })}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B1E3B] hover:bg-[#13315C] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#E5B84B]" />
                      Setujui sbg {ROLE_LABELS[r]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Staff List */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#C89B3C]" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Daftar Akun Terdaftar ({activeUsers.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar pengguna...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-[#091529] text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Nama &amp; Email</th>
                  <th className="py-3 px-4 text-left font-semibold">Peran</th>
                  <th className="py-3 px-4 text-left font-semibold">Status Akses</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeUsers.map((u) => {
                  const isBootstrap = u.email.toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();
                  const locked = isBootstrap || (!isOwner && u.role === 'owner');
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {u.displayName}
                          {isBootstrap && <Shield className="w-3.5 h-3.5 text-[#C89B3C]" />}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {u.email}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={locked || savingUid === u.uid}
                          value={u.role}
                          onChange={(e) => handleUpdateUser(u, { role: e.target.value as UserRole })}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-60"
                        >
                          {isOwner && <option value="owner">Owner</option>}
                          <option value="admin">Admin</option>
                          <option value="kasir">Kasir</option>
                          <option value="produksi">Petugas Produksi</option>
                          <option value="kurir">Kurir</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={locked || savingUid === u.uid}
                          value={u.status}
                          onChange={(e) => handleUpdateUser(u, { status: e.target.value as UserStatus })}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-60"
                        >
                          <option value="approved">Aktif / Disetujui</option>
                          <option value="pending">Menunggu</option>
                          <option value="suspended">Nonaktif</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isOwner && !isBootstrap && u.uid !== profile?.uid && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Hapus akun pengguna"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Hapus Pengguna"
        description={`Yakin ingin menghapus profil akses ${deleteTarget?.displayName} (${deleteTarget?.email})?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
