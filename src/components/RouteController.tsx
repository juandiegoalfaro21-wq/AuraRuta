import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  VEHICLE_META,
  haversineMeters,
  type ComputedRouteOption,
  type LatLngPoint,
  type RouteStepSummary,
  type VehicleMode,
} from '../types/auraruta';
import { buildLateralDetourTargets, mergeUniqueRoutes } from '../lib/routeScorer';

export interface VoiceSearchRequest {
  token: number;
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
  includeLateralDetours?: boolean;
  detourGroup?: 1 | 2;
}

interface RouteControllerProps {
  origin: LatLngPoint | null;
  destination: LatLngPoint | null;
  vehicleMode: VehicleMode;
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
  selectedRouteIndex: number;
  showTrafficLayer: boolean;
  isDark: boolean;
  isNavigating?: boolean;
  mapsLang?: string;
  onRoutesComputed: (routes: ComputedRouteOption[], notice: string | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
  onSelectRouteIndex: (index: number) => void;
  refreshToken: number;
  voiceSearchRequest?: VoiceSearchRequest | null;
  onVoiceRoutesResult?: (
    mergedRoutes: ComputedRouteOption[],
    req: VoiceSearchRequest
  ) => number | null;
  onVoiceRoutesError?: (req: VoiceSearchRequest) => void;
}

function isQuotaError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('Quota') ||
    msg.includes('429')
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('TIMEOUT_ROUTE_REQUEST'));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPoint(loc: unknown): LatLngPoint | null {
  if (!loc || typeof loc !== 'object') return null;
  const anyLoc = loc as { lat?: number | (() => number); lng?: number | (() => number) };
  if (typeof anyLoc.lat === 'function' && typeof anyLoc.lng === 'function') {
    const lat = anyLoc.lat();
    const lng = anyLoc.lng();
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  if (typeof anyLoc.lat === 'number' && typeof anyLoc.lng === 'number') {
    if (Number.isFinite(anyLoc.lat) && Number.isFinite(anyLoc.lng)) {
      return { lat: anyLoc.lat, lng: anyLoc.lng };
    }
  }
  return null;
}

function parseSteps(route: google.maps.routes.Route): RouteStepSummary[] {
  const legs = route.legs ?? [];
  const result: RouteStepSummary[] = [];
  for (const leg of legs) {
    const steps = (leg as unknown as { steps?: Array<Record<string, unknown>> }).steps ?? [];
    for (const s of steps) {
      const instruction =
        typeof s.instructions === 'string' && s.instructions.trim()
          ? stripHtml(s.instructions)
          : 'Continúa por la vía';
      const maneuver = typeof s.maneuver === 'string' ? s.maneuver : 'STRAIGHT';
      const distanceMeters = typeof s.distanceMeters === 'number' ? s.distanceMeters : 0;
      const durationMillis =
        typeof s.durationMillis === 'number'
          ? s.durationMillis
          : typeof s.staticDurationMillis === 'number'
          ? s.staticDurationMillis
          : 0;
      result.push({
        instruction,
        maneuver,
        distanceMeters,
        durationMillis,
        startLocation: extractPoint(s.startLocation),
        endLocation: extractPoint(s.endLocation),
      });
    }
  }
  return result;
}

function mapLegacyTravelMode(vehicleMode: VehicleMode): google.maps.TravelMode {
  if (vehicleMode === 'bici') return google.maps.TravelMode.BICYCLING;
  if (vehicleMode === 'pie') return google.maps.TravelMode.WALKING;
  return google.maps.TravelMode.DRIVING;
}

/**
 * Battle-tested fallback using google.maps.DirectionsService.
 * Keeps route calculation working on older Android WebViews, Capacitor APKs,
 * and regions/keys where Route.computeRoutes fails or times out.
 */
function computeWithDirectionsFallback(
  origin: LatLngPoint,
  destination: LatLngPoint,
  vehicleMode: VehicleMode,
  avoidTolls: boolean,
  avoidHighways: boolean,
  avoidFerries: boolean,
  viaPoint?: LatLngPoint,
  corridorLabel?: string,
  mapsLang = 'es'
): Promise<ComputedRouteOption[]> {
  return new Promise((resolve, reject) => {
    if (typeof google === 'undefined' || !google.maps?.DirectionsService) {
      reject(new Error('DIRECTIONS_UNAVAILABLE'));
      return;
    }

    const service = new google.maps.DirectionsService();
    const request: google.maps.DirectionsRequest = {
      origin,
      destination,
      travelMode: mapLegacyTravelMode(vehicleMode),
      provideRouteAlternatives: !viaPoint,
      avoidTolls,
      avoidHighways,
      avoidFerries,
      language: mapsLang,
      ...(viaPoint
        ? {
            waypoints: [{ location: viaPoint, stopover: false }],
          }
        : {}),
    };

    service.route(request, (result, status) => {
      if (status !== google.maps.DirectionsStatus.OK || !result?.routes?.length) {
        reject(new Error(`DIRECTIONS_${status}`));
        return;
      }

      const mapped: ComputedRouteOption[] = result.routes.slice(0, viaPoint ? 1 : 5).map((dr, index) => {
        const legs = dr.legs ?? [];
        let distanceMeters = 0;
        let staticDurationSec = 0;
        let trafficDurationSec = 0;
        const steps: RouteStepSummary[] = [];

        for (const leg of legs) {
          distanceMeters += leg.distance?.value ?? 0;
          const dur = leg.duration?.value ?? 0;
          const durTraffic = leg.duration_in_traffic?.value ?? dur;
          staticDurationSec += dur;
          trafficDurationSec += durTraffic;

          for (const st of leg.steps ?? []) {
            steps.push({
              instruction: st.instructions ? stripHtml(st.instructions) : 'Continúa por la vía',
              maneuver: st.maneuver || 'STRAIGHT',
              distanceMeters: st.distance?.value ?? 0,
              durationMillis: (st.duration?.value ?? 0) * 1000,
              startLocation: extractPoint(st.start_location),
              endLocation: extractPoint(st.end_location),
            });
          }
        }

        const fallbackPath: LatLngPoint[] = [];
        for (const pt of dr.overview_path ?? []) {
          const ex = extractPoint(pt);
          if (ex) fallbackPath.push(ex);
        }

        let fallbackBounds: ComputedRouteOption['fallbackBounds'] | undefined;
        if (dr.bounds) {
          const sw = dr.bounds.getSouthWest();
          const ne = dr.bounds.getNorthEast();
          fallbackBounds = {
            south: sw.lat(),
            west: sw.lng(),
            north: ne.lat(),
            east: ne.lng(),
          };
        }

        const warnings = dr.warnings ?? [];
        return {
          id: `dir_${index}_${distanceMeters}_${Date.now()}`,
          index,
          summary: dr.summary || corridorLabel || `Ruta ${index + 1}`,
          distanceMeters,
          durationMillis: (trafficDurationSec || staticDurationSec) * 1000,
          staticDurationMillis: staticDurationSec * 1000,
          steps,
          hasTollHint: warnings.some(
            (w) => w.toLowerCase().includes('toll') || w.toLowerCase().includes('peaje')
          ),
          corridorLabel,
          fallbackPath,
          fallbackBounds,
        };
      });

      resolve(mapped);
    });
  });
}

function createPolylinesSafe(opt: ComputedRouteOption): google.maps.Polyline[] {
  if (opt.rawRoute && typeof opt.rawRoute.createPolylines === 'function') {
    try {
      const created = opt.rawRoute.createPolylines();
      if (Array.isArray(created) && created.length > 0) {
        return created;
      }
    } catch {
      // Fall through to raw path polyline
    }
  }

  const pts: LatLngPoint[] = [];
  if (opt.fallbackPath && opt.fallbackPath.length >= 2) {
    pts.push(...opt.fallbackPath);
  } else {
    const rawPath = (opt.rawRoute as unknown as { path?: unknown[] } | undefined)?.path;
    if (Array.isArray(rawPath)) {
      for (const p of rawPath) {
        const ex = extractPoint(p);
        if (ex) pts.push(ex);
      }
    }
    if (pts.length < 2) {
      for (const s of opt.steps) {
        if (s.startLocation) pts.push(s.startLocation);
        if (s.endLocation) pts.push(s.endLocation);
      }
    }
  }

  if (pts.length >= 2 && typeof google !== 'undefined' && google.maps?.Polyline) {
    return [new google.maps.Polyline({ path: pts })];
  }
  return [];
}

function fitBoundsSafe(activeMap: google.maps.Map, opt: ComputedRouteOption | undefined) {
  if (!opt) return;
  try {
    const vp = opt.rawRoute?.viewport ?? opt.fallbackBounds;
    if (vp) {
      activeMap.fitBounds(vp, { top: 100, right: 60, bottom: 260, left: 60 });
    }
  } catch {
    // Ignore viewport fit errors on partial data
  }
}

export function RouteController({
  origin,
  destination,
  vehicleMode,
  avoidTolls,
  avoidHighways,
  avoidFerries,
  selectedRouteIndex,
  showTrafficLayer,
  isDark,
  isNavigating = false,
  mapsLang = 'es',
  onRoutesComputed,
  onRouteLoading,
  onRouteError,
  onSelectRouteIndex,
  refreshToken,
  voiceSearchRequest,
  onVoiceRoutesResult,
  onVoiceRoutesError,
}: RouteControllerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const routesRef = useRef<ComputedRouteOption[]>([]);
  const trafficLayerRef = useRef<google.maps.TrafficLayer | null>(null);
  const lastConfigKeyRef = useRef<string | null>(null);
  const lastUsedOriginRef = useRef<LatLngPoint | null>(null);
  const lastVoiceTokenRef = useRef<number>(0);

  const originRef = useRef(origin);
  const destRef = useRef(destination);
  const isDarkRef = useRef(isDark);
  const isNavigatingRef = useRef(isNavigating);
  const onRoutesComputedRef = useRef(onRoutesComputed);
  const onRouteLoadingRef = useRef(onRouteLoading);
  const onRouteErrorRef = useRef(onRouteError);
  const onSelectRouteIndexRef = useRef(onSelectRouteIndex);
  const onVoiceRoutesResultRef = useRef(onVoiceRoutesResult);
  const onVoiceRoutesErrorRef = useRef(onVoiceRoutesError);

  useEffect(() => {
    originRef.current = origin;
    destRef.current = destination;
    isDarkRef.current = isDark;
    isNavigatingRef.current = isNavigating;
    onRoutesComputedRef.current = onRoutesComputed;
    onRouteLoadingRef.current = onRouteLoading;
    onRouteErrorRef.current = onRouteError;
    onSelectRouteIndexRef.current = onSelectRouteIndex;
    onVoiceRoutesResultRef.current = onVoiceRoutesResult;
    onVoiceRoutesErrorRef.current = onVoiceRoutesError;
  });

  // Live Google Traffic Layer toggle
  useEffect(() => {
    if (!map) return;
    if (!trafficLayerRef.current) {
      trafficLayerRef.current = new google.maps.TrafficLayer();
    }
    trafficLayerRef.current.setMap(showTrafficLayer ? map : null);
    return () => {
      trafficLayerRef.current?.setMap(null);
    };
  }, [map, showTrafficLayer]);

  const drawPolylines = (
    activeMap: google.maps.Map,
    computed: ComputedRouteOption[],
    activeIndex: number,
    darkTheme: boolean
  ) => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    // Draw inactive alternative routes underneath first
    computed.forEach((opt) => {
      if (opt.index === activeIndex) return;
      const lines = createPolylinesSafe(opt);
      lines.forEach((poly) => {
        poly.setOptions({
          strokeColor: darkTheme ? '#475569' : '#94a3b8',
          strokeOpacity: 0.78,
          strokeWeight: 6,
          zIndex: 10,
          clickable: true,
        });
        poly.addListener('click', () => {
          onSelectRouteIndexRef.current(opt.index);
        });
        poly.setMap(activeMap);
        polylinesRef.current.push(poly);
      });
    });

    // Draw selected route with crisp casing + luminous blue core
    const active = computed.find((o) => o.index === activeIndex) ?? computed[0];
    if (active) {
      const outlineLines = createPolylinesSafe(active);
      outlineLines.forEach((poly) => {
        poly.setOptions({
          strokeColor: darkTheme ? '#082f49' : '#0c4a6e',
          strokeOpacity: 0.9,
          strokeWeight: 10,
          zIndex: 20,
          clickable: false,
        });
        poly.setMap(activeMap);
        polylinesRef.current.push(poly);
      });

      const coreLines = createPolylinesSafe(active);
      coreLines.forEach((poly) => {
        poly.setOptions({
          strokeColor: darkTheme ? '#38bdf8' : '#0284c7',
          strokeOpacity: 1,
          strokeWeight: 6.5,
          zIndex: 25,
          clickable: false,
        });
        poly.setMap(activeMap);
        polylinesRef.current.push(poly);
      });
    }
  };

  // Redraw polylines cleanly when selected index or theme changes
  useEffect(() => {
    if (!map || routesRef.current.length === 0) return;
    drawPolylines(map, routesRef.current, selectedRouteIndex, isDark);
  }, [map, selectedRouteIndex, isDark]);

  // Serialize destination & options to primitives; handle GPS jitter manually via distance check!
  const hasOrigin = Boolean(origin);
  const destKey = destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';
  const originSnapKey = origin
    ? `${Math.round(origin.lat * 400) / 400},${Math.round(origin.lng * 400) / 400}`
    : '';

  useEffect(() => {
    if (!hasOrigin || !destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      routesRef.current = [];
      lastConfigKeyRef.current = null;
      lastUsedOriginRef.current = null;
      onRoutesComputedRef.current([], null);
      onRouteErrorRef.current(null);
      onRouteLoadingRef.current(false);
      return;
    }

    if (!map || !originRef.current || !destRef.current) return;

    const currentOrigin = originRef.current;
    const currentDest = destRef.current;
    const configKey = `${destKey}:${vehicleMode}:${avoidTolls}:${avoidHighways}:${avoidFerries}:${mapsLang}:${refreshToken}`;
    const configChanged = lastConfigKeyRef.current !== configKey;

    // Never cancel or reset an active trip route due to live GPS drift/jitter!
    if (!configChanged && routesRef.current.length > 0) {
      if (isNavigatingRef.current) {
        return;
      }
      if (
        lastUsedOriginRef.current &&
        haversineMeters(lastUsedOriginRef.current, currentOrigin) < 250
      ) {
        return;
      }
    }

    // Also avoid re-fetching while identical config is already running
    let cancelled = false;
    lastConfigKeyRef.current = configKey;
    lastUsedOriginRef.current = currentOrigin;

    const desiredSdkMode = VEHICLE_META[vehicleMode].sdkMode;
    const supportsModifiers = desiredSdkMode === 'DRIVING' || desiredSdkMode === 'TWO_WHEELER';

    const buildRequest = (
      mode: google.maps.TravelModeString
    ): google.maps.routes.ComputeRoutesRequest => {
      const modifiersAllowed = mode === 'DRIVING' || mode === 'TWO_WHEELER';
      return {
        origin: currentOrigin,
        destination: currentDest,
        travelMode: mode,
        computeAlternativeRoutes: true,
        language: mapsLang,
        ...(modifiersAllowed
          ? {
              routingPreference: 'TRAFFIC_AWARE',
              routeModifiers: {
                avoidTolls,
                avoidHighways,
                avoidFerries,
              },
            }
          : {}),
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'staticDurationMillis',
          'viewport',
          'legs',
          'description',
          'warnings',
        ],
      };
    };

    const runComputeWithFallback = async (): Promise<{
      routes: ComputedRouteOption[];
      notice: string | null;
    }> => {
      // 1. Primary: Modern Google Routes API (with 10s mobile network timeout)
      if (routesLib?.Route?.computeRoutes) {
        try {
          const res = await withTimeout(
            routesLib.Route.computeRoutes(buildRequest(desiredSdkMode)),
            10000
          );
          const rawRoutes = (res as { routes?: google.maps.routes.Route[] })?.routes ?? [];
          if (rawRoutes.length > 0) {
            return {
              routes: rawRoutes.slice(0, 5).map((r, index) => {
                const warnings = (r as unknown as { warnings?: string[] }).warnings ?? [];
                const description =
                  (r as unknown as { description?: string }).description || `Ruta ${index + 1}`;
                const distanceMeters = r.distanceMeters ?? 0;
                const durationMillis = r.durationMillis ?? 0;
                const staticDurationMillis =
                  (r as unknown as { staticDurationMillis?: number }).staticDurationMillis ??
                  durationMillis;
                return {
                  id: `route_${index}_${distanceMeters}`,
                  index,
                  summary: description,
                  distanceMeters,
                  durationMillis,
                  staticDurationMillis,
                  steps: parseSteps(r),
                  hasTollHint: warnings.some(
                    (w) => w.toLowerCase().includes('toll') || w.toLowerCase().includes('peaje')
                  ),
                  rawRoute: r,
                };
              }),
              notice: null,
            };
          }
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          // Retry Moto as standard DRIVING inside Routes API first
          if (desiredSdkMode === 'TWO_WHEELER' && supportsModifiers) {
            try {
              const fallbackRes = await withTimeout(
                routesLib.Route.computeRoutes(buildRequest('DRIVING')),
                10000
              );
              const rawRoutes =
                (fallbackRes as { routes?: google.maps.routes.Route[] })?.routes ?? [];
              if (rawRoutes.length > 0) {
                return {
                  routes: rawRoutes.slice(0, 5).map((r, index) => {
                    const warnings = (r as unknown as { warnings?: string[] }).warnings ?? [];
                    const description =
                      (r as unknown as { description?: string }).description || `Ruta ${index + 1}`;
                    const distanceMeters = r.distanceMeters ?? 0;
                    const durationMillis = r.durationMillis ?? 0;
                    const staticDurationMillis =
                      (r as unknown as { staticDurationMillis?: number }).staticDurationMillis ??
                      durationMillis;
                    return {
                      id: `route_${index}_${distanceMeters}`,
                      index,
                      summary: description,
                      distanceMeters,
                      durationMillis,
                      staticDurationMillis,
                      steps: parseSteps(r),
                      hasTollHint: warnings.some(
                        (w) => w.toLowerCase().includes('toll') || w.toLowerCase().includes('peaje')
                      ),
                      rawRoute: r,
                    };
                  }),
                  notice:
                    'Ruta calculada en modo vial estándar (modo moto específico no disponible en esta región).',
                };
              }
            } catch {
              // Fall through to DirectionsService fallback below
            }
          }
        }
      }

      // 2. Reliable Fallback: Classic google.maps.DirectionsService (APK / older WebViews / regional keys)
      const fallbackRoutes = await withTimeout(
        computeWithDirectionsFallback(
          currentOrigin,
          currentDest,
          vehicleMode,
          avoidTolls,
          avoidHighways,
          avoidFerries,
          undefined,
          undefined,
          mapsLang
        ),
        12000
      );
      return { routes: fallbackRoutes, notice: null };
    };

    onRouteErrorRef.current(null);
    onRouteLoadingRef.current(true);

    runComputeWithFallback()
      .then(({ routes: mapped, notice }) => {
        if (cancelled) return;
        onRouteLoadingRef.current(false);

        if (mapped.length === 0) {
          routesRef.current = [];
          polylinesRef.current.forEach((p) => p.setMap(null));
          polylinesRef.current = [];
          onRoutesComputedRef.current([], null);
          onRouteErrorRef.current('No se encontró una ruta disponible entre estos puntos.');
          return;
        }

        routesRef.current = mapped;
        drawPolylines(map, mapped, 0, isDarkRef.current);
        onSelectRouteIndexRef.current(0);
        onRoutesComputedRef.current(mapped, notice);
        fitBoundsSafe(map, mapped[0]);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onRouteLoadingRef.current(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing routes (primary + fallback):', err);
        // Allow retry when user clicks Reintentar or moves slightly
        lastConfigKeyRef.current = null;
        onRoutesComputedRef.current([], null);
        onRouteErrorRef.current(
          'No se pudo calcular la ruta. Revisa tu conexión o elige otro destino.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [
    map,
    routesLib,
    hasOrigin,
    originSnapKey,
    destKey,
    vehicleMode,
    avoidTolls,
    avoidHighways,
    avoidFerries,
    mapsLang,
    refreshToken,
  ]);

  // Voice/button-triggered non-destructive alternative route search
  // Runs parallel modifier + real perpendicular lateral via-waypoint searches for genuinely different sides
  useEffect(() => {
    if (!voiceSearchRequest || voiceSearchRequest.token === 0) return;
    if (lastVoiceTokenRef.current === voiceSearchRequest.token) return;
    if (!map || !originRef.current || !destRef.current) {
      lastVoiceTokenRef.current = voiceSearchRequest.token;
      onVoiceRoutesErrorRef.current?.(voiceSearchRequest);
      return;
    }

    lastVoiceTokenRef.current = voiceSearchRequest.token;
    let cancelled = false;
    const desiredSdkMode = VEHICLE_META[vehicleMode].sdkMode;
    const req = voiceSearchRequest;
    const orig = originRef.current;
    const dest = destRef.current;

    const mapRawRoute = (
      r: google.maps.routes.Route,
      idPrefix: string,
      index: number,
      corridorLabel?: string
    ): ComputedRouteOption => {
      const warnings = (r as unknown as { warnings?: string[] }).warnings ?? [];
      const description =
        (r as unknown as { description?: string }).description || `Ruta alternativa ${index + 1}`;
      const distanceMeters = r.distanceMeters ?? 0;
      const durationMillis = r.durationMillis ?? 0;
      const staticDurationMillis =
        (r as unknown as { staticDurationMillis?: number }).staticDurationMillis ?? durationMillis;
      return {
        id: `${idPrefix}_${index}_${distanceMeters}`,
        index,
        summary: description,
        distanceMeters,
        durationMillis,
        staticDurationMillis,
        steps: parseSteps(r),
        hasTollHint: warnings.some(
          (w) => w.toLowerCase().includes('toll') || w.toLowerCase().includes('peaje')
        ),
        corridorLabel,
        rawRoute: r,
      };
    };

    const buildVoiceReq = (
      mode: google.maps.TravelModeString,
      viaPoint?: LatLngPoint
    ): google.maps.routes.ComputeRoutesRequest => {
      const modifiersAllowed = mode === 'DRIVING' || mode === 'TWO_WHEELER';
      return {
        origin: orig,
        destination: dest,
        travelMode: mode,
        computeAlternativeRoutes: !viaPoint,
        ...(viaPoint ? { intermediates: [{ location: viaPoint, via: true }] } : {}),
        language: mapsLang,
        ...(modifiersAllowed
          ? {
              routingPreference: 'TRAFFIC_AWARE',
              routeModifiers: {
                avoidTolls: req.avoidTolls,
                avoidHighways: req.avoidHighways,
                avoidFerries: req.avoidFerries,
              },
            }
          : {}),
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'staticDurationMillis',
          'viewport',
          'legs',
          'description',
          'warnings',
        ],
      };
    };

    const callOne = async (
      viaPoint?: LatLngPoint,
      corridorLabel?: string,
      tag = 'mod'
    ): Promise<ComputedRouteOption[]> => {
      if (routesLib?.Route?.computeRoutes) {
        try {
          const res = await withTimeout(
            routesLib.Route.computeRoutes(buildVoiceReq(desiredSdkMode, viaPoint)),
            10000
          );
          const rawRoutes = (res as { routes?: google.maps.routes.Route[] })?.routes ?? [];
          if (rawRoutes.length > 0) {
            return rawRoutes
              .slice(0, viaPoint ? 1 : 4)
              .map((r, i) => mapRawRoute(r, `vroute_${req.token}_${tag}`, i, corridorLabel));
          }
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        }
      }

      // Fallback to DirectionsService for this corridor/side
      try {
        return await withTimeout(
          computeWithDirectionsFallback(
            orig,
            dest,
            vehicleMode,
            req.avoidTolls,
            req.avoidHighways,
            req.avoidFerries,
            viaPoint,
            corridorLabel,
            mapsLang
          ),
          12000
        );
      } catch {
        return [];
      }
    };

    const tasks: Array<Promise<ComputedRouteOption[]>> = [callOne(undefined, undefined, 'mod')];
    if (req.includeLateralDetours !== false) {
      const targets = buildLateralDetourTargets(orig, dest, req.detourGroup ?? 1);
      targets.forEach((t, idx) => {
        tasks.push(callOne(t.point, t.sideLabel, `side${idx}`));
      });
    }

    onRouteLoadingRef.current(true);
    Promise.allSettled(tasks)
      .then((results) => {
        if (cancelled) return;
        onRouteLoadingRef.current(false);

        const incomingAll: ComputedRouteOption[] = [];
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value.length > 0) {
            incomingAll.push(...r.value);
          }
        }

        const baseline = routesRef.current[0];
        const sensible = baseline
          ? incomingAll.filter((cand) => {
              const distOk =
                cand.distanceMeters <=
                Math.max(baseline.distanceMeters * 2.5, baseline.distanceMeters + 4000);
              const durOk =
                cand.durationMillis <=
                Math.max(baseline.durationMillis * 2.8, baseline.durationMillis + 15 * 60000);
              return distOk && durOk;
            })
          : incomingAll;

        const chosenIncoming = sensible.length > 0 ? sensible : incomingAll;
        const merged = mergeUniqueRoutes(routesRef.current, chosenIncoming, 8);
        routesRef.current = merged;

        const chosenIdx = onVoiceRoutesResultRef.current?.(merged, req);
        const finalIdx =
          typeof chosenIdx === 'number' && chosenIdx >= 0 && chosenIdx < merged.length
            ? chosenIdx
            : null;

        onRoutesComputedRef.current(merged, null);
        if (finalIdx !== null) {
          drawPolylines(map, merged, finalIdx, isDarkRef.current);
          onSelectRouteIndexRef.current(finalIdx);
          fitBoundsSafe(map, merged[finalIdx]);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onRouteLoadingRef.current(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing voice alternative routes:', err);
        onVoiceRoutesErrorRef.current?.(req);
      });

    return () => {
      cancelled = true;
    };
  }, [voiceSearchRequest, map, routesLib, vehicleMode, mapsLang]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
