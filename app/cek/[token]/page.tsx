'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  Moon,
  SearchX,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useTheme } from '@/components/ThemeProvider';
import {
  ORDER_STATUS_STEPS,
  PAYMENT_STATUS_LABELS,
  type PublicOrderStatus,
} from '@/lib/types';
import { formatDateTimeWIB, formatRupiah } from '@/lib/format';

export default function PublicStatusPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';
  const { theme, toggleTheme } = useTheme();

  const isValidTokenFormat = /^[a-zA-Z0-9]{16,64}$/.test(token);

  const [data, setData] = useState<PublicOrderStatus | null>(null);
  const [loading, setLoading] = useState(isValidTokenFormat);
  const [notFound, setNotFound] = useState(!isValidTokenFormat);

  useEffect(() => {
    if (!isValidTokenFormat) return;

    const ref = doc(db, 'publicOrderStatus', token);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setData(snap.data() as PublicOrderStatus);
          setNotFound(false);
        } else {
          setData(null);
          setNotFound(true);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
        setNotFound(true);
      }
    );

    return () => unsub();
  }, [token, isValidTokenFormat]);

  const currentStepIdx = data ? ORDER_STATUS_STEPS.indexOf(data.status) : -1;

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] dark:bg-[#071122] text-slate-900 dark:text-slate-100">
      <header className="w-full bg-[#0B1E3B] text-white border-b border-[#C89B3C]/30 px-4 sm:px-6 h-14 flex items-center justify-between">
        <span className="text-lg font-bold tracking-tight">
          Laundry<span className="text-[#E5B84B]">Pro</span>
        </span>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white cursor-pointer"
          aria-label="Ubah tema terang atau gelap"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        {loading ? (
          <div className="text-center space-y-3">
            <div className="mx-auto w-10 h-10 rounded-full border-2 border-[#C89B3C] border-t-transparent animate-spin" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Memeriksa status cucian Anda...
            </p>
          </div>
        ) : notFound || !data ? (
          <div className="lp-card-3d max-w-md w-full rounded-3xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-7 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
              <SearchX className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Nota Tidak Ditemukan
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Token pelacakan tidak valid atau nota sudah dihapus. Silakan scan ulang QR code yang tertera pada struk laundry Anda.
            </p>
          </div>
        ) : (
          <div className="lp-card-3d max-w-xl w-full rounded-3xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Top Navy Header */}
            <div className="bg-gradient-to-r from-[#0B1E3B] to-[#13315C] p-6 text-white">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#E5B84B]">{data.storeName}</p>
                  <h1 className="mt-1 text-xl font-bold font-mono tracking-tight">
                    {data.invoiceNumber}
                  </h1>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-white/10 border border-[#E5B84B]/40 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-[#E5B84B]" />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Halaman pelacakan publik realtime · Privasi pelanggan terlindungi
              </p>
            </div>

            <div className="p-6 space-y-6">
              {/* Current Status & Estimation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl bg-slate-50 dark:bg-[#091529] border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Status Cucian Saat Ini</p>
                  <p className="mt-1 text-lg font-bold text-[#0B1E3B] dark:text-[#E5B84B]">
                    {data.status}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-[#091529] border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Estimasi Selesai</p>
                  <p className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatDateTimeWIB(data.estimatedDoneAt)}
                  </p>
                </div>
              </div>

              {/* 6-Step Progress Pipeline */}
              <div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-3">
                  Progres Pengerjaan
                </p>
                <div className="space-y-2.5">
                  {ORDER_STATUS_STEPS.map((step, idx) => {
                    const completed = idx <= currentStepIdx;
                    const isCurrent = idx === currentStepIdx;
                    return (
                      <div
                        key={step}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                          isCurrent
                            ? 'border-[#C89B3C] bg-[#C89B3C]/10 text-slate-900 dark:text-white font-bold'
                            : completed
                            ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 font-semibold'
                            : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          {completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span>{step}</span>
                        </div>
                        {isCurrent && (
                          <span className="text-[11px] font-semibold text-[#9A7222] dark:text-[#E5B84B]">
                            Tahap Aktif
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Remaining Balance */}
              <div className="rounded-2xl bg-[#0B1E3B] text-white p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-300">
                    Sisa Tagihan ({PAYMENT_STATUS_LABELS[data.paymentStatus]})
                  </p>
                  <p className="mt-0.5 text-xl font-bold font-mono tabular-nums text-[#E5B84B]">
                    {formatRupiah(data.remainingAmount)}
                  </p>
                </div>
                <div className="text-right text-xs font-mono tabular-nums text-slate-300">
                  <p>Total: {formatRupiah(data.totalAmount)}</p>
                  <p>Dibayar: {formatRupiah(data.paidAmount)}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
