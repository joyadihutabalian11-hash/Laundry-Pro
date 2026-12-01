'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useAuth } from '@/components/FirebaseAuthProvider';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import type {
  Customer,
  LaundryService,
  Order,
  OrderItem,
  PaymentMethod,
  PaymentStatus,
  ServiceCategory,
} from '@/lib/types';
import {
  compressImageToBase64,
  formatRupiah,
  generateDocId,
  generateInvoiceNumber,
  generatePublicToken,
  getEstimatedDatetimeLocal,
} from '@/lib/format';

interface KasirPOSViewProps {
  onOrderCreated: (order: Order) => void;
}

export function KasirPOSView({ onOrderCreated }: KasirPOSViewProps) {
  const { profile, tenantId, storeSettings, reportPendingSync } = useAuth();
  const isOnline = useOnlineStatus();

  const [services, setServices] = useState<LaundryService[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [catFilter, setCatFilter] = useState<'all' | ServiceCategory>('all');
  const [svcSearch, setSvcSearch] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // Quick New Customer inline modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');

  // Cart & Checkout
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [depositUsed, setDepositUsed] = useState('0');
  const [paymentMode, setPaymentMode] = useState<'lunas' | 'dp' | 'nanti'>('lunas');
  const [dpAmount, setDpAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [estimatedLocal, setEstimatedLocal] = useState(() => getEstimatedDatetimeLocal(48));
  const [estimatedTouched, setEstimatedTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [conditionPhotoBase64, setConditionPhotoBase64] = useState('');
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    const svcQ = query(
      collection(db, 'tenants', tenantId, 'services'),
      orderBy('name', 'asc'),
      limit(80)
    );
    const custQ = query(
      collection(db, 'tenants', tenantId, 'customers'),
      orderBy('updatedAt', 'desc'),
      limit(80)
    );

    const unsubSvc = onSnapshot(
      svcQ,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('pos_services', snap.metadata.hasPendingWrites);
        setServices(snap.docs.map((d) => d.data() as LaundryService).filter((s) => s.isActive));
        setLoadingData(false);
      },
      (err) => {
        setLoadingData(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/services`);
      }
    );

    const unsubCust = onSnapshot(
      custQ,
      { includeMetadataChanges: true },
      (snap) => {
        reportPendingSync('pos_customers', snap.metadata.hasPendingWrites);
        setCustomers(snap.docs.map((d) => d.data() as Customer));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/customers`)
    );

    return () => {
      reportPendingSync('pos_services', false);
      reportPendingSync('pos_customers', false);
      unsubSvc();
      unsubCust();
    };
  }, [tenantId, reportPendingSync]);

  const syncEstimatedFromCart = (nextCart: OrderItem[]) => {
    if (estimatedTouched || nextCart.length === 0) return;
    let maxHours = 24;
    for (const item of nextCart) {
      const svc = services.find((s) => s.id === item.serviceId);
      if (svc && svc.estimatedHours > maxHours) {
        maxHours = svc.estimatedHours;
      }
      if (svc && item.category === 'express' && nextCart.length === 1) {
        maxHours = svc.estimatedHours;
      }
    }
    if (nextCart.every((i) => i.category === 'express')) {
      maxHours = Math.max(
        ...nextCart.map((i) => services.find((s) => s.id === i.serviceId)?.estimatedHours || 6)
      );
    }
    setEstimatedLocal(getEstimatedDatetimeLocal(maxHours));
  };

  const addServiceToCart = (svc: LaundryService) => {
    setErrorMsg(null);
    const existing = cart.find((i) => i.serviceId === svc.id);
    const nextCart: OrderItem[] = existing
      ? cart.map((i) =>
          i.serviceId === svc.id
            ? { ...i, qty: i.qty + 1, subtotal: Math.round((i.qty + 1) * i.price) }
            : i
        )
      : [
          ...cart,
          {
            serviceId: svc.id,
            serviceName: svc.name,
            category: svc.category,
            unit: svc.unit,
            qty: 1,
            price: svc.price,
            subtotal: svc.price,
          },
        ];
    setCart(nextCart);
    syncEstimatedFromCart(nextCart);
  };

  const updateItemQty = (serviceId: string, nextQty: number) => {
    let nextCart: OrderItem[];
    if (nextQty <= 0) {
      nextCart = cart.filter((i) => i.serviceId !== serviceId);
    } else {
      const cleanQty = Math.round(nextQty * 100) / 100;
      nextCart = cart.map((i) =>
        i.serviceId === serviceId
          ? { ...i, qty: cleanQty, subtotal: Math.round(cleanQty * i.price) }
          : i
      );
    }
    setCart(nextCart);
    syncEstimatedFromCart(nextCart);
  };

  const totals = useMemo(() => {
    const subtotal = cart.reduce((acc, item) => acc + item.subtotal, 0);
    const disc = Math.max(0, Number(discountAmount) || 0);
    const dep = Math.max(0, Number(depositUsed) || 0);
    const totalAmount = Math.max(0, subtotal - disc - dep);

    let paidAmount = 0;
    let paymentStatus: PaymentStatus = 'belum_bayar';
    if (paymentMode === 'lunas') {
      paidAmount = totalAmount;
      paymentStatus = 'lunas';
    } else if (paymentMode === 'dp') {
      paidAmount = Math.min(totalAmount, Math.max(0, Number(dpAmount) || 0));
      paymentStatus = paidAmount >= totalAmount ? 'lunas' : paidAmount > 0 ? 'dp' : 'belum_bayar';
    } else {
      paidAmount = 0;
      paymentStatus = totalAmount === 0 ? 'lunas' : 'belum_bayar';
    }

    const remainingAmount = Math.max(0, totalAmount - paidAmount);
    return { subtotal, disc, dep, totalAmount, paidAmount, remainingAmount, paymentStatus };
  }, [cart, discountAmount, depositUsed, paymentMode, dpAmount]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToBase64(file, 720, 260_000, 'image/jpeg');
      setConditionPhotoBase64(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto pakaian.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleCreateQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCustName.trim();
    const trimmedPhone = newCustPhone.trim();
    if (!trimmedName || trimmedPhone.length < 5) {
      setErrorMsg('Nama dan nomor HP pelanggan baru minimal 5 digit wajib diisi.');
      return;
    }

    if (!tenantId) {
      setErrorMsg('Workspace toko belum siap.');
      return;
    }

    const id = generateDocId('cust');
    const newCust: Customer = {
      id,
      name: trimmedName,
      phone: trimmedPhone,
      address: newCustAddress.trim().slice(0, 300),
      notes: '',
      memberPoints: 0,
      totalOrders: 0,
      totalSpent: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'tenants', tenantId, 'customers', id), {
        ...newCust,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isOnline) {
        await batch.commit();
      } else {
        batch.commit().catch((err) => console.error('Offline customer sync error:', err));
      }

      setSelectedCustomer(newCust);
      setQuickCustOpen(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustAddress('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}/customers/${id}`);
    }
  };

  const handleSubmitOrder = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedCustomer) {
      setErrorMsg('Pilih pelanggan terlebih dahulu atau tambahkan pelanggan baru.');
      return;
    }
    if (cart.length === 0) {
      setErrorMsg('Pilih minimal 1 layanan laundry sebelum membuat nota.');
      return;
    }
    if (paymentMode === 'dp' && totals.paidAmount <= 0) {
      setErrorMsg('Masukkan nominal DP lebih dari Rp 0 atau pilih Bayar Nanti.');
      return;
    }
    if (!profile || !tenantId) {
      setErrorMsg('Sesi kasir atau workspace toko tidak valid.');
      return;
    }

    setSubmitting(true);
    try {
      const orderId = generateDocId('ord');
      const invoiceNumber = generateInvoiceNumber();
      const publicToken = generatePublicToken(24);
      const estimatedISO = new Date(estimatedLocal).toISOString();
      const effectiveMethod: PaymentMethod = paymentMode === 'nanti' ? 'belum_pilih' : paymentMethod;
      const offlineFlag = !isOnline;

      const orderPayload = {
        id: orderId,
        invoiceNumber,
        publicToken,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name.slice(0, 120),
        customerPhone: selectedCustomer.phone.slice(0, 30),
        items: cart.slice(0, 50),
        subtotal: totals.subtotal,
        discountAmount: totals.disc,
        depositUsed: totals.dep,
        totalAmount: totals.totalAmount,
        paidAmount: totals.paidAmount,
        remainingAmount: totals.remainingAmount,
        paymentStatus: totals.paymentStatus,
        paymentMethod: effectiveMethod,
        status: 'Diterima' as const,
        estimatedDoneAt: estimatedISO,
        notes: notes.trim().slice(0, 1000),
        conditionPhotoBase64,
        createdByUid: profile.uid,
        createdByName: (profile.displayName || profile.email || 'Kasir').slice(0, 120),
        isOfflineCreated: offlineFlag,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const publicPayload = {
        token: publicToken,
        tenantId,
        orderId,
        invoiceNumber,
        storeName: (storeSettings.name || 'LaundryPro').slice(0, 120),
        status: 'Diterima' as const,
        estimatedDoneAt: estimatedISO,
        totalAmount: totals.totalAmount,
        paidAmount: totals.paidAmount,
        remainingAmount: totals.remainingAmount,
        paymentStatus: totals.paymentStatus,
        updatedAt: serverTimestamp(),
      };

      const earnedPoints = Math.floor(totals.totalAmount / 10_000);
      const batch = writeBatch(db);
      batch.set(doc(db, 'tenants', tenantId, 'orders', orderId), orderPayload);
      batch.set(doc(db, 'publicOrderStatus', publicToken), publicPayload);
      batch.update(doc(db, 'tenants', tenantId, 'customers', selectedCustomer.id), {
        memberPoints: increment(earnedPoints),
        totalOrders: increment(1),
        totalSpent: increment(totals.totalAmount),
        updatedAt: serverTimestamp(),
      });

      if (isOnline) {
        await batch.commit();
      } else {
        batch.commit().catch((err) => console.error('Offline order sync error:', err));
      }

      setSelectedCustomer((prev) =>
        prev
          ? {
              ...prev,
              memberPoints: (prev.memberPoints || 0) + earnedPoints,
              totalOrders: (prev.totalOrders || 0) + 1,
              totalSpent: (prev.totalSpent || 0) + totals.totalAmount,
            }
          : null
      );

      const previewOrder: Order = {
        ...orderPayload,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      setCart([]);
      setDiscountAmount('0');
      setDepositUsed('0');
      setDpAmount('0');
      setNotes('');
      setConditionPhotoBase64('');
      setEstimatedTouched(false);
      setSuccessMsg(
        offlineFlag
          ? `Nota ${invoiceNumber} tersimpan secara offline dan siap dicetak. Akan sinkron otomatis saat online.`
          : `Nota ${invoiceNumber} berhasil disimpan!`
      );
      onOrderCreated(previewOrder);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tenants/${tenantId}/orders`);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredServices = services.filter((s) => {
    if (catFilter !== 'all' && s.category !== catFilter) return false;
    if (svcSearch.trim()) {
      return s.name.toLowerCase().includes(svcSearch.toLowerCase());
    }
    return true;
  });

  const filteredCustomers = customers.filter((c) => {
    if (!custSearch.trim()) return true;
    const q = custSearch.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Kasir (Point of Sale)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Buat order kiloan/satuan/express, atur pembayaran, dan cetak struk {isOnline ? '' : '· Mode Offline Aktif'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-semibold text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Customer Selection + Service Catalog */}
        <div className="lg:col-span-7 space-y-4">
          {/* Customer Picker Card */}
          <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                1. Pilih Pelanggan
              </h2>
              <button
                type="button"
                onClick={() => setQuickCustOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] hover:bg-[#13315C] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#E5B84B]" />
                Pelanggan Baru
              </button>
            </div>

            {selectedCustomer ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#091529] border border-[#C89B3C]/50 p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedCustomer.name}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {selectedCustomer.phone} · {selectedCustomer.memberPoints || 0} Poin Member
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Ganti
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Cari nama atau nomor HP pelanggan..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081326] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {filteredCustomers.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500 text-center">
                      Tidak ada pelanggan cocok. Klik &ldquo;Pelanggan Baru&rdquo; untuk mendaftarkan.
                    </p>
                  ) : (
                    filteredCustomers.slice(0, 12).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCustomer(c)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {c.name}
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {c.phone}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Services Picker Card */}
          <div className="lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Pilih Layanan Laundry
              </h2>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={svcSearch}
                  onChange={(e) => setSvcSearch(e.target.value)}
                  placeholder="Cari layanan..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081326] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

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
                  onClick={() => setCatFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    catFilter === tab.id
                      ? 'bg-[#0B1E3B] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {loadingData ? (
              <p className="py-8 text-center text-xs text-slate-500">Memuat layanan...</p>
            ) : filteredServices.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada layanan aktif. Tambahkan di menu Layanan &amp; Harga.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredServices.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => addServiceToCart(svc)}
                    className="lp-tile-3d rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#091529] p-3.5 text-left flex flex-col justify-between cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {svc.name}
                      </span>
                      <span className="text-[11px] font-medium capitalize text-slate-500 dark:text-slate-400 shrink-0">
                        {svc.category}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between">
                      <span className="text-sm font-mono font-bold text-[#0B1E3B] dark:text-[#E5B84B] tabular-nums">
                        {formatRupiah(svc.price)}/{svc.unit}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Est. {svc.estimatedHours} jam
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Cart & Payment Checkout */}
        <div className="lg:col-span-5 lp-card-3d rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#C89B3C]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Keranjang Nota ({cart.length} item)
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Ketuk layanan di sebelah kiri untuk menambahkan ke nota.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {cart.map((item) => {
                const step = item.unit === 'kg' ? 0.5 : 1;
                return (
                  <div
                    key={item.serviceId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.serviceName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatRupiah(item.price)} / {item.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.serviceId, item.qty - step)}
                        className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        step={step}
                        min={0.1}
                        value={item.qty}
                        onChange={(e) => updateItemQty(item.serviceId, Number(e.target.value))}
                        className="w-14 text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] py-1 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.serviceId, item.qty + step)}
                        className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.serviceId, 0)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Discount & Deposit */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Diskon (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Potong Deposit (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={depositUsed}
                onChange={(e) => setDepositUsed(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Estimasi & Catatan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Estimasi Selesai (WIB)
              </label>
              <input
                type="datetime-local"
                value={estimatedLocal}
                onChange={(e) => {
                  setEstimatedTouched(true);
                  setEstimatedLocal(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Foto Kondisi Pakaian
              </label>
              <label className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#C89B3C]" />
                {compressingPhoto
                  ? 'Mengompres...'
                  : conditionPhotoBase64
                  ? 'Foto Terlampir'
                  : 'Ambil / Upload Foto'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <input
              type="text"
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan kondisi pakaian (misal: noda tinta di kerah, kancing lepas)..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {/* Payment Options */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#091529]">
              {([
                { id: 'lunas', label: 'Bayar Lunas' },
                { id: 'dp', label: 'Bayar DP' },
                { id: 'nanti', label: 'Bayar Nanti' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id)}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    paymentMode === m.id
                      ? 'bg-[#0B1E3B] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {paymentMode === 'dp' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Nominal DP Dibayar (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  max={totals.totalAmount}
                  value={dpAmount}
                  onChange={(e) => setDpAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>
            )}

            {paymentMode !== 'nanti' && (
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'tunai', label: 'Tunai' },
                    { id: 'transfer', label: 'Transfer' },
                    { id: 'qris', label: 'QRIS' },
                  ] as const).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold cursor-pointer ${
                        paymentMethod === pm.id
                          ? 'border-[#C89B3C] bg-[#C89B3C]/15 text-[#9A7222] dark:text-[#E5B84B]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {pm.id === 'qris' ? <QrCode className="w-3.5 h-3.5" /> : <CreditCard className="w-3.5 h-3.5" />}
                      {pm.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'qris' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091529] p-3 text-center">
                    {storeSettings.qrisImageBase64 ? (
                      <div className="space-y-1.5">
                        <img
                          src={storeSettings.qrisImageBase64}
                          alt="Kode QRIS Toko"
                          className="mx-auto max-h-44 rounded-lg object-contain bg-white p-1"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tunjukkan QRIS di atas kepada pelanggan untuk pembayaran
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Gambar QRIS belum diunggah. Owner dapat mengunggahnya di menu Pengaturan Toko.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Grand Total & Submit */}
          <div className="rounded-2xl bg-[#0B1E3B] text-white p-4 space-y-2">
            <div className="flex justify-between text-xs text-slate-300 font-mono tabular-nums">
              <span>Subtotal</span>
              <span>{formatRupiah(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between text-base font-bold font-mono tabular-nums">
              <span>Total Tagihan</span>
              <span className="text-[#E5B84B]">{formatRupiah(totals.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-300 font-mono tabular-nums">
              <span>Dibayar / Sisa</span>
              <span>
                {formatRupiah(totals.paidAmount)} / {formatRupiah(totals.remainingAmount)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={submitting || compressingPhoto}
              className="lp-btn-gold-3d mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#E5B84B] to-[#C89B3C] py-3 text-sm font-bold text-[#0B1E3B] cursor-pointer disabled:opacity-60"
            >
              <Receipt className="w-4 h-4" />
              {submitting ? 'Menyimpan Nota...' : 'Simpan Order & Cetak Struk'}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Customer Modal */}
      {quickCustOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Pelanggan Baru Cepat
              </h3>
              <button
                type="button"
                onClick={() => setQuickCustOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateQuickCustomer} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Pelanggan
                </label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nomor HP / WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="0812..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Alamat (Opsional)
                </label>
                <input
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="lp-btn-3d rounded-xl bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Simpan &amp; Pilih
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
