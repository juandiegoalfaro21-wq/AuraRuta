import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  VEHICLE_META,
  type ComputedRouteOption,
  type LatLngPoint,
  type RouteStepSummary,
  type VehicleMode,
} from '../types/auraruta';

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
  onRoutesComputed: (routes: ComputedRouteOption[], notice: string | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
  onSelectRouteIndex: (index: number) => void;
  refreshToken: number;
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

function extractPoint(loc: unknown): LatLngPoint | null {
  if (!loc || typeof loc !== 'object') return null;
  const anyLoc = loc as { lat?: number | (() => number); lng?: number | (() => number) };
  if (typeof anyLoc.lat === 'function' && typeof anyLoc.lng === 'function') {
    return { lat: anyLoc.lat(), lng: anyLoc.lng() };
  }
  if (typeof anyLoc.lat === 'number' && typeof anyLoc.lng === 'number') {
    return { lat: anyLoc.lat, lng: anyLoc.lng };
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
          ? s.instructions.trim()
          : 'Continúa por la vía';
      const maneuver =
        typeof s.maneuver === 'string' ? s.maneuver : 'STRAIGHT';
      const distanceMeters =
        typeof s.distanceMeters === 'number' ? s.distanceMeters : 0;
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

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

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
  onRoutesComputed,
  onRouteLoading,
  onRouteError,
  onSelectRouteIndex,
  refreshToken,
}: RouteControllerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const routesRef = useRef<ComputedRouteOption[]>([]);
  const trafficLayerRef = useRef<google.maps.TrafficLayer | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const originRef = useRef(origin);
  const destRef = useRef(destination);
  const onRoutesComputedRef = useRef(onRoutesComputed);
  const onRouteLoadingRef = useRef(onRouteLoading);
  const onRouteErrorRef = useRef(onRouteError);
  const onSelectRouteIndexRef = useRef(onSelectRouteIndex);

  useEffect(() => {
    originRef.current = origin;
    destRef.current = destination;
    onRoutesComputedRef.current = onRoutesComputed;
    onRouteLoadingRef.current = onRouteLoading;
    onRouteErrorRef.current = onRouteError;
    onSelectRouteIndexRef.current = onSelectRouteIndex;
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
      const lines = opt.rawRoute.createPolylines();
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
      const outlineLines = active.rawRoute.createPolylines();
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

      const coreLines = active.rawRoute.createPolylines();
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

  // Serialize to primitives to prevent infinite loops
  const originKey = origin ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}` : '';
  const destKey = destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';

  useEffect(() => {
    if (!originKey || !destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      routesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRoutesComputedRef.current([], null);
      onRouteErrorRef.current(null);
      onRouteLoadingRef.current(false);
      return;
    }

    if (!map || !routesLib || !originRef.current || !destRef.current) return;

    const requestKey = `${originKey}->${destKey}:${vehicleMode}:${avoidTolls}:${avoidHighways}:${avoidFerries}:${refreshToken}`;
    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    const desiredSdkMode = VEHICLE_META[vehicleMode].sdkMode;
    const supportsModifiers = desiredSdkMode === 'DRIVING' || desiredSdkMode === 'TWO_WHEELER';

    const buildRequest = (mode: google.maps.TravelModeString): google.maps.routes.ComputeRoutesRequest => {
      const modifiersAllowed = mode === 'DRIVING' || mode === 'TWO_WHEELER';
      return {
        origin: originRef.current!,
        destination: destRef.current!,
        travelMode: mode,
        computeAlternativeRoutes: true,
        language: 'es',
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

    const runCompute = async (): Promise<{
      res: Awaited<ComputeRoutesPromise>;
      notice: string | null;
    }> => {
      try {
        const res = await routesLib.Route.computeRoutes(buildRequest(desiredSdkMode));
        return { res, notice: null };
      } catch (err) {
        // Graceful fallback for Moto (TWO_WHEELER) in regions where Google Routes API doesn't support it
        if (desiredSdkMode === 'TWO_WHEELER' && supportsModifiers) {
          const fallbackRes = await routesLib.Route.computeRoutes(buildRequest('DRIVING'));
          return {
            res: fallbackRes,
            notice: 'Ruta calculada en modo vial estándar (modo moto específico no disponible en esta región).',
          };
        }
        throw err;
      }
    };

    onRouteErrorRef.current(null);
    onRouteLoadingRef.current(true);

    const activePromise =
      inFlightRef.current?.key === requestKey
        ? inFlightRef.current.promise
        : (() => {
            const p = runCompute().then((out) => {
              return out;
            });
            // Keep compatible ref tracking
            inFlightRef.current = { key: requestKey, promise: p as unknown as ComputeRoutesPromise };
            return p;
          })();

    Promise.resolve(activePromise)
      .then((payload) => {
        if (cancelled) return;
        const wrapped = payload as {
          res?: { routes?: google.maps.routes.Route[] };
          routes?: google.maps.routes.Route[];
          notice?: string | null;
        };
        const rawRoutes = wrapped.res?.routes ?? wrapped.routes ?? [];
        const notice = wrapped.notice ?? null;

        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);

        if (rawRoutes.length === 0) {
          routesRef.current = [];
          polylinesRef.current.forEach((p) => p.setMap(null));
          polylinesRef.current = [];
          onRoutesComputedRef.current([], null);
          onRouteErrorRef.current('No se encontró una ruta disponible entre estos puntos.');
          return;
        }

        const mapped: ComputedRouteOption[] = rawRoutes.slice(0, 3).map((r, index) => {
          const warnings = (r as unknown as { warnings?: string[] }).warnings ?? [];
          const description =
            (r as unknown as { description?: string }).description || `Ruta ${index + 1}`;
          const distanceMeters = r.distanceMeters ?? 0;
          const durationMillis = r.durationMillis ?? 0;
          const staticDurationMillis =
            (r as unknown as { staticDurationMillis?: number }).staticDurationMillis ?? durationMillis;

          return {
            id: `route_${index}_${distanceMeters}`,
            index,
            summary: description,
            distanceMeters,
            durationMillis,
            staticDurationMillis,
            steps: parseSteps(r),
            hasTollHint: warnings.some((w) => w.toLowerCase().includes('toll') || w.toLowerCase().includes('peaje')),
            rawRoute: r,
          };
        });

        routesRef.current = mapped;
        drawPolylines(map, mapped, 0, isDark);
        onSelectRouteIndexRef.current(0);
        onRoutesComputedRef.current(mapped, notice);

        const primaryViewport = mapped[0]?.rawRoute.viewport;
        if (primaryViewport) {
          map.fitBounds(primaryViewport, { top: 100, right: 60, bottom: 260, left: 60 });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing routes:', err);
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
    originKey,
    destKey,
    vehicleMode,
    avoidTolls,
    avoidHighways,
    avoidFerries,
    refreshToken,
  ]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
