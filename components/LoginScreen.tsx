'use client';

import React from 'react';
import {
  Clock,
  LogOut,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAuth } from './FirebaseAuthProvider';
import { useTheme } from './ThemeProvider';
import { PWAInstallButton } from './PWAInstallButton';
import { BOOTSTRAP_OWNER_EMAIL } from '@/lib/types';

function Washer3DIllustration() {
  return (
    <div className="lp-washer-scene flex items-center justify-center py-6">
      <div className="lp-washer-cabinet relative w-64 h-80 rounded-[32px] bg-gradient-to-br from-[#193A6E] via-[#0E2447] to-[#08152B] border border-[#E5B84B]/40 p-5 flex flex-col justify-between">
        {/* Top Control Panel */}
        <div className="flex items-center justify-between rounded-2xl bg-[#071326]/90 border border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-3 w-10 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C89B3C]" />
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
          </div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-b from-[#E5B84B] to-[#9A7222] border-2 border-[#FFF1C2]/50 shadow-inner flex items-center justify-center">
            <div className="w-1 h-3 rounded-full bg-[#0B1E3B] -translate-y-0.5" />
          </div>
        </div>

        {/* 3D Drum Porthole */}
        <div className="relative mx-auto w-44 h-44 rounded-full bg-gradient-to-br from-[#F4D582] via-[#C89B3C] to-[#7D5B14] p-2.5 shadow-2xl">
          <div className="w-full h-full rounded-full bg-[#061021] p-2.5 shadow-inner">
            <div className="relative w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-[#0A1E3D] to-[#061224] border border-sky-400/30">
              {/* Rotating Drum Inner Ring */}
              <div className="lp-washer-drum-spin absolute inset-2 rounded-full border-2 border-dashed border-sky-300/25 flex items-center justify-center">
                <div className="w-4 h-4 rounded-full bg-[#E5B84B]/70 translate-x-9 -translate-y-4" />
                <div className="w-3 h-3 rounded-full bg-sky-300/75 -translate-x-8 translate-y-5" />
              </div>

              {/* Swirling Water Wave */}
              <div className="lp-washer-water-swirl absolute -bottom-3 -left-3 -right-3 h-20 rounded-t-[45%] bg-gradient-to-t from-blue-600/90 via-sky-500/70 to-sky-300/40 backdrop-blur-xs" />

              {/* Specular Glass Highlight */}
              <div className="pointer-events-none absolute top-2 left-3 w-12 h-6 rounded-full bg-white/20 -rotate-25 blur-[1px]" />
            </div>
          </div>
        </div>

        {/* Lower Metallic Foot Strip */}
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="h-2 w-16 rounded-full bg-white/10" />
          <div className="h-3 w-6 rounded-md bg-[#E5B84B]/40 border border-[#E5B84B]/40" />
        </div>
      </div>
    </div>
  );
}

export function LoginScreen() {
  const { firebaseUser, profile, authError, signInWithGoogle, signOutUser } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // Signed in but waiting Owner approval or suspended
  if (firebaseUser && profile && profile.status !== 'approved') {
    const isSuspended = profile.status === 'suspended';
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F1F5F9] dark:bg-[#071122] p-4 sm:p-6">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <div className="text-xl font-bold tracking-tight text-[#0B1E3B] dark:text-white whitespace-nowrap">
            Laundry<span className="text-[#C89B3C]">Pro</span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1B33] p-2.5 text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="Ubah tema terang atau gelap"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="max-w-lg w-full mx-auto my-8">
          <div className="lp-card-3d rounded-3xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-7 sm:p-8 text-center">
            <div
              className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center ${
                isSuspended
                  ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
              }`}
            >
              {isSuspended ? <ShieldAlert className="w-7 h-7" /> : <Clock className="w-7 h-7" />}
            </div>

            <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
              {isSuspended ? 'Akses Akun Dinonaktifkan' : 'Menunggu Persetujuan Owner'}
            </h1>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isSuspended
                ? 'Akun Anda saat ini berstatus nonaktif. Hubungi Owner atau Admin toko laundry untuk mengaktifkan kembali akses Anda.'
                : 'Akun Google Anda telah terdaftar dan sedang menunggu persetujuan serta penetapan peran oleh Owner.'}
            </p>

            <div className="mt-5 rounded-2xl bg-slate-50 dark:bg-[#081326] border border-slate-200 dark:border-slate-800 p-4 text-left text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Nama Akun</span>
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {profile.displayName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Email Google</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                  {profile.email}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Email Owner Utama</span>
                <span className="font-mono text-[#9A7222] dark:text-[#E5B84B] truncate">
                  {BOOTSTRAP_OWNER_EMAIL}
                </span>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Halaman ini diperbarui secara otomatis begitu Owner menyetujui akun Anda.
            </p>

            <button
              type="button"
              onClick={signOutUser}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 py-2.5 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Keluar dari Akun
            </button>
          </div>
        </main>

        <footer className="text-center text-xs text-slate-500 dark:text-slate-400">
          LaundryPro · Sistem Manajemen Operasional Laundry
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] dark:bg-[#071122]">
      {/* Clean Enterprise Header */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#0B1E3B]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="text-xl font-bold tracking-tight text-[#0B1E3B] dark:text-white whitespace-nowrap shrink-0">
            Laundry<span className="text-[#C89B3C]">Pro</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1B33] p-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Ubah tema terang atau gelap"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Showcase Card with 3D Animated Washer */}
          <div className="lg:col-span-7 rounded-3xl bg-gradient-to-br from-[#0B1E3B] via-[#102A52] to-[#081427] border border-[#C89B3C]/30 p-7 sm:p-10 text-white shadow-2xl flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#E5B84B]">
                SISTEM OPERASIONAL TOKO LAUNDRY
              </p>
              <h1 className="mt-3 text-3xl sm:text-4xl font-bold leading-tight text-balance">
                Kendali Penuh Kasir, Produksi, dan Pelacakan Nota Realtime
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Dirancang untuk operasional toko laundry modern dengan kasir POS offline-siap,
                cetak struk thermal 58/80 mm &amp; A4, serta halaman cek status QR untuk pelanggan.
              </p>
            </div>

            <Washer3DIllustration />

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/10 text-xs">
              <div>
                <p className="font-semibold text-[#E5B84B]">Kasir POS</p>
                <p className="mt-0.5 text-slate-300">Kiloan, Satuan &amp; Express</p>
              </div>
              <div>
                <p className="font-semibold text-[#E5B84B]">Mode Offline</p>
                <p className="mt-0.5 text-slate-300">Nota unik bebas bentrok</p>
              </div>
              <div>
                <p className="font-semibold text-[#E5B84B]">Cek QR Publik</p>
                <p className="mt-0.5 text-slate-300">Status &amp; tagihan realtime</p>
              </div>
            </div>
          </div>

          {/* Right Sign-In Card */}
          <div className="lg:col-span-5 lp-card-3d rounded-3xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-[#0B1E3B] text-[#E5B84B] flex items-center justify-center lp-icon-3d">
                <ShieldCheck className="w-6 h-6" />
              </div>

              <h2 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">
                Masuk ke Workspace
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Gunakan akun Google Anda untuk mengakses dasbor sesuai peran (Owner, Admin, Kasir,
                Petugas Produksi, atau Kurir).
              </p>

              {authError && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={signInWithGoogle}
                className="lp-btn-3d mt-6 w-full flex items-center justify-center gap-3 rounded-2xl bg-[#0B1E3B] hover:bg-[#13315C] py-3.5 px-5 text-sm font-semibold text-white cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-2H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.5 7.4l3.2 2.3C7.6 7.6 9.6 6.1 12 6.1c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.4z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.6c2.5 0 4.7-.8 6.3-2.3l-3-2.5c-.8.6-1.9 1-3.3 1-2.5 0-4.6-1.7-5.4-4l-3.2 2.5C5 19.3 8.2 21.6 12 21.6z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.2 12.2c0-.6-.1-1.1-.2-2H12v3.9h5.5c-.3 1.3-1.1 2.4-2.2 3.1l3 2.5c1.8-1.6 2.9-4.1 2.9-7.5z"
                  />
                </svg>
                <span>Masuk dengan Google</span>
              </button>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#C89B3C] shrink-0 mt-0.5" />
                <span>
                  Owner pertama otomatis aktif untuk email{' '}
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    {BOOTSTRAP_OWNER_EMAIL}
                  </strong>
                  . Pengguna baru lainnya menunggu persetujuan Owner.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
