import { IRA_API_KEY, IRA_WEB_BASE } from './iraRegister.js';

const IRAMAP_BASE = 'https://iramap.internetrakyat.id';
const INTERNETRAKYAT_REFERER = 'https://internetrakyat.id/';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const COVERAGE_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_VIEWPORT_FEATURES = 1500;
const KNOWN_GROUPS = ['TBG', 'PTI', 'CMI', 'DMT', 'SURGE', 'IBS', 'TLK', 'PROTELINDO'] as const;

type LngLat = [number, number];
type BBox = [number, number, number, number];

interface ParsedCoverageSite {
  id: string;
  name: string;
  status: string;
  group: string;
  bbox: BBox;
  vertices: number;
  ring: LngLat[];
}

interface CoverageDataset {
  fetched_at: string;
  generated_at: string;
  count: number;
  vertices: number;
  bbox: BBox;
  groups: Record<string, number>;
  sites: ParsedCoverageSite[];
  byId: Map<string, ParsedCoverageSite>;
  obtainedAt: number;
}

interface RawCoverageSite {
  id?: string;
  name?: string;
  status?: string;
  location?: string;
}

interface UpstreamSession {
  cookies: Map<string, string>;
  csrfToken: string;
  obtainedAt: number;
}

let datasetCache: CoverageDataset | null = null;
let datasetPromise: Promise<CoverageDataset> | null = null;

let sessionCache: UpstreamSession | null = null;
let sessionPromise: Promise<UpstreamSession> | null = null;

function deriveGroup(name: string): string {
  const upper = name.trim().toUpperCase();
  const prefixMatch = upper.match(/^([A-Z0-9]+)[_\s-]/);
  if (prefixMatch && (KNOWN_GROUPS as readonly string[]).includes(prefixMatch[1])) {
    return prefixMatch[1];
  }
  for (const group of KNOWN_GROUPS) {
    if (upper.startsWith(group)) {
      return group;
    }
  }
  return 'LAINNYA';
}

function parsePgPolygon(raw: string): { ring: LngLat[]; bbox: BBox } | null {
  const text = raw.trim();
  if (!text.startsWith('((') || !text.endsWith('))')) {
    return null;
  }

  const ring: LngLat[] = [];
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const coordRegex = /\(([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?),([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = coordRegex.exec(text)) !== null) {
    const lng = Number(match[1]);
    const lat = Number(match[2]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    ring.push([lng, lat]);
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  if (ring.length < 3) {
    return null;
  }

  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }

  return {
    ring,
    bbox: [minLng, minLat, maxLng, maxLat],
  };
}

function simplifyRing(ring: LngLat[], zoom: number): LngLat[] {
  if (zoom >= 13 || ring.length <= 16) {
    return ring;
  }

  const tolerance =
    zoom >= 11 ? 0.00018 : zoom >= 9 ? 0.00055 : zoom >= 7 ? 0.0016 : 0.0038;
  const tolSq = tolerance * tolerance;

  const out: LngLat[] = [ring[0]];
  let prev = ring[0];
  const lastIdx = ring.length - 1;

  for (let i = 1; i < lastIdx; i++) {
    const pt = ring[i];
    const dx = pt[0] - prev[0];
    const dy = pt[1] - prev[1];
    if (dx * dx + dy * dy >= tolSq) {
      out.push(pt);
      prev = pt;
    }
  }

  out.push(ring[lastIdx]);
  if (out.length < 4) {
    return ring.length <= 4 ? ring : [ring[0], ring[Math.floor(ring.length / 3)], ring[Math.floor((2 * ring.length) / 3)], ring[lastIdx]];
  }
  return out;
}

function bboxesIntersect(a: BBox, b: BBox): boolean {
  return !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
}

function pointInRing(lng: number, lat: number, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function buildStatusSummary(dataset: CoverageDataset) {
  return {
    fetched_at: dataset.fetched_at,
    generated_at: dataset.generated_at,
    count: dataset.count,
    vertices: dataset.vertices,
    bbox: dataset.bbox,
    groups: dataset.groups,
  };
}

function toBoundarySummary(site: ParsedCoverageSite) {
  return {
    id: site.id,
    name: site.name,
    status: site.status,
    group: site.group,
    bbox: site.bbox,
    vertices: site.vertices,
  };
}

async function fetchLiveCoverageDataset(): Promise<CoverageDataset> {
  const res = await fetch(`${IRA_WEB_BASE}/api/app/coverage/sites`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': BROWSER_UA,
      Origin: IRA_WEB_BASE,
      Referer: INTERNETRAKYAT_REFERER,
      'x-api-key': IRA_API_KEY,
    },
  });

  if (!res.ok) {
    throw new Error(`Gagal memuat data coverage terbaru (HTTP ${res.status})`);
  }

  const json = (await res.json()) as { data?: RawCoverageSite[] };
  const rawList = Array.isArray(json?.data) ? json.data : [];
  if (rawList.length === 0) {
    throw new Error('Data coverage dari server kosong.');
  }

  const sites: ParsedCoverageSite[] = [];
  const byId = new Map<string, ParsedCoverageSite>();
  const groups: Record<string, number> = {};
  let totalVertices = 0;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const raw of rawList) {
    if (!raw?.id || !raw?.location) continue;
    const parsed = parsePgPolygon(String(raw.location));
    if (!parsed) continue;

    const name = String(raw.name || raw.id).trim();
    const status = String(raw.status || 'active').trim();
    const group = deriveGroup(name);
    const vertices = parsed.ring.length;

    const site: ParsedCoverageSite = {
      id: String(raw.id),
      name,
      status,
      group,
      bbox: parsed.bbox,
      vertices,
      ring: parsed.ring,
    };

    sites.push(site);
    byId.set(site.id, site);
    groups[group] = (groups[group] || 0) + 1;
    totalVertices += vertices;

    if (parsed.bbox[0] < minLng) minLng = parsed.bbox[0];
    if (parsed.bbox[1] < minLat) minLat = parsed.bbox[1];
    if (parsed.bbox[2] > maxLng) maxLng = parsed.bbox[2];
    if (parsed.bbox[3] > maxLat) maxLat = parsed.bbox[3];
  }

  if (sites.length === 0) {
    throw new Error('Tidak ada poligon coverage valid yang dapat diproses.');
  }

  const nowIso = new Date().toISOString();
  const dataset: CoverageDataset = {
    fetched_at: nowIso,
    generated_at: nowIso,
    count: sites.length,
    vertices: totalVertices,
    bbox: [minLng, minLat, maxLng, maxLat],
    groups,
    sites,
    byId,
    obtainedAt: Date.now(),
  };

  datasetCache = dataset;
  return dataset;
}

async function getCoverageDataset(forceRefresh = false): Promise<CoverageDataset> {
  if (
    !forceRefresh &&
    datasetCache &&
    Date.now() - datasetCache.obtainedAt < COVERAGE_CACHE_TTL_MS
  ) {
    return datasetCache;
  }

  if (forceRefresh || !datasetPromise) {
    const promise = fetchLiveCoverageDataset().finally(() => {
      if (datasetPromise === promise) {
        datasetPromise = null;
      }
    });
    datasetPromise = promise;
  }

  return datasetPromise;
}

function parseSetCookieHeaders(headers: Headers): Array<[string, string]> {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const rawList: string[] =
    typeof getSetCookie === 'function'
      ? getSetCookie.call(headers)
      : headers.get('set-cookie')
        ? [headers.get('set-cookie') as string]
        : [];

  const pairs: Array<[string, string]> = [];
  for (const raw of rawList) {
    const firstSegment = raw.split(';')[0]?.trim();
    if (!firstSegment) continue;
    const eqIdx = firstSegment.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstSegment.slice(0, eqIdx).trim();
    const val = firstSegment.slice(eqIdx + 1).trim();
    pairs.push([name, val]);
  }
  return pairs;
}

function serializeCookies(cookies: Map<string, string>): string {
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function establishUpstreamSession(): Promise<UpstreamSession> {
  const cookies = new Map<string, string>();

  const step1 = await fetch(`${IRAMAP_BASE}/`, {
    method: 'GET',
    headers: {
      Referer: INTERNETRAKYAT_REFERER,
      'User-Agent': BROWSER_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'manual',
  });

  for (const [k, v] of parseSetCookieHeaders(step1.headers)) {
    cookies.set(k, v);
  }

  const step2 = await fetch(`${IRAMAP_BASE}/`, {
    method: 'GET',
    headers: {
      Referer: `${IRAMAP_BASE}/`,
      'User-Agent': BROWSER_UA,
      Cookie: serializeCookies(cookies),
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });

  for (const [k, v] of parseSetCookieHeaders(step2.headers)) {
    cookies.set(k, v);
  }

  const html = await step2.text();
  const csrfMatch = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/i);
  const csrfToken = csrfMatch?.[1] ?? '';

  if (cookies.size === 0 || !step2.ok) {
    throw new Error(`Gagal membuka sesi IRAMap (HTTP ${step2.status})`);
  }

  sessionCache = {
    cookies,
    csrfToken,
    obtainedAt: Date.now(),
  };
  return sessionCache;
}

async function getUpstreamSession(forceRefresh = false): Promise<UpstreamSession> {
  const maxAgeMs = 15 * 60 * 1000;
  if (!forceRefresh && sessionCache && Date.now() - sessionCache.obtainedAt < maxAgeMs) {
    return sessionCache;
  }
  if (!sessionPromise) {
    sessionPromise = establishUpstreamSession().finally(() => {
      sessionPromise = null;
    });
  }
  return sessionPromise;
}

export async function callIramapApi(
  action: string,
  params: Record<string, string> = {},
  method: 'GET' | 'POST' = 'GET',
  retry = true
): Promise<{ status: number; data: unknown }> {
  const session = await getUpstreamSession(false);
  const url = new URL(`${IRAMAP_BASE}/api.php`);
  url.searchParams.set('action', action);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = {
    Referer: `${IRAMAP_BASE}/`,
    Origin: IRAMAP_BASE,
    'User-Agent': BROWSER_UA,
    Cookie: serializeCookies(session.cookies),
    Accept: 'application/json, text/javascript, */*; q=0.01',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (method === 'POST' && session.csrfToken) {
    headers['X-CSRF-Token'] = session.csrfToken;
  }

  const upstreamRes = await fetch(url.toString(), { method, headers });

  for (const [k, v] of parseSetCookieHeaders(upstreamRes.headers)) {
    session.cookies.set(k, v);
  }

  const contentType = upstreamRes.headers.get('content-type') || '';
  const text = await upstreamRes.text();

  if (
    (upstreamRes.status === 401 || upstreamRes.status === 403 || !contentType.includes('json')) &&
    retry
  ) {
    await getUpstreamSession(true);
    return callIramapApi(action, params, method, false);
  }

  try {
    const parsed = JSON.parse(text);
    return { status: upstreamRes.status, data: parsed };
  } catch {
    throw new Error(`Respons tidak valid dari IRAMap (HTTP ${upstreamRes.status})`);
  }
}

export async function getMapStatus() {
  try {
    const dataset = await getCoverageDataset(false);
    return {
      status: 200,
      data: {
        ok: true,
        source: `${IRA_WEB_BASE}/api/app/coverage/sites`,
        data: buildStatusSummary(dataset),
      },
    };
  } catch {
    if (datasetCache) {
      return {
        status: 200,
        data: { ok: true, data: buildStatusSummary(datasetCache) },
      };
    }
    const result = await callIramapApi('status');
    const payload = result.data as { ok?: boolean; data?: unknown };
    if (!payload?.ok || !payload?.data) {
      return callIramapApi('init', {}, 'POST');
    }
    return result;
  }
}

export async function syncMapData() {
  const dataset = await getCoverageDataset(true);
  return {
    status: 200,
    data: {
      ok: true,
      source: `${IRA_WEB_BASE}/api/app/coverage/sites`,
      sync: { state: 'ok', message: 'Data coverage berhasil diperbarui.' },
      data: buildStatusSummary(dataset),
    },
  };
}

export async function getMapFeatures(bboxStr: string, zoomStr: string) {
  const parts = bboxStr.split(',').map((n) => Number(n.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return {
      status: 400,
      data: { ok: false, error: 'Format parameter bbox tidak valid.' },
    };
  }

  const viewportBbox: BBox = [
    Math.min(parts[0], parts[2]),
    Math.min(parts[1], parts[3]),
    Math.max(parts[0], parts[2]),
    Math.max(parts[1], parts[3]),
  ];
  const zoom = Number.isFinite(Number(zoomStr)) ? Number(zoomStr) : 10;

  try {
    const dataset = await getCoverageDataset(false);
    const matchingSites: ParsedCoverageSite[] = [];
    for (const site of dataset.sites) {
      if (bboxesIntersect(site.bbox, viewportBbox)) {
        matchingSites.push(site);
      }
    }

    const truncated = matchingSites.length > MAX_VIEWPORT_FEATURES;
    const sliced = truncated
      ? matchingSites.slice(0, MAX_VIEWPORT_FEATURES)
      : matchingSites;

    const features = sliced.map((site) => ({
      type: 'Feature' as const,
      id: site.id,
      properties: {
        name: site.name,
        status: site.status,
        group: site.group,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [simplifyRing(site.ring, zoom)],
      },
    }));

    return {
      status: 200,
      data: {
        ok: true,
        data: {
          type: 'FeatureCollection',
          features,
          matching: matchingSites.length,
          truncated,
        },
      },
    };
  } catch {
    return callIramapApi('features', { bbox: bboxStr, zoom: String(zoom) });
  }
}

export async function searchMapBoundaries(q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) {
    return { status: 200, data: { ok: true, results: [] } };
  }

  try {
    const dataset = await getCoverageDataset(false);
    const prefixMatches: ParsedCoverageSite[] = [];
    const subMatches: ParsedCoverageSite[] = [];

    for (const site of dataset.sites) {
      const nameLower = site.name.toLowerCase();
      const groupLower = site.group.toLowerCase();
      if (nameLower.startsWith(needle) || groupLower === needle) {
        prefixMatches.push(site);
      } else if (nameLower.includes(needle) || groupLower.includes(needle)) {
        subMatches.push(site);
      }
    }

    const results = [...prefixMatches, ...subMatches]
      .slice(0, 50)
      .map(toBoundarySummary);

    return { status: 200, data: { ok: true, results } };
  } catch {
    return callIramapApi('search', { q });
  }
}

export async function getMapBoundaryOne(id: string) {
  try {
    const dataset = await getCoverageDataset(false);
    const site = dataset.byId.get(id);
    if (!site) {
      return {
        status: 404,
        data: { ok: false, error: 'Boundary area tidak ditemukan.' },
      };
    }

    const feature = {
      type: 'Feature' as const,
      id: site.id,
      properties: {
        name: site.name,
        status: site.status,
        group: site.group,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [site.ring],
      },
    };

    const details: Array<[string, string]> = [
      ['ID Site', site.id],
      [
        'Koordinat',
        `${site.bbox[1].toFixed(4)}..${site.bbox[3].toFixed(4)}, ${site.bbox[0].toFixed(4)}..${site.bbox[2].toFixed(4)}`,
      ],
      ['Sumber Data', 'internetrakyat.id'],
    ];

    return { status: 200, data: { ok: true, feature, details } };
  } catch {
    return callIramapApi('one', { id });
  }
}

export async function checkMapPoint(lat: number, lng: number) {
  try {
    const dataset = await getCoverageDataset(false);
    const matched: ParsedCoverageSite[] = [];

    for (const site of dataset.sites) {
      const [minLng, minLat, maxLng, maxLat] = site.bbox;
      if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) {
        continue;
      }
      if (pointInRing(lng, lat, site.ring)) {
        matched.push(site);
      }
    }

    return {
      status: 200,
      data: {
        ok: true,
        covered: matched.length > 0,
        results: matched.map(toBoundarySummary),
      },
    };
  } catch {
    return callIramapApi('point', {
      lat: lat.toFixed(7),
      lng: lng.toFixed(7),
    });
  }
}

export async function searchAddressGeocode(q: string) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('countrycodes', 'id');
  url.searchParams.set('limit', '6');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('q', q);

  const nomRes = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'IRAMap-Coverage-Portal/1.0 (contact@internetrakyat.id)',
      'Accept-Language': 'id,en;q=0.8',
    },
  });

  if (!nomRes.ok) {
    return { status: 502, data: { ok: false, error: 'Layanan pencarian alamat sedang sibuk.' } };
  }

  const raw = (await nomRes.json()) as Array<{
    place_id: number;
    display_name: string;
    lat: string;
    lon: string;
    type?: string;
  }>;

  const results = raw.map((item) => ({
    place_id: String(item.place_id),
    display_name: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type,
  }));

  return { status: 200, data: { ok: true, results } };
}

export async function reverseGeocodeCoords(lat: number, lng: number) {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', lat.toFixed(6));
  url.searchParams.set('lon', lng.toFixed(6));
  url.searchParams.set('zoom', '18');

  const nomRes = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'IRAMap-Coverage-Portal/1.0 (contact@internetrakyat.id)',
      'Accept-Language': 'id,en;q=0.8',
    },
  });

  if (!nomRes.ok) {
    return { status: 200, data: { ok: true, address: '' } };
  }

  const data = (await nomRes.json()) as { display_name?: string };
  return { status: 200, data: { ok: true, address: data.display_name || '' } };
}

export function extractLatLngFromString(input: string): { lat: number; lng: number } | null {
  const text = String(input || '').trim();
  if (!text) return null;

  // 1. Direct "lat, lng" or "lat lng" or "(lat, lng)"
  const cleaned = text.replace(/^\(\s*|\s*\)$/g, '');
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

  // 2. Google Maps !3dLAT!4dLNG
  const dataPinMatch = text.match(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)/);
  if (dataPinMatch) {
    const lat = parseFloat(dataPinMatch[1]);
    const lng = parseFloat(dataPinMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  // 3. Google Maps @LAT,LNG
  const atMatch = text.match(/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  // 4. Query params ?q=LAT,LNG or ?ll=LAT,LNG or query=LAT,LNG or geo:LAT,LNG
  const queryMatch = text.match(
    /(?:[?&](?:q|ll|query|center)=|geo:)([+-]?\d+(?:\.\d+)?)(?:,|%2C|\s+)([+-]?\d+(?:\.\d+)?)/i
  );
  if (queryMatch) {
    const lat = parseFloat(queryMatch[1]);
    const lng = parseFloat(queryMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  return null;
}

export async function resolveGoogleMapsUrl(rawUrl: string) {
  const direct = extractLatLngFromString(rawUrl);
  if (direct) {
    return { status: 200, data: { ok: true, ...direct } };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl.trim());
  } catch {
    return { status: 400, data: { ok: false, error: 'URL Google Maps tidak valid.' } };
  }

  const allowedHosts = [
    'maps.app.goo.gl',
    'goo.gl',
    'maps.google.com',
    'www.google.com',
    'google.com',
    'www.google.co.id',
    'google.co.id',
  ];
  if (!allowedHosts.includes(parsedUrl.hostname.toLowerCase())) {
    return { status: 400, data: { ok: false, error: 'Gunakan link resmi Google Maps.' } };
  }

  const res = await fetch(parsedUrl.toString(), {
    method: 'GET',
    redirect: 'follow',
    headers: { 'User-Agent': BROWSER_UA },
  });

  const fromFinalUrl = extractLatLngFromString(res.url);
  if (fromFinalUrl) {
    return { status: 200, data: { ok: true, ...fromFinalUrl } };
  }

  const html = await res.text();
  const fromBody = extractLatLngFromString(html);
  if (fromBody) {
    return { status: 200, data: { ok: true, ...fromBody } };
  }

  return {
    status: 422,
    data: {
      ok: false,
      error: 'Koordinat tidak ditemukan di link Google Maps tersebut. Salin koordinatnya langsung.',
    },
  };
}

export { IRAMAP_BASE };
