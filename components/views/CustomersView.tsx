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
import { Award, Edit3, History, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { Customer, Order } from '@/lib/types';
import { formatDateTimeWIB, formatRupiah, generateDocId } from '@/lib/format';

export function CustomersView() {
  const { profile, tenantId, reportPendingSync } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [pageLimit, setPageLimit] = useState(25);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [memberPoints, setMemberPoints] = useState('0');

  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage =
    profile?.role === 'owner' || profile?.role === 'admin' || profile?.role === 'kasir';
  const canDelete = profile?.role === 'owner' || profile?.role === 'admin';

  useEffect(() => {
    if (!tenantId) return;
    const q = query(
      collection(db, 'tenants', tenantId, 'customers'),
      orderBy('updatedAt', 'desc'),
      limit(pageLimit)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('customers', snap.metadata.hasPendingWrites);
        setCustomers(snap.docs.map((d) => d.data() as Customer));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/customers`);
      }
    );
    return () => {
      reportPendingSync('customers', false);
      unsub();
    };
  }, [tenantId, pageLimit, reportPendingSync]);

  const openHistoryModal = (cust: Customer) => {
    setCustomerOrders([]);
    setLoadingHistory(true);
    setHistoryCustomer(cust);
  };

  useEffect(() => {
    if (!historyCustomer || !tenantId) return;
    const q = query(
      collection(db, 'tenants', tenantId, 'orders'),
      where('customerId', '==', historyCustomer.id),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Order);
        setCustomerOrders(list);
        setLoadingHistory(false);
      },
      (err) => {
        setLoadingHistory(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/orders`);
      }
    );
    return () => unsub();
  }, [historyCustomer, tenantId]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setAddress('');
    setNotes('');
    setMemberPoints('0');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (cust: Customer) => {
    setEditing(cust);
    setName(cust.name);
    setPhone(cust.phone);
    setAddress(cust.address);
    setNotes(cust.notes);
    setMemberPoints(String(cust.memberPoints));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const pts = Number(memberPoints);

    if (!trimmedName || trimmedName.length > 120) {
      setFormError('Nama pelanggan wajib diisi (maksimal 120 karakter).');
      return;
    }
    if (!trimmedPhone || trimmedPhone.length < 5 || trimmedPhone.length > 30) {
      setFormError('Nomor WhatsApp / HP harus valid (minimal 5 digit).');
      return;
    }
    if (!Number.isFinite(pts) || pts < 0) {
      setFormError('Poin member tidak boleh negatif.');
      return;
    }

    if (!tenantId) return;
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'tenants', tenantId, 'customers', editing.id), {
          name: trimmedName,
          phone: trimmedPhone,
          address: address.trim().slice(0, 300),
          notes: notes.trim().slice(0, 500),
          memberPoints: Math.round(pts),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = generateDocId('cust');
        await setDoc(doc(db, 'tenants', tenantId, 'customers', id), {
          id,
          name: trimmedName,
          phone: trimmedPhone,
          address: address.trim().slice(0, 300),
          notes: notes.trim().slice(0, 500),
          memberPoints: Math.round(pts),
          totalOrders: 0,
          totalSpent: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        `tenants/${tenantId}/customers`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !tenantId) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'tenants', tenantId, 'customers', deleteTarget.id));
      if (historyCustomer?.id === deleteTarget.id) {
        setHistoryCustomer(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `tenants/${tenantId}/customers/${deleteTarget.id}`
      );
    } finally {
      setDeleting(false);
    }
  };

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.address.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Data Pelanggan &amp; Member
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kelola kontak pelanggan, poin member, dan riwayat transaksi laundry
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="lp-btn-3d inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#E5B84B]" />
            Tambah Pelanggan
          </button>
        )}
      </div>

      {/* Search */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, nomor HP, atau alamat pelanggan..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081326] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
          />
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
          {filtered.length} pelanggan
        </span>
      </div>

      {/* Customer Table */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Memuat data pelanggan...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Users className="w-8 h-8 text-[#C89B3C] mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">
              Belum ada data pelanggan
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tambahkan pelanggan baru dari tombol di atas atau langsung melalui Kasir POS.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-[#091529] text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Pelanggan</th>
                  <th className="py-3 px-4 text-left font-semibold">Nomor HP / WA</th>
                  <th className="py-3 px-4 text-right font-semibold">Poin Member</th>
                  <th className="py-3 px-4 text-right font-semibold">Order</th>
                  <th className="py-3 px-4 text-right font-semibold">Total Belanja</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((cust) => (
                  <tr key={cust.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{cust.name}</p>
                      {cust.address && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {cust.address}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {cust.phone}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#9A7222] dark:text-[#E5B84B]">
                      {cust.memberPoints} pts
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {cust.totalOrders}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatRupiah(cust.totalSpent)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(cust)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#C89B3C] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Riwayat transaksi"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(cust)}
                            className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Ubah pelanggan"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cust)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Hapus pelanggan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {customers.length >= pageLimit && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setPageLimit((n) => n + 25)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Muat Lebih Banyak Pelanggan
          </button>
        </div>
      )}

      {/* History Modal */}
      {historyCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl max-h-[82vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Riwayat Transaksi · {historyCustomer.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {historyCustomer.phone} · {historyCustomer.memberPoints} Poin Member
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryCustomer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto mt-4 space-y-2.5">
              {loadingHistory ? (
                <p className="text-sm text-slate-500 text-center py-6">Memuat riwayat order...</p>
              ) : customerOrders.length === 0 ? (
                <div className="text-center py-8">
                  <Award className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Pelanggan ini belum memiliki transaksi order.
                  </p>
                </div>
              ) : (
                customerOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {ord.invoiceNumber}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTimeWIB(ord.createdAt)} · Status: {ord.status}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatRupiah(ord.totalAmount)}
                      </p>
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Sisa: {formatRupiah(ord.remainingAmount)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editing ? 'Ubah Data Pelanggan' : 'Tambah Pelanggan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs font-medium text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Ibu Sari Wijaya"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="081234567890"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Poin Member
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={memberPoints}
                    onChange={(e) => setMemberPoints(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Alamat
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Alamat rumah / kantor..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Khusus Pelanggan
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: Alergi pewangi tajam, pisahkan pakaian putih..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="lp-btn-3d rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pelanggan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Hapus Data Pelanggan"
        description={`Yakin ingin menghapus pelanggan "${deleteTarget?.name}"?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
