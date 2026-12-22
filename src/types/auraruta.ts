export type ReportType =
  | 'police'
  | 'radar'
  | 'traffic'
  | 'accident'
  | 'pothole'
  | 'roadwork'
  | 'closed'
  | 'hazard'
  | 'stopped_vehicle'
  | 'fuel';

export type FuelType = 'regular' | 'premium' | 'diesel' | 'ev';

export type VehicleMode = 'auto' | 'moto' | 'bici' | 'pie';

export type ThemeMode = 'auto' | 'light' | 'dark';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RoadReport {
  id: string;
  type: ReportType;
  lat: number;
  lng: number;
  heading?: number | null;
  note?: string | null;
  fuelPrice?: number | null;
  fuelType?: FuelType | null;
  speedLimit?: number | null;
  status: 'active' | 'cleared';
  stillThereCount: number;
  notThereCount: number;
  createdBy: string;
  createdByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FavoritePlace {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  category: 'home' | 'work' | 'saved';
  createdAtMs: number;
}

export interface TripRecord {
  id: string;
  originLabel: string;
  destLabel: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  distanceMeters: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  fuelSavedLiters: number;
  vehicleMode: VehicleMode;
  createdAtMs: number;
}

export interface UserPreferences {
  themeMode: ThemeMode;
  vehicleMode: VehicleMode;
  voiceVolume: number; // 0..1
  voiceMuted: boolean;
  christmasMode: boolean;
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
  alertRadiusMeters: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  themeMode: 'auto',
  vehicleMode: 'auto',
  voiceVolume: 0.85,
  voiceMuted: false,
  christmasMode: false,
  avoidTolls: false,
  avoidHighways: false,
  avoidFerries: false,
  alertRadiusMeters: 600,
};

export interface ReportMeta {
  type: ReportType;
  label: string;
  shortLabel: string;
  description: string;
  voicePhrase: string;
  bgGradient: string;
  ringColor: string;
  badgeBg: string;
  priority: number; // lower = higher alert priority
  quickSlot: boolean;
}

export const REPORT_CATALOG: Record<ReportType, ReportMeta> = {
  police: {
    type: 'police',
    label: 'Policía / Control',
    shortLabel: 'Policía',
    description: 'Patrulla, retén o control policial en la vía',
    voicePhrase: 'Atención, control policial reportado más adelante.',
    bgGradient: 'linear-gradient(145deg, #2563eb 0%, #1d4ed8 55%, #dc2626 100%)',
    ringColor: '#60a5fa',
    badgeBg: 'rgba(37, 99, 235, 0.14)',
    priority: 1,
    quickSlot: true,
  },
  radar: {
    type: 'radar',
    label: 'Radar / Cámara',
    shortLabel: 'Radar',
    description: 'Cámara o radar de velocidad fijo o móvil',
    voicePhrase: 'Atención, radar de velocidad más adelante. Revisa tu velocidad.',
    bgGradient: 'linear-gradient(145deg, #ef4444 0%, #b91c1c 100%)',
    ringColor: '#f87171',
    badgeBg: 'rgba(239, 68, 68, 0.14)',
    priority: 2,
    quickSlot: true,
  },
  traffic: {
    type: 'traffic',
    label: 'Tráfico pesado',
    shortLabel: 'Tráfico',
    description: 'Congestión fuerte o fila detenida',
    voicePhrase: 'Tráfico pesado reportado en tu camino.',
    bgGradient: 'linear-gradient(145deg, #f97316 0%, #c2410c 100%)',
    ringColor: '#fb923c',
    badgeBg: 'rgba(249, 115, 22, 0.14)',
    priority: 4,
    quickSlot: true,
  },
  hazard: {
    type: 'hazard',
    label: 'Peligro en la vía',
    shortLabel: 'Peligro',
    description: 'Objeto, derrame, animales o riesgo inesperado',
    voicePhrase: 'Precaución, peligro en la vía reportado más adelante.',
    bgGradient: 'linear-gradient(145deg, #eab308 0%, #b45309 100%)',
    ringColor: '#facc15',
    badgeBg: 'rgba(234, 179, 8, 0.16)',
    priority: 3,
    quickSlot: true,
  },
  accident: {
    type: 'accident',
    label: 'Accidente',
    shortLabel: 'Accidente',
    description: 'Colisión o incidente con vehículos involucrados',
    voicePhrase: 'Atención, accidente reportado más adelante. Reduce la velocidad.',
    bgGradient: 'linear-gradient(145deg, #e11d48 0%, #9f1239 100%)',
    ringColor: '#fb7185',
    badgeBg: 'rgba(225, 29, 72, 0.14)',
    priority: 2,
    quickSlot: false,
  },
  pothole: {
    type: 'pothole',
    label: 'Hueco / Bache',
    shortLabel: 'Bache',
    description: 'Bache profundo o daño en la calzada',
    voicePhrase: 'Precaución, hueco o bache reportado adelante.',
    bgGradient: 'linear-gradient(145deg, #d97706 0%, #92400e 100%)',
    ringColor: '#fbbf24',
    badgeBg: 'rgba(217, 119, 6, 0.15)',
    priority: 5,
    quickSlot: false,
  },
  roadwork: {
    type: 'roadwork',
    label: 'Obras en la vía',
    shortLabel: 'Obras',
    description: 'Trabajos viales, maquinaria o desvío parcial',
    voicePhrase: 'Obras en la vía reportadas más adelante.',
    bgGradient: 'linear-gradient(145deg, #f59e0b 0%, #b45309 100%)',
    ringColor: '#fcd34d',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    priority: 5,
    quickSlot: false,
  },
  closed: {
    type: 'closed',
    label: 'Calle cerrada',
    shortLabel: 'Cerrada',
    description: 'Vía bloqueada o cierre total al tránsito',
    voicePhrase: 'Atención, calle cerrada reportada adelante. Considera una ruta alternativa.',
    bgGradient: 'linear-gradient(145deg, #dc2626 0%, #7f1d1d 100%)',
    ringColor: '#fca5a5',
    badgeBg: 'rgba(220, 38, 38, 0.14)',
    priority: 1,
    quickSlot: false,
  },
  stopped_vehicle: {
    type: 'stopped_vehicle',
    label: 'Vehículo detenido',
    shortLabel: 'Detenido',
    description: 'Auto o camión averiado en carril o berma',
    voicePhrase: 'Precaución, vehículo detenido más adelante.',
    bgGradient: 'linear-gradient(145deg, #0284c7 0%, #0369a1 100%)',
    ringColor: '#38bdf8',
    badgeBg: 'rgba(2, 132, 199, 0.14)',
    priority: 4,
    quickSlot: false,
  },
  fuel: {
    type: 'fuel',
    label: 'Precio combustible',
    shortLabel: 'Gasolina',
    description: 'Comparte el precio real de esta estación',
    voicePhrase: 'Estación de combustible reportada cerca de ti.',
    bgGradient: 'linear-gradient(145deg, #10b981 0%, #047857 100%)',
    ringColor: '#34d399',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    priority: 8,
    quickSlot: false,
  },
};

export const ALL_REPORT_TYPES: ReportType[] = [
  'police',
  'radar',
  'traffic',
  'hazard',
  'accident',
  'pothole',
  'roadwork',
  'closed',
  'stopped_vehicle',
  'fuel',
];

export const VEHICLE_META: Record<
  VehicleMode,
  { label: string; sdkMode: 'DRIVING' | 'TWO_WHEELER' | 'BICYCLING' | 'WALKING'; fuelLitersPer100Km: number }
> = {
  auto: { label: 'Auto', sdkMode: 'DRIVING', fuelLitersPer100Km: 7.8 },
  moto: { label: 'Moto', sdkMode: 'TWO_WHEELER', fuelLitersPer100Km: 3.4 },
  bici: { label: 'Bici', sdkMode: 'BICYCLING', fuelLitersPer100Km: 0 },
  pie: { label: 'A pie', sdkMode: 'WALKING', fuelLitersPer100Km: 0 },
};

export interface RouteStepSummary {
  instruction: string;
  maneuver: string;
  distanceMeters: number;
  durationMillis: number;
  startLocation: LatLngPoint | null;
  endLocation: LatLngPoint | null;
}

export interface ComputedRouteOption {
  id: string;
  index: number;
  summary: string;
  distanceMeters: number;
  durationMillis: number;
  staticDurationMillis: number;
  steps: RouteStepSummary[];
  hasTollHint: boolean;
  corridorLabel?: string;
  rawRoute?: google.maps.routes.Route;
  fallbackPath?: LatLngPoint[];
  fallbackBounds?: { south: number; west: number; north: number; east: number };
}

/** Haversine distance in meters between two WGS84 points */
export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`;
  }
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const totalMin = Math.max(1, Math.round(seconds / 60));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatEtaTime(durationSeconds: number): string {
  const arrival = new Date(Date.now() + durationSeconds * 1000);
  return arrival.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatRelativeAge(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Hace unos segundos';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days} d`;
}

export function estimateApproxMinutes(distanceMeters: number, currentSpeedKmh: number): number {
  const effectiveSpeedKmh = currentSpeedKmh >= 12 ? currentSpeedKmh : 38;
  const hours = distanceMeters / 1000 / effectiveSpeedKmh;
  return Math.max(1, Math.round(hours * 60));
}

export function estimateFuelSavedLiters(
  distanceMeters: number,
  vehicleMode: VehicleMode,
  trafficDeltaSeconds: number
): number {
  const baseRate = VEHICLE_META[vehicleMode].fuelLitersPer100Km;
  if (baseRate <= 0) {
    // Non-motorized: liters saved vs driving an average car
    return Math.max(0, (distanceMeters / 1000 / 100) * 7.8);
  }
  // Idle/stop-go fuel avoided via smoother routing
  const idleAvoidedMinutes = Math.max(0, trafficDeltaSeconds / 60);
  const idleRateLitersPerMin = vehicleMode === 'auto' ? 0.015 : 0.006;
  return Number((idleAvoidedMinutes * idleRateLitersPerMin).toFixed(2));
}

export function getAutoIsDark(): boolean {
  const h = new Date().getHours();
  return h >= 19 || h < 6;
}
