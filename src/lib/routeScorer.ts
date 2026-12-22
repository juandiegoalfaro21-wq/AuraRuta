import {
  formatDistance,
  formatDuration,
  haversineMeters,
  type ComputedRouteOption,
  type LatLngPoint,
  type ReportType,
  type RoadReport,
} from '../types/auraruta';

export type RouteChangeMode =
  | 'different'
  | 'easiest'
  | 'fastest'
  | 'shortest'
  | 'avoid_reports';

export interface RouteChangeIntent {
  isReroute: boolean;
  resetToNormal?: boolean;
  mode: RouteChangeMode;
  avoidTypes: ReportType[];
  avoidHighways: boolean;
  avoidTolls: boolean;
  avoidFerries: boolean;
  reasonLabel: string;
}

export interface ScoredRouteChoice {
  route: ComputedRouteOption;
  index: number;
  avoidHits: number;
  totalHazardHits: number;
  overlapWithCurrent: number;
  isDistinct: boolean;
}

export interface LateralDetourTarget {
  point: LatLngPoint;
  sideLabel: string;
}

const AVOID_TYPE_LABELS: Partial<Record<ReportType, string>> = {
  police: 'policías',
  radar: 'radares',
  traffic: 'tráfico pesado',
  accident: 'accidentes',
  pothole: 'baches',
  roadwork: 'obras',
  closed: 'calles cerradas',
  hazard: 'peligros',
  stopped_vehicle: 'vehículos detenidos',
};

const ALL_HAZARD_TYPES: ReportType[] = [
  'police',
  'radar',
  'traffic',
  'accident',
  'pothole',
  'roadwork',
  'closed',
  'hazard',
  'stopped_vehicle',
];

function extractLatLng(pt: unknown): LatLngPoint | null {
  if (!pt || typeof pt !== 'object') return null;
  const anyPt = pt as { lat?: number | (() => number); lng?: number | (() => number) };
  if (typeof anyPt.lat === 'function' && typeof anyPt.lng === 'function') {
    const lat = anyPt.lat();
    const lng = anyPt.lng();
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  if (typeof anyPt.lat === 'number' && typeof anyPt.lng === 'number') {
    if (Number.isFinite(anyPt.lat) && Number.isFinite(anyPt.lng)) {
      return { lat: anyPt.lat, lng: anyPt.lng };
    }
  }
  return null;
}

/** Determine natural Spanish compass side label from a perpendicular displacement vector */
function cardinalSideLabel(dLatMeters: number, dLngMeters: number): string {
  const absLat = Math.abs(dLatMeters);
  const absLng = Math.abs(dLngMeters);
  if (absLat >= absLng * 1.15) {
    return dLatMeters >= 0 ? 'lado norte' : 'lado sur';
  }
  if (absLng >= absLat * 1.15) {
    return dLngMeters >= 0 ? 'lado este' : 'lado oeste';
  }
  const ns = dLatMeters >= 0 ? 'noreste' : 'sureste';
  const nw = dLatMeters >= 0 ? 'noroeste' : 'suroeste';
  return `lado ${dLngMeters >= 0 ? ns : nw}`;
}

/**
 * Compute real perpendicular lateral waypoint targets so Google Routes API
 * discovers genuinely different roads/sides between origin and destination.
 */
export function buildLateralDetourTargets(
  origin: LatLngPoint,
  destination: LatLngPoint,
  group: 1 | 2
): LateralDetourTarget[] {
  const totalMeters = haversineMeters(origin, destination);
  if (!Number.isFinite(totalMeters) || totalMeters < 400) {
    return [];
  }

  const avgLatRad = (((origin.lat + destination.lat) / 2) * Math.PI) / 180;
  const metersPerDegLat = 111320;
  const metersPerDegLng = Math.max(20000, Math.cos(avgLatRad) * 111320);

  const dx = (destination.lng - origin.lng) * metersPerDegLng;
  const dy = (destination.lat - origin.lat) * metersPerDegLat;
  const len = Math.hypot(dx, dy);
  if (len < 10) return [];

  // Unit perpendicular vector (left side of travel direction)
  const px = -dy / len;
  const py = dx / len;

  const baseOffset =
    group === 1
      ? Math.min(4200, Math.max(450, totalMeters * 0.22))
      : Math.min(6200, Math.max(750, totalMeters * 0.35));

  const configs =
    group === 1
      ? [
          { t: 0.5, sign: 1, mult: 1 },
          { t: 0.5, sign: -1, mult: 1 },
        ]
      : [
          { t: 0.38, sign: 1, mult: 1 },
          { t: 0.62, sign: -1, mult: 1 },
        ];

  return configs.map(({ t, sign, mult }) => {
    const offMeters = baseOffset * mult * sign;
    const dLngM = px * offMeters;
    const dLatM = py * offMeters;
    const baseLat = origin.lat + (destination.lat - origin.lat) * t;
    const baseLng = origin.lng + (destination.lng - origin.lng) * t;
    return {
      point: {
        lat: baseLat + dLatM / metersPerDegLat,
        lng: baseLng + dLngM / metersPerDegLng,
      },
      sideLabel: cardinalSideLabel(dLatM, dLngM),
    };
  });
}

/** Normalized signature to tell whether two routes are genuinely distinct roads */
export function routeSignature(route: ComputedRouteOption): string {
  const cleanSummary = route.summary
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const distBucket = Math.round(route.distanceMeters / 150);
  const stepBucket = route.steps.length;
  return `${cleanSummary}|${distBucket}|${stepBucket}`;
}

/** Sample coordinates along a route polyline (falling back to fallbackPath or step points) */
function sampleRoutePoints(route: ComputedRouteOption, minSpacingMeters = 120): LatLngPoint[] {
  const sampled: LatLngPoint[] = [];
  const rawPath = (route.rawRoute as unknown as { path?: unknown[] } | undefined)?.path;
  const sourcePath =
    Array.isArray(rawPath) && rawPath.length > 0
      ? rawPath
      : Array.isArray(route.fallbackPath) && route.fallbackPath.length > 0
      ? route.fallbackPath
      : null;

  if (sourcePath) {
    let lastKept: LatLngPoint | null = null;
    for (let i = 0; i < sourcePath.length; i++) {
      const pt = extractLatLng(sourcePath[i]);
      if (!pt) continue;
      if (!lastKept || i === sourcePath.length - 1 || haversineMeters(lastKept, pt) >= minSpacingMeters) {
        sampled.push(pt);
        lastKept = pt;
      }
    }
    if (sampled.length > 0) return sampled;
  }

  for (const s of route.steps) {
    if (s.startLocation) sampled.push(s.startLocation);
    if (s.startLocation && s.endLocation) {
      sampled.push({
        lat: (s.startLocation.lat + s.endLocation.lat) / 2,
        lng: (s.startLocation.lng + s.endLocation.lng) / 2,
      });
    }
    if (s.endLocation) sampled.push(s.endLocation);
  }
  return sampled;
}

/**
 * Compute fraction (0..1) of routeA's middle points that lie within thresholdMeters of routeB.
 * Excludes first/last 12% near origin & destination where every real route naturally shares streets.
 */
export function computeRouteOverlapRatio(
  routeA: ComputedRouteOption,
  routeB: ComputedRouteOption,
  thresholdMeters = 160
): number {
  const ptsAAll = sampleRoutePoints(routeA, 140);
  const ptsB = sampleRoutePoints(routeB, 140);
  if (ptsAAll.length === 0 || ptsB.length === 0) return 0;

  // Trim start/end segments shared at origin & destination
  const trim = ptsAAll.length >= 10 ? Math.max(1, Math.floor(ptsAAll.length * 0.12)) : 0;
  const ptsA = trim > 0 ? ptsAAll.slice(trim, ptsAAll.length - trim) : ptsAAll;
  if (ptsA.length === 0) return 0;

  // Cap check count for fast 60fps UI responsiveness
  const stepA = Math.max(1, Math.floor(ptsA.length / 40));
  let checked = 0;
  let shared = 0;
  for (let i = 0; i < ptsA.length; i += stepA) {
    checked++;
    const p = ptsA[i];
    for (let j = 0; j < ptsB.length; j++) {
      if (haversineMeters(p, ptsB[j]) <= thresholdMeters) {
        shared++;
        break;
      }
    }
  }
  return checked === 0 ? 0 : shared / checked;
}

/** Count unique active community reports within maxDistMeters of a route */
export function countReportsAlongRoute(
  route: ComputedRouteOption,
  reports: RoadReport[],
  types?: ReportType[],
  maxDistMeters = 280
): number {
  const candidates = reports.filter((r) => {
    if (r.status !== 'active' || r.type === 'fuel') return false;
    if (types && types.length > 0 && !types.includes(r.type)) return false;
    return true;
  });
  if (candidates.length === 0) return 0;

  const pts = sampleRoutePoints(route, 120);
  if (pts.length === 0) return 0;

  let count = 0;
  for (const rep of candidates) {
    const repPt = { lat: rep.lat, lng: rep.lng };
    for (let i = 0; i < pts.length; i++) {
      if (haversineMeters(pts[i], repPt) <= maxDistMeters) {
        count++;
        break;
      }
    }
  }
  return count;
}

/** Parse natural Spanish voice requests asking Sofía to change/avoid routes */
export function parseRouteChangeIntent(normText: string): RouteChangeIntent {
  const empty: RouteChangeIntent = {
    isReroute: false,
    mode: 'different',
    avoidTypes: [],
    avoidHighways: false,
    avoidTolls: false,
    avoidFerries: false,
    reasonLabel: '',
  };

  // Explicit reset back to normal/standard routing
  if (
    /\b(ruta normal|vuelve a la ruta|regresa a la ruta|quita restricciones|sin restricciones|usa autopista|con autopista|con peaje|usar peajes)\b/.test(
      normText
    )
  ) {
    return {
      ...empty,
      isReroute: true,
      resetToNormal: true,
      mode: 'fastest',
      reasonLabel: 'normal',
    };
  }

  const hasReroutePhrase =
    /\b(otra ruta|otro camino|otra via|otra calle|otro lado|un lado diferente|cualquier lado|cualquier otro lado|otra opcion|otra alternativa|alternativa|cambia la ruta|cambiar ruta|cambiame la ruta|cambieme la ruta|busca otra|buscame otra|busque otra|mandame por otro|mande por otro|manda por otro|mandame por otra|mande por otra|llevame por otro|llevame por otra|ir por otro|ir por otra|irnos por otro|desvia|desviame|recalcula|recalcular|no quiero ir por aqui|no quiero ir por ahi|no quiero pasar por aqui|no quiero pasar por ahi|no me gusta esta ruta|salir de aqui|sacame de aqui|evita|evitar|esquiva|esquivar|donde no haya|que no haya|que no pase|por donde no|rutas diferentes)\b/.test(
      normText
    );

  const hasWithoutModifier =
    /\b(sin policia|sin policias|sin reten|sin retenes|sin radar|sin radares|sin camara|sin camaras|sin trafico|sin presa|sin presas|sin accidente|sin accidentes|sin bache|sin baches|sin hueco|sin huecos|sin obra|sin obras|sin calle cerrada|sin cierres|sin peligro|sin peaje|sin peajes|sin autopista|sin autopistas|sin ferry|sin ferri|menos policia|menos trafico|menos carros|menos vueltas|menos curvas|mas facil|mas sencilla|mas simple|mas corta|mas rapida|mejor ruta|ruta facil|ruta corta|ruta rapida|ruta tranquila|ruta libre|ruta segura|muchos carros|mucho carro|lleno de carros|mucha cola|mucha presa|mucho trafico|hay presa|tapon|trancon|atorado|embotellado)\b/.test(
      normText
    );

  if (!hasReroutePhrase && !hasWithoutModifier) {
    return empty;
  }

  const avoidTypes: ReportType[] = [];
  const pushUnique = (t: ReportType) => {
    if (!avoidTypes.includes(t)) avoidTypes.push(t);
  };

  if (/\b(policia|policias|reten|retenes|control|controles|patrulla|patrullas|transito|oficiales)\b/.test(normText)) {
    pushUnique('police');
  }
  if (/\b(radar|radares|camara|camaras|fotomulta|fotomultas)\b/.test(normText)) {
    pushUnique('radar');
  }
  if (
    /\b(trafico|presa|presas|congestion|fila|embotellamiento|embotellado|taco|tapon|trancon|muchos carros|mucho carro|menos carros|lleno de carros|mucha cola|atorado|carros)\b/.test(
      normText
    )
  ) {
    pushUnique('traffic');
  }
  if (/\b(accidente|accidentes|choque|choques|incidente)\b/.test(normText)) {
    pushUnique('accident');
  }
  if (/\b(bache|baches|hueco|huecos)\b/.test(normText)) {
    pushUnique('pothole');
  }
  if (/\b(obra|obras|construccion|trabajos)\b/.test(normText)) {
    pushUnique('roadwork');
  }
  if (/\b(cerrada|cerradas|cierre|cierres|bloqueada|bloqueo)\b/.test(normText)) {
    pushUnique('closed');
  }
  if (/\b(peligro|peligros|riesgo|riesgos|insegur[ao])\b/.test(normText)) {
    pushUnique('hazard');
  }
  if (/\b(detenido|averiado)\b/.test(normText)) {
    pushUnique('stopped_vehicle');
  }

  const avoidHighways = /\b(autopista|autopistas|carretera rapida|via rapida|pista|freeway|highway)\b/.test(
    normText
  );
  const avoidTolls = /\b(peaje|peajes|cobro|cuota|caseta|casetas|toll)\b/.test(normText);
  const avoidFerries = /\b(ferry|ferri|ferris|barco|balsa)\b/.test(normText);

  let mode: RouteChangeMode = 'different';
  if (avoidTypes.length > 0) {
    mode = 'avoid_reports';
  } else if (/\b(facil|sencilla|simple|tranquila|menos vueltas|menos curvas|segura)\b/.test(normText)) {
    mode = 'easiest';
  } else if (/\b(corta|cortita|menos distancia|mas cerca)\b/.test(normText)) {
    mode = 'shortest';
  } else if (/\b(rapida|rapidita|menos tiempo|volar|apurar|urgente)\b/.test(normText)) {
    mode = 'fastest';
  }

  const parts: string[] = [];
  if (avoidTypes.length > 0) {
    parts.push(...avoidTypes.map((t) => AVOID_TYPE_LABELS[t] || t));
  }
  if (avoidHighways) parts.push('autopistas');
  if (avoidTolls) parts.push('peajes');
  if (avoidFerries) parts.push('ferris');

  let reasonLabel = '';
  if (parts.length > 0) {
    reasonLabel = `sin ${parts.join(' ni ')}`;
  } else if (mode === 'easiest') {
    reasonLabel = 'más fácil';
  } else if (mode === 'shortest') {
    reasonLabel = 'más corta';
  } else if (mode === 'fastest') {
    reasonLabel = 'más rápida';
  } else {
    reasonLabel = 'por otro lado';
  }

  return {
    isReroute: true,
    mode,
    avoidTypes,
    avoidHighways,
    avoidTolls,
    avoidFerries,
    reasonLabel,
  };
}

/** Merge two route arrays keeping genuinely distinct road options (using polyline overlap) */
export function mergeUniqueRoutes(
  existing: ComputedRouteOption[],
  incoming: ComputedRouteOption[],
  maxCount = 8
): ComputedRouteOption[] {
  const combined: ComputedRouteOption[] = [];

  const isDuplicate = (candidate: ComputedRouteOption): boolean => {
    const sig = routeSignature(candidate);
    for (const prev of combined) {
      if (routeSignature(prev) === sig) return true;
      const distClose = Math.abs(prev.distanceMeters - candidate.distanceMeters) <= 300;
      const overlap = computeRouteOverlapRatio(candidate, prev, 150);
      if (overlap >= 0.88 && distClose) return true;
      if (overlap >= 0.94) return true;
    }
    return false;
  };

  for (const r of [...existing, ...incoming]) {
    if (isDuplicate(r)) continue;
    combined.push({
      ...r,
      index: combined.length,
      id: `route_${combined.length}_${r.distanceMeters}`,
    });
    if (combined.length >= maxCount) break;
  }

  return combined;
}

/**
 * Pick the best DIFFERENT route matching the user's spoken request.
 * Remembers previously rejected signatures and favors routes with low road overlap!
 */
export function pickBestAlternativeRoute(
  routes: ComputedRouteOption[],
  reports: RoadReport[],
  intent: RouteChangeIntent,
  excludeSignature: string | null,
  excludeIndex: number | null,
  rejectedSignatures?: Set<string>
): ScoredRouteChoice | null {
  if (routes.length === 0) return null;

  const currentRoute =
    excludeIndex !== null && excludeIndex >= 0 && excludeIndex < routes.length
      ? routes[excludeIndex]
      : null;

  const scored: ScoredRouteChoice[] = routes.map((route, idx) => {
    const sig = routeSignature(route);
    const sameAsCurrent =
      (excludeSignature !== null && sig === excludeSignature) ||
      (excludeIndex !== null && idx === excludeIndex);
    const overlapWithCurrent =
      currentRoute && !sameAsCurrent
        ? computeRouteOverlapRatio(route, currentRoute, 160)
        : sameAsCurrent
        ? 1
        : 0;
    const avoidHits =
      intent.avoidTypes.length > 0
        ? countReportsAlongRoute(route, reports, intent.avoidTypes)
        : 0;
    const totalHazardHits = countReportsAlongRoute(route, reports, ALL_HAZARD_TYPES);
    return {
      route,
      index: idx,
      avoidHits,
      totalHazardHits,
      overlapWithCurrent,
      isDistinct: !sameAsCurrent && overlapWithCurrent < 0.86,
    };
  });

  // 1st priority: genuinely different route NOT previously rejected by the user
  let pool = scored.filter((s) => {
    if (!s.isDistinct) return false;
    if (rejectedSignatures && rejectedSignatures.has(routeSignature(s.route))) {
      return false;
    }
    return true;
  });

  // 2nd priority: if user already cycled through all options once, allow any distinct route except current
  if (pool.length === 0) {
    pool = scored.filter((s) => s.isDistinct);
  }

  if (pool.length === 0) {
    return null;
  }

  const trafficDelayMs = (r: ComputedRouteOption) =>
    Math.max(0, r.durationMillis - r.staticDurationMillis);

  pool.sort((a, b) => {
    // Strongly prefer genuinely different corridors (< 65% overlap) over near-identical variants
    const aVeryDiff = a.overlapWithCurrent < 0.65 ? 0 : 1;
    const bVeryDiff = b.overlapWithCurrent < 0.65 ? 0 : 1;

    if (intent.avoidTypes.length > 0) {
      if (a.avoidHits !== b.avoidHits) return a.avoidHits - b.avoidHits;
      // When avoiding traffic/cars, also rank real live Google traffic delay
      if (intent.avoidTypes.includes('traffic')) {
        const delayDiff = trafficDelayMs(a.route) - trafficDelayMs(b.route);
        if (Math.abs(delayDiff) >= 90000) return delayDiff;
      }
    }
    if (intent.avoidTolls && a.route.hasTollHint !== b.route.hasTollHint) {
      return a.route.hasTollHint ? 1 : -1;
    }
    if (intent.mode === 'easiest') {
      const stepDiff = a.route.steps.length - b.route.steps.length;
      if (Math.abs(stepDiff) >= 2) return stepDiff;
      if (a.totalHazardHits !== b.totalHazardHits) return a.totalHazardHits - b.totalHazardHits;
      return a.route.durationMillis - b.route.durationMillis;
    }
    if (intent.mode === 'shortest') {
      if (a.route.distanceMeters !== b.route.distanceMeters) {
        return a.route.distanceMeters - b.route.distanceMeters;
      }
      return a.route.durationMillis - b.route.durationMillis;
    }
    if (intent.mode === 'fastest') {
      return a.route.durationMillis - b.route.durationMillis;
    }

    // For 'different' ("otra ruta por otro lado"): favor a genuinely different side first, then fewer hazards/traffic
    if (aVeryDiff !== bVeryDiff) return aVeryDiff - bVeryDiff;
    if (a.totalHazardHits !== b.totalHazardHits) return a.totalHazardHits - b.totalHazardHits;
    const overlapDiff = a.overlapWithCurrent - b.overlapWithCurrent;
    if (Math.abs(overlapDiff) >= 0.18) return overlapDiff;
    return a.route.durationMillis - b.route.durationMillis;
  });

  return pool[0];
}

/** Build a clear, honest Spanish spoken reply describing the switched route */
export function formatRouteSwitchSpeech(
  choice: ScoredRouteChoice,
  intent: RouteChangeIntent,
  previousAvoidHits: number | null
): string {
  const dur = formatDuration(choice.route.durationMillis / 1000);
  const dist = formatDistance(choice.route.distanceMeters);
  const summary = choice.route.summary || `Ruta ${choice.index + 1}`;
  const sidePart = choice.route.corridorLabel ? `por el ${choice.route.corridorLabel}, ` : '';
  const trafficMin = Math.round(
    (choice.route.durationMillis - choice.route.staticDurationMillis) / 60000
  );
  const firstStep = choice.route.steps[0]?.instruction;

  let detail = '';
  if (intent.avoidTypes.length > 0) {
    const label = intent.avoidTypes.map((t) => AVOID_TYPE_LABELS[t] || t).join(' ni ');
    if (choice.avoidHits === 0) {
      if (intent.avoidTypes.includes('traffic') && trafficMin <= 1) {
        detail = ' Esta vía se ve más despejada y sin reportes de tráfico.';
      } else if (intent.avoidTypes.includes('traffic') && trafficMin >= 2) {
        detail = ` Tiene alrededor de ${trafficMin} minutos de tráfico actual.`;
      } else {
        detail = ` No hay reportes activos de ${label} en esta vía.`;
      }
    } else if (previousAvoidHits !== null && choice.avoidHits < previousAvoidHits) {
      detail = ` Tiene menos reportes de ${label}: ${choice.avoidHits} en lugar de ${previousAvoidHits}.`;
    } else {
      detail = ` Ojo, en esta vía también hay ${choice.avoidHits} reporte${choice.avoidHits === 1 ? '' : 's'} de ${label}.`;
    }
  } else if (intent.mode === 'easiest') {
    detail = ` Es más sencilla, con ${choice.route.steps.length} indicaciones.`;
  } else if (intent.avoidTolls && !choice.route.hasTollHint) {
    detail = ' Sin peajes marcados.';
  } else if (intent.avoidHighways) {
    detail = ' Evitando autopistas.';
  } else if (choice.overlapWithCurrent < 0.5) {
    detail = ' Va por un corredor completamente distinto.';
  } else if (choice.totalHazardHits === 0) {
    detail = ' Sin alertas reportadas en esta ruta.';
  }

  const nextCue = firstStep ? ` Primero: ${firstStep}` : '';
  return `Listo, cambié a otra ruta ${sidePart}vía ${summary}: ${dur}, ${dist}.${detail}${nextCue}`;
}
