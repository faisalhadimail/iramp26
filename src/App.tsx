import { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { MobileBottomNav, type NavSectionId } from './components/MobileBottomNav';
import { CoverageSidebar } from './components/CoverageSidebar';
import { CoverageMap } from './components/CoverageMap';
import { RegistrationModal } from './components/RegistrationModal';
import { RegistrationPage, type RegistrationInitialContext } from './components/RegistrationPage';
import { PackageAndHistorySection } from './components/PackageAndHistorySection';
import type {
  GeoJsonPolygonFeature,
  MapStatusData,
  PointCheckResult,
} from './types/iramap';

function parseRegisterRouteFromLocation(): {
  isRegisterRoute: boolean;
  context: RegistrationInitialContext | null;
} {
  if (typeof window === 'undefined') {
    return { isRegisterRoute: false, context: null };
  }
  const isRegisterRoute = window.location.pathname === '/daftar';
  if (!isRegisterRoute) {
    return { isRegisterRoute: false, context: null };
  }
  const params = new URLSearchParams(window.location.search);
  const latRaw = params.get('lat');
  const lngRaw = params.get('lng');
  const lat = latRaw !== null ? Number(latRaw) : NaN;
  const lng = lngRaw !== null ? Number(lngRaw) : NaN;
  const addressLabel = params.get('address') || '';
  const areaNames = params.get('area') || '';

  return {
    isRegisterRoute: true,
    context: {
      ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {}),
      ...(addressLabel ? { addressLabel } : {}),
      ...(areaNames
        ? {
            areas: areaNames.split(',').filter(Boolean).map((name, idx) => ({
              id: String(idx),
              name: name.trim(),
              group: 'IRA',
              status: 'active',
            })),
          }
        : {}),
    },
  };
}

const nf = new Intl.NumberFormat('id-ID');

function getPolygonCentroid(feature: GeoJsonPolygonFeature): { lat: number; lng: number } | null {
  const ring: number[][] | undefined =
    feature.geometry.type === 'Polygon'
      ? (feature.geometry.coordinates as number[][][])[0]
      : (feature.geometry.coordinates as number[][][][])[0]?.[0];
  if (!ring || ring.length === 0) return null;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const pt of ring) {
    const [lng, lat] = pt;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  return {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
  };
}

export default function App() {
  const [statusData, setStatusData] = useState<MapStatusData | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [activeGroupFilter, setActiveGroupFilter] = useState('ALL');
  const [pinMode, setPinMode] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<GeoJsonPolygonFeature | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<Array<[string, string]>>([]);

  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  const [pointCheck, setPointCheck] = useState<{
    lat: number;
    lng: number;
    state: 'loading' | 'covered' | 'uncovered' | 'error';
    data?: PointCheckResult;
    addressLabel?: string;
    errorMessage?: string;
  } | null>(null);

  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [activeNavSection, setActiveNavSection] = useState<NavSectionId>('peta-jangkauan');
  const initialRoute = parseRegisterRouteFromLocation();
  const [isRegisterRoute, setIsRegisterRoute] = useState(initialRoute.isRegisterRoute);
  const [registerContext, setRegisterContext] = useState<RegistrationInitialContext | null>(
    initialRoute.context
  );

  // GPS state
  const [gpsTracking, setGpsTracking] = useState(false);
  const [gpsFollowing, setGpsFollowing] = useState(false);
  const [gpsStatusTitle, setGpsStatusTitle] = useState('Mencari lokasi GPS...');
  const [gpsStatusInfo, setGpsStatusInfo] = useState('Menunggu izin lokasi browser');
  const [gpsPosition, setGpsPosition] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);

  const gpsWatchIdRef = useRef<number | null>(null);
  const gpsFirstFixRef = useRef(true);
  const gpsFollowingRef = useRef(false);
  const pointAbortRef = useRef<AbortController | null>(null);

  const loadInitialData = useCallback(async () => {
    setStatusLoading(true);
    try {
      const statusRes = await fetch('/api/map/status');
      const statusJson = await statusRes.json();
      if (statusJson.ok && statusJson.data) {
        setStatusData(statusJson.data);
      }
    } catch {
      // Initial network failure handled cleanly via empty/retry states
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
    return () => {
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, [loadInitialData]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRegisterRouteFromLocation();
      setIsRegisterRoute(parsed.isRegisterRoute);
      if (parsed.isRegisterRoute && parsed.context) {
        setRegisterContext(parsed.context);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const sections: NavSectionId[] = [
      'peta-jangkauan',
      'cek-lokasi',
      'paket-ira',
      'cara-daftar',
    ];
    const handleScroll = () => {
      if (window.scrollY < 160) {
        setActiveNavSection('peta-jangkauan');
        return;
      }
      const offset = 140;
      let current: NavSectionId = 'peta-jangkauan';
      for (const id of sections) {
        const el = document.getElementById(id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= offset) {
          current = id;
        }
      }
      setActiveNavSection(current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleSyncData = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/map/sync', { method: 'POST' });
      const json = await res.json();
      if (json.ok && json.data) {
        setStatusData(json.data);
      }
    } finally {
      setSyncing(false);
    }
  };

  const checkCoordinates = useCallback(
    async (
      lat: number,
      lng: number,
      addressOverride?: string,
      skipFly = false
    ): Promise<boolean> => {
      if (pointAbortRef.current) {
        pointAbortRef.current.abort();
      }
      const controller = new AbortController();
      pointAbortRef.current = controller;

      if (!skipFly) {
        setFlyToTarget({ lat, lng, zoom: 16, nonce: Date.now() });
      }

      setPointCheck({
        lat,
        lng,
        state: 'loading',
        addressLabel: addressOverride,
      });

      try {
        const pointPromise = fetch(
          `/api/map/point?lat=${encodeURIComponent(lat.toFixed(7))}&lng=${encodeURIComponent(lng.toFixed(7))}`,
          { signal: controller.signal }
        ).then((r) => r.json());

        const reversePromise = addressOverride
          ? Promise.resolve({ ok: true, address: addressOverride })
          : fetch(
              `/api/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`,
              { signal: controller.signal }
            )
              .then((r) => r.json())
              .catch(() => ({ ok: true, address: '' }));

        const [pointJson, reverseJson] = await Promise.all([pointPromise, reversePromise]);

        if (!pointJson.ok) {
          setPointCheck({
            lat,
            lng,
            state: 'error',
            addressLabel: reverseJson.address || addressOverride,
            errorMessage: pointJson.error || 'Gagal memeriksa coverage.',
          });
          return false;
        }

        const isCovered = Boolean(pointJson.covered);
        setPointCheck({
          lat,
          lng,
          state: isCovered ? 'covered' : 'uncovered',
          data: pointJson,
          addressLabel: reverseJson.address || addressOverride || undefined,
        });
        return isCovered;
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setPointCheck({
            lat,
            lng,
            state: 'error',
            errorMessage: 'Tidak dapat menghubungi server pengecekan coverage.',
          });
        }
        return false;
      }
    },
    []
  );

  const handleSelectBoundary = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/map/one?id=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (json.ok && json.feature) {
        setSelectedFeature(json.feature);
        setSelectedDetails(Array.isArray(json.details) ? json.details : []);
      }
    } catch {
      // Ignore transient detail fetch failures
    }
  }, []);

  const handleRegisterFromBoundary = async (feature: GeoJsonPolygonFeature) => {
    if (
      pointCheck?.state === 'covered' &&
      pointCheck.data?.results.some((r) => r.id === feature.id)
    ) {
      setIsRegisterModalOpen(true);
      return;
    }
    const centroid = getPolygonCentroid(feature);
    if (!centroid) return;
    const isCovered = await checkCoordinates(centroid.lat, centroid.lng);
    if (isCovered) {
      setIsRegisterModalOpen(true);
    }
  };

  // GPS tracking handlers
  const stopGpsTracking = useCallback(() => {
    if (gpsWatchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
    }
    gpsWatchIdRef.current = null;
    gpsFollowingRef.current = false;
    gpsFirstFixRef.current = true;
    setGpsTracking(false);
    setGpsFollowing(false);
    setGpsPosition(null);
  }, []);

  const startGpsTracking = useCallback(() => {
    if (!navigator.geolocation) {
      setPointCheck({
        lat: -6.91511,
        lng: 107.58294,
        state: 'error',
        errorMessage: 'Browser Anda tidak mendukung fitur GPS/Geolocation.',
      });
      return;
    }
    if (gpsTracking) return;

    gpsFirstFixRef.current = true;
    gpsFollowingRef.current = true;
    setGpsTracking(true);
    setGpsFollowing(true);
    setGpsStatusTitle('Mencari lokasi GPS...');
    setGpsStatusInfo('Izinkan akses lokasi pada browser Anda');

    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const lat = Number(position.coords.latitude);
        const lng = Number(position.coords.longitude);
        const accuracy = Number.isFinite(position.coords.accuracy)
          ? Math.max(0, position.coords.accuracy)
          : 0;

        setGpsPosition({ lat, lng, accuracy });
        setGpsStatusTitle(
          gpsFollowingRef.current ? 'Mengikuti lokasi Anda' : 'GPS aktif · Mode ikuti dijeda'
        );
        const timeStr = new Date(position.timestamp).toLocaleTimeString('id-ID');
        setGpsStatusInfo(`Akurasi ±${nf.format(Math.round(accuracy))} m · ${timeStr}`);

        if (gpsFirstFixRef.current) {
          gpsFirstFixRef.current = false;
          checkCoordinates(lat, lng);
        } else if (gpsFollowingRef.current) {
          setFlyToTarget({ lat, lng, zoom: 17, nonce: Date.now() });
        }
      },
      (error) => {
        const msgMap: Record<number, string> = {
          1: 'Izin akses lokasi ditolak oleh browser.',
          2: 'Sinyal GPS perangkat belum tersedia.',
          3: 'Permintaan GPS melebihi batas waktu.',
        };
        const msg = msgMap[error.code] || 'Gagal membaca lokasi GPS.';
        setGpsStatusTitle('GPS belum tersedia');
        setGpsStatusInfo(msg);
        if (error.code === 1) {
          stopGpsTracking();
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 20000,
      }
    );
  }, [gpsTracking, checkCoordinates, stopGpsTracking]);

  const handleToggleGpsFollow = () => {
    const next = !gpsFollowingRef.current;
    gpsFollowingRef.current = next;
    setGpsFollowing(next);
    setGpsStatusTitle(next ? 'Mengikuti lokasi Anda' : 'GPS aktif · Mode ikuti dijeda');
    if (next && gpsPosition) {
      setFlyToTarget({ lat: gpsPosition.lat, lng: gpsPosition.lng, zoom: 17, nonce: Date.now() });
    }
  };

  const handlePauseGpsFollow = useCallback(() => {
    if (!gpsFollowingRef.current) return;
    gpsFollowingRef.current = false;
    setGpsFollowing(false);
    setGpsStatusTitle('GPS aktif · Mode ikuti dijeda');
  }, []);

  const handleNavigate = (sectionId: string) => {
    if (
      sectionId === 'peta-jangkauan' ||
      sectionId === 'cek-lokasi' ||
      sectionId === 'paket-ira' ||
      sectionId === 'cara-daftar'
    ) {
      setActiveNavSection(sectionId);
    }
    if (sectionId === 'peta-jangkauan') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (sectionId === 'cek-lokasi' && window.innerWidth >= 768) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openRegistrationPage = useCallback(() => {
    const areas =
      pointCheck?.data?.results.map((a) => ({
        id: a.id,
        name: a.name,
        group: a.group,
        status: a.status,
      })) || [];

    const ctx: RegistrationInitialContext = pointCheck
      ? {
          lat: pointCheck.lat,
          lng: pointCheck.lng,
          addressLabel: pointCheck.addressLabel || '',
          areas,
        }
      : {};

    setRegisterContext(ctx);
    setIsRegisterModalOpen(false);
    setIsRegisterRoute(true);

    const params = new URLSearchParams();
    if (Number.isFinite(ctx.lat) && Number.isFinite(ctx.lng)) {
      params.set('lat', Number(ctx.lat).toFixed(6));
      params.set('lng', Number(ctx.lng).toFixed(6));
    }
    if (ctx.addressLabel) {
      params.set('address', ctx.addressLabel);
    }
    if (areas.length > 0) {
      params.set('area', areas.map((a) => a.name).join(','));
    }
    const qs = params.toString();
    window.history.pushState({ page: 'daftar' }, '', `/daftar${qs ? `?${qs}` : ''}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pointCheck]);

  const navigateBackToMap = useCallback(() => {
    setIsRegisterRoute(false);
    window.history.pushState({ page: 'map' }, '', '/');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  if (isRegisterRoute) {
    return (
      <RegistrationPage
        initialContext={registerContext}
        onBackToMap={navigateBackToMap}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-16 md:pb-0">
      <TopBar onNavigate={handleNavigate} />

      {/* Primary Interactive Workspace: Sidebar on desktop/tablet, Map on top on mobile */}
      <main
        id="peta-jangkauan"
        className="flex flex-col md:flex-row md:h-[calc(100vh-4rem)] md:min-h-[620px] scroll-mt-16"
      >
        <CoverageMap
          selectedFeature={selectedFeature}
          selectedDetails={selectedDetails}
          pointCheck={
            pointCheck
              ? { lat: pointCheck.lat, lng: pointCheck.lng, state: pointCheck.state }
              : null
          }
          activeGroupFilter={activeGroupFilter}
          pinMode={pinMode}
          flyToTarget={flyToTarget}
          gpsTracking={gpsTracking}
          gpsFollowing={gpsFollowing}
          gpsStatusTitle={gpsStatusTitle}
          gpsStatusInfo={gpsStatusInfo}
          gpsPosition={gpsPosition}
          onTogglePinMode={() => setPinMode((prev) => !prev)}
          onPointClick={(lat, lng) => checkCoordinates(lat, lng, undefined, true)}
          onSelectBoundary={handleSelectBoundary}
          onClearBoundary={() => {
            setSelectedFeature(null);
            setSelectedDetails([]);
          }}
          onToggleGpsFollow={handleToggleGpsFollow}
          onStopGps={stopGpsTracking}
          onPauseGpsFollow={handlePauseGpsFollow}
          onRegisterFromBoundary={handleRegisterFromBoundary}
        />

        <CoverageSidebar
          statusData={statusData}
          statusLoading={statusLoading}
          syncing={syncing}
          gpsTracking={gpsTracking}
          activeGroupFilter={activeGroupFilter}
          pointCheck={pointCheck}
          onStartGps={startGpsTracking}
          onSyncData={handleSyncData}
          onChangeGroupFilter={setActiveGroupFilter}
          onCheckCoordinates={(lat, lng, addr) => checkCoordinates(lat, lng, addr)}
          onSelectBoundary={handleSelectBoundary}
          onClearPointCheck={() => setPointCheck(null)}
          onOpenRegistration={() => setIsRegisterModalOpen(true)}
          onContinueRegistration={openRegistrationPage}
        />
      </main>

      {/* Package Details & Referral Registration Steps */}
      <PackageAndHistorySection
        statusData={statusData}
        onFocusMapCheck={() => handleNavigate('cek-lokasi')}
      />

      {/* Referral Registration Handoff Modal (only opened for covered locations) */}
      <RegistrationModal
        isOpen={isRegisterModalOpen && pointCheck?.state === 'covered'}
        lat={pointCheck?.lat ?? 0}
        lng={pointCheck?.lng ?? 0}
        initialAddress={pointCheck?.addressLabel || ''}
        coverageAreas={
          pointCheck?.data?.results.map((a) => ({
            id: a.id,
            name: a.name,
            group: a.group,
            status: a.status,
          })) || []
        }
        onClose={() => setIsRegisterModalOpen(false)}
        onContinueRegistration={openRegistrationPage}
      />

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeSection={activeNavSection}
        onNavigate={handleNavigate}
      />
    </div>
  );
}
