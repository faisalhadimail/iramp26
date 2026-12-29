import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { CoverageAreaSummary } from '../types/iramap';

const LOCKED_REFERRAL_CODE = 'sira_xnqs2dvu';
const REG_KEY_STORAGE = 'ira:registration-key:v1';
const PACKAGE_BENEFITS = [
  'Kuota tanpa batas',
  'Gratis sewa modem Wi-Fi 6',
  'Gratis pemasangan',
];

type RegionKey = 'province' | 'city' | 'district' | 'sub_district';
const REGION_KEYS: RegionKey[] = ['province', 'city', 'district', 'sub_district'];
const REGION_LABELS: Record<RegionKey, string> = {
  province: 'Provinsi',
  city: 'Kota / Kabupaten',
  district: 'Kecamatan',
  sub_district: 'Kelurahan / Desa',
};

interface RegionOption {
  value: string;
  label: string;
}

interface RegionBucket {
  options: RegionOption[];
  loading: boolean;
  error: string;
}

interface IraPackage {
  id: string;
  name: string;
  speed_mbps: string | number;
  quota_mb?: string | number;
  price: number;
  normal_price?: number | null;
  duration: number;
  remarks?: string;
}

interface AutocompleteLocationData {
  latitude: number;
  longitude: number;
  source: 'maps_platform';
  full_address: string;
  postcode: string;
  region: Record<RegionKey, string>;
  provider?: string;
  attribution?: unknown;
  raw_response: unknown;
}

export interface RegistrationInitialContext {
  lat?: number;
  lng?: number;
  addressLabel?: string;
  areas?: CoverageAreaSummary[];
}

interface RegistrationPageProps {
  initialContext: RegistrationInitialContext | null;
  onBackToMap: () => void;
}

function sanitizeFullname(val: string): string {
  return val.replace(/[^a-zA-Z\s.'-]/g, '');
}

function sanitizeNotes(val: string): string {
  return val.replace(/[^\p{L}\p{M}\p{N}\s.,'/\-#]/gu, '');
}

function sanitizeCode(val: string): string {
  return val.replace(/[^a-zA-Z0-9_-]/g, '');
}

function padRtRw(val: string): string {
  const digits = val.replace(/\D/g, '').slice(0, 3);
  return digits ? digits.padStart(2, '0') : '';
}

function extractRtRw(text: string): { rt: string; rw: string } {
  const pairMatch = text.match(/\bRT\s*\/\s*RW\s*[:.]?\s*(\d{1,3})\s*\/\s*(\d{1,3})(?!\d)/i);
  const rtRaw = pairMatch?.[1] || text.match(/\bRT[.\s:]*(\d{1,3})(?!\d)/i)?.[1] || '';
  const rwRaw = pairMatch?.[2] || text.match(/\bRW[.\s:]*(\d{1,3})(?!\d)/i)?.[1] || '';
  return {
    rt: padRtRw(rtRaw),
    rw: padRtRw(rwRaw),
  };
}

function getOrCreateRegistrationId(): string {
  try {
    const existing = window.localStorage.getItem(REG_KEY_STORAGE);
    if (
      existing &&
      (/^IRA-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/.test(existing) ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing))
    ) {
      return existing;
    }
    const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const maxValid = Math.floor(256 / alphabet.length) * alphabet.length;
    const buf = new Uint8Array(1);
    let out = '';
    while (out.length < 8) {
      window.crypto.getRandomValues(buf);
      if (buf[0] < maxValid) {
        out += alphabet[buf[0] % alphabet.length];
      }
    }
    const created = `IRA-${out.slice(0, 4)}-${out.slice(4)}`;
    window.localStorage.setItem(REG_KEY_STORAGE, created);
    return created;
  } catch {
    return `IRA-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
  }
}

function validateAddressNotes(text: string): string {
  const trimmed = text.trim();
  const alphaNumCount = (trimmed.match(/[\p{L}\p{N}]/gu) || []).length;
  if (trimmed.length < 5 || alphaNumCount < 5) {
    return 'Tulis alamat lengkap minimal 5 huruf atau angka.';
  }
  if (trimmed.length > 200) {
    return 'Detail alamat maksimal 200 karakter.';
  }
  return '';
}

export const RegistrationPage: React.FC<RegistrationPageProps> = ({
  initialContext,
  onBackToMap,
}) => {
  const seededAddress = useMemo(() => {
    const raw = (initialContext?.addressLabel || '').trim();
    if (!raw) return '';
    return sanitizeNotes(raw).slice(0, 200);
  }, [initialContext?.addressLabel]);

  const [fullname, setFullname] = useState('');
  const [notes, setNotes] = useState(seededAddress);
  const [regions, setRegions] = useState<Record<RegionKey, string>>({
    province: '',
    city: '',
    district: '',
    sub_district: '',
  });
  const [manualRegionOverride, setManualRegionOverride] = useState<Record<RegionKey, string>>({
    province: '',
    city: '',
    district: '',
    sub_district: '',
  });
  const [editingRegions, setEditingRegions] = useState<RegionKey[]>([]);
  const [rt, setRt] = useState('');
  const [rw, setRw] = useState('');
  const [voucherCode, setVoucherCode] = useState('');

  const manualRtRwRef = useRef({ rt: false, rw: false });

  // Packages & settings state
  const [packages, setPackages] = useState<IraPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [packagesError, setPackagesError] = useState('');
  const [waNumber, setWaNumber] = useState('6281119689222');

  // Region dropdown options
  const [regionBuckets, setRegionBuckets] = useState<Record<RegionKey, RegionBucket>>({
    province: { options: [], loading: true, error: '' },
    city: { options: [], loading: false, error: '' },
    district: { options: [], loading: false, error: '' },
    sub_district: { options: [], loading: false, error: '' },
  });
  const [regionRetryTick, setRegionRetryTick] = useState<Record<RegionKey, number>>({
    province: 0,
    city: 0,
    district: 0,
    sub_district: 0,
  });

  // Autocomplete recommendation state
  const [autocompletePending, setAutocompletePending] = useState(false);
  const [autocompleteError, setAutocompleteError] = useState('');
  const [resolvedLocation, setResolvedLocation] = useState<AutocompleteLocationData | null>(null);
  const [resolvedKey, setResolvedKey] = useState('');

  // Form submit & confirmation state
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completedSubmission, setCompletedSubmission] = useState<{
    registrationId: string;
    waUrl: string;
    message: string;
  } | null>(null);

  const fullnameInputRef = useRef<HTMLInputElement | null>(null);
  const notesInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync seeded address if navigation updated
  useEffect(() => {
    if (seededAddress && !notes) {
      setNotes(seededAddress);
    }
  }, [seededAddress, notes]);

  // Load packages & WA target setting
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setPackagesLoading(true);
      setPackagesError('');
      try {
        const res = await fetch('/api/ira/packages');
        const json = await res.json();
        if (cancelled) return;
        const list: IraPackage[] = Array.isArray(json?.data) ? json.data : [];
        if (!res.ok || list.length === 0) {
          setPackagesError('Gagal memuat daftar paket. Silakan muat ulang halaman.');
        } else {
          setPackages(list);
          setSelectedPackageId(list[0].id);
        }
      } catch {
        if (!cancelled) {
          setPackagesError('Gagal memuat daftar paket. Silakan muat ulang halaman.');
        }
      } finally {
        if (!cancelled) setPackagesLoading(false);
      }
    })();

    (async () => {
      try {
        const res = await fetch('/api/ira/setting?key=wa_mekari_register');
        const json = await res.json();
        const cleaned = String(json?.data?.value || '').replace(/\D/g, '');
        if (!cancelled && cleaned) {
          setWaNumber(cleaned);
        }
      } catch {
        // Fallback default 6281119689222 stays active
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load provinces, cities, districts, sub-districts cleanly
  const loadRegionLevel = useCallback(
    async (level: RegionKey, parentId: string, signal: AbortSignal) => {
      setRegionBuckets((prev) => ({
        ...prev,
        [level]: { ...prev[level], loading: true, error: '' },
      }));
      try {
        const url = parentId
          ? `/api/ira/regions?level=${encodeURIComponent(level)}&parentId=${encodeURIComponent(parentId)}`
          : `/api/ira/regions?level=${encodeURIComponent(level)}`;
        const res = await fetch(url, { signal });
        const json = await res.json();
        if (signal.aborted) return;
        if (!res.ok || !json.ok) {
          throw new Error(`Gagal memuat ${REGION_LABELS[level].toLowerCase()}.`);
        }
        const opts: RegionOption[] = (Array.isArray(json.data) ? json.data : []).map(
          (item: { id: string | number; name: string }) => ({
            value: String(item.id),
            label: item.name,
          })
        );
        setRegionBuckets((prev) => ({
          ...prev,
          [level]: { options: opts, loading: false, error: '' },
        }));
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setRegionBuckets((prev) => ({
          ...prev,
          [level]: {
            options: [],
            loading: false,
            error: `Gagal memuat ${REGION_LABELS[level].toLowerCase()}.`,
          },
        }));
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRegionLevel('province', '', controller.signal);
    return () => controller.abort();
  }, [loadRegionLevel, regionRetryTick.province]);

  useEffect(() => {
    if (!regions.province) {
      setRegionBuckets((prev) => ({
        ...prev,
        city: { options: [], loading: false, error: '' },
      }));
      return;
    }
    const controller = new AbortController();
    loadRegionLevel('city', regions.province, controller.signal);
    return () => controller.abort();
  }, [regions.province, loadRegionLevel, regionRetryTick.city]);

  useEffect(() => {
    if (!regions.city) {
      setRegionBuckets((prev) => ({
        ...prev,
        district: { options: [], loading: false, error: '' },
      }));
      return;
    }
    const controller = new AbortController();
    loadRegionLevel('district', regions.city, controller.signal);
    return () => controller.abort();
  }, [regions.city, loadRegionLevel, regionRetryTick.district]);

  useEffect(() => {
    if (!regions.district) {
      setRegionBuckets((prev) => ({
        ...prev,
        sub_district: { options: [], loading: false, error: '' },
      }));
      return;
    }
    const controller = new AbortController();
    loadRegionLevel('sub_district', regions.district, controller.signal);
    return () => controller.abort();
  }, [regions.district, loadRegionLevel, regionRetryTick.sub_district]);

  // Build autocomplete payload matching internetrakyat.id module 1585
  const notesValidationError = validateAddressNotes(notes);
  const autocompletePayloadKey = useMemo(() => {
    const regionFilter: Record<string, string> = { platform: 'ira' };
    for (const key of REGION_KEYS) {
      if (!manualRegionOverride[key]) break;
      regionFilter[`${key}_id`] = manualRegionOverride[key];
    }
    return JSON.stringify({
      query: notes.trim(),
      ...(Object.keys(regionFilter).length > 1 ? { region: regionFilter } : {}),
    });
  }, [notes, manualRegionOverride]);

  useEffect(() => {
    if (notesValidationError) {
      setAutocompletePending(false);
      setAutocompleteError('');
      setResolvedLocation(null);
      setResolvedKey('');
      return;
    }

    const controller = new AbortController();
    setAutocompletePending(true);
    setAutocompleteError('');

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/ira/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: autocompletePayloadKey,
          signal: controller.signal,
        });
        const json = await res.json();
        if (controller.signal.aborted) return;

        if (!res.ok || !json.ok || !json.data) {
          throw new Error(json?.message || 'Gagal mendapatkan rekomendasi alamat.');
        }

        const payload = json.data;
        const rec = payload?.recommendation;
        const iraRegions = payload?.platform_regions?.ira;
        if (
          payload?.status !== 'recommended' ||
          !rec ||
          !iraRegions ||
          !rec.address?.trim() ||
          !Number.isFinite(rec.latitude) ||
          !Number.isFinite(rec.longitude)
        ) {
          throw new Error(
            'Alamat tidak lengkap. Silakan lengkapi alamat Anda terlebih dahulu.'
          );
        }

        const parsedPayload = JSON.parse(autocompletePayloadKey) as {
          region?: Record<string, string>;
        };
        const fallbackRegionIds: Record<RegionKey, string> = {
          province: parsedPayload.region?.province_id || '',
          city: parsedPayload.region?.city_id || '',
          district: parsedPayload.region?.district_id || '',
          sub_district: parsedPayload.region?.sub_district_id || '',
        };

        const nextIds: Record<RegionKey, string> = {
          province: '',
          city: '',
          district: '',
          sub_district: '',
        };
        const nextNames: Record<RegionKey, string> = {
          province: '',
          city: '',
          district: '',
          sub_district: '',
        };

        let keepFallbackChain = true;
        for (const key of REGION_KEYS) {
          const matched = iraRegions[key];
          const matchedId = matched?.id == null ? '' : String(matched.id);
          nextIds[key] = matchedId || (keepFallbackChain ? fallbackRegionIds[key] : '') || '';
          nextNames[key] = (matchedId && matched?.name) || '';
          if (matchedId && fallbackRegionIds[key] && matchedId !== fallbackRegionIds[key]) {
            keepFallbackChain = false;
          }
        }

        const loc: AutocompleteLocationData = {
          latitude: rec.latitude,
          longitude: rec.longitude,
          source: 'maps_platform',
          raw_response: payload,
          full_address: rec.address,
          postcode: iraRegions.postal_code || rec.postal_code || '',
          region: nextNames,
          provider: rec.provider,
          attribution: rec.attribution,
        };

        setRegions(nextIds);
        setResolvedLocation(loc);
        setResolvedKey(autocompletePayloadKey);
        setAutocompleteError('');

        // Auto-extract RT/RW from recommendation if user hasn't manually edited them
        const extracted = extractRtRw(loc.full_address);
        if (!manualRtRwRef.current.rt && extracted.rt) setRt(extracted.rt);
        if (!manualRtRwRef.current.rw && extracted.rw) setRw(extracted.rw);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setResolvedLocation(null);
        setResolvedKey('');
        setAutocompleteError(
          err instanceof Error ? err.message : 'Gagal mendapatkan rekomendasi alamat.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setAutocompletePending(false);
        }
      }
    }, 1100);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [autocompletePayloadKey, notesValidationError]);

  const activePackage = packages.find((p) => p.id === selectedPackageId) || packages[0] || null;
  const anyRegionLoading = REGION_KEYS.some((k) => regionBuckets[k].loading);

  const handleRegionChange = (levelIndex: number, nextValue: string) => {
    const key = REGION_KEYS[levelIndex];
    const nextOverrides: Record<RegionKey, string> = {
      province: levelIndex > 0 ? regions.province : '',
      city: levelIndex > 1 ? regions.city : '',
      district: levelIndex > 2 ? regions.district : '',
      sub_district: '',
    };
    nextOverrides[key] = nextValue;

    setManualRegionOverride(nextOverrides);
    setRegions(nextOverrides);
    setEditingRegions((prev) => prev.filter((item) => item !== key));
    setSubmitError('');
  };

  const buildWhatsAppMessage = (
    registrationId: string,
    regionNames: Record<RegionKey, string>
  ): string => {
    const cleanRt = padRtRw(rt);
    const cleanRw = padRtRw(rw);

    const lines: string[] = [
      'Halo IRA, saya ingin berlangganan Internet Rakyat.',
      '',
      `ID Pendaftaran: ${registrationId}`,
      '',
    ];

    if (activePackage) {
      lines.push(
        `Paket: ${activePackage.name}`,
        `Harga: Rp${activePackage.price.toLocaleString('id-ID')} / ${activePackage.duration} hari`,
        ''
      );
    }

    lines.push(
      `Nama: ${fullname.trim()}`,
      `Provinsi: ${regionNames.province}`,
      `Kota/Kab: ${regionNames.city}`,
      `Kecamatan: ${regionNames.district}`,
      `Kelurahan: ${regionNames.sub_district}`
    );

    if (cleanRt || cleanRw) {
      lines.push(`RT / RW : ${cleanRt || '-'} / ${cleanRw || '-'}`);
    }

    lines.push(`Detail Alamat: ${notes.trim()}`);
    // Locked hidden referral code always appended
    lines.push(`Kode Referral: ${LOCKED_REFERRAL_CODE}`);

    if (voucherCode.trim()) {
      lines.push(`Kode Voucher: ${voucherCode.trim()}`);
    }

    return lines.join('\n').trimEnd();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || autocompletePending) return;

    setShowErrors(true);
    setSubmitError('');

    if (!fullname.trim()) {
      setSubmitError('Nama wajib diisi.');
      fullnameInputRef.current?.focus();
      return;
    }

    if (notesValidationError) {
      setSubmitError(notesValidationError);
      notesInputRef.current?.focus();
      return;
    }

    if (packagesLoading || !activePackage) {
      setSubmitError(packagesError || 'Pilih paket yang tersedia sebelum melanjutkan.');
      return;
    }

    if (!resolvedLocation || resolvedKey !== autocompletePayloadKey) {
      setSubmitError(
        autocompleteError || 'Perjelas detail alamat dan tunggu rekomendasi lokasi selesai.'
      );
      notesInputRef.current?.focus();
      return;
    }

    if (REGION_KEYS.some((k) => !regions[k])) {
      setSubmitError('Lengkapi provinsi, kota/kabupaten, kecamatan, dan kelurahan.');
      return;
    }

    const regionNames = REGION_KEYS.reduce(
      (acc, key) => {
        const fromOption = regionBuckets[key].options.find((o) => o.value === regions[key])?.label;
        acc[key] = resolvedLocation.region[key] || fromOption || '';
        return acc;
      },
      {} as Record<RegionKey, string>
    );

    const registrationId = getOrCreateRegistrationId();
    const message = buildWhatsAppMessage(registrationId, regionNames);
    const cleanRt = padRtRw(rt);
    const cleanRw = padRtRw(rw);

    const rawRegister = {
      package_id: activePackage.id,
      fullname: fullname.trim(),
      search_query: notes.trim(),
      province: regions.province,
      city: regions.city,
      district: regions.district,
      sub_district: regions.sub_district,
      rt: cleanRt,
      rw: cleanRw,
      notes: notes.trim(),
      referral_code: LOCKED_REFERRAL_CODE,
      voucher_code: voucherCode.trim(),
      map_location: {
        ...resolvedLocation,
        region: regionNames,
      },
    };

    setSubmitting(true);
    try {
      const res = await fetch('/api/ira/wa-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          raw_register: rawRegister,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.ok) {
        setSubmitError(
          json?.message ||
            'Data pendaftaran belum berhasil disimpan. Periksa koneksi, lalu coba lagi.'
        );
        return;
      }

      const finalMessage = typeof json.message === 'string' ? json.message : message;
      const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(finalMessage)}`;

      setCompletedSubmission({
        registrationId,
        waUrl,
        message: finalMessage,
      });
    } catch {
      setSubmitError('Belum bisa melanjutkan. Periksa koneksi internet, lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const hasFullnameError = showErrors && !fullname.trim();
  const hasNotesError = showErrors && Boolean(notesValidationError);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Minimal Sticky Top Navigation for Registration Page */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToMap}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-[#9C0000] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kembali ke Peta Jangkauan</span>
        </button>

        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
          <span
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#9C0000] text-white shrink-0"
            aria-hidden="true"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path
                d="m12 2 8.5 4.8v9.7L12 21.3 3.5 16.5V6.8L12 2Z"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="12" cy="11.7" r="2.2" fill="currentColor" />
            </svg>
          </span>
          <span>Formulir Pendaftaran IRA</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        {/* Verified Coverage Context Strip */}
        {initialContext && Number.isFinite(initialContext.lat) && Number.isFinite(initialContext.lng) && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-emerald-950">
                  Titik Lokasi Terverifikasi Tercover
                </p>
                {initialContext.areas && initialContext.areas.length > 0 && (
                  <p className="text-emerald-800 truncate">
                    Area: {initialContext.areas.map((a) => a.name).join(', ')}
                  </p>
                )}
              </div>
            </div>
            <span className="font-mono tabular-nums text-emerald-900 inline-flex items-center gap-1 shrink-0">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              {Number(initialContext.lat).toFixed(5)}, {Number(initialContext.lng).toFixed(5)}
            </span>
          </div>
        )}

        {completedSubmission ? (
          <section className="rounded-2xl border-2 border-emerald-600 bg-white p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-emerald-700">
                  Data Pendaftaran Tersimpan
                </p>
                <h1 className="text-xl font-bold text-slate-900 font-display mt-0.5">
                  Lanjutkan Verifikasi via WhatsApp Resmi IRA
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  ID Pendaftaran Anda telah dicatat. Klik tombol di bawah untuk mengirim detail pemasangan ke tim Internet Rakyat melalui WhatsApp.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">ID Pendaftaran</span>
                <span className="font-mono font-bold text-slate-900">
                  {completedSubmission.registrationId}
                </span>
              </div>
              <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed border-t border-slate-200 pt-2">
                {completedSubmission.message}
              </pre>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={completedSubmission.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#00A143] hover:bg-[#008939] text-white px-5 py-3 text-sm font-semibold transition-colors shadow-xs"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Kirim Pendaftaran via WhatsApp</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => setCompletedSubmission(null)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 transition-colors cursor-pointer"
              >
                Ubah Data
              </button>
            </div>
          </section>
        ) : (
          <form
            id="hero-registration-form"
            onSubmit={handleSubmit}
            noValidate
            className="rounded-3xl border-2 border-[#D7201D] bg-white p-5 sm:p-7 shadow-md space-y-5"
          >
            {/* Locked hidden referral code field — cannot be edited or removed */}
            <input
              type="hidden"
              name="referral_code"
              value={LOCKED_REFERRAL_CODE}
              readOnly
            />

            <div>
              <p className="text-xs sm:text-sm text-slate-600">Formulir Pendaftaran Internet Rakyat</p>
              <h1 className="mt-1 text-base sm:text-lg font-bold text-slate-900 font-display leading-snug">
                Pastikan alamatmu sesuai ya. Biar kami cek ketersediaan Internet Rakyat di daerahmu.
              </h1>
            </div>

            {/* 1. Nama */}
            <div>
              <label htmlFor="reg-fullname" className="mb-1 block text-xs font-medium text-slate-600">
                Nama <span className="text-[#D7201D]">*</span>
              </label>
              <input
                id="reg-fullname"
                ref={fullnameInputRef}
                name="fullname"
                autoComplete="name"
                required
                value={fullname}
                onChange={(e) => {
                  setFullname(sanitizeFullname(e.target.value));
                  setSubmitError('');
                }}
                placeholder="Masukkan nama kamu"
                className={`w-full rounded-lg border bg-[#f7f7fa] px-3 py-2.5 text-sm text-[#27272a] outline-none focus:border-[#D7201D] focus:ring-1 focus:ring-[#D7201D] ${
                  hasFullnameError ? 'border-[#D7201D]' : 'border-[#dedee3]'
                }`}
              />
              {hasFullnameError && (
                <p role="alert" className="mt-1 text-xs text-[#D7201D]">
                  Nama wajib diisi.
                </p>
              )}
            </div>

            {/* 2. Tulis Alamat Lengkap */}
            <div>
              <label
                htmlFor="reg-address-notes"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Tulis Alamat Lengkap <span className="text-[#D7201D]">*</span>
              </label>
              <textarea
                id="reg-address-notes"
                ref={notesInputRef}
                required
                rows={3}
                maxLength={200}
                value={notes}
                onChange={(e) => {
                  manualRtRwRef.current = { rt: false, rw: false };
                  setNotes(sanitizeNotes(e.target.value));
                  setManualRegionOverride({
                    province: '',
                    city: '',
                    district: '',
                    sub_district: '',
                  });
                  setSubmitError('');
                }}
                placeholder="Nama jalan, nomor rumah, blok, RT/RW, patokan, dan keterangan lainnya"
                className={`w-full rounded-lg border bg-[#f7f7fa] px-3 py-2.5 text-sm text-[#27272a] outline-none focus:border-[#D7201D] focus:ring-1 focus:ring-[#D7201D] resize-y ${
                  hasNotesError ? 'border-[#D7201D]' : 'border-[#dedee3]'
                }`}
              />
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400 tabular-nums">{notes.length}/200 karakter</span>
                {autocompletePending && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Loader2 className="w-3 h-3 animate-spin" /> Menyesuaikan data alamat...
                  </span>
                )}
              </div>
              {hasNotesError && (
                <p role="alert" className="mt-1 text-xs text-[#D7201D]">
                  {notesValidationError}
                </p>
              )}
              {!notesValidationError && autocompleteError && (
                <p role="alert" className="mt-1 text-xs text-[#D7201D]">
                  {autocompleteError}
                </p>
              )}
              {resolvedLocation && !autocompletePending && (
                <p className="mt-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                  Rekomendasi titik: {resolvedLocation.full_address}
                </p>
              )}
            </div>

            {/* 3. Cascading Region Dropdowns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {REGION_KEYS.map((key, index) => {
                const bucket = regionBuckets[key];
                const selectedVal = regions[key];
                const matchedOption = bucket.options.find((o) => o.value === selectedVal);
                const resolvedName = resolvedLocation?.region[key];
                const displayLabel = matchedOption?.label || resolvedName || '';
                const isEditing = editingRegions.includes(key) || !displayLabel;
                const isMissing = showErrors && !selectedVal;
                const prevKey = index > 0 ? REGION_KEYS[index - 1] : null;
                const isDisabled =
                  bucket.loading || (prevKey !== null && !regions[prevKey]);

                return (
                  <div key={key}>
                    <label
                      htmlFor={`reg-${key}`}
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      {REGION_LABELS[key]} <span className="text-[#D7201D]">*</span>
                    </label>

                    {isEditing ? (
                      <div className="relative">
                        <select
                          id={`reg-${key}`}
                          required
                          disabled={isDisabled}
                          value={selectedVal}
                          onChange={(e) => handleRegionChange(index, e.target.value)}
                          className={`w-full rounded-lg border bg-[#f7f7fa] px-3 py-2 text-xs sm:text-sm text-[#27272a] outline-none focus:border-[#D7201D] focus:ring-1 focus:ring-[#D7201D] disabled:opacity-60 ${
                            isMissing ? 'border-[#D7201D]' : 'border-[#dedee3]'
                          }`}
                        >
                          <option value="">
                            {bucket.loading ? 'Memuat...' : `Pilih ${REGION_LABELS[key]}`}
                          </option>
                          {bucket.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {displayLabel && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingRegions((prev) => prev.filter((item) => item !== key))
                            }
                            className="mt-1 text-[11px] font-medium text-[#D7201D] hover:underline cursor-pointer"
                          >
                            Kunci pilihan
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          id={`reg-${key}`}
                          readOnly
                          required
                          value={displayLabel}
                          className="w-full rounded-lg border border-[#dedee3] bg-[#f7f7fa] px-3 py-2 pr-14 text-xs sm:text-sm text-[#27272a] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setEditingRegions((prev) => [...prev, key])}
                          className="absolute top-1 right-1 bottom-1 rounded-md bg-[#fee2e2] px-2.5 text-[11px] font-medium text-[#D7201D] hover:bg-red-200 cursor-pointer"
                        >
                          Ganti
                        </button>
                      </div>
                    )}

                    {isMissing && !bucket.error && (
                      <p role="alert" className="mt-1 text-[11px] text-[#D7201D]">
                        {REGION_LABELS[key]} wajib dipilih.
                      </p>
                    )}

                    {bucket.error && (
                      <p role="alert" className="mt-1 text-[11px] text-[#D7201D]">
                        {bucket.error}{' '}
                        <button
                          type="button"
                          onClick={() =>
                            setRegionRetryTick((prev) => ({
                              ...prev,
                              [key]: prev[key] + 1,
                            }))
                          }
                          className="underline cursor-pointer"
                        >
                          Coba lagi
                        </button>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 4. RT & RW (opsional) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-rt" className="mb-1 block text-xs font-medium text-slate-600">
                  RT (opsional)
                </label>
                <input
                  id="reg-rt"
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={rt}
                  placeholder="Contoh: 001"
                  onChange={(e) => {
                    manualRtRwRef.current.rt = true;
                    setRt(e.target.value.replace(/\D/g, '').slice(0, 3));
                  }}
                  onBlur={(e) => setRt(padRtRw(e.target.value))}
                  className="w-full rounded-lg border border-[#dedee3] bg-[#f7f7fa] px-3 py-2 text-xs sm:text-sm text-[#27272a] outline-none focus:border-[#D7201D] focus:ring-1 focus:ring-[#D7201D]"
                />
              </div>
              <div>
                <label htmlFor="reg-rw" className="mb-1 block text-xs font-medium text-slate-600">
                  RW (opsional)
                </label>
                <input
                  id="reg-rw"
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={rw}
                  placeholder="Contoh: 002"
                  onChange={(e) => {
                    manualRtRwRef.current.rw = true;
                    setRw(e.target.value.replace(/\D/g, '').slice(0, 3));
                  }}
                  onBlur={(e) => setRw(padRtRw(e.target.value))}
                  className="w-full rounded-lg border border-[#dedee3] bg-[#f7f7fa] px-3 py-2 text-xs sm:text-sm text-[#27272a] outline-none focus:border-[#D7201D] focus:ring-1 focus:ring-[#D7201D]"
                />
              </div>
            </div>

            {/* 5. Pilih Paket */}
            <div className="space-y-2">
              <h2 className="text-xs sm:text-sm font-semibold text-slate-800">
                Pilih Paket <span className="text-[#D7201D]">*</span>
              </h2>
              {packagesLoading ? (
                <p role="status" className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Memuat daftar paket...
                </p>
              ) : packagesError ? (
                <div role="alert" className="text-xs text-[#D7201D] flex items-center gap-2">
                  <span>{packagesError}</span>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-1 underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Muat ulang
                  </button>
                </div>
              ) : packages.length === 0 ? (
                <p className="text-xs text-slate-500">Paket belum tersedia.</p>
              ) : (
                <>
                  <p className="text-xs text-slate-500">
                    {packages.length === 1
                      ? 'Saat ini tersedia 1 paket dan sudah otomatis terpilih.'
                      : 'Pilih paket internet sesuai kebutuhan Anda.'}
                  </p>
                  <div className="space-y-2.5">
                    {packages.map((pkg) => {
                      const isSelected = pkg.id === selectedPackageId;
                      return (
                        <label
                          key={pkg.id}
                          className={`block rounded-xl border p-4 cursor-pointer transition ${
                            isSelected
                              ? 'border-[#D7201D] bg-gradient-to-br from-red-50/70 to-white ring-1 ring-[#D7201D]/20'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <Zap className="w-4 h-4 text-[#D7201D] shrink-0" aria-hidden="true" />
                              <span className="text-sm sm:text-base font-semibold text-slate-900">
                                {pkg.name}
                              </span>
                            </div>
                            <input
                              type="radio"
                              name="reg-package"
                              value={pkg.id}
                              checked={isSelected}
                              onChange={() => setSelectedPackageId(pkg.id)}
                              className="accent-[#D7201D] w-4 h-4"
                            />
                          </div>

                          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                            <div>
                              <span className="text-xs text-slate-500">Up to</span>
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-3xl font-extrabold tracking-tight text-slate-900 font-display tabular-nums">
                                  {pkg.speed_mbps}
                                </span>
                                <div className="leading-tight">
                                  <p className="text-xs font-semibold text-slate-800">Mbps</p>
                                  <p className="text-[11px] text-slate-500">Unlimited Kuota</p>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 tabular-nums shadow-xs">
                              Rp {pkg.price.toLocaleString('id-ID')} / {pkg.duration} Hari
                            </div>
                          </div>

                          <ul className="mt-3 pt-2.5 border-t border-slate-200/70 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                            {PACKAGE_BENEFITS.map((b) => (
                              <li key={b} className="inline-flex items-center gap-1">
                                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* 6. Kode Voucher (opsional) — Kode Referral tetap tersembunyi */}
            <div>
              <label
                htmlFor="reg-voucher-code"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Kode Voucher (opsional)
              </label>
              <input
                id="reg-voucher-code"
                name="voucher_code"
                value={voucherCode}
                onChange={(e) => setVoucherCode(sanitizeCode(e.target.value))}
                placeholder="Masukkan kode voucher jika ada"
                className="w-full rounded-lg border border-[#dedee3] bg-[#f7f7fa] px-3 py-2 text-xs sm:text-sm text-[#27272a] outline-none focus:border-[#D7201D] focus:ring-1 focus:ring-[#D7201D]"
              />
            </div>

            {submitError && (
              <p role="alert" className="text-xs font-medium text-[#D7201D]">
                {submitError}
              </p>
            )}

            {/* 8. Submit & WhatsApp CTA matching internetrakyat.id */}
            <div className="space-y-3 pt-1">
              <button
                type="submit"
                disabled={submitting || packagesLoading || !activePackage || anyRegionLoading}
                className="w-full rounded-xl bg-[#D7201D] hover:bg-[#b51c19] disabled:opacity-60 disabled:cursor-wait px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan pendaftaran...</span>
                  </>
                ) : autocompletePending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Mencari alamat...</span>
                  </>
                ) : (
                  <span>Submit</span>
                )}
              </button>

              <button
                type="submit"
                disabled={submitting || packagesLoading || !activePackage || anyRegionLoading}
                className="mx-auto flex items-center justify-center gap-2 text-xs font-semibold text-[#00a143] hover:text-green-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>Atau langsung tanya lewat WhatsApp</span>
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
