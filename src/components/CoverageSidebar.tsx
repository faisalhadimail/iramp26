import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Copy,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Signal,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BoundarySearchResult,
  GeocodeResult,
  MapStatusData,
  PointCheckResult,
} from '../types/iramap';

interface CoverageSidebarProps {
  statusData: MapStatusData | null;
  statusLoading: boolean;
  syncing: boolean;
  gpsTracking: boolean;
  activeGroupFilter: string;
  pointCheck: {
    lat: number;
    lng: number;
    state: 'loading' | 'covered' | 'uncovered' | 'error';
    data?: PointCheckResult;
    addressLabel?: string;
    errorMessage?: string;
  } | null;
  onStartGps: () => void;
  onSyncData: () => void;
  onChangeGroupFilter: (group: string) => void;
  onCheckCoordinates: (lat: number, lng: number, addressOverride?: string) => void;
  onSelectBoundary: (id: string) => void;
  onClearPointCheck: () => void;
  onOpenRegistration: () => void;
  onContinueRegistration: () => void;
}

const nf = new Intl.NumberFormat('id-ID');

function parseLocalLatLng(text: string): { lat: number; lng: number } | null {
  const cleaned = String(text || '').trim().replace(/^\(\s*|\s*\)$/g, '');
  const plainMatch = cleaned.match(
    /^([+-]?\d+(?:\.\d+)?)\s*(?:[,;]\s*|\s+)([+-]?\d+(?:\.\d+)?)$/
  );
  if (plainMatch) {
    let lat = parseFloat(plainMatch[1]);
    let lng = parseFloat(plainMatch[2]);
    if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) [lat, lng] = [lng, lat];
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }

  const dataPinMatch = cleaned.match(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)/);
  if (dataPinMatch) {
    const lat = parseFloat(dataPinMatch[1]);
    const lng = parseFloat(dataPinMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  const atMatch = cleaned.match(/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  const queryMatch = cleaned.match(
    /(?:[?&](?:q|ll|query|center)=|geo:)([+-]?\d+(?:\.\d+)?)(?:,|%2C|\s+)([+-]?\d+(?:\.\d+)?)/i
  );
  if (queryMatch) {
    const lat = parseFloat(queryMatch[1]);
    const lng = parseFloat(queryMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  return null;
}

export const CoverageSidebar: React.FC<CoverageSidebarProps> = ({
  statusData,
  statusLoading,
  syncing,
  gpsTracking,
  activeGroupFilter,
  pointCheck,
  onStartGps,
  onSyncData,
  onChangeGroupFilter,
  onCheckCoordinates,
  onSelectBoundary,
  onClearPointCheck,
  onOpenRegistration,
  onContinueRegistration,
}) => {
  const [coordInput, setCoordInput] = useState('');
  const [coordError, setCoordError] = useState<string | null>(null);
  const [resolvingLink, setResolvingLink] = useState(false);
  const [copiedLocation, setCopiedLocation] = useState(false);

  // Optional secondary address & BTS search drawer
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);
  const [searchTab, setSearchTab] = useState<'address' | 'bts'>('address');
  const [addressQuery, setAddressQuery] = useState('');
  const [addressResults, setAddressResults] = useState<GeocodeResult[]>([]);
  const [addressSearching, setAddressSearching] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  const [btsQuery, setBtsQuery] = useState('');
  const [btsResults, setBtsResults] = useState<BoundarySearchResult[]>([]);
  const [btsSearching, setBtsSearching] = useState(false);
  const [btsError, setBtsError] = useState<string | null>(null);

  useEffect(() => {
    setCopiedLocation(false);
  }, [pointCheck?.lat, pointCheck?.lng]);

  useEffect(() => {
    if (!showAdvancedSearch || searchTab !== 'address') return;
    const trimmed = addressQuery.trim();
    if (trimmed.length < 3) {
      setAddressResults([]);
      setAddressError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAddressSearching(true);
      setAddressError(null);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!json.ok) {
          setAddressError(json.error || 'Gagal mencari alamat.');
          setAddressResults([]);
        } else {
          setAddressResults(json.results || []);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setAddressError('Pencarian alamat gagal dimuat.');
        }
      } finally {
        setAddressSearching(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [addressQuery, searchTab, showAdvancedSearch]);

  useEffect(() => {
    if (!showAdvancedSearch || searchTab !== 'bts') return;
    const trimmed = btsQuery.trim();
    if (!trimmed) {
      setBtsResults([]);
      setBtsError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBtsSearching(true);
      setBtsError(null);
      try {
        const res = await fetch(`/api/map/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!json.ok) {
          setBtsError(json.error || 'Gagal mencari cluster.');
          setBtsResults([]);
        } else {
          setBtsResults(json.results || []);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setBtsError('Pencarian boundary gagal dimuat.');
        }
      } finally {
        setBtsSearching(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [btsQuery, searchTab, showAdvancedSearch]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = coordInput.trim();
    if (!raw) {
      setCoordError('Masukkan pasangan koordinat atau tempel link Google Maps.');
      return;
    }

    const direct = parseLocalLatLng(raw);
    if (direct) {
      setCoordError(null);
      onCheckCoordinates(direct.lat, direct.lng);
      return;
    }

    if (/^https?:\/\//i.test(raw)) {
      setCoordError(null);
      setResolvingLink(true);
      try {
        const res = await fetch(`/api/resolve-maps-link?url=${encodeURIComponent(raw)}`);
        const json = await res.json();
        if (!res.ok || !json.ok || !Number.isFinite(json.lat) || !Number.isFinite(json.lng)) {
          setCoordError(json.error || 'Koordinat tidak ditemukan pada link Google Maps tersebut.');
          return;
        }
        onCheckCoordinates(Number(json.lat), Number(json.lng));
      } catch {
        setCoordError('Gagal membaca link Google Maps. Silakan salin koordinatnya langsung.');
      } finally {
        setResolvingLink(false);
      }
      return;
    }

    setCoordError('Format tidak dikenali. Contoh: -6.91511, 107.58294 atau link Google Maps.');
  };

  const handleCopyLocation = async () => {
    if (!pointCheck) return;
    const parts = [
      pointCheck.addressLabel ? `Alamat: ${pointCheck.addressLabel}` : null,
      `Koordinat: ${pointCheck.lat.toFixed(6)}, ${pointCheck.lng.toFixed(6)}`,
      pointCheck.data?.results?.length
        ? `BTS/Cluster: ${pointCheck.data.results.map((r) => r.name).join(', ')}`
        : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      setCopiedLocation(true);
      window.setTimeout(() => setCopiedLocation(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const topGroups = ['ALL', 'TBG', 'PTI', 'CMI', 'DMT'];
  const formattedFetchedAt = statusData?.fetched_at
    ? new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(statusData.fetched_at))
    : '—';

  const hasCoordInput = coordInput.trim().length > 0;
  const isChecking = resolvingLink || pointCheck?.state === 'loading';

  return (
    <aside
      id="cek-lokasi"
      className="order-2 md:order-1 w-full md:w-[370px] lg:w-[410px] shrink-0 bg-slate-50/70 border-b md:border-b-0 md:border-r border-slate-200 md:h-full md:overflow-y-auto p-4 sm:p-5 scroll-mt-16"
    >
      <div className="max-w-xl mx-auto md:max-w-none flex flex-col gap-4 md:min-h-full">
        {/* Primary Area Check Card matching the requested model */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Signal className="w-5 h-5 text-[#DC2626] shrink-0" aria-hidden="true" />
          <h1 className="text-lg font-bold text-slate-900 font-display tracking-tight">
            Cek Lokasi Anda
          </h1>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onStartGps}
            disabled={gpsTracking}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#D61F1F] hover:bg-[#B91C1C] disabled:bg-slate-200 disabled:text-slate-600 text-white text-sm font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{gpsTracking ? 'GPS Sedang Aktif' : 'Gunakan Lokasi Saya (GPS)'}</span>
          </button>

          <p className="text-center text-xs text-slate-500 leading-relaxed px-2">
            Izinkan akses lokasi pada browser Anda — koordinat dipakai hanya untuk pengecekan jangkauan.
          </p>
        </div>

        {/* Horizontal Divider */}
        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink-0 px-3 text-[11px] font-medium tracking-wider text-slate-400">
            ATAU INPUT MANUAL
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {/* Manual Coordinate / Google Maps Link Form */}
        <form onSubmit={handleManualSubmit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="coord-input" className="block text-sm text-slate-800">
              <span className="font-semibold">Koordinat</span>{' '}
              <span className="text-slate-500">(Lintang, Bujur)</span>
            </label>
            <div className="relative">
              <MapPin
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="coord-input"
                type="text"
                inputMode="text"
                value={coordInput}
                onChange={(e) => {
                  setCoordInput(e.target.value);
                  setCoordError(null);
                }}
                placeholder="-6.91511, 107.58294"
                className="w-full pl-10 pr-9 py-2.5 text-sm font-mono text-slate-800 bg-white border border-slate-300 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-[#D61F1F]"
              />
              {coordInput && (
                <button
                  type="button"
                  onClick={() => {
                    setCoordInput('');
                    setCoordError(null);
                  }}
                  aria-label="Hapus koordinat"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {coordError && (
            <p role="alert" className="text-xs text-rose-700 leading-snug">
              {coordError}
            </p>
          )}

          <button
            type="submit"
            disabled={isChecking}
            className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              hasCoordInput
                ? 'border-[#D61F1F] text-[#D61F1F] bg-red-50/40 hover:bg-red-50'
                : 'border-slate-300 text-slate-500 bg-white hover:border-slate-400 hover:text-slate-700'
            }`}
          >
            {isChecking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Memeriksa Jangkauan...</span>
              </>
            ) : (
              <>
                <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Periksa Jangkauan</span>
              </>
            )}
          </button>

          <p className="text-xs text-slate-500 leading-relaxed">
            Tulis satu pasang koordinat, mis.{' '}
            <button
              type="button"
              onClick={() => {
                setCoordInput('-6.91511, 107.58294');
                setCoordError(null);
              }}
              className="font-mono text-slate-700 hover:text-[#D61F1F] underline underline-offset-2 cursor-pointer"
            >
              -6.91511, 107.58294
            </button>
            , atau tempel link Google Maps. Tips: aktifkan Mode Pin pada peta, lalu ketuk lokasi rumah Anda.
          </p>
        </form>
        </div>

      {/* Coverage Check Result Card */}
      {pointCheck && (
        <section
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 space-y-3.5 ${
            pointCheck.state === 'covered'
              ? 'border-emerald-200 bg-emerald-50/80'
              : pointCheck.state === 'uncovered'
                ? 'border-rose-200 bg-rose-50/70'
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              {pointCheck.state === 'loading' && (
                <Loader2 className="w-5 h-5 text-sky-700 animate-spin shrink-0 mt-0.5" />
              )}
              {pointCheck.state === 'covered' && (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              )}
              {(pointCheck.state === 'uncovered' || pointCheck.state === 'error') && (
                <XCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 font-display">
                  {pointCheck.state === 'loading'
                    ? 'Memeriksa coverage...'
                    : pointCheck.state === 'covered'
                      ? 'Lokasi Tercover Jaringan IRA 5G'
                      : pointCheck.state === 'uncovered'
                        ? 'Lokasi Belum Tercover'
                        : 'Pemeriksaan Gagal'}
                </h2>
                <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                  {pointCheck.lat.toFixed(6)}, {pointCheck.lng.toFixed(6)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearPointCheck}
              aria-label="Tutup hasil pemeriksaan"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-white/80 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {pointCheck.addressLabel && (
            <p className="text-xs text-slate-700 leading-relaxed border-t border-slate-200/70 pt-2.5">
              {pointCheck.addressLabel}
            </p>
          )}

          {pointCheck.state === 'covered' && pointCheck.data && (
            <div className="space-y-3 border-t border-emerald-200/70 pt-3">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-emerald-900">
                  Masuk dalam {nf.format(pointCheck.data.results.length)} area boundary aktif:
                </p>
                <div className="space-y-1.5">
                  {pointCheck.data.results.map((area) => (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => onSelectBoundary(area.id)}
                      className="w-full text-left px-3 py-2 rounded-lg bg-white border border-emerald-200 hover:border-emerald-400 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 truncate">{area.name}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {area.group} · Status {area.status === 'active' ? 'Aktif' : area.status}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-white border border-emerald-200 p-3 space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  Lokasi Siap Didaftarkan
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  Paket IRA Up To 100 Mbps Unlimited · Rp 100.000 / 30 hari
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onContinueRegistration}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#9C0000] hover:bg-[#7D0000] text-white text-sm font-semibold transition-colors shadow-xs whitespace-nowrap cursor-pointer"
                >
                  <span>Lanjutkan Pendaftaran</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLocation}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-xs font-medium text-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedLocation ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Data Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Salin Lokasi</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenRegistration}
                    className="inline-flex items-center justify-center py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Ringkasan & Panduan
                  </button>
                </div>
              </div>
            </div>
          )}

          {pointCheck.state === 'uncovered' && (
            <div className="space-y-2 border-t border-rose-200/70 pt-2.5 text-xs text-slate-600 leading-relaxed">
              <p>
                Titik koordinat ini berada di luar seluruh area poligon aktif IRAMap saat ini sehingga pendaftaran belum tersedia.
              </p>
              <p>
                Aktifkan Mode Pin pada peta lalu ketuk area berwarna merah terdekat untuk memeriksa jangkauan.
              </p>
            </div>
          )}

          {pointCheck.state === 'error' && (
            <p className="text-xs text-rose-700">
              {pointCheck.errorMessage || 'Terjadi kendala saat memeriksa titik koordinat.'}
            </p>
          )}
        </section>
      )}

      {/* Optional Address & BTS Lookup Accordion */}
      <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvancedSearch((prev) => !prev)}
          aria-expanded={showAdvancedSearch}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <span>Cari Alamat, BTS / Cluster & Filter Layer</span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              showAdvancedSearch ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAdvancedSearch && (
          <div className="p-4 pt-2 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSearchTab('address')}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  searchTab === 'address'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cari Alamat
              </button>
              <button
                type="button"
                onClick={() => setSearchTab('bts')}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  searchTab === 'bts'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                BTS / Cluster
              </button>
            </div>

            {searchTab === 'address' ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={addressQuery}
                    onChange={(e) => setAddressQuery(e.target.value)}
                    placeholder="Jalan, kelurahan, kecamatan..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#D61F1F]"
                  />
                </div>
                {addressSearching && (
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Mencari alamat...
                  </p>
                )}
                {addressError && <p className="text-xs text-rose-700">{addressError}</p>}
                {addressResults.length > 0 && (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-44 overflow-y-auto">
                    {addressResults.map((item) => (
                      <li key={item.place_id}>
                        <button
                          type="button"
                          onClick={() => {
                            onCheckCoordinates(item.lat, item.lng, item.display_name);
                            setAddressResults([]);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-xs cursor-pointer"
                        >
                          <p className="font-medium text-slate-900 line-clamp-2">
                            {item.display_name}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={btsQuery}
                    onChange={(e) => setBtsQuery(e.target.value)}
                    placeholder="Nama BTS / cluster..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#D61F1F]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topGroups.map((group) => (
                    <button
                      key={group}
                      type="button"
                      onClick={() => onChangeGroupFilter(group)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                        activeGroupFilter === group
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {group === 'ALL' ? 'Semua' : group}
                    </button>
                  ))}
                </div>
                {btsSearching && (
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Mencari boundary...
                  </p>
                )}
                {btsError && <p className="text-xs text-rose-700">{btsError}</p>}
                {btsResults.length > 0 && (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-44 overflow-y-auto">
                    {btsResults.slice(0, 10).map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => onSelectBoundary(entry.id)}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {entry.name}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {entry.group} · {nf.format(entry.vertices)} titik
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Live IRAMap Data Summary Footer */}
      <div className="md:mt-auto pt-2 px-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="tabular-nums">
          {statusLoading
            ? 'Memuat data IRAMap...'
            : statusData
              ? `${nf.format(statusData.count)} area · ${nf.format(statusData.vertices)} titik`
              : 'Data IRAMap'}
        </span>
        <button
          type="button"
          onClick={onSyncData}
          disabled={syncing}
          title={`Sinkron terakhir: ${formattedFetchedAt}`}
          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#9C0000] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{syncing ? 'Sinkronisasi...' : 'Sinkronkan'}</span>
        </button>
      </div>
      </div>
    </aside>
  );
};
