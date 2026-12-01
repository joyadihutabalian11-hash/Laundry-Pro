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
  writeBatch,
} from 'firebase/firestore';
import { Edit3, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  type LaundryService,
  type ServiceCategory,
  type ServiceUnit,
} from '@/lib/types';
import { formatRupiah, generateDocId } from '@/lib/format';

const STANDARD_LAUNDRY_PACK: Array<Omit<LaundryService, 'id' | 'createdAt' | 'updatedAt'>> = [
  {
    name: 'Cuci Komplit Reguler',
    category: 'kiloan',
    unit: 'kg',
    price: 7000,
    estimatedHours: 48,
    isActive: true,
    description: 'Cuci, keringkan, setrika uap, dan packing rapi.',
  },
  {
    name: 'Cuci Setrika Express 6 Jam',
    category: 'express',
    unit: 'kg',
    price: 15000,
    estimatedHours: 6,
    isActive: true,
    description: 'Prioritas mesin terpisah selesai dalam 6 jam.',
  },
  {
    name: 'Cuci Kering Lipat',
    category: 'kiloan',
    unit: 'kg',
    price: 5000,
    estimatedHours: 24,
    isActive: true,
    description: 'Cuci bersih dan lipat rapi tanpa setrika.',
  },
  {
    name: 'Bed Cover Besar / King',
    category: 'satuan',
    unit: 'pcs',
    price: 35000,
    estimatedHours: 48,
    isActive: true,
    description: 'Pencucian khusus bed cover ukuran besar dengan pewangi premium.',
  },
  {
    name: 'Jas / Blazer Dry Clean',
    category: 'satuan',
    unit: 'pcs',
    price: 30000,
    estimatedHours: 48,
    isActive: true,
    description: 'Perawatan khusus jas dengan gantungan dan pelindung debu.',
  },
  {
    name: 'Sepatu Sneakers Deep Clean',
    category: 'satuan',
    unit: 'pcs',
    price: 40000,
    estimatedHours: 48,
    isActive: true,
    description: 'Pembersihan menyeluruh midsole, upper, dan tali sepatu.',
  },
];

export function ServicesView() {
  const { profile, tenantId, reportPendingSync } = useAuth();
  const [services, setServices] = useState<LaundryService[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ServiceCategory>('all');
  const [pageLimit, setPageLimit] = useState(30);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LaundryService | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('kiloan');
  const [unit, setUnit] = useState<ServiceUnit>('kg');
  const [price, setPrice] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('48');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<LaundryService | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canEdit = profile?.role === 'owner' || profile?.role === 'admin';

  useEffect(() => {
    if (!tenantId) return;
    const q = query(
      collection(db, 'tenants', tenantId, 'services'),
      orderBy('name', 'asc'),
      limit(pageLimit)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('services', snap.metadata.hasPendingWrites);
        setServices(snap.docs.map((d) => d.data() as LaundryService));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/services`);
      }
    );
    return () => {
      reportPendingSync('services', false);
      unsub();
    };
  }, [tenantId, pageLimit, reportPendingSync]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setCategory('kiloan');
    setUnit('kg');
    setPrice('');
    setEstimatedHours('48');
    setDescription('');
    setIsActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (svc: LaundryService) => {
    setEditing(svc);
    setName(svc.name);
    setCategory(svc.category);
    setUnit(svc.unit);
    setPrice(String(svc.price));
    setEstimatedHours(String(svc.estimatedHours));
    setDescription(svc.description);
    setIsActive(svc.isActive);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const numericPrice = Number(price);
    const numericHours = Number(estimatedHours);

    if (!trimmedName || trimmedName.length > 100) {
      setFormError('Nama layanan wajib diisi (maksimal 100 karakter).');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > 100_000_000) {
      setFormError('Harga layanan harus berupa angka valid antara Rp 0 hingga Rp 100.000.000.');
      return;
    }
    if (!Number.isFinite(numericHours) || numericHours < 1 || numericHours > 720) {
      setFormError('Estimasi waktu selesai harus antara 1 hingga 720 jam.');
      return;
    }

    if (!tenantId) return;
    setSaving(true);
    try {
      if (editing) {
        const ref = doc(db, 'tenants', tenantId, 'services', editing.id);
        await updateDoc(ref, {
          name: trimmedName,
          category,
          unit,
          price: Math.round(numericPrice),
          estimatedHours: Math.round(numericHours),
          isActive,
          description: description.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = generateDocId('svc');
        const ref = doc(db, 'tenants', tenantId, 'services', id);
        await setDoc(ref, {
          id,
          name: trimmedName,
          category,
          unit,
          price: Math.round(numericPrice),
          estimatedHours: Math.round(numericHours),
          isActive,
          description: description.trim().slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        `tenants/${tenantId}/services`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLoadStandardCatalog = async () => {
    if (!tenantId) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      for (const item of STANDARD_LAUNDRY_PACK) {
        const id = generateDocId('svc');
        batch.set(doc(db, 'tenants', tenantId, 'services', id), {
          id,
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tenants/${tenantId}/services`);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !tenantId) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'tenants', tenantId, 'services', deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `tenants/${tenantId}/services/${deleteTarget.id}`
      );
    } finally {
      setDeleting(false);
    }
  };

  const filtered = services.filter((s) => {
    if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Katalog Layanan &amp; Harga
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Atur tarif layanan kiloan, satuan, dan express beserta estimasi waktu selesai
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="lp-btn-3d inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#E5B84B]" />
            Tambah Layanan
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#091529] overflow-x-auto">
          {([
            { id: 'all', label: 'Semua' },
            { id: 'kiloan', label: 'Kiloan' },
            { id: 'satuan', label: 'Satuan' },
            { id: 'express', label: 'Express' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === tab.id
                  ? 'bg-[#0B1E3B] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari layanan..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081326] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
          />
        </div>
      </div>

      {/* Services Table / Empty State */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Memuat katalog layanan...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-[#C89B3C] mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">
              {services.length === 0 ? 'Belum ada layanan laundry terdaftar' : 'Layanan tidak ditemukan'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {services.length === 0
                ? 'Tambahkan layanan pertama Anda atau muat 6 paket layanan standar toko laundry.'
                : 'Coba ubah kata kunci pencarian atau filter kategori.'}
            </p>
            {services.length === 0 && canEdit && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadStandardCatalog}
                  disabled={saving}
                  className="lp-btn-gold-3d rounded-xl bg-gradient-to-b from-[#E5B84B] to-[#C89B3C] px-4 py-2 text-xs font-bold text-[#0B1E3B] cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Muat Paket Layanan Standar'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-[#091529] text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Nama Layanan</th>
                  <th className="py-3 px-4 text-left font-semibold">Kategori</th>
                  <th className="py-3 px-4 text-right font-semibold">Tarif</th>
                  <th className="py-3 px-4 text-right font-semibold">Estimasi</th>
                  <th className="py-3 px-4 text-left font-semibold">Status</th>
                  {canEdit && <th className="py-3 px-4 text-right font-semibold">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((svc) => (
                  <tr key={svc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{svc.name}</p>
                      {svc.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {svc.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs capitalize text-slate-700 dark:text-slate-300">
                      {svc.category} · /{svc.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatRupiah(svc.price)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                      {svc.estimatedHours} jam
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          svc.isActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        {svc.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(svc)}
                            className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Ubah layanan"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(svc)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Hapus layanan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {services.length >= pageLimit && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setPageLimit((n) => n + 30)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Muat Lebih Banyak Layanan
          </button>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editing ? 'Ubah Layanan Laundry' : 'Tambah Layanan Baru'}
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
                  Nama Layanan
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Cuci Komplit Reguler"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="kiloan">Kiloan</option>
                    <option value="satuan">Satuan</option>
                    <option value="express">Express</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Satuan Hitung
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as ServiceUnit)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="kg">Kilogram (kg)</option>
                    <option value="pcs">Potong / Pcs</option>
                    <option value="paket">Paket</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Harga (Rupiah)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="7000"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Estimasi Selesai (Jam)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    required
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Keterangan singkat layanan..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-[#0B1E3B]"
                />
                Layanan aktif dan tampil di Kasir POS
              </label>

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
                  {saving ? 'Menyimpan...' : 'Simpan Layanan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Hapus Layanan"
        description={`Yakin ingin menghapus layanan "${deleteTarget?.name}"? Order lama yang sudah terbuat tidak akan terpengaruh.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
