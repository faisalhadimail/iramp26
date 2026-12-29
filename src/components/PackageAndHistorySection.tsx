import React from 'react';
import { Check } from 'lucide-react';
import type { MapStatusData } from '../types/iramap';

interface PackageAndHistorySectionProps {
  statusData: MapStatusData | null;
  onFocusMapCheck: () => void;
}

const nf = new Intl.NumberFormat('id-ID');

export const PackageAndHistorySection: React.FC<PackageAndHistorySectionProps> = ({
  statusData,
  onFocusMapCheck,
}) => {
  const groupEntries = statusData?.groups
    ? Object.entries(statusData.groups)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
    : [];

  return (
    <div className="bg-white border-t border-slate-200">
      {/* Section 1: Paket Layanan Internet Rakyat */}
      <section id="paket-ira" className="max-w-6xl mx-auto px-6 py-16 border-b border-slate-200 scroll-mt-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-[#9C0000]">
                Layanan 5G Fixed Wireless Access
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display text-balance">
                Satu paket internet rumah cepat tanpa batas kuota.
              </h2>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                Internet Rakyat menggunakan teknologi Open RAN 5G FWA pada spektrum 1,4 GHz sehingga pemasangan cepat tanpa penarikan kabel optik ke dalam rumah.
              </p>
            </div>

            {/* Live Network Partner Breakdown from IRAMap */}
            {groupEntries.length > 0 && (
              <div className="pt-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Distribusi Infrastruktur Boundary Aktif (IRAMap Live)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-slate-200 pt-4">
                  {groupEntries.map(([groupName, count]) => (
                    <div key={groupName} className="space-y-0.5">
                      <p className="text-xs text-slate-500 truncate">{groupName}</p>
                      <p className="text-lg font-bold text-slate-900 font-display tabular-nums">
                        {nf.format(count)} area
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Single Focused Plan Specification Card */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 font-display">
                  Paket IRA 100 Mbps
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Untuk rumah tangga, UMKM, & kerja jarak jauh
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-bold text-[#9C0000] font-display tabular-nums">
                  Rp 100.000
                </p>
                <p className="text-xs text-slate-500">per 30 hari</p>
              </div>
            </div>

            <ul className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Kecepatan unduh & unggah hingga 100 Mbps</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Kuota Unlimited tanpa penurunan kecepatan (FUP)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Gratis peminjaman unit modem 5G CPE (Rp 0 sewa)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Gratis instalasi dengan garansi aktif 2×24 jam</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={onFocusMapCheck}
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Cek Lokasi Rumah Anda di Peta
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Cara Daftar Internet Rakyat */}
      <section id="cara-daftar" className="max-w-6xl mx-auto px-6 py-14 space-y-8 scroll-mt-16">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 font-display">
            Cara Daftar Internet Rakyat
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Pendaftaran layanan dilakukan melalui formulir resmi setelah titik lokasi rumah Anda terverifikasi tercover.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 pt-8">
          <div className="space-y-2">
            <p className="text-sm font-bold text-slate-900 font-display">
              01. Periksa Lokasi di Peta
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Gunakan GPS, masukkan titik koordinat atau link Google Maps, atau klik langsung pada area poligon berwarna merah di peta jangkauan.
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-slate-900 font-display">
              02. Pastikan Status Tercover
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sistem memverifikasi koordinat secara langsung terhadap boundary aktif IRAMap. Jika masuk jangkauan BTS, tombol Lanjutkan Pendaftaran akan aktif.
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-slate-900 font-display">
              03. Lengkapi Formulir Pendaftaran
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Klik <strong className="text-slate-900">Lanjutkan Pendaftaran</strong> untuk menuju halaman formulir resmi Internet Rakyat dan menyelesaikan permohonan pemasangan via WhatsApp.
            </p>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            IRA Coverage Explorer · Sumber data boundary langsung dari{' '}
            <a
              href="https://internetrakyat.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-700 hover:underline font-medium"
            >
              internetrakyat.id
            </a>
          </p>
          <p>Layanan 5G Fixed Wireless Access · Indonesia</p>
        </div>
      </footer>
    </div>
  );
};
