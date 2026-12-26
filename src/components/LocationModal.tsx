import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Check,
  Copy,
  Crosshair,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { DetectGpsOutcome } from '../hooks/useGeolocation';
import type { LatLngPoint } from '../types/auraruta';

export interface CandidateLocation {
  point: LatLngPoint;
  address: string;
  label: string;
  source: 'gps' | 'manual';
  accuracyMeters: number | null;
  isApproximate?: boolean;
}

interface LocationModalProps {
  open: boolean;
  onClose: () => void;
  savedPosition: LatLngPoint | null;
  savedLabel: string | null;
  savedSource: 'gps' | 'manual' | null;
  savedAccuracyMeters: number | null;
  /** True when user clicked "Detectar GPS" right before opening modal so UI shows active progress */
  initialDetecting?: boolean;
  /** Freshly detected or map-picked candidate passed from parent */
  externalCandidate: CandidateLocation | null;
  externalError: { reason: string; message: string } | null;
  externalFallbackNote: boolean;
  onDetectGps: () => Promise<DetectGpsOutcome>;
  onStartMapPick: () => void;
  onSaveCandidate: (candidate: CandidateLocation) => void;
  onClearSaved: () => void;
  onPreviewPoint: (pt: LatLngPoint | null) => void;
}

function formatCoords(pt: LatLngPoint): string {
  return `${pt.lat.toFixed(6)}, ${pt.lng.toFixed(6)}`;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Extracts real lat/lng from plain coords, Google Maps URLs, Apple Maps URLs, or geo: URIs */
function parseCoordinatesOrMapLink(raw: string): LatLngPoint | null {
  const text = raw.trim();
  if (!text) return null;

  const patterns: RegExp[] = [
    // Google Maps !3dLAT!4dLNG
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
    // Google Maps @LAT,LNG
    /@(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/,
    // Query params q=, ll=, query=, center=, destination=, coordinate=
    /[?&](?:q|ll|query|center|destination|coordinate)=(-?\d+(?:\.\d+)?)(?:%2C|,|\s)+(-?\d+(?:\.\d+)?)/i,
    // geo:LAT,LNG
    /^geo:(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
    // Plain "LAT, LNG" or "LAT LNG"
    /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (isValidLatLng(lat, lng)) {
        return { lat, lng };
      }
    }
  }
  return null;
}

async function fetchApproxIpLocation(): Promise<{
  point: LatLngPoint;
  label: string;
  address: string;
} | null> {
  const tryFetch = async (url: string, signal: AbortSignal) => {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  };

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6500);
  try {
    // Provider 1: ipwho.is (HTTPS, CORS, no key)
    try {
      const data = await tryFetch('https://ipwho.is/', controller.signal);
      if (data && data.success !== false) {
        const lat = Number(data.latitude);
        const lng = Number(data.longitude);
        if (isValidLatLng(lat, lng)) {
          const city = typeof data.city === 'string' ? data.city : '';
          const region = typeof data.region === 'string' ? data.region : '';
          const country = typeof data.country === 'string' ? data.country : '';
          const parts = [city, region, country].filter(Boolean);
          return {
            point: { lat, lng },
            label: city || 'Mi ciudad aproximada',
            address: parts.length > 0 ? `${parts.join(', ')} (aproximada por conexión)` : `Coordenadas: ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          };
        }
      }
    } catch {
      // Fall through to provider 2
    }

    // Provider 2: geojs.io (HTTPS, CORS, no key)
    const geo = await tryFetch('https://get.geojs.io/v1/ip/geo.json', controller.signal);
    if (geo) {
      const lat = Number(geo.latitude);
      const lng = Number(geo.longitude);
      if (isValidLatLng(lat, lng)) {
        const city = typeof geo.city === 'string' ? geo.city : '';
        const region = typeof geo.region === 'string' ? geo.region : '';
        const country = typeof geo.country === 'string' ? geo.country : '';
        const parts = [city, region, country].filter(Boolean);
        return {
          point: { lat, lng },
          label: city || 'Mi ciudad aproximada',
          address: parts.length > 0 ? `${parts.join(', ')} (aproximada por conexión)` : `Coordenadas: ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function LocationModal({
  open,
  onClose,
  savedPosition,
  savedLabel,
  savedSource,
  savedAccuracyMeters,
  initialDetecting = false,
  externalCandidate,
  externalError,
  externalFallbackNote,
  onDetectGps,
  onStartMapPick,
  onSaveCandidate,
  onClearSaved,
  onPreviewPoint,
}: LocationModalProps) {
  const placesLib = useMapsLibrary('places');
  const geocodingLib = useMapsLibrary('geocoding');

  const [detecting, setDetecting] = useState(initialDetecting);
  const [fallbackActive, setFallbackActive] = useState(externalFallbackNote);
  const [errorState, setErrorState] = useState<{ reason: string; message: string } | null>(
    externalError
  );
  const [candidate, setCandidate] = useState<CandidateLocation | null>(externalCandidate);
  const [customLabel, setCustomLabel] = useState('');
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [pickingSuggestion, setPickingSuggestion] = useState(false);
  const [coordsInput, setCoordsInput] = useState('');
  const [coordsError, setCoordsError] = useState<string | null>(null);
  const [ipLoading, setIpLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isEmbedded =
    typeof window !== 'undefined' && (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const lastGeocodedKeyRef = useRef<string | null>(null);
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);

  const { suggestions, isLoading: searchLoading, resetSession } = useAutocompleteSuggestions(
    searchQuery,
    candidate?.point ?? savedPosition
  );

  // Sync external state from parent synchronous tap-gesture trigger
  useEffect(() => {
    setDetecting(initialDetecting);
  }, [initialDetecting]);

  useEffect(() => {
    setFallbackActive(externalFallbackNote);
  }, [externalFallbackNote]);

  useEffect(() => {
    if (externalError) {
      setErrorState(externalError);
    }
  }, [externalError]);

  useEffect(() => {
    if (externalCandidate) {
      setCandidate(externalCandidate);
      setCustomLabel(externalCandidate.label);
      setErrorState(null);
      onPreviewPoint(externalCandidate.point);
    }
  }, [externalCandidate, onPreviewPoint]);

  // Clear preview on close
  useEffect(() => {
    if (!open) {
      onPreviewPoint(null);
      setSearchQuery('');
    }
  }, [open, onPreviewPoint]);

  // Reverse-geocode candidate coordinates into approximate real street/city address
  useEffect(() => {
    if (!open || !candidate) return;
    if (candidate.address && !candidate.address.startsWith('Coordenadas:')) return;
    if (!geocodingLib) return;

    const key = `${candidate.point.lat.toFixed(5)},${candidate.point.lng.toFixed(5)}`;
    if (lastGeocodedKeyRef.current === key) return;
    lastGeocodedKeyRef.current = key;

    let cancelled = false;
    setResolvingAddress(true);

    const timer = window.setTimeout(() => {
      if (!cancelled) setResolvingAddress(false);
    }, 5000);

    try {
      if (!geocoderRef.current) {
        geocoderRef.current = new geocodingLib.Geocoder();
      }
      geocoderRef.current.geocode(
        { location: candidate.point },
        (results, status) => {
          window.clearTimeout(timer);
          if (cancelled) return;
          setResolvingAddress(false);
          if (status === 'OK' && results && results[0]?.formatted_address) {
            const addr = results[0].formatted_address;
            setCandidate((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                address: addr,
              };
            });
          }
        }
      );
    } catch {
      window.clearTimeout(timer);
      if (!cancelled) setResolvingAddress(false);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, candidate, geocodingLib]);

  const handleRunGpsDetect = useCallback(async () => {
    setErrorState(null);
    setFallbackActive(false);
    setDetecting(true);
    try {
      const outcome = await onDetectGps();
      if (outcome.ok) {
        const next: CandidateLocation = {
          point: outcome.point,
          address: `Coordenadas: ${formatCoords(outcome.point)}`,
          label: outcome.isApproximate ? 'Ubicación aproximada' : 'Mi ubicación GPS',
          source: 'gps',
          accuracyMeters: outcome.accuracyMeters,
          isApproximate: Boolean(outcome.isApproximate),
        };
        lastGeocodedKeyRef.current = null;
        setCandidate(next);
        setCustomLabel(next.label);
        setErrorState(null);
        onPreviewPoint(outcome.point);
      } else {
        setErrorState({ reason: outcome.reason, message: outcome.message });
      }
    } finally {
      setDetecting(false);
    }
  }, [onDetectGps, onPreviewPoint]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setPickingSuggestion(true);
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (loc) {
          const lat =
            typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as LatLngPoint).lat;
          const lng =
            typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as LatLngPoint).lng;
          const label =
            place.displayName || suggestion.placePrediction.mainText?.text || 'Ubicación guardada';
          const address =
            place.formattedAddress ||
            suggestion.placePrediction.text?.text ||
            `Coordenadas: ${formatCoords({ lat, lng })}`;
          const next: CandidateLocation = {
            point: { lat, lng },
            address,
            label,
            source: 'manual',
            accuracyMeters: null,
          };
          lastGeocodedKeyRef.current = `${lat.toFixed(5)},${lng.toFixed(5)}`;
          setCandidate(next);
          setCustomLabel(label);
          setErrorState(null);
          setSearchQuery('');
          resetSession();
          onPreviewPoint({ lat, lng });
        }
      } catch (err) {
        console.error('Error selecting manual location:', err);
        setErrorState({
          reason: 'unavailable',
          message: 'No pudimos cargar esa dirección. Intenta otra búsqueda o elige un punto en el mapa.',
        });
      } finally {
        setPickingSuggestion(false);
      }
    },
    [placesLib, resetSession, onPreviewPoint]
  );

  const handleDetectByIp = useCallback(async () => {
    setErrorState(null);
    setCoordsError(null);
    setIpLoading(true);
    try {
      const found = await fetchApproxIpLocation();
      if (!found) {
        setErrorState({
          reason: 'unavailable',
          message:
            'No pudimos detectar tu ciudad por conexión. Pega un enlace de Google/Apple Maps, busca tu dirección o elige en el mapa.',
        });
        return;
      }
      const next: CandidateLocation = {
        point: found.point,
        address: found.address,
        label: found.label,
        source: 'manual',
        accuracyMeters: null,
        isApproximate: true,
      };
      lastGeocodedKeyRef.current = `${found.point.lat.toFixed(5)},${found.point.lng.toFixed(5)}`;
      setCandidate(next);
      setCustomLabel(found.label);
      onPreviewPoint(found.point);
    } finally {
      setIpLoading(false);
    }
  }, [onPreviewPoint]);

  const handleApplyCoordsOrLink = useCallback(() => {
    setCoordsError(null);
    const parsed = parseCoordinatesOrMapLink(coordsInput);
    if (!parsed) {
      setCoordsError(
        'Pega coordenadas (ej. 9.9281, -84.0907) o un enlace completo de Google Maps / Apple Maps.'
      );
      return;
    }
    const next: CandidateLocation = {
      point: parsed,
      address: `Coordenadas: ${formatCoords(parsed)}`,
      label: 'Mi ubicación',
      source: 'manual',
      accuracyMeters: null,
    };
    lastGeocodedKeyRef.current = null;
    setCandidate(next);
    setCustomLabel(next.label);
    setErrorState(null);
    setCoordsInput('');
    onPreviewPoint(parsed);
  }, [coordsInput, onPreviewPoint]);

  const handleCopyStandaloneUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      setCopiedLink(false);
    }
  }, []);

  const handleConfirmSave = () => {
    if (!candidate) return;
    onSaveCandidate({
      ...candidate,
      label: customLabel.trim() || candidate.label || 'Mi ubicación guardada',
    });
    setCandidate(null);
    setCustomLabel('');
    onClose();
  };

  if (!open) return null;

  const isDenied = errorState?.reason === 'denied';

  return (
    <div
      className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-2.5 sm:p-5 bg-slate-950/42 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
    >
      <div className="liquid-glass-strong glass-sheen w-full max-w-md sm:max-w-lg xl:max-w-xl rounded-3xl overflow-hidden sheet-enter flex flex-col max-h-[88dvh] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-900/8 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <Crosshair className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="location-modal-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight truncate"
              >
                Agregar ubicación real
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                GPS en vivo, búsqueda, mapa o enlace de Maps
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de ubicación"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto glass-scroll space-y-4">
          {/* Currently Saved Location summary */}
          {savedPosition && !candidate && (
            <div className="rounded-2xl p-3.5 bg-sky-500/10 border border-sky-500/25 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                    Ubicación guardada activa ({savedSource === 'gps' ? 'GPS' : 'Manual'})
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {savedLabel || 'Mi ubicación guardada'}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300 mt-0.5">
                    {formatCoords(savedPosition)}
                    {savedAccuracyMeters ? ` · ±${Math.round(savedAccuracyMeters)} m` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClearSaved();
                  setCandidate(null);
                  setCustomLabel('');
                }}
                title="Quitar ubicación guardada"
                aria-label="Quitar ubicación guardada"
                className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Primary Real Device GPS Button */}
          <button
            type="button"
            disabled={detecting}
            onClick={() => void handleRunGpsDetect()}
            className={`btn-3d w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-75 ${
              errorState ? 'btn-3d-amber' : 'btn-3d-primary'
            }`}
          >
            {detecting ? (
              <Loader2 className="w-4.5 h-4.5 animate-spin" />
            ) : errorState ? (
              <RefreshCw className="w-4.5 h-4.5" />
            ) : (
              <Navigation className="w-4.5 h-4.5 fill-white" />
            )}
            <span>
              {detecting
                ? fallbackActive
                  ? 'Buscando señal aproximada...'
                  : 'Solicitando permiso y GPS...'
                : errorState
                ? 'Permitir ubicación / Reintentar'
                : savedPosition
                ? 'Actualizar con mi GPS real'
                : 'Usar mi ubicación GPS real'}
            </span>
          </button>

          {/* Friendly Embedded Preview Notice (shown calmly before any error) */}
          {isEmbedded && !errorState && !candidate && (
            <div className="rounded-2xl p-3 bg-sky-500/10 border border-sky-500/25 flex items-start gap-2.5 text-[11px] leading-relaxed text-sky-900 dark:text-sky-100">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <p>
                  Si esta vista previa no deja activar el GPS directo, usa cualquiera de las opciones exactas de abajo: <strong>buscar tu dirección</strong>, <strong>tocar el mapa</strong> o <strong>pegar un enlace de Maps</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyStandaloneUrl()}
                  className="btn-3d btn-3d-glass h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Enlace copiado' : 'Copiar enlace para abrir directo'}
                </button>
              </div>
            </div>
          )}

          {/* Clear Permission / Timeout / Error Notice */}
          {errorState && (
            <div
              className={`rounded-2xl p-3.5 border flex items-start gap-2.5 text-xs leading-relaxed ${
                isDenied
                  ? isEmbedded
                    ? 'bg-sky-500/10 border-sky-500/30 text-sky-950 dark:text-sky-100'
                    : 'bg-amber-500/14 border-amber-500/35 text-amber-900 dark:text-amber-100'
                  : 'bg-rose-500/12 border-rose-500/30 text-rose-900 dark:text-rose-100'
              }`}
            >
              <AlertTriangle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="font-bold">
                  {isDenied
                    ? isEmbedded
                      ? 'Usa las alternativas exactas abajo'
                      : 'Permiso de ubicación desactivado'
                    : 'No se pudo obtener el GPS'}
                </div>
                <p>{errorState.message}</p>
                {isDenied && !isEmbedded && (
                  <p className="text-[11px] opacity-90">
                    En el ícono de ajustes del navegador o en la app de Android activa «Ubicación», o elige tu punto exacto abajo.
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {typeof window !== 'undefined' && window.AuraRutaNative?.openAppSettings && isDenied && (
                    <button
                      type="button"
                      onClick={() => window.AuraRutaNative?.openAppSettings?.()}
                      className="btn-3d btn-3d-primary h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Abrir permisos de Android
                    </button>
                  )}
                  {isEmbedded && (
                    <button
                      type="button"
                      onClick={() => void handleCopyStandaloneUrl()}
                      className="btn-3d btn-3d-glass h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLink ? 'Enlace copiado' : 'Copiar enlace para abrir directo'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Detected / Picked Candidate Review & Save Field */}
          {candidate && (
            <div
              className={`rounded-2xl p-4 space-y-3 border ${
                candidate.isApproximate
                  ? 'bg-amber-500/12 border-amber-500/40'
                  : 'bg-emerald-500/10 border-emerald-500/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex items-center gap-2 ${
                    candidate.isApproximate
                      ? 'text-amber-800 dark:text-amber-200'
                      : 'text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {candidate.isApproximate ? (
                    <AlertTriangle className="w-4.5 h-4.5 shrink-0" />
                  ) : (
                    <Check className="w-4.5 h-4.5 shrink-0" />
                  )}
                  <span className="text-xs font-bold">
                    {candidate.isApproximate
                      ? 'Ubicación aproximada (no exacta)'
                      : candidate.source === 'gps'
                      ? 'Ubicación GPS real de alta precisión'
                      : 'Ubicación exacta seleccionada'}
                  </span>
                </div>
                {candidate.accuracyMeters !== null && (
                  <span
                    className={`text-[11px] font-mono-num ${
                      candidate.isApproximate
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    ±{Math.round(candidate.accuracyMeters)} m
                  </span>
                )}
              </div>

              {candidate.isApproximate && (
                <p className="text-[11px] leading-snug text-amber-900 dark:text-amber-100">
                  Esta lectura es aproximada por red o conexión y puede variar varios kilómetros. Arrastra el pin verde o toca «Seleccionar punto en el mapa» para ajustarla exactamente.
                </p>
              )}

              {/* Visible Coordinates & Approximate Address Field */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                  Dirección aproximada y coordenadas
                </label>
                <div className="rounded-xl bg-white/80 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 px-3 py-2.5 text-xs text-slate-900 dark:text-white space-y-1">
                  <div className="flex items-center gap-1.5 font-medium leading-snug">
                    {resolvingAddress && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
                    )}
                    <span>{candidate.address}</span>
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    Lat: {candidate.point.lat.toFixed(6)} · Lng: {candidate.point.lng.toFixed(6)}
                  </div>
                </div>
              </div>

              {/* Editable Saved Label */}
              <div className="space-y-1">
                <label
                  htmlFor="location-label-input"
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block"
                >
                  Nombre para guardarla
                </label>
                <input
                  id="location-label-input"
                  type="text"
                  maxLength={60}
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Ej. Mi ubicación, Casa, Trabajo..."
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/45"
                />
              </div>

              <button
                type="button"
                onClick={handleConfirmSave}
                className="btn-3d btn-3d-emerald w-full h-11 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
              >
                <Check className="w-4.5 h-4.5" />
                Guardar ubicación
              </button>
            </div>
          )}

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-900/10 dark:bg-white/12" />
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              o elige manualmente
            </span>
            <div className="h-px flex-1 bg-slate-900/10 dark:bg-white/12" />
          </div>

          {/* Manual Address Search */}
          <div className="space-y-1.5 relative">
            <div className="flex items-center gap-2 px-3 h-11 rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-900/12 dark:border-white/15 focus-within:ring-2 focus-within:ring-sky-500/45">
              {searchLoading || pickingSuggestion ? (
                <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
              ) : (
                <Search className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar dirección, barrio o ciudad..."
                className="w-full bg-transparent outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    resetSession();
                  }}
                  aria-label="Limpiar búsqueda"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {suggestions.length > 0 && (
              <ul className="liquid-glass-strong rounded-2xl overflow-hidden max-h-52 overflow-y-auto glass-scroll divide-y divide-slate-900/6 dark:divide-white/8 border border-slate-900/10 dark:border-white/12">
                {suggestions.map((s) => {
                  const pred = s.placePrediction;
                  if (!pred) return null;
                  return (
                    <li key={pred.placeId || pred.text.text}>
                      <button
                        type="button"
                        onClick={() => void handleSelectSuggestion(s)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-sky-500/12 transition-colors flex items-start gap-2.5"
                      >
                        <MapPin className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {pred.mainText?.text || pred.text.text}
                          </div>
                          {pred.secondaryText?.text && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {pred.secondaryText.text}
                            </div>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Alternative 2: Paste Google Maps / Apple Maps link or exact phone coordinates */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Pegar enlace de Google / Apple Maps o coordenadas
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={coordsInput}
                onChange={(e) => {
                  setCoordsInput(e.target.value);
                  if (coordsError) setCoordsError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplyCoordsOrLink();
                }}
                placeholder="Ej. 9.9281, -84.0907 o enlace de Maps"
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-white/80 dark:bg-slate-900/75 border border-slate-900/12 dark:border-white/15 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleApplyCoordsOrLink}
                className="btn-3d btn-3d-primary h-10 px-3.5 rounded-xl text-xs font-bold shrink-0"
              >
                Usar
              </button>
            </div>
            {coordsError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-snug">
                {coordsError}
              </p>
            )}
          </div>

          {/* Select Directly on Map */}
          <button
            type="button"
            onClick={onStartMapPick}
            className="btn-3d btn-3d-glass w-full h-11 rounded-2xl text-xs font-bold flex items-center justify-center gap-2"
          >
            <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            Seleccionar / ajustar punto exacto en el mapa
          </button>

          {/* Last-resort IP fallback (only if GPS fails or permission is unavailable) */}
          <div className="pt-2 border-t border-slate-900/8 dark:border-white/10 space-y-1.5">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 text-center">
              Último respaldo si no hay GPS (solo ciudad aproximada):
            </div>
            <button
              type="button"
              disabled={ipLoading}
              onClick={() => void handleDetectByIp()}
              className="btn-3d btn-3d-glass w-full h-10 rounded-2xl text-[11px] font-semibold flex items-center justify-center gap-2 disabled:opacity-65 text-slate-700 dark:text-slate-200"
            >
              {ipLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
              ) : (
                <Wifi className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              )}
              {ipLoading
                ? 'Buscando ciudad aproximada...'
                : 'Usar ciudad aproximada por IP (no exacta)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
