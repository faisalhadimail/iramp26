export interface MapStatusData {
  fetched_at: string;
  count: number;
  vertices: number;
  bbox: [number, number, number, number];
  groups: Record<string, number>;
  generated_at?: string;
}

export interface BoundarySearchResult {
  id: string;
  name: string;
  status: string;
  group: string;
  bbox: [number, number, number, number];
  vertices: number;
}

export interface BoundaryFeatureProperties {
  name: string;
  status: string;
  bts_id?: string;
  cluster_id?: string;
  mitra_id?: string;
  core_network_id?: string;
  location_id?: string;
  updated_at?: string;
  group: string;
}

export interface GeoJsonPolygonFeature {
  type: 'Feature';
  id: string;
  properties: BoundaryFeatureProperties;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface FeaturesResponse {
  ok: boolean;
  data?: {
    type: 'FeatureCollection';
    features: GeoJsonPolygonFeature[];
    matching: number;
    truncated?: boolean;
  };
  error?: string;
}

export interface PointCheckResult {
  ok: boolean;
  covered: boolean;
  results: BoundarySearchResult[];
  error?: string;
}

export interface GeocodeResult {
  place_id: string;
  display_name: string;
  lat: number;
  lng: number;
  type?: string;
}

export interface CoverageAreaSummary {
  id: string;
  name: string;
  group: string;
  status: string;
}

export interface RegistrationRecord {
  id: string;
  fullName: string;
  nik: string;
  whatsapp: string;
  email: string;
  address: string;
  notes: string;
  installSchedule: string;
  packageId: string;
  packageName: string;
  packagePrice: number;
  lat: number;
  lng: number;
  coverageAreas: CoverageAreaSummary[];
  createdAt: string;
  status: 'Menunggu Verifikasi' | 'Terjadwal Instalasi';
}

export interface RegistrationInput {
  fullName: string;
  nik: string;
  whatsapp: string;
  email: string;
  address: string;
  notes: string;
  installSchedule: string;
  packageId: string;
  lat: number;
  lng: number;
  coverageAreas: CoverageAreaSummary[];
}
