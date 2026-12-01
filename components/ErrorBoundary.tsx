'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan tak terduga pada sistem.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.errorMessage;
      if (
        friendlyMsg.includes('ChunkLoadError') ||
        friendlyMsg.includes('Loading chunk')
      ) {
        friendlyMsg =
          'Versi aplikasi telah diperbarui di server. Klik tombol di bawah untuk memuat ulang modul terbaru.';
      } else {
        try {
          const parsed = JSON.parse(this.state.errorMessage);
          if (parsed && parsed.error) {
            friendlyMsg = `Akses data ditolak atau gagal (${parsed.operationType} pada ${parsed.path || 'sistem'}): ${parsed.error}`;
          }
        } catch {
          // non-json error message
        }
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-[#071122] p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Gangguan Memuat Aplikasi
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {friendlyMsg}
            </p>
            <button
              onClick={async () => {
                try {
                  if ('caches' in window) {
                    const keys = await caches.keys();
                    await Promise.all(keys.map((k) => caches.delete(k)));
                  }
                } catch {
                  // ignore
                }
                window.location.reload();
              }}
              className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] text-white py-2.5 px-4 text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
