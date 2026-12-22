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
  const prevFixRef = useRef<{ point: LatLngPoint; timeMs: number } | null>(null);
  const tripPrevRef = useRef<LatLngPoint | null>(null);
  const isTripActiveRef = useRef(isTripActive);
  const hasPositionRef = useRef(Boolean(initialSaved.current));
  const usedLowAccuracyFallbackRef = useRef(false);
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
    (pos: GeolocationPosition) => {
      const nextPoint: LatLngPoint = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      const now = pos.timestamp || Date.now();
      const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null;

      let speedKmh = 0;
      if (typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0) {
        speedKmh = pos.coords.speed * 3.6;
      } else if (prevFixRef.current && (accuracy === null || accuracy <= 80)) {
        const dtSec = (now - prevFixRef.current.timeMs) / 1000;
        if (dtSec >= 1.5 && dtSec <= 25) {
          const moved = haversineMeters(prevFixRef.current.point, nextPoint);
          if (moved >= 5) {
            speedKmh = Math.min(260, (moved / dtSec) * 3.6);
          }
        }
      }
      const roundedSpeed = speedKmh < 1.8 ? 0 : Math.round(speedKmh);

      let nextHeading =
        typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
          ? pos.coords.heading
          : null;
      if (nextHeading === null && prevFixRef.current) {
        const moved = haversineMeters(prevFixRef.current.point, nextPoint);
        if (moved >= 6) {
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
      prevFixRef.current = { point: nextPoint, timeMs: now };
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
        applyFix,
        (err) => {
          // If high-accuracy times out or is unavailable on desktop/iframe, automatically fall back to network/WiFi positioning!
          if (
            highAccuracy &&
            !usedLowAccuracyFallbackRef.current &&
            (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)
          ) {
            usedLowAccuracyFallbackRef.current = true;
            attachWatch(false);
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
          maximumAge: highAccuracy ? 15000 : 300000,
          timeout: highAccuracy ? 12000 : 20000,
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

      // Fast non-blocking warm-up fix (uses WiFi/cached cell position immediately so user never waits)
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyFix(pos);
          // Upgrade smoothly to continuous tracking after warm-up fix succeeds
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
          // Try watch with low-accuracy network positioning right away
          usedLowAccuracyFallbackRef.current = true;
          attachWatch(false);
        },
        {
          enableHighAccuracy: false,
          maximumAge: 600000,
          timeout: 7000,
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
              setState((prev) => ({
                ...prev,
                status: 'denied',
                needsOneTimeSetup: true,
                errorMessage:
                  'Permiso GPS desactivado en el navegador. Elige tu ubicación una sola vez para guardarla y navegar siempre sin cortes.',
              }));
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

      // If no Permissions API: silently start only if we don't have a saved location yet
      if (!hasSaved) {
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
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        return Promise.resolve({
          ok: false,
          reason: 'unsupported',
          message:
            'Tu navegador o dispositivo no ofrece GPS. Busca tu dirección manualmente o toca un punto en el mapa.',
        });
      }

      // Invoke getCurrentPosition synchronously inside the user's tap gesture
      // so iOS Safari and Android Chrome reliably display the native permission prompt.
      return new Promise<DetectGpsOutcome>((resolve) => {
        const handleSuccess = (pos: GeolocationPosition) => {
          applyFix(pos);
          attachWatch(true);
          resolve({
            ok: true,
            point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
            timestampMs: pos.timestamp || Date.now(),
          });
        };

        const mapError = (err: GeolocationPositionError): DetectGpsOutcome => {
          if (err.code === err.PERMISSION_DENIED) {
            markLocationPromptSeen();
            return {
              ok: false,
              reason: 'denied',
              message:
                'Permiso de ubicación denegado. Actívalo en los ajustes de tu navegador/teléfono y pulsa "Permitir ubicación / Reintentar".',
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
          handleSuccess,
          (err) => {
            if (err.code === err.PERMISSION_DENIED) {
              resolve(mapError(err));
              return;
            }
            // High accuracy failed or timed out — try network/WiFi positioning fallback
            onFallbackStart?.();
            navigator.geolocation.getCurrentPosition(
              handleSuccess,
              (err2) => {
                resolve(mapError(err2));
              },
              {
                enableHighAccuracy: false,
                maximumAge: 60000,
                timeout: 12000,
              }
            );
          },
          {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 10000,
          }
        );
      });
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
      prevFixRef.current = { point, timeMs: now };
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
