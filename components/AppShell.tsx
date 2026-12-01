'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ClipboardList,
  CloudOff,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from './FirebaseAuthProvider';
import { useTheme } from './ThemeProvider';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { PWAInstallButton } from './PWAInstallButton';
import { ReceiptModal } from './ReceiptModal';
import { ScannerModal } from './ScannerModal';
import { ROLE_LABELS, type NavTab, type Order, type UserRole } from '@/lib/types';

function ViewLoader() {
  return (
    <div className="rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
      Memuat modul...
    </div>
  );
}

function retryImport<T>(loader: () => Promise<T>): Promise<T> {
  return loader().catch(
    () =>
      new Promise<T>((resolve, reject) => {
        window.setTimeout(() => {
          loader().then(resolve, reject);
        }, 300);
      })
  );
}

const DashboardView = dynamic(
  () => retryImport(() => import('./views/DashboardView').then((m) => m.DashboardView)),
  { ssr: false, loading: () => <ViewLoader /> }
);
const KasirPOSView = dynamic(
  () => retryImport(() => import('./views/KasirPOSView').then((m) => m.KasirPOSView)),
  { ssr: false, loading: () => <ViewLoader /> }
);
const OrdersView = dynamic(
  () => retryImport(() => import('./views/OrdersView').then((m) => m.OrdersView)),
  { ssr: false, loading: () => <ViewLoader /> }
);
const CustomersView = dynamic(
  () => retryImport(() => import('./views/CustomersView').then((m) => m.CustomersView)),
  { ssr: false, loading: () => <ViewLoader /> }
);
const ServicesView = dynamic(
  () => retryImport(() => import('./views/ServicesView').then((m) => m.ServicesView)),
  { ssr: false, loading: () => <ViewLoader /> }
);
const UsersView = dynamic(
  () => retryImport(() => import('./views/UsersView').then((m) => m.UsersView)),
  { ssr: false, loading: () => <ViewLoader /> }
);
const SettingsView = dynamic(
  () => retryImport(() => import('./views/SettingsView').then((m) => m.SettingsView)),
  { ssr: false, loading: () => <ViewLoader /> }
);

interface NavItem {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Beranda',
    icon: LayoutDashboard,
    roles: ['owner', 'admin', 'kasir', 'produksi', 'kurir'],
  },
  {
    id: 'kasir',
    label: 'Kasir POS',
    shortLabel: 'Kasir',
    icon: Receipt,
    roles: ['owner', 'admin', 'kasir'],
  },
  {
    id: 'orders',
    label: 'Order & Status',
    shortLabel: 'Order',
    icon: ClipboardList,
    roles: ['owner', 'admin', 'kasir', 'produksi', 'kurir'],
  },
  {
    id: 'customers',
    label: 'Pelanggan',
    shortLabel: 'Pelanggan',
    icon: Users,
    roles: ['owner', 'admin', 'kasir'],
  },
  {
    id: 'services',
    label: 'Layanan & Harga',
    shortLabel: 'Layanan',
    icon: Sparkles,
    roles: ['owner', 'admin', 'kasir'],
  },
  {
    id: 'users',
    label: 'Pengguna & Peran',
    shortLabel: 'Peran',
    icon: ShieldCheck,
    roles: ['owner', 'admin'],
  },
  {
    id: 'settings',
    label: 'Pengaturan Toko',
    shortLabel: 'Toko',
    icon: Settings,
    roles: ['owner', 'admin'],
  },
];

export function AppShell() {
  const {
    profile,
    tenantId,
    storeSettings,
    pendingInvite,
    hasPendingSync,
    signOutUser,
    acceptPendingInvite,
    dismissPendingInvite,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedQuery, setScannedQuery] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);

  const userRole: UserRole = profile?.role || 'kasir';

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(userRole)),
    [userRole]
  );

  // Ensure activeTab stays permitted for user role
  const currentTab: NavTab = visibleNavItems.some((i) => i.id === activeTab)
    ? activeTab
    : visibleNavItems[0]?.id || 'dashboard';

  const handleScanDetected = (code: string) => {
    setScannerOpen(false);
    setScannedQuery(code);
    setActiveTab('orders');
  };

  const handleAcceptInvite = async () => {
    setInviteBusy(true);
    try {
      await acceptPendingInvite();
    } finally {
      setInviteBusy(false);
    }
  };

  const handleDismissInvite = async () => {
    setInviteBusy(true);
    try {
      await dismissPendingInvite();
    } finally {
      setInviteBusy(false);
    }
  };

  // Bottom bar displays up to 4 top destinations + Menu button if more exist
  const mobileBottomItems = visibleNavItems.slice(0, 4);

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] dark:bg-[#071122] text-slate-900 dark:text-slate-100">
      {/* Enterprise Shell Bar (Top) */}
      <header className="no-print sticky top-0 z-30 h-14 md:h-16 bg-[#0B1E3B] text-white border-b border-[#C89B3C]/25 shadow-md px-3 sm:px-6 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Title + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden p-2 -ml-1 rounded-xl hover:bg-white/10 cursor-pointer"
            aria-label="Buka menu navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            Laundry<span className="text-[#E5B84B]">Pro</span>
          </span>
        </div>

        {/* Zone 2: Real Connectivity / Offline / Sync Status */}
        <div className="flex items-center gap-2 text-xs font-medium shrink-0">
          {!isOnline ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-amber-200 whitespace-nowrap">
              <CloudOff className="w-3.5 h-3.5" />
              <span>Offline</span>
            </span>
          ) : hasPendingSync ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-sky-200 whitespace-nowrap">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Menunggu Sinkron</span>
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-emerald-200 whitespace-nowrap">
              <Wifi className="w-3.5 h-3.5" />
              <span>Online</span>
            </span>
          )}
        </div>

        {/* Zone 3: Primary Actions & Profile */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#E5B84B]" />
            <span>Scan Nota</span>
          </button>

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white transition-colors cursor-pointer"
            aria-label="Ubah mode terang atau gelap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-white/15">
            <div className="text-right leading-tight">
              <p className="text-xs font-semibold truncate max-w-[130px]">{profile?.displayName}</p>
              <p className="text-[10px] text-[#E5B84B]">{ROLE_LABELS[userRole]}</p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout: Desktop Sidebar + Viewport */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {/* Desktop & Tablet Sidebar */}
        <aside className="no-print hidden md:flex md:w-64 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B172B] p-4">
          <div className="space-y-1.5">
            <div className="px-3 py-2 mb-2 rounded-xl bg-slate-50 dark:bg-[#081122] border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {storeSettings.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {storeSettings.branchName}
              </p>
            </div>

            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0B1E3B] text-white shadow-md'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#E5B84B]' : 'text-slate-400 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="px-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {profile?.displayName}
              </p>
              <p className="text-[11px] text-[#9A7222] dark:text-[#E5B84B] font-semibold">
                {ROLE_LABELS[userRole]}
              </p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="w-full flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Keluar Akun
            </button>
          </div>
        </aside>

        {/* Active Module Content */}
        <main className="no-print flex-1 min-w-0 p-4 sm:p-6 pb-24 md:pb-8">
          {pendingInvite && (
            <div className="mb-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Undangan Bergabung ke Toko: {pendingInvite.storeName}
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                  Anda diundang sebagai <strong>{ROLE_LABELS[pendingInvite.role]}</strong> ({pendingInvite.branchName}). Menerima undangan akan memindahkan sesi aktif Anda ke toko tersebut.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={inviteBusy}
                  onClick={handleDismissInvite}
                  className="rounded-xl border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  disabled={inviteBusy}
                  onClick={handleAcceptInvite}
                  className="lp-btn-3d rounded-xl bg-[#0B1E3B] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  {inviteBusy ? 'Memproses...' : 'Gabung Tim Toko'}
                </button>
              </div>
            </div>
          )}

          <div key={tenantId || 'default'}>
            {currentTab === 'dashboard' && (
              <DashboardView
                onNavigate={setActiveTab}
                onOpenScanner={() => setScannerOpen(true)}
              />
            )}
            {currentTab === 'kasir' && (
              <KasirPOSView onOrderCreated={(ord) => setReceiptOrder(ord)} />
            )}
            {currentTab === 'orders' && (
              <OrdersView
                scannedQuery={scannedQuery}
                onClearScannedQuery={() => setScannedQuery('')}
                onOpenScanner={() => setScannerOpen(true)}
                onPrintOrder={(ord) => setReceiptOrder(ord)}
              />
            )}
            {currentTab === 'customers' && <CustomersView />}
            {currentTab === 'services' && <ServicesView />}
            {currentTab === 'users' && <UsersView />}
            {currentTab === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Compact <= 15% height) */}
      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-[#0B172B]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center px-1">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer ${
                isActive
                  ? 'text-[#0B1E3B] dark:text-[#E5B84B]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-0.5 truncate max-w-[60px]">
                {item.shortLabel}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center min-h-[44px] py-1 text-slate-500 dark:text-slate-400 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5">Lainnya</span>
        </button>
      </nav>

      {/* Mobile Full Drawer */}
      {mobileMenuOpen && (
        <div className="no-print md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex">
          <div className="w-72 bg-white dark:bg-[#0B172B] h-full p-5 flex flex-col justify-between shadow-2xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="text-lg font-bold text-[#0B1E3B] dark:text-white">
                  Laundry<span className="text-[#C89B3C]">Pro</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold cursor-pointer ${
                        isActive
                          ? 'bg-[#0B1E3B] text-white'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? 'text-[#E5B84B]' : ''}`} />
                      {item.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setScannerOpen(true);
                  }}
                  className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-[#C89B3C]" />
                  Scan Nota QR / Barcode
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {profile?.displayName}
                </p>
                <p className="text-xs text-[#9A7222] dark:text-[#E5B84B]">
                  {ROLE_LABELS[userRole]}
                </p>
              </div>
              <button
                type="button"
                onClick={signOutUser}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Receipt Preview & Print Modal */}
      <ReceiptModal
        order={receiptOrder}
        storeSettings={storeSettings}
        onClose={() => setReceiptOrder(null)}
      />

      {/* Camera QR / Barcode Scanner Modal */}
      <ScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleScanDetected}
      />
    </div>
  );
}
