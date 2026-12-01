'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  QrCode,
  Receipt,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import {
  ORDER_STATUS_STEPS,
  ROLE_LABELS,
  type NavTab,
  type Order,
  type OrderStatus,
} from '@/lib/types';
import { formatRupiah, getJakartaDayISO, toDateObj } from '@/lib/format';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onOpenScanner: () => void;
}

export function DashboardView({ onNavigate, onOpenScanner }: DashboardViewProps) {
  const { profile, tenantId, storeSettings, reportPendingSync } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [nowTs] = useState(() => Date.now());

  useEffect(() => {
    if (!tenantId) return;
    const q = query(
      collection(db, 'tenants', tenantId, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('dashboard_orders', snap.metadata.hasPendingWrites);
        const list: Order[] = snap.docs.map((d) => d.data() as Order);
        setOrders(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/orders`);
      }
    );
    return () => {
      reportPendingSync('dashboard_orders', false);
      unsub();
    };
  }, [tenantId, reportPendingSync]);

  const metrics = useMemo(() => {
    const todayDate = new Date(nowTs);
    const todayISO = getJakartaDayISO(todayDate);
    let omzetHariIni = 0;
    let orderMasukHariIni = 0;
    let orderSelesaiHariIni = 0;
    let totalPiutang = 0;

    const statusCounts: Record<OrderStatus, number> = {
      Diterima: 0,
      Dicuci: 0,
      Dikeringkan: 0,
      Disetrika: 0,
      'Siap Diambil': 0,
      Selesai: 0,
    };

    const dailyMap = new Map<string, { label: string; revenue: number; count: number }>();
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(nowTs - i * 86400_000);
      const iso = getJakartaDayISO(dt);
      const label = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'short',
        day: '2-digit',
      }).format(dt);
      dailyMap.set(iso, { label, revenue: 0, count: 0 });
    }

    for (const order of orders) {
      if (order.status in statusCounts) {
        statusCounts[order.status] += 1;
      }
      if (order.remainingAmount > 0 && order.paymentStatus !== 'lunas') {
        totalPiutang += order.remainingAmount;
      }

      const createdDate = toDateObj(order.createdAt) || todayDate;
      const dayIso = getJakartaDayISO(createdDate);

      if (dayIso === todayISO) {
        orderMasukHariIni += 1;
        omzetHariIni += order.paidAmount || 0;
        if (order.status === 'Selesai' || order.status === 'Siap Diambil') {
          orderSelesaiHariIni += 1;
        }
      }

      const bucket = dailyMap.get(dayIso);
      if (bucket) {
        bucket.revenue += order.totalAmount || 0;
        bucket.count += 1;
      }
    }

    const chartData = Array.from(dailyMap.entries()).map(([iso, val]) => ({
      iso,
      ...val,
    }));

    return {
      omzetHariIni,
      orderMasukHariIni,
      orderSelesaiHariIni,
      totalPiutang,
      statusCounts,
      chartData,
    };
  }, [orders, nowTs]);

  const role = profile?.role || 'kasir';
  const canCashier = role === 'owner' || role === 'admin' || role === 'kasir';
  const canManageCatalog = role === 'owner' || role === 'admin';

  const maxChartRev = Math.max(...metrics.chartData.map((d) => d.revenue), 100_000);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0B1E3B] via-[#122D59] to-[#0E2244] border border-[#C89B3C]/30 p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#E5B84B] tracking-wide">
            {storeSettings.name} · {storeSettings.branchName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Selamat Datang, {profile?.displayName || 'Tim LaundryPro'}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Peran aktif: <span className="font-semibold text-white">{ROLE_LABELS[role]}</span> · Ringkasan operasional realtime zona waktu WIB
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#E5B84B]" />
            Scan Nota QR
          </button>
          {canCashier && (
            <button
              type="button"
              onClick={() => onNavigate('kasir')}
              className="lp-btn-gold-3d inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#E5B84B] to-[#C89B3C] px-4 py-2.5 text-xs font-bold text-[#0B1E3B] whitespace-nowrap cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              Buat Order Baru
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pemasukan Hari Ini
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#0B1E3B] text-[#E5B84B] flex items-center justify-center lp-icon-3d">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {loading ? '...' : formatRupiah(metrics.omzetHariIni)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Total pembayaran diterima hari ini
          </p>
        </div>

        <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Order Masuk Hari Ini
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center lp-icon-3d">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {loading ? '...' : metrics.orderMasukHariIni}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Nota baru tercatat hari ini
          </p>
        </div>

        <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Siap &amp; Selesai Hari Ini
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center lp-icon-3d">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {loading ? '...' : metrics.orderSelesaiHariIni}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cucian selesai diproses hari ini
          </p>
        </div>

        <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Piutang Belum Lunas
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center lp-icon-3d">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {loading ? '...' : formatRupiah(metrics.totalPiutang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sisa tagihan DP &amp; bayar nanti
          </p>
        </div>
      </div>

      {/* Fiori-style Launchpad Quick Tiles */}
      <div>
        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-3">
          Akses Cepat Modul Operasional
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {canCashier && (
            <button
              type="button"
              onClick={() => onNavigate('kasir')}
              className="lp-tile-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 text-left flex flex-col justify-between min-h-[112px] cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-10 h-10 rounded-xl bg-[#0B1E3B] text-[#E5B84B] flex items-center justify-center lp-icon-3d">
                  <Receipt className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Kasir POS</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Transaksi &amp; Struk</p>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="lp-tile-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 text-left flex flex-col justify-between min-h-[112px] cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center lp-icon-3d">
                <ClipboardList className="w-5 h-5" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-bold text-slate-900 dark:text-white">Order &amp; Status</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {orders.filter((o) => o.status !== 'Selesai').length} antrean aktif
              </p>
            </div>
          </button>

          {canCashier && (
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="lp-tile-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 text-left flex flex-col justify-between min-h-[112px] cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center lp-icon-3d">
                  <Users className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Pelanggan</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Member &amp; Riwayat</p>
              </div>
            </button>
          )}

          {canManageCatalog && (
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="lp-tile-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 text-left flex flex-col justify-between min-h-[112px] cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center lp-icon-3d">
                  <Sparkles className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Layanan &amp; Harga</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tarif Kiloan &amp; Satuan</p>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Analytics Row: 7-Day Revenue Chart + Production Pipeline Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tren Nilai Transaksi 7 Hari Terakhir
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total nilai order masuk per hari (WIB)
              </p>
            </div>
            {hoveredDay && (
              <span className="text-xs font-mono font-semibold text-[#9A7222] dark:text-[#E5B84B] tabular-nums">
                {hoveredDay}
              </span>
            )}
          </div>

          <div className="h-52 flex items-end gap-2 sm:gap-3 pt-4 border-b border-slate-200 dark:border-slate-800">
            {metrics.chartData.map((d) => {
              const heightPct = Math.max(6, Math.round((d.revenue / maxChartRev) * 100));
              return (
                <div
                  key={d.iso}
                  onMouseEnter={() =>
                    setHoveredDay(`${d.label}: ${formatRupiah(d.revenue)} (${d.count} order)`)
                  }
                  onMouseLeave={() => setHoveredDay(null)}
                  className="flex-1 flex flex-col items-center justify-end h-full group"
                >
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mb-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {d.count}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full rounded-t-lg bg-gradient-to-t from-[#0B1E3B] via-[#1A4380] to-[#C89B3C] group-hover:brightness-110 transition-all shadow-sm"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex gap-2 sm:gap-3 pt-2">
            {metrics.chartData.map((d) => (
              <div
                key={d.iso}
                className="flex-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate"
              >
                {d.label}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Distribusi Status Produksi
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Jumlah nota pada setiap tahap pengerjaan
          </p>

          <div className="space-y-3">
            {ORDER_STATUS_STEPS.map((st) => {
              const count = metrics.statusCounts[st];
              const total = Math.max(orders.length, 1);
              const pct = Math.round((count / total) * 100);
              const barColor =
                st === 'Selesai'
                  ? 'bg-emerald-600'
                  : st === 'Siap Diambil'
                  ? 'bg-[#C89B3C]'
                  : 'bg-[#1D4ED8]';

              return (
                <div key={st} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{st}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {count} nota ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Latest Orders Table */}
      <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Transaksi Terbaru
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Menampilkan 6 order terakhir secara realtime
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-semibold text-[#1D4ED8] dark:text-[#E5B84B] hover:underline cursor-pointer"
          >
            Lihat Semua Order
          </button>
        </div>

        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Memuat data transaksi...
          </div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Belum ada order laundry tercatat
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Mulai buat transaksi pertama melalui menu Kasir POS.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-[#091529] text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 text-left font-semibold">Nomor Nota</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Pelanggan</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Status</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Total</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Sisa Tagihan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.slice(0, 6).map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => onNavigate('orders')}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {o.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200">
                      {o.customerName}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-semibold text-blue-700 dark:text-sky-400">
                      {o.status}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatRupiah(o.totalAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {formatRupiah(o.remainingAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
