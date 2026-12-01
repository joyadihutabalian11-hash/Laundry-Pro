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
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { MailPlus, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  ROLE_LABELS,
  type InviteRole,
  type StaffInvite,
  type TenantMember,
  type UserRole,
  type UserStatus,
} from '@/lib/types';

export function UsersView() {
  const { profile, tenantId, storeSettings, reportPendingSync } = useAuth();
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TenantMember | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Staff email invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<InviteRole>('kasir');
  const [inviteBranch, setInviteBranch] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const isOwner = profile?.role === 'owner' || tenantId === profile?.uid;
  const isOwnerOrAdmin = isOwner || profile?.role === 'admin';

  useEffect(() => {
    if (!tenantId) return;
    const q = query(
      collection(db, 'tenants', tenantId, 'members'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('tenant_members', snap.metadata.hasPendingWrites);
        setMembers(snap.docs.map((d) => d.data() as TenantMember));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/members`);
      }
    );
    return () => {
      reportPendingSync('tenant_members', false);
      unsub();
    };
  }, [tenantId, reportPendingSync]);

  useEffect(() => {
    if (!isOwner || !profile?.uid) return;
    const q = query(
      collection(db, 'invites'),
      where('ownerUid', '==', profile.uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setInvites(snap.docs.map((d) => d.data() as StaffInvite));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
    );
    return () => unsub();
  }, [isOwner, profile?.uid]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteMsg(null);
    setInviteError(null);

    if (!tenantId || !profile?.uid) return;
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setInviteError('Masukkan alamat email Gmail yang valid.');
      return;
    }
    if (cleanEmail === profile.email.toLowerCase()) {
      setInviteError('Anda sudah terdaftar sebagai Owner workspace ini.');
      return;
    }

    setInviting(true);
    try {
      await setDoc(doc(db, 'invites', cleanEmail), {
        email: cleanEmail,
        tenantId,
        ownerUid: profile.uid,
        role: inviteRole,
        branchName: (inviteBranch.trim() || storeSettings.branchName || 'Cabang Utama').slice(0, 100),
        storeName: (storeSettings.name || 'LaundryPro').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInviteEmail('');
      setInviteBranch('');
      setInviteMsg(
        `Undangan dikirim untuk ${cleanEmail}. Saat login dengan Gmail tersebut, mereka dapat langsung bergabung sebagai ${ROLE_LABELS[inviteRole]}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invites/${cleanEmail}`);
    } finally {
      setInviting(false);
    }
  };

  const handleRevokeInvite = async (email: string) => {
    try {
      await deleteDoc(doc(db, 'invites', email));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invites/${email}`);
    }
  };

  const handleUpdateMember = async (
    target: TenantMember,
    updates: { role?: UserRole; status?: UserStatus; branchName?: string }
  ) => {
    if (!tenantId) return;
    setSavingUid(target.uid);
    try {
      await updateDoc(doc(db, 'tenants', tenantId, 'members', target.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `tenants/${tenantId}/members/${target.uid}`
      );
    } finally {
      setSavingUid(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !tenantId) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'tenants', tenantId, 'members', deleteTarget.uid));
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `tenants/${tenantId}/members/${deleteTarget.uid}`
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Manajemen Tim &amp; Peran Toko
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Kelola tim pada workspace <strong>{storeSettings.name}</strong>. Data toko Anda terisolasi penuh dan tidak bercampur dengan akun Gmail lain.
        </p>
      </div>

      {/* Invite Staff by Gmail */}
      {isOwnerOrAdmin && isOwner && (
        <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <MailPlus className="w-4 h-4 text-[#C89B3C]" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Undang Staf via Gmail
            </h2>
          </div>

          {inviteError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
              {inviteError}
            </div>
          )}

          {inviteMsg && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {inviteMsg}
            </div>
          )}

          <form onSubmit={handleSendInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email Gmail Staf
              </label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="kasir.toko@gmail.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Peran
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as InviteRole)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="kasir">Kasir</option>
                <option value="produksi">Petugas Produksi</option>
                <option value="kurir">Kurir</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cabang
              </label>
              <input
                type="text"
                maxLength={100}
                value={inviteBranch}
                onChange={(e) => setInviteBranch(e.target.value)}
                placeholder={storeSettings.branchName || 'Cabang Utama'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={inviting}
                className="lp-btn-3d w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-3 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#E5B84B]" />
                {inviting ? 'Mengirim...' : 'Undang'}
              </button>
            </div>
          </form>

          {invites.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Undangan Menunggu Konfirmasi ({invites.length})
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {invites.map((inv) => (
                  <div
                    key={inv.email}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                        {inv.email}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ROLE_LABELS[inv.role]} · {inv.branchName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeInvite(inv.email)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer shrink-0"
                    >
                      Batalkan
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Staff List */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#C89B3C]" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Anggota Tim Toko ({members.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat anggota tim...</div>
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
                {members.map((m) => {
                  const isPrimaryOwner = m.uid === tenantId;
                  const locked = isPrimaryOwner || (!isOwner && m.role === 'owner');
                  return (
                    <tr key={m.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {m.displayName}
                          {isPrimaryOwner && <Shield className="w-3.5 h-3.5 text-[#C89B3C]" />}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {m.email}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={locked || savingUid === m.uid}
                          value={m.role}
                          onChange={(e) =>
                            handleUpdateMember(m, { role: e.target.value as UserRole })
                          }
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
                          disabled={locked || savingUid === m.uid}
                          value={m.status}
                          onChange={(e) =>
                            handleUpdateMember(m, { status: e.target.value as UserStatus })
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-60"
                        >
                          <option value="approved">Aktif</option>
                          <option value="suspended">Nonaktif</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isOwner && !isPrimaryOwner && m.uid !== profile?.uid && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Keluarkan dari tim"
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
        title="Hapus Anggota Tim"
        description={`Yakin ingin menghapus akses ${deleteTarget?.displayName} (${deleteTarget?.email}) dari toko ini?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
