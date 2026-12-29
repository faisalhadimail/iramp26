import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Loader2, MapPin, Navigation, X } from 'lucide-react';
import type { BoundaryFeatureProperties, GeoJsonPolygonFeature } from '../types/iramap';

interface CoverageMapProps {
  selectedFeature: GeoJsonPolygonFeature | null;
  selectedDetails: Array<[string, string]>;
  pointCheck: {
    lat: number;
    lng: number;
    state: 'loading' | 'covered' | 'uncovered' | 'error';
  } | null;
  activeGroupFilter: string;
  pinMode: boolean;
  flyToTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  gpsTracking: boolean;
  gpsFollowing: boolean;
  gpsStatusTitle: string;
  gpsStatusInfo: string;
  gpsPosition: { lat: number; lng: number; accuracy: number } | null;
  onTogglePinMode: () => void;
  onPointClick: (lat: number, lng: number) => void;
  onSelectBoundary: (id: string) => void;
  onClearBoundary: () => void;
  onToggleGpsFollow: () => void;
  onStopGps: () => void;
  onPauseGpsFollow: () => void;
  onRegisterFromBoundary: (feature: GeoJsonPolygonFeature) => void;
}

const nf = new Intl.NumberFormat('id-ID');

export const CoverageMap: React.FC<CoverageMapProps> = ({
  selectedFeature,
  selectedDetails,
  pointCheck,
  activeGroupFilter,
  pinMode,
  flyToTarget,
  gpsTracking,
  gpsFollowing,
  gpsStatusTitle,
  gpsStatusInfo,
  gpsPosition,
  onTogglePinMode,
  onPointClick,
  onSelectBoundary,
  onClearBoundary,
  onToggleGpsFollow,
  onStopGps,
  onPauseGpsFollow,
  onRegisterFromBoundary,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const coverageLayerRef = useRef<L.GeoJSON | null>(null);
  const selectedLayerRef = useRef<L.GeoJSON | null>(null);
  const pointMarkerRef = useRef<L.Marker | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);
  const gpsCircleRef = useRef<L.Circle | null>(null);
  const rendererRef = useRef<L.Canvas | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const viewportTimerRef = useRef<number | null>(null);

  const [loadingFeatures, setLoadingFeatures] = useState(false);
  const [matchingCount, setMatchingCount] = useState(0);
  const [truncatedNotice, setTruncatedNotice] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const onPointClickRef = useRef(onPointClick);
  onPointClickRef.current = onPointClick;

  const onSelectBoundaryRef = useRef(onSelectBoundary);
  onSelectBoundaryRef.current = onSelectBoundary;

  const onPauseGpsFollowRef = useRef(onPauseGpsFollow);
  onPauseGpsFollowRef.current = onPauseGpsFollow;

  const activeGroupRef = useRef(activeGroupFilter);
  activeGroupRef.current = activeGroupFilter;

  const pinModeRef = useRef(pinMode);
  pinModeRef.current = pinMode;

  const getPolygonStyle = (feature?: { properties?: BoundaryFeatureProperties }): L.PolylineOptions => {
    const group = feature?.properties?.group || '';
    const matchesFilter = activeGroupRef.current === 'ALL' || group === activeGroupRef.current;
    return {
      renderer: rendererRef.current || undefined,
      color: matchesFilter ? '#9C0000' : '#94A3B8',
      weight: matchesFilter ? 1.35 : 0.75,
      opacity: matchesFilter ? 0.9 : 0.35,
      fillColor: matchesFilter ? '#9C0000' : '#94A3B8',
      fillOpacity: matchesFilter ? 0.22 : 0.06,
      smoothFactor: 0.75,
    };
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      preferCanvas: true,
      minZoom: 4,
      worldCopyJump: true,
    }).setView([-6.9, 109.1], 8);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const renderer = L.canvas({ padding: 0.5 });
    rendererRef.current = renderer;

    const coverageLayer = L.geoJSON(undefined, {
      style: (feature) => getPolygonStyle(feature as { properties?: BoundaryFeatureProperties }),
      onEachFeature: (feature, layer) => {
        layer.on('mouseover', function (this: L.Path) {
          this.setStyle({ weight: 2.4, fillOpacity: 0.38 });
          this.bringToFront();
        });
        layer.on('mouseout', function (this: L.Path) {
          this.setStyle(getPolygonStyle(feature as { properties?: BoundaryFeatureProperties }));
        });
        layer.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          onPointClickRef.current(e.latlng.lat, e.latlng.lng);
          if (!pinModeRef.current && feature.id) {
            onSelectBoundaryRef.current(String(feature.id));
          }
        });
      },
    }).addTo(map);

    const selectedLayer = L.geoJSON(undefined, {
      style: {
        renderer,
        color: '#650000',
        weight: 3,
        opacity: 1,
        fillColor: '#B91C1C',
        fillOpacity: 0.3,
        dashArray: '8 5',
      },
      interactive: false,
    }).addTo(map);

    coverageLayerRef.current = coverageLayer;
    selectedLayerRef.current = selectedLayer;
    mapRef.current = map;

    const loadViewport = async () => {
      if (!mapRef.current || !coverageLayerRef.current) return;
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      const controller = new AbortController();
      fetchAbortRef.current = controller;

      const bounds = mapRef.current.getBounds();
      const bbox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]
        .map((n) => Math.max(-180, Math.min(180, n)).toFixed(7))
        .join(',');

      setLoadingFeatures(true);
      setMapError(null);

      try {
        const res = await fetch(
          `/api/map/features?bbox=${encodeURIComponent(bbox)}&zoom=${mapRef.current.getZoom()}`,
          { signal: controller.signal }
        );
        const json = await res.json();
        if (!json.ok || !json.data) {
          setMapError(json.error || 'Gagal memuat poligon area.');
          return;
        }
        coverageLayerRef.current.clearLayers();
        coverageLayerRef.current.addData(json.data.features || []);
        setMatchingCount(json.data.matching || 0);
        setTruncatedNotice(Boolean(json.data.truncated));
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setMapError('Gagal mengambil data boundary dari server.');
        }
      } finally {
        if (fetchAbortRef.current === controller) {
          setLoadingFeatures(false);
        }
      }
    };

    const scheduleViewport = () => {
      if (viewportTimerRef.current) window.clearTimeout(viewportTimerRef.current);
      viewportTimerRef.current = window.setTimeout(loadViewport, 220);
    };

    map.on('moveend zoomend', scheduleViewport);
    map.on('dragstart', () => {
      onPauseGpsFollowRef.current();
    });
    map.on('click', (e: L.LeafletMouseEvent) => {
      onPointClickRef.current(e.latlng.lat, e.latlng.lng);
    });

    const syncMapSize = () => {
      if (!mapRef.current) return;
      const prevSize = mapRef.current.getSize();
      mapRef.current.invalidateSize({ pan: false });
      const nextSize = mapRef.current.getSize();
      if ((prevSize.x === 0 || prevSize.y === 0) && nextSize.x > 0 && nextSize.y > 0) {
        loadViewport();
      }
    };

    const rafId = window.requestAnimationFrame(syncMapSize);
    const resizeTimer = window.setTimeout(syncMapSize, 180);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      observer = new ResizeObserver(() => {
        syncMapSize();
      });
      observer.observe(mapContainerRef.current);
    }

    loadViewport();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      observer?.disconnect();
      if (viewportTimerRef.current) window.clearTimeout(viewportTimerRef.current);
      if (fetchAbortRef.current) fetchAbortRef.current.abort();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-style polygons when active group filter changes
  useEffect(() => {
    if (!coverageLayerRef.current) return;
    coverageLayerRef.current.setStyle((feature) =>
      getPolygonStyle(feature as { properties?: BoundaryFeatureProperties })
    );
  }, [activeGroupFilter]);

  // Update selected boundary highlight
  useEffect(() => {
    if (!selectedLayerRef.current || !mapRef.current) return;
    selectedLayerRef.current.clearLayers();
    if (selectedFeature) {
      selectedLayerRef.current.addData(selectedFeature);
      const bounds = selectedLayerRef.current.getBounds();
      if (bounds.isValid()) {
        mapRef.current.fitBounds(bounds, { padding: [70, 70], maxZoom: 15 });
      }
    }
  }, [selectedFeature]);

  // Fly to searched or checked target
  useEffect(() => {
    if (!flyToTarget || !mapRef.current) return;
    mapRef.current.setView([flyToTarget.lat, flyToTarget.lng], flyToTarget.zoom ?? 16, {
      animate: true,
      duration: 0.55,
    });
  }, [flyToTarget]);

  // Update point check marker pin
  useEffect(() => {
    if (!mapRef.current) return;
    if (!pointCheck) {
      if (pointMarkerRef.current) {
        mapRef.current.removeLayer(pointMarkerRef.current);
        pointMarkerRef.current = null;
      }
      return;
    }

    const latlng = L.latLng(pointCheck.lat, pointCheck.lng);
    const html = `<span class="ira-point-pin" data-state="${pointCheck.state}"></span>`;

    if (!pointMarkerRef.current) {
      const icon = L.divIcon({
        className: 'ira-point-pin-wrapper',
        html,
        iconSize: [28, 28],
        iconAnchor: [14, 28],
      });
      pointMarkerRef.current = L.marker(latlng, {
        icon,
        zIndexOffset: 900,
        interactive: false,
      }).addTo(mapRef.current);
    } else {
      pointMarkerRef.current.setLatLng(latlng);
      const el = pointMarkerRef.current.getElement();
      const pin = el?.querySelector('.ira-point-pin');
      if (pin) {
        pin.setAttribute('data-state', pointCheck.state);
      }
    }
  }, [pointCheck]);

  // Update GPS position marker & circle
  useEffect(() => {
    if (!mapRef.current) return;
    if (!gpsTracking || !gpsPosition) {
      if (gpsMarkerRef.current) {
        mapRef.current.removeLayer(gpsMarkerRef.current);
        gpsMarkerRef.current = null;
      }
      if (gpsCircleRef.current) {
        mapRef.current.removeLayer(gpsCircleRef.current);
        gpsCircleRef.current = null;
      }
      return;
    }

    const latlng = L.latLng(gpsPosition.lat, gpsPosition.lng);
    if (!gpsMarkerRef.current) {
      const icon = L.divIcon({
        className: 'ira-gps-wrapper',
        html: '<span class="ira-gps-dot"></span>',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      gpsMarkerRef.current = L.marker(latlng, {
        icon,
        zIndexOffset: 1000,
        interactive: false,
      }).addTo(mapRef.current);
      gpsCircleRef.current = L.circle(latlng, {
        radius: gpsPosition.accuracy,
        color: '#9C0000',
        weight: 1.5,
        opacity: 0.5,
        fillColor: '#EF4444',
        fillOpacity: 0.1,
        interactive: false,
      }).addTo(mapRef.current);
    } else {
      gpsMarkerRef.current.setLatLng(latlng);
      gpsCircleRef.current?.setLatLng(latlng).setRadius(gpsPosition.accuracy);
    }
  }, [gpsTracking, gpsPosition]);

  const handleZoomToSelected = () => {
    if (!selectedLayerRef.current || !mapRef.current) return;
    const bounds = selectedLayerRef.current.getBounds();
    if (bounds.isValid()) {
      mapRef.current.fitBounds(bounds, { padding: [70, 70], maxZoom: 16 });
    }
  };

  const vertexCount =
    selectedFeature?.geometry.type === 'Polygon'
      ? selectedFeature.geometry.coordinates[0]?.length || 0
      : selectedFeature?.geometry.type === 'MultiPolygon'
        ? selectedFeature.geometry.coordinates[0]?.[0]?.length || 0
        : 0;

  return (
    <div
      id="map-canvas"
      className={`order-1 md:order-2 relative isolate z-0 w-full flex-none h-[420px] sm:h-[460px] md:flex-1 md:w-auto md:h-full md:min-h-0 bg-slate-200 border-b md:border-b-0 border-slate-200 overflow-hidden ${
        pinMode ? '[&_.leaflet-grab]:!cursor-crosshair [&_.leaflet-interactive]:!cursor-crosshair' : ''
      }`}
    >
      <div
        ref={mapContainerRef}
        className="absolute inset-0 w-full h-full"
        role="application"
        aria-label="Peta jangkauan Internet Rakyat"
      />

      {/* Top-left clean map context bar + Mode Pin toggle */}
      <div className="pointer-events-none absolute top-4 left-4 z-[400] flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-white/95 backdrop-blur-sm border border-slate-200 px-3 py-1.5 text-xs text-slate-700 shadow-sm">
          <Layers className="w-3.5 h-3.5 text-[#9C0000]" aria-hidden="true" />
          <span className="font-medium text-slate-900">Indonesia</span>
          <span className="text-slate-300" aria-hidden="true">/</span>
          <span>Jaringan 5G FWA IRA</span>
        </div>

        <button
          type="button"
          onClick={onTogglePinMode}
          aria-pressed={pinMode}
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
            pinMode
              ? 'bg-[#D61F1F] text-white border-[#D61F1F] hover:bg-[#B91C1C]'
              : 'bg-white/95 backdrop-blur-sm text-slate-700 border-slate-200 hover:border-slate-300 hover:text-slate-900'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{pinMode ? 'Mode Pin Aktif · Ketuk Peta' : 'Mode Pin'}</span>
        </button>

        {loadingFeatures && (
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 backdrop-blur-sm border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9C0000]" aria-hidden="true" />
            <span>Memuat area coverage...</span>
          </div>
        )}
      </div>

      {/* Bottom-left viewport area summary + tip */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-[400] flex flex-col gap-2 max-w-[calc(100%-6rem)]">
        {gpsTracking && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/95 backdrop-blur-sm border border-slate-200 px-3.5 py-2.5 shadow-sm">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{gpsStatusTitle}</p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                {gpsStatusInfo}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleGpsFollow}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                {gpsFollowing ? 'Jeda Ikuti' : 'Ikuti Saya'}
              </button>
              <button
                type="button"
                onClick={onStopGps}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                Hentikan
              </button>
            </div>
          </div>
        )}

        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white/95 backdrop-blur-sm border border-slate-200 px-3 py-1.5 text-xs text-slate-600 shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#9C0000]/25 border border-[#9C0000]" />
            <span className="font-medium text-slate-800">Area Tercover</span>
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="tabular-nums">
            {nf.format(matchingCount)} area di tampilan peta
          </span>
          {truncatedNotice && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-amber-700 font-medium">Perbesar peta untuk detail penuh</span>
            </>
          )}
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-slate-500">
            Ketuk peta untuk cek coverage
          </span>
        </div>
      </div>

      {/* Map notice/error */}
      {mapError && (
        <div
          role="alert"
          className="absolute top-16 left-4 z-[400] max-w-sm rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-800 shadow-sm"
        >
          {mapError}
        </div>
      )}

      {/* Selected Boundary Detail Card (top-right floating drawer) */}
      {selectedFeature && (
        <aside
          className="absolute top-4 right-4 z-[400] w-80 max-w-[calc(100%-2rem)] rounded-xl bg-white border border-slate-200 shadow-md overflow-hidden"
          aria-label="Detail boundary area"
        >
          <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Detail Area Boundary</p>
              <h3 className="text-sm font-bold text-slate-900 truncate font-display">
                {selectedFeature.properties.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClearBoundary}
              aria-label="Tutup detail boundary"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Mitra / Group</span>
              <span className="font-semibold text-slate-900">{selectedFeature.properties.group}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Status Jaringan</span>
              <span className="font-semibold text-emerald-700">
                {selectedFeature.properties.status === 'active' ? 'Aktif (Tercover)' : selectedFeature.properties.status}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Titik Poligon</span>
              <span className="font-mono tabular-nums text-slate-800">{nf.format(vertexCount)} titik</span>
            </div>
            {selectedDetails.slice(0, 3).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500 shrink-0">{label}</span>
                <span className="font-mono text-[11px] text-slate-700 truncate">{value}</span>
              </div>
            ))}

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleZoomToSelected}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fokus Area</span>
              </button>
              <button
                type="button"
                onClick={() => onRegisterFromBoundary(selectedFeature)}
                className="flex-1 inline-flex items-center justify-center px-3 py-2 text-xs font-semibold rounded-lg bg-[#9C0000] hover:bg-[#7D0000] text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Daftar di Area Ini
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
