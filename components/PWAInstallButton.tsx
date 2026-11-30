'use client';

import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="lp-btn-gold-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#E5B84B] to-[#C89B3C] px-3.5 py-2 text-xs font-semibold text-[#0B1E3B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B]"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Instal' : 'Instal Aplikasi'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/50 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 px-3 py-2 text-xs font-semibold text-[#9A7222] dark:text-[#E5B84B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Instal LaundryPro ke layar utama perangkat"
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Instal' : 'Instal Aplikasi'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Instal LaundryPro sebagai Aplikasi
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Jalankan langsung dari layar utama dengan dukungan mode offline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Tutup panduan instalasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              {isIOS ? (
                <ol className="list-decimal pl-5 space-y-2">
                  <li>
                    Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                  </li>
                  <li>
                    Ketuk <strong>Tambah</strong> untuk memasang LaundryPro.
                  </li>
                </ol>
              ) : (
                <ol className="list-decimal pl-5 space-y-2">
                  <li>
                    Buka menu browser (ikon titik tiga di pojok kanan atas Chrome/Edge).
                  </li>
                  <li>
                    Pilih <strong>Instal LaundryPro</strong> atau <strong>Tambahkan ke Layar Utama</strong>.
                  </li>
                  <li>
                    Jika dibuka melalui pratinjau tersemat, buka URL aplikasi di tab browser penuh agar ikon instal otomatis muncul.
                  </li>
                </ol>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
