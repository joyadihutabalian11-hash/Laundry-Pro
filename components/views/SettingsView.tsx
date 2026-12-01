'use client';

import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, ImagePlus, QrCode, Save, Store } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { compressImageToBase64 } from '@/lib/format';

export function SettingsView() {
  const { tenantId, profile, storeSettings } = useAuth();
  const formKey = `${tenantId || ''}|${storeSettings.name}|${storeSettings.branchName}|${storeSettings.phone}|${storeSettings.address}|${storeSettings.qrisImageBase64.length}|${storeSettings.logoBase64.length}`;
  return (
    <SettingsForm
      key={formKey}
      tenantId={tenantId}
      fallbackEmail={profile?.email || ''}
      storeSettings={storeSettings}
    />
  );
}

function SettingsForm({
  tenantId,
  fallbackEmail,
  storeSettings,
}: {
  tenantId: string | null;
  fallbackEmail: string;
  storeSettings: ReturnType<typeof useAuth>['storeSettings'];
}) {
  const [name, setName] = useState(storeSettings.name);
  const [tagline, setTagline] = useState(storeSettings.tagline);
  const [branchName, setBranchName] = useState(storeSettings.branchName);
  const [phone, setPhone] = useState(storeSettings.phone);
  const [address, setAddress] = useState(storeSettings.address);
  const [receiptFooter, setReceiptFooter] = useState(storeSettings.receiptFooter);
  const [logoBase64, setLogoBase64] = useState(storeSettings.logoBase64);
  const [qrisImageBase64, setQrisImageBase64] = useState(storeSettings.qrisImageBase64);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToBase64(file, 320, 120_000, 'image/png');
      setLogoBase64(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengompres logo.');
    }
  };

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToBase64(file, 720, 300_000, 'image/jpeg');
      setQrisImageBase64(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengompres gambar QRIS.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);

    if (!name.trim()) {
      setErrorMsg('Nama toko wajib diisi.');
      return;
    }
    if (!tenantId) {
      setErrorMsg('Workspace toko belum siap.');
      return;
    }

    setSaving(true);
    try {
      await setDoc(doc(db, 'tenants', tenantId, 'settings', 'store_default'), {
        name: name.trim().slice(0, 120),
        tagline: tagline.trim().slice(0, 160),
        branchName: branchName.trim().slice(0, 100),
        phone: phone.trim().slice(0, 30),
        address: address.trim().slice(0, 300),
        receiptFooter: receiptFooter.trim().slice(0, 500),
        logoBase64,
        qrisImageBase64,
        ownerEmail: (storeSettings.ownerEmail || fallbackEmail).slice(0, 200),
        updatedAt: serverTimestamp(),
      });
      setSavedMsg('Pengaturan toko dan QRIS berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `tenants/${tenantId}/settings/store_default`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Pengaturan Toko, Struk &amp; QRIS
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Identitas toko pada struk thermal/A4 dan unggah gambar QRIS untuk pembayaran di Kasir POS
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-semibold text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {savedMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <Store className="w-4 h-4 text-[#C89B3C]" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Identitas &amp; Catatan Struk</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Toko Laundry
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Cabang
              </label>
              <input
                type="text"
                maxLength={100}
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nomor Telepon / WA Toko
              </label>
              <input
                type="text"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tagline
              </label>
              <input
                type="text"
                maxLength={160}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Alamat Toko (Tampil di Struk)
            </label>
            <input
              type="text"
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Catatan Kaki Struk
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="lp-btn-3d inline-flex items-center gap-2 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4 text-[#E5B84B]" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>

        {/* Media Uploads: Logo & QRIS */}
        <div className="lg:col-span-5 space-y-5">
          <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[#C89B3C]" />
              Logo Toko (Header Struk)
            </h3>
            {logoBase64 && (
              <img
                src={logoBase64}
                alt="Logo Toko"
                className="w-20 h-20 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1"
              />
            )}
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                Unggah Logo
                <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
              </label>
              {logoBase64 && (
                <button
                  type="button"
                  onClick={() => setLogoBase64('')}
                  className="text-xs font-semibold text-red-600 cursor-pointer"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>

          <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#C89B3C]" />
              Gambar QRIS Pembayaran
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Gambar ini akan muncul otomatis di Kasir POS ketika metode pembayaran QRIS dipilih.
            </p>
            {qrisImageBase64 && (
              <img
                src={qrisImageBase64}
                alt="QRIS Toko"
                className="max-h-52 mx-auto object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2"
              />
            )}
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
                Unggah Gambar QRIS
                <input type="file" accept="image/*" onChange={handleUploadQris} className="hidden" />
              </label>
              {qrisImageBase64 && (
                <button
                  type="button"
                  onClick={() => setQrisImageBase64('')}
                  className="text-xs font-semibold text-red-600 cursor-pointer"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
