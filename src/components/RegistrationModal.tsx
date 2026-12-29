import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, MapPin, ShieldCheck, X } from 'lucide-react';
import type { CoverageAreaSummary } from '../types/iramap';

interface RegistrationModalProps {
  isOpen: boolean;
  lat: number;
  lng: number;
  initialAddress: string;
  coverageAreas: CoverageAreaSummary[];
  onClose: () => void;
  onContinueRegistration: () => void;
}

export const RegistrationModal: React.FC<RegistrationModalProps> = ({
  isOpen,
  lat,
  lng,
  initialAddress,
  coverageAreas,
  onClose,
  onContinueRegistration,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [isOpen, lat, lng]);

  if (!isOpen) return null;

  const formattedCoords = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  const areaNames = coverageAreas.map((a) => a.name).join(', ') || 'Area Tercover';

  const handleCopyDetails = async () => {
    const lines = [
      initialAddress ? `Alamat: ${initialAddress}` : null,
      `Koordinat: ${formattedCoords}`,
      `BTS/Cluster: ${areaNames}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-modal-title"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Lokasi Terverifikasi Tercover IRAMap</span>
              </p>
              <h2 id="reg-modal-title" className="text-lg font-bold text-slate-900 font-display mt-0.5">
                Ringkasan Lokasi Pendaftaran
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup ringkasan pendaftaran"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            {/* Verified Location Info */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200 text-sm">
            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Koordinat Terverifikasi</span>
              <span className="font-mono text-xs text-slate-900 tabular-nums flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#9C0000]" aria-hidden="true" />
                {formattedCoords}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500 shrink-0">BTS / Cluster</span>
              <span className="font-medium text-slate-900 text-right">{areaNames}</span>
            </div>
            {initialAddress && (
              <div className="px-4 py-3 space-y-1">
                <span className="text-xs text-slate-500 block">Alamat Terdeteksi</span>
                <p className="text-xs text-slate-800 leading-relaxed">{initialAddress}</p>
              </div>
            )}
          </div>

          {/* Package Summary */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900 font-display">
                Paket IRA 5G FWA 100 Mbps Unlimited
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Gratis peminjaman modem CPE 5G & biaya pemasangan
              </p>
            </div>
            <p className="text-base font-bold text-[#9C0000] font-display tabular-nums">
              Rp 100.000 <span className="text-xs font-normal text-slate-500">/ 30 hari</span>
            </p>
          </div>

          {/* Guidance */}
          <div className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
            <p className="font-semibold text-slate-900">Langkah pendaftaran selanjutnya:</p>
            <p>
              1. Salin detail alamat dan koordinat terverifikasi di bawah agar mudah ditempel pada formulir.
            </p>
            <p>
              2. Klik tombol <strong className="text-slate-900">Lanjutkan Pendaftaran</strong> untuk membuka halaman formulir pendaftaran Internet Rakyat dan menyelesaikan permohonan pemasangan.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleCopyDetails}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Alamat & Koordinat Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Salin Alamat & Koordinat</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onContinueRegistration}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#9C0000] hover:bg-[#7D0000] text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Lanjutkan Pendaftaran</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
