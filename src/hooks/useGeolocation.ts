import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearSavedLocation,
  hasSeenLocationPrompt,
  loadSavedLocation,
  markLocationPromptSeen,
  saveSavedLocation,
  type SavedUserLocation,
} from '../lib/storage';
import { haversineMeters, type LatLngPoint } from '../types/auraruta';

export type GpsStatus =
  | 'idle'
  | 'prompt'
  | 'requesting'
  | 'active'
  | 'saved'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'paused';

export interface GpsState {
  position: LatLngPoint | null;
  accuracyMeters: number | null;
  heading: number | null;
  speedKmh: number;
  status: GpsStatus;
  savedLocationLabel: string | null;
  locationSource: 'gps' | 'manual' | null;
  errorMessage: string | null;
  lastUpdatedMs: number | null;
  needsOneTimeSetup: boolean;
}

export type DetectGpsOutcome =
  | {
      ok: true;
      point: LatLngPoint;
      accuracyMeters: number | null;
      timestampMs: number;
      isApproximate?: boolean;
    }
  | {
      ok: false;
      reason: 'unsupported' | 'denied' | 'unavailable' | 'timeout';
      message: string;
    };

export interface UseGeolocationReturn extends GpsState {
  requestLocation: (userInitiated?: boolean) => void;
  detectRealGps: (onFallbackStart?: () => void) => Promise<DetectGpsOutcome>;
  setManualSavedLocation: (point: LatLngPoint, label: string) => void;
  saveConfirmedLocation: (
    point: LatLngPoint,
    label: string,
    source: 'gps' | 'manual',
    accuracyMeters?: number | null
  ) => void;
  clearPermanentLocation: () => void;
  dismissOneTimeSetup: () => void;
  pauseTracking: () => void;
  resetTripTracking: () => void;
  tripDistanceMeters: number;
  tripStartMs: number | null;
  avgSpeedKmh: number;
}

declare global {
  interface Window {
    AuraRutaNative?: {
      hasLocationPermission?: () => boolean;
      requestLocationPermission?: () => void;
      openAppSettings?: () => void;
      getLastKnownLocationJson?: () => string;
    };
  }
}

export function isEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function readNativeAndroidLocation(): {
  point: LatLngPoint;
  accuracyMeters: number | null;
  timestampMs: number;
  isApproximate: boolean;
} | null {
  if (typeof window === 'undefined' || !window.AuraRutaNative?.getLastKnownLocationJson) {
    return null;
  }
  try {
    const raw = window.AuraRutaNative.getLastKnownLocationJson();
    if (!raw) return null;
    const data = JSON.parse(raw) as {
      lat?: number;
      lng?: number;
      accuracy?: number;
      time?: number;
      provider?: string;
    };
    if (
      typeof data.lat !== 'number' ||
      typeof data.lng !== 'number' ||
      !Number.isFinite(data.lat) ||
      !Number.isFinite(data.lng) ||
      data.lat < -90 ||
      data.lat > 90 ||
      data.lng < -180 ||
      data.lng > 180
    ) {
      return null;
    }
    const accuracy =
      typeof data.accuracy === 'number' && Number.isFinite(data.accuracy) && data.accuracy >= 0
        ? data.accuracy
        : null;
    const timestampMs =
      typeof data.time === 'number' && Number.isFinite(data.time) && data.time > 0
        ? data.time
        : Date.now();
    return {
      point: { lat: data.lat, lng: data.lng },
      accuracyMeters: accuracy,
      timestampMs,
      isApproximate: accuracy !== null && accuracy > 150,
    };
  } catch {
    return null;
  }
}

export function useGeolocation(isTripActive: boolean): UseGeolocationReturn {
  const initialSaved = useRef<SavedUserLocation | null>(loadSavedLocation());

  const [state, setState] = useState<GpsState>(() => {
    const saved = initialSaved.current;
    if (saved) {
      return {
        position: { lat: saved.lat, lng: saved.lng },
        accuracyMeters: saved.accuracyMeters ?? null,
        heading: null,
        speedKmh: 0,
        status: 'saved',
        savedLocationLabel: saved.label,
        locationSource: saved.source,
        errorMessage: null,
        lastUpdatedMs: saved.updatedAtMs,
        needsOneTimeSetup: false,
      };
    }
    return {
      position: null,
      accuracyMeters: null,
      heading: null,
      speedKmh: 0,
      status: 'prompt',
      savedLocationLabel: null,
      locationSource: null,
      errorMessage: null,
      lastUpdatedMs: null,
      needsOneTimeSetup: !hasSeenLocationPrompt(),
    };
  });

  const [tripDistanceMeters, setTripDistanceMeters] = useState(0);
  const [tripStartMs, setTripStartMs] = useState<number | null>(null);
  const [speedSamples, setSpeedSamples] = useState<number[]>([]);

  const watchIdRef = useRef<number | null>(null);
  const prevFixRef = useRef<{ point: LatLngPoint; timeMs: number; accuracy: number | null } | null>(null);
  const lastGoodFixRef = useRef<{ point: LatLngPoint; timeMs: number; accuracy: number } | null>(null);
  const speedEmaRef = useRef<number>(0);
  const tripPrevRef = useRef<LatLngPoint | null>(null);
  const isTripActiveRef = useRef(isTripActive);
  const hasPositionRef = useRef(Boolean(initialSaved.current));
  const usedLowAccuracyFallbackRef = useRef(false);
  const highAccuracyRetryTimerRef = useRef<number | null>(null);
  const lastSavedWriteMsRef = useRef(0);

  useEffect(() => {
    hasPositionRef.current = Boolean(state.position);
  }, [state.position]);

  useEffect(() => {
    isTripActiveRef.current = isTripActive;
    if (isTripActive) {
      setTripStartMs((prev) => prev ?? Date.now());
    }
  }, [isTripActive]);

  const stopWatch = useCallback(() => {
    if (highAccuracyRetryTimerRef.current !== null) {
      window.clearTimeout(highAccuracyRetryTimerRef.current);
      highAccuracyRetryTimerRef.current = null;
    }
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const persistFix = useCallback((point: LatLngPoint, accuracy: number | null, force = false) => {
    const now = Date.now();
    // Save immediately on first fix or every >= 8 seconds while moving to stay crisp & lightweight
    if (!force && now - lastSavedWriteMsRef.current < 8000) return;
    lastSavedWriteMsRef.current = now;
    saveSavedLocation({
      lat: point.lat,
      lng: point.lng,
      label: 'Mi ubicación GPS',
      source: 'gps',
      accuracyMeters: accuracy,
      updatedAtMs: now,
    });
  }, []);

  const applyFix = useCallback(
    (pos: GeolocationPosition, forceAccept = false) => {
      const nextPoint: LatLngPoint = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      const now = pos.timestamp || Date.now();
      const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null;

      // Reject coarse cell-tower/IP drift if we already have a fresh accurate GPS fix
      if (
        !forceAccept &&
        accuracy !== null &&
        accuracy > 250 &&
        lastGoodFixRef.current &&
        lastGoodFixRef.current.accuracy <= 100 &&
        now - lastGoodFixRef.current.timeMs < 45000
      ) {
        return;
      }

      if (accuracy !== null && accuracy <= 100) {
        lastGoodFixRef.current = { point: nextPoint, timeMs: now, accuracy };
      }

      // Compute real car speed (km/h):
      // 1. Prefer hardware Doppler/fused coords.speed (most accurate in cars/phones)
      // 2. Fallback to real GPS displacement when coords.speed is missing/null OR stuck at 0 while moving
      const rawSpeedMs =
        typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
          ? pos.coords.speed
          : null;
      const sensorSpeedKmh = rawSpeedMs !== null ? rawSpeedMs * 3.6 : null;

      let displacementSpeedKmh: number | null = null;
      if (prevFixRef.current && (accuracy === null || accuracy <= 65)) {
        const dtSec = (now - prevFixRef.current.timeMs) / 1000;
        if (dtSec >= 0.6 && dtSec <= 20) {
          const moved = haversineMeters(prevFixRef.current.point, nextPoint);
          const jitterFloor = Math.max(3.5, Math.min(10, (accuracy ?? 8) * 0.35));
          if (moved >= jitterFloor) {
            const est = (moved / dtSec) * 3.6;
            if (est <= 260) {
              displacementSpeedKmh = est;
            }
          } else {
            displacementSpeedKmh = 0;
          }
        }
      }

      let rawSpeedKmh = 0;
      if (sensorSpeedKmh !== null && sensorSpeedKmh > 0.5 && sensorSpeedKmh <= 260) {
        rawSpeedKmh = sensorSpeedKmh;
      } else if (displacementSpeedKmh !== null && (sensorSpeedKmh === null || (accuracy !== null && accuracy <= 35 && displacementSpeedKmh >= 4))) {
        rawSpeedKmh = displacementSpeedKmh;
      } else if (sensorSpeedKmh !== null) {
        rawSpeedKmh = sensorSpeedKmh;
      }

      // Light smoothing so real car acceleration & braking stay crisp without jitter
      let smoothed = 0;
      if (rawSpeedKmh < 1.8) {
        smoothed = 0;
        speedEmaRef.current = 0;
      } else {
        const prevEma = speedEmaRef.current;
        const alpha = prevEma === 0 ? 1 : rawSpeedKmh > prevEma ? 0.65 : 0.5;
        smoothed = prevEma + alpha * (rawSpeedKmh - prevEma);
        speedEmaRef.current = smoothed;
      }
      const roundedSpeed = smoothed < 1.8 ? 0 : Math.round(smoothed);

      let nextHeading =
        typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading) && pos.coords.heading >= 0
          ? pos.coords.heading
          : null;
      if (nextHeading === null && prevFixRef.current) {
        const moved = haversineMeters(prevFixRef.current.point, nextPoint);
        if (moved >= 5) {
          const y =
            Math.sin(((nextPoint.lng - prevFixRef.current.point.lng) * Math.PI) / 180) *
            Math.cos((nextPoint.lat * Math.PI) / 180);
          const x =
            Math.cos((prevFixRef.current.point.lat * Math.PI) / 180) *
              Math.sin((nextPoint.lat * Math.PI) / 180) -
            Math.sin((prevFixRef.current.point.lat * Math.PI) / 180) *
              Math.cos((nextPoint.lat * Math.PI) / 180) *
              Math.cos(((nextPoint.lng - prevFixRef.current.point.lng) * Math.PI) / 180);
          nextHeading = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
        }
      }

      if (isTripActiveRef.current && (accuracy === null || accuracy <= 100)) {
        if (tripPrevRef.current) {
          const delta = haversineMeters(tripPrevRef.current, nextPoint);
          if (delta >= 4 && delta <= 500) {
            setTripDistanceMeters((prev) => prev + delta);
            tripPrevRef.current = nextPoint;
          }
        } else {
          tripPrevRef.current = nextPoint;
        }
        if (roundedSpeed > 0) {
          setSpeedSamples((prev) => {
            const next = [...prev, roundedSpeed];
            return next.length > 300 ? next.slice(next.length - 300) : next;
          });
        }
      }

      const isFirstRealFix = !hasPositionRef.current;
      prevFixRef.current = { point: nextPoint, timeMs: now, accuracy };
      hasPositionRef.current = true;
      markLocationPromptSeen();
      persistFix(nextPoint, accuracy, isFirstRealFix);

      setState((prev) => ({
        position: nextPoint,
        accuracyMeters: accuracy,
        heading: nextHeading ?? prev.heading,
        speedKmh: roundedSpeed,
        status: 'active',
        savedLocationLabel: 'Mi ubicación GPS',
        locationSource: 'gps',
        errorMessage: null,
        lastUpdatedMs: now,
        needsOneTimeSetup: false,
      }));
    },
    [persistFix]
  );

  const attachWatch = useCallback(
    (highAccuracy: boolean) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return;
      stopWatch();

      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => applyFix(pos, false),
        (err) => {
          // Temporary fallback to network/WiFi positioning if high-accuracy times out; retry high-accuracy shortly!
          if (
            highAccuracy &&
            !usedLowAccuracyFallbackRef.current &&
            (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)
          ) {
            usedLowAccuracyFallbackRef.current = true;
            attachWatch(false);
            highAccuracyRetryTimerRef.current = window.setTimeout(() => {
              usedLowAccuracyFallbackRef.current = false;
              attachWatch(true);
            }, 25000);
            return;
          }

          // Never block the user with an error banner if they ALREADY have a saved location ready!
          if (hasPositionRef.current) {
            setState((prev) => ({
              ...prev,
              status: 'saved',
              errorMessage: null,
              needsOneTimeSetup: false,
            }));
            return;
          }

          if (err.code === err.PERMISSION_DENIED) {
            markLocationPromptSeen();
            setState((prev) => ({
              ...prev,
              status: 'denied',
              needsOneTimeSetup: true,
              errorMessage:
                'El navegador bloqueó el GPS aquí. Elige tu ciudad o toca el mapa una sola vez para guardarla permanentemente.',
            }));
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            setState((prev) => ({
              ...prev,
              status: 'unavailable',
              needsOneTimeSetup: true,
              errorMessage:
                'No se detectó señal GPS directa. Busca tu ciudad o toca el mapa una vez para guardarla y continuar.',
            }));
          } else {
            setState((prev) => ({
              ...prev,
              status: 'timeout',
              needsOneTimeSetup: true,
              errorMessage:
                'La detección automática tardó demasiado. Elige tu punto de salida una sola vez y quedará guardado.',
            }));
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: highAccuracy ? 0 : 15000,
          timeout: highAccuracy ? 15000 : 15000,
        }
      );
    },
    [applyFix, stopWatch]
  );

  const requestLocation = useCallback(
    (userInitiated = false) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (!hasPositionRef.current) {
          setState((prev) => ({
            ...prev,
            status: 'unavailable',
            needsOneTimeSetup: true,
            errorMessage:
              'Este dispositivo no ofrece GPS automático. Elige tu ubicación en el mapa o buscador para guardarla.',
          }));
        }
        return;
      }

      usedLowAccuracyFallbackRef.current = false;
      if (userInitiated) {
        markLocationPromptSeen();
      }

      setState((prev) => ({
        ...prev,
        status: prev.position ? prev.status : 'requesting',
        errorMessage: null,
        // Keep the setup card visible while actively requesting so the user sees progress/errors
        needsOneTimeSetup: prev.needsOneTimeSetup,
      }));

      // Request fresh high-accuracy GPS fix first (never return a 10-minute stale cell location)
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyFix(pos, true);
          attachWatch(true);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            if (hasPositionRef.current) {
              setState((prev) => ({ ...prev, status: 'saved', errorMessage: null }));
              return;
            }
            markLocationPromptSeen();
            setState((prev) => ({
              ...prev,
              status: 'denied',
              needsOneTimeSetup: true,
              errorMessage:
                'El navegador no concedió acceso al GPS. Busca tu ciudad o toca el mapa una vez para guardarla.',
            }));
            return;
          }
          // Try watch with network positioning briefly, then upgrade back to high-accuracy GPS
          usedLowAccuracyFallbackRef.current = true;
          attachWatch(false);
          highAccuracyRetryTimerRef.current = window.setTimeout(() => {
            usedLowAccuracyFallbackRef.current = false;
            attachWatch(true);
          }, 20000);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 15000,
        }
      );
    },
    [applyFix, attachWatch]
  );

  // Silent smart boot: check permission state ONCE so we never nag or spam permission prompts
  useEffect(() => {
    let active = true;

    const boot = async () => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        return;
      }

      const hasSaved = Boolean(initialSaved.current);

      if (navigator.permissions && navigator.permissions.query) {
        try {
          const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          if (!active) return;

          if (perm.state === 'granted') {
            requestLocation(false);
            return;
          }

          if (perm.state === 'denied') {
            if (!hasSaved) {
              if (isEmbeddedFrame()) {
                setState((prev) => ({
                  ...prev,
                  status: 'prompt',
                  needsOneTimeSetup: true,
                  errorMessage: null,
                }));
              } else {
                setState((prev) => ({
                  ...prev,
                  status: 'denied',
                  needsOneTimeSetup: true,
                  errorMessage:
                    'Puedes activar el GPS en los ajustes o elegir tu ubicación exacta en el mapa o buscador.',
                }));
              }
            }
            return;
          }

          // 'prompt' state: if user already saved a location, quietly keep using it without popping dialogs!
          if (hasSaved) {
            return;
          }

          // Otherwise show our clean 1-time setup card (and only trigger browser prompt when user clicks)
          setState((prev) => ({
            ...prev,
            status: 'prompt',
            needsOneTimeSetup: true,
          }));
          return;
        } catch {
          // Permissions API unsupported (e.g., older Safari); fall through below
        }
      }

      // If no Permissions API: silently start only if we don't have a saved location yet and not inside an embedded preview iframe
      if (!hasSaved && !isEmbeddedFrame()) {
        requestLocation(false);
      }
    };

    void boot();
    return () => {
      active = false;
      stopWatch();
    };
  }, [requestLocation, stopWatch]);

  const detectRealGps = useCallback(
    (onFallbackStart?: () => void): Promise<DetectGpsOutcome> => {
      const nativeBridge = typeof window !== 'undefined' ? window.AuraRutaNative : undefined;

      const tryNativeLocationFallback = (): DetectGpsOutcome | null => {
        const nativeFix = readNativeAndroidLocation();
        if (!nativeFix) return null;
        if (!nativeFix.isApproximate || !hasPositionRef.current) {
          saveSavedLocation({
            lat: nativeFix.point.lat,
            lng: nativeFix.point.lng,
            label: nativeFix.isApproximate ? 'Ubicación aproximada' : 'Mi ubicación GPS',
            source: 'gps',
            accuracyMeters: nativeFix.accuracyMeters,
            updatedAtMs: nativeFix.timestampMs,
          });
          markLocationPromptSeen();
          hasPositionRef.current = true;
          prevFixRef.current = {
            point: nativeFix.point,
            timeMs: nativeFix.timestampMs,
            accuracy: nativeFix.accuracyMeters,
          };
          setState({
            position: nativeFix.point,
            accuracyMeters: nativeFix.accuracyMeters,
            heading: null,
            speedKmh: 0,
            status: 'active',
            savedLocationLabel: nativeFix.isApproximate ? 'Ubicación aproximada' : 'Mi ubicación GPS',
            locationSource: 'gps',
            errorMessage: null,
            lastUpdatedMs: nativeFix.timestampMs,
            needsOneTimeSetup: false,
          });
        }
        return {
          ok: true,
          point: nativeFix.point,
          accuracyMeters: nativeFix.accuracyMeters,
          timestampMs: nativeFix.timestampMs,
          isApproximate: nativeFix.isApproximate,
        };
      };

      const runWebGeolocation = (): Promise<DetectGpsOutcome> => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
          const nativeFallback = tryNativeLocationFallback();
          if (nativeFallback) return Promise.resolve(nativeFallback);
          return Promise.resolve({
            ok: false,
            reason: 'unsupported',
            message:
              'Este dispositivo no ofrece GPS directo aquí. Usa cualquiera de las alternativas reales de abajo para agregar tu ubicación.',
          });
        }

        // Invoke getCurrentPosition synchronously inside the user's tap gesture
        // so browsers reliably display the native permission prompt.
        return new Promise<DetectGpsOutcome>((resolve) => {
          const handleSuccess = (pos: GeolocationPosition, isApproximate: boolean) => {
            const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null;
            const approx = isApproximate || (acc !== null && acc > 250);
            // Never overwrite an already-saved accurate GPS fix with a coarse fallback reading
            if (!approx || !hasPositionRef.current) {
              applyFix(pos, !approx);
            }
            if (!approx) {
              attachWatch(true);
            }
            resolve({
              ok: true,
              point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
              accuracyMeters: acc,
              timestampMs: pos.timestamp || Date.now(),
              isApproximate: approx,
            });
          };

          const mapError = (err: GeolocationPositionError): DetectGpsOutcome => {
            const nativeFallback = tryNativeLocationFallback();
            if (nativeFallback) return nativeFallback;
            if (err.code === err.PERMISSION_DENIED) {
              markLocationPromptSeen();
              if (isEmbeddedFrame()) {
                return {
                  ok: false,
                  reason: 'denied',
                  message:
                    'Esta vista previa del navegador no permite activar el GPS directo. Puedes agregar tu ubicación exacta usando cualquiera de las alternativas de abajo.',
                };
              }
              return {
                ok: false,
                reason: 'denied',
                message:
                  'Activa el permiso de ubicación en tu navegador o app y pulsa «Permitir ubicación / Reintentar», o elige una alternativa abajo.',
              };
            }
            if (err.code === err.POSITION_UNAVAILABLE) {
              return {
                ok: false,
                reason: 'unavailable',
                message:
                  'No pudimos obtener señal GPS en este momento. Reintenta al aire libre, busca tu dirección o elígela en el mapa.',
              };
            }
            return {
              ok: false,
              reason: 'timeout',
              message:
                'La búsqueda de GPS tardó demasiado. Puedes reintentar, buscar tu dirección manualmente o seleccionarla en el mapa.',
            };
          };

          navigator.geolocation.getCurrentPosition(
            (pos) => handleSuccess(pos, false),
            (err) => {
              if (err.code === err.PERMISSION_DENIED) {
                resolve(mapError(err));
                return;
              }
              // High accuracy failed or timed out — try network/WiFi positioning fallback marked clearly as approximate
              onFallbackStart?.();
              navigator.geolocation.getCurrentPosition(
                (pos2) => handleSuccess(pos2, true),
                (err2) => {
                  resolve(mapError(err2));
                },
                {
                  enableHighAccuracy: false,
                  maximumAge: 0,
                  timeout: 12000,
                }
              );
            },
            {
              enableHighAccuracy: true,
              maximumAge: 0,
              timeout: 15000,
            }
          );
        });
      };

      // In Android APK, if native permission isn't granted yet, trigger the native Android prompt first
      if (nativeBridge?.hasLocationPermission && !nativeBridge.hasLocationPermission() && nativeBridge.requestLocationPermission) {
        return new Promise<DetectGpsOutcome>((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            window.removeEventListener('auraruta-location-perm', onPerm);
            window.clearTimeout(timer);
            void runWebGeolocation().then(resolve);
          };
          const onPerm = () => finish();
          const timer = window.setTimeout(finish, 18000);
          window.addEventListener('auraruta-location-perm', onPerm, { once: true });
          nativeBridge.requestLocationPermission?.();
        });
      }

      return runWebGeolocation();
    },
    [applyFix, attachWatch]
  );

  const saveConfirmedLocation = useCallback(
    (
      point: LatLngPoint,
      label: string,
      source: 'gps' | 'manual',
      accuracyMeters: number | null = null
    ) => {
      const now = Date.now();
      const cleanLabel =
        label.trim() || (source === 'gps' ? 'Mi ubicación GPS' : 'Ubicación guardada');
      saveSavedLocation({
        lat: point.lat,
        lng: point.lng,
        label: cleanLabel,
        source,
        accuracyMeters,
        updatedAtMs: now,
      });
      markLocationPromptSeen();
      hasPositionRef.current = true;
      prevFixRef.current = { point, timeMs: now, accuracy: accuracyMeters };
      speedEmaRef.current = 0;
      if (source === 'gps' && accuracyMeters !== null && accuracyMeters <= 100) {
        lastGoodFixRef.current = { point, timeMs: now, accuracy: accuracyMeters };
      } else if (source === 'manual') {
        lastGoodFixRef.current = null;
      }
      lastSavedWriteMsRef.current = now;

      setState({
        position: point,
        accuracyMeters,
        heading: null,
        speedKmh: 0,
        status: source === 'gps' ? 'active' : 'saved',
        savedLocationLabel: cleanLabel,
        locationSource: source,
        errorMessage: null,
        lastUpdatedMs: now,
        needsOneTimeSetup: false,
      });

      if (source === 'gps') {
        attachWatch(true);
      } else {
        stopWatch();
      }
    },
    [attachWatch, stopWatch]
  );

  const setManualSavedLocation = useCallback(
    (point: LatLngPoint, label: string) => {
      saveConfirmedLocation(point, label, 'manual', null);
    },
    [saveConfirmedLocation]
  );

  const clearPermanentLocation = useCallback(() => {
    stopWatch();
    clearSavedLocation();
    hasPositionRef.current = false;
    prevFixRef.current = null;
    lastGoodFixRef.current = null;
    speedEmaRef.current = 0;
    setState({
      position: null,
      accuracyMeters: null,
      heading: null,
      speedKmh: 0,
      status: 'prompt',
      savedLocationLabel: null,
      locationSource: null,
      errorMessage: null,
      lastUpdatedMs: null,
      needsOneTimeSetup: true,
    });
  }, [stopWatch]);

  const dismissOneTimeSetup = useCallback(() => {
    markLocationPromptSeen();
    setState((prev) => ({
      ...prev,
      needsOneTimeSetup: false,
    }));
  }, []);

  const pauseTracking = useCallback(() => {
    stopWatch();
    setState((prev) => ({
      ...prev,
      status: 'paused',
      speedKmh: 0,
      errorMessage: 'Seguimiento GPS pausado por privacidad.',
    }));
  }, [stopWatch]);

  const resetTripTracking = useCallback(() => {
    setTripDistanceMeters(0);
    setTripStartMs(Date.now());
    setSpeedSamples([]);
    tripPrevRef.current = state.position;
  }, [state.position]);

  const avgSpeedKmh =
    speedSamples.length > 0
      ? Math.round(speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length)
      : state.speedKmh;

  return {
    ...state,
    requestLocation,
    detectRealGps,
    setManualSavedLocation,
    saveConfirmedLocation,
    clearPermanentLocation,
    dismissOneTimeSetup,
    pauseTracking,
    resetTripTracking,
    tripDistanceMeters,
    tripStartMs,
    avgSpeedKmh,
  };
}
