'use client';

import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Search, X } from 'lucide-react';

interface ScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (codeOrToken: string) => void;
}

export function ScannerModal({ open, onClose, onDetected }: ScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    const extractValue = (raw: string): string => {
      const trimmed = raw.trim();
      const cekMatch = trimmed.match(/\/cek\/([a-zA-Z0-9]+)/);
      if (cekMatch) return cekMatch[1];
      return trimmed;
    };

    const startCamera = async () => {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Kamera tidak tersedia pada browser ini. Gunakan input manual atau scanner USB.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => {
              detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;

        const detector = BarcodeDetectorCtor
          ? new BarcodeDetectorCtor({
              formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
            })
          : null;

        const scanFrame = async () => {
          if (stopped) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= 2) {
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 480;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

              // Try native BarcodeDetector first (supports both 1D barcode & QR)
              if (detector) {
                try {
                  const found = await detector.detect(canvas);
                  if (found.length > 0 && found[0].rawValue) {
                    const value = extractValue(found[0].rawValue);
                    onDetected(value);
                    return;
                  }
                } catch {
                  // fallback to jsQR
                }
              }

              // Universal jsQR fallback for QR codes
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qrCode = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (qrCode && qrCode.data) {
                const value = extractValue(qrCode.data);
                onDetected(value);
                return;
              }
            }
          }
          rafId = window.requestAnimationFrame(scanFrame);
        };

        rafId = window.requestAnimationFrame(scanFrame);
      } catch {
        setCameraError(
          'Izin kamera ditolak atau tidak ditemukan. Anda tetap dapat memasukkan nomor nota secara manual.'
        );
      }
    };

    startCamera();

    return () => {
      stopped = true;
      setCameraActive(false);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onDetected]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    const match = cleaned.match(/\/cek\/([a-zA-Z0-9]+)/);
    onDetected(match ? match[1] : cleaned);
    setManualInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 no-print">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 text-[#C89B3C]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Scan QR / Barcode Nota
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative aspect-video rounded-2xl bg-slate-950 overflow-hidden flex items-center justify-center border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-48 h-48 rounded-2xl border-2 border-[#E5B84B] shadow-[0_0_0_9999px_rgba(7,17,34,0.45)]" />
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-300 bg-slate-900/95">
                <Camera className="w-8 h-8 text-slate-500 mb-2" />
                <p>{cameraError}</p>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Atau ketik / scan USB nomor nota (LP-...)"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081326] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
            />
            <button
              type="submit"
              className="lp-btn-3d inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3B] hover:bg-[#13315C] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Search className="w-4 h-4" />
              Cari
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
