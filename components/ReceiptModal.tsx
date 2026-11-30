'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { MessageCircle, Printer, X } from 'lucide-react';
import type { Order, StoreSettings } from '@/lib/types';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/types';
import { buildWhatsAppUrl, formatDateTimeWIB, formatRupiah } from '@/lib/format';

type PaperSize = '58mm' | '80mm' | 'a4';

interface ReceiptModalProps {
  order: Order | null;
  storeSettings: StoreSettings;
  onClose: () => void;
}

export function ReceiptModal({ order, storeSettings, onClose }: ReceiptModalProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>('80mm');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const barcodeRef = useRef<SVGSVGElement | null>(null);

  const trackingUrl =
    typeof window !== 'undefined' && order
      ? `${window.location.origin}/cek/${order.publicToken}`
      : '';

  useEffect(() => {
    if (!order || !trackingUrl) return;
    let cancelled = false;
    QRCode.toDataURL(trackingUrl, {
      width: 160,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => console.error('QR generation failed:', err));
    return () => {
      cancelled = true;
    };
  }, [order, trackingUrl]);

  useEffect(() => {
    if (!order || !barcodeRef.current) return;
    try {
      JsBarcode(barcodeRef.current, order.invoiceNumber, {
        format: 'CODE128',
        width: paperSize === '58mm' ? 1.15 : 1.5,
        height: paperSize === '58mm' ? 32 : 42,
        displayValue: true,
        fontSize: paperSize === '58mm' ? 10 : 12,
        margin: 2,
        background: '#FFFFFF',
        lineColor: '#000000',
      });
    } catch (err) {
      console.error('Barcode generation failed:', err);
    }
  }, [order, paperSize]);

  if (!order) return null;

  const waMessage = [
    `*${storeSettings.name}*`,
    `Nota: ${order.invoiceNumber}`,
    `Pelanggan: ${order.customerName}`,
    `Status Cucian: *${order.status}*`,
    `Total: ${formatRupiah(order.totalAmount)}`,
    `Dibayar: ${formatRupiah(order.paidAmount)}`,
    `Sisa Tagihan: *${formatRupiah(order.remainingAmount)}*`,
    `Estimasi Selesai: ${formatDateTimeWIB(order.estimatedDoneAt)}`,
    '',
    `Cek status cucian Anda secara realtime di:`,
    trackingUrl,
  ].join('\n');

  const paperWidthClass =
    paperSize === '58mm'
      ? 'w-[240px] print-paper-58mm text-[11px]'
      : paperSize === '80mm'
      ? 'w-[320px] print-paper-80mm text-xs'
      : 'w-full max-w-[720px] print-paper-a4 text-sm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto print-only-container">
      <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden print-only-container">
        {/* Modal Toolbar (Hidden on Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#091529]">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Pratinjau &amp; Cetak Struk
            </h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {order.invoiceNumber}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-200/80 dark:bg-slate-800 p-1">
              {(['58mm', '80mm', 'a4'] as PaperSize[]).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPaperSize(size)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    paperSize === size
                      ? 'bg-[#0B1E3B] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  {size === 'a4' ? 'A4' : `Thermal ${size}`}
                </button>
              ))}
            </div>

            <a
              href={buildWhatsAppUrl(order.customerPhone, waMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Kirim Nota WA
            </a>

            <button
              type="button"
              onClick={() => window.print()}
              className="lp-btn-3d inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak Struk
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup pratinjau struk"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Preview Surface */}
        <div className="p-4 sm:p-6 bg-slate-200/70 dark:bg-[#071122] max-h-[78vh] overflow-y-auto flex justify-center print-only-container">
          <div
            className={`${paperWidthClass} bg-white text-black p-4 sm:p-5 shadow-md border border-slate-300 print-only-container font-sans`}
          >
            {/* Store Header */}
            <div className={`text-center border-b border-dashed border-slate-400 pb-3 ${paperSize === 'a4' ? 'sm:flex sm:items-center sm:justify-between sm:text-left' : ''}`}>
              <div className={paperSize === 'a4' ? 'flex items-center gap-3' : ''}>
                {storeSettings.logoBase64 && (
                  <img
                    src={storeSettings.logoBase64}
                    alt={storeSettings.name}
                    referrerPolicy="no-referrer"
                    className={`object-contain mx-auto ${paperSize === 'a4' ? 'w-14 h-14 mx-0' : 'w-12 h-12 mb-1.5'}`}
                  />
                )}
                <div>
                  <h4 className="font-bold text-base uppercase tracking-tight">{storeSettings.name}</h4>
                  <p className="text-[11px] text-slate-700">{storeSettings.branchName}</p>
                  <p className="text-[10px] text-slate-600">{storeSettings.address}</p>
                  <p className="text-[10px] text-slate-600">Telp: {storeSettings.phone}</p>
                </div>
              </div>
              {paperSize === 'a4' && (
                <div className="mt-3 sm:mt-0 sm:text-right">
                  <p className="text-xs uppercase font-bold text-slate-500">Nota Transaksi</p>
                  <p className="font-mono font-bold text-base">{order.invoiceNumber}</p>
                  <p className="text-xs text-slate-600">{formatDateTimeWIB(order.createdAt || new Date())}</p>
                </div>
              )}
            </div>

            {/* Metadata Block */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              {paperSize !== 'a4' && (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Nota</span>
                    <span className="font-mono font-bold">{order.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Masuk</span>
                    <span className="tabular-nums text-right">
                      {formatDateTimeWIB(order.createdAt || new Date())}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Pelanggan</span>
                <span className="font-semibold text-right">{order.customerName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Estimasi Selesai</span>
                <span className="font-semibold tabular-nums text-right">
                  {formatDateTimeWIB(order.estimatedDoneAt)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Kasir</span>
                <span className="text-right">{order.createdByName}</span>
              </div>
            </div>

            {/* Line Items */}
            <div className="py-2.5 border-b border-dashed border-slate-400">
              {paperSize === 'a4' ? (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-left text-slate-600">
                      <th className="py-1.5">Layanan</th>
                      <th className="py-1.5 text-right">Qty</th>
                      <th className="py-1.5 text-right">Harga</th>
                      <th className="py-1.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item, idx) => (
                      <tr key={`${item.serviceId}-${idx}`} className="border-b border-slate-100">
                        <td className="py-1.5 font-medium">{item.serviceName}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {item.qty} {item.unit}
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums">
                          {formatRupiah(item.price)}
                        </td>
                        <td className="py-1.5 text-right font-mono font-semibold tabular-nums">
                          {formatRupiah(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="space-y-2">
                  {order.items.map((item, idx) => (
                    <div key={`${item.serviceId}-${idx}`}>
                      <p className="font-semibold">{item.serviceName}</p>
                      <div className="flex justify-between text-[11px] font-mono tabular-nums">
                        <span>
                          {item.qty} {item.unit} x {formatRupiah(item.price)}
                        </span>
                        <span className="font-semibold">{formatRupiah(item.subtotal)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals & Payment */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 font-mono text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(order.subtotal)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span>-{formatRupiah(order.discountAmount)}</span>
                </div>
              )}
              {order.depositUsed > 0 && (
                <div className="flex justify-between">
                  <span>Deposit</span>
                  <span>-{formatRupiah(order.depositUsed)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-xs pt-1 border-t border-slate-300">
                <span>TOTAL TAGIHAN</span>
                <span>{formatRupiah(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Dibayar ({PAYMENT_METHOD_LABELS[order.paymentMethod]})</span>
                <span>{formatRupiah(order.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Sisa ({PAYMENT_STATUS_LABELS[order.paymentStatus]})</span>
                <span>{formatRupiah(order.remainingAmount)}</span>
              </div>
            </div>

            {order.notes && (
              <div className="py-2 border-b border-dashed border-slate-400 text-[10px]">
                <span className="font-semibold">Catatan: </span>
                <span>{order.notes}</span>
              </div>
            )}

            {/* QR Code & Barcode */}
            <div className="pt-3 text-center space-y-2">
              {qrDataUrl && (
                <div className="flex flex-col items-center">
                  <img
                    src={qrDataUrl}
                    alt="QR Cek Status Cucian"
                    className={paperSize === '58mm' ? 'w-24 h-24' : 'w-28 h-28'}
                  />
                  <p className="text-[10px] font-semibold mt-1">
                    Scan QR untuk cek status cucian realtime
                  </p>
                </div>
              )}

              <div className="flex justify-center overflow-hidden">
                <svg ref={barcodeRef} className="max-w-full" />
              </div>

              <p className="text-[10px] text-slate-600 pt-1 leading-snug">
                {storeSettings.receiptFooter}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
