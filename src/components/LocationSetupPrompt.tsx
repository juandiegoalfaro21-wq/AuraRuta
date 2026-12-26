import { useCallback, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Navigation, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { LatLngPoint } from '../types/auraruta';

interface LocationSetupPromptProps {
  visible: boolean;
  statusMessage: string | null;
  isRequesting: boolean;
  onRequestGps: () => void;
  onSaveManualLocation: (point: LatLngPoint, label: string) => void;
  onDismiss: () => void;
}

export function LocationSetupPrompt({
  visible,
  statusMessage,
  isRequesting,
  onRequestGps,
  onSaveManualLocation,
  onDismiss,
}: LocationSetupPromptProps) {
  const placesLib = useMapsLibrary('places');
  const [cityQuery, setCityQuery] = useState('');
  const [picking, setPicking] = useState(false);

  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(
    cityQuery,
    null
  );

  const handleSelectCity = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setPicking(true);
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (loc) {
          const lat = typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as LatLngPoint).lat;
          const lng = typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as LatLngPoint).lng;
          const label =
            place.displayName || suggestion.placePrediction.mainText?.text || 'Ubicación guardada';
          onSaveManualLocation({ lat, lng }, label);
          resetSession();
          setCityQuery('');
        }
      } catch (err) {
        console.error('Manual location pick failed:', err);
      } finally {
        setPicking(false);
      }
    },
    [placesLib, onSaveManualLocation, resetSession]
  );

  if (!visible) return null;

  return (
    <div className="fixed left-3 right-3 sm:left-4 sm:right-auto sm:w-[372px] xl:w-[400px] top-[168px] sm:top-[128px] xl:top-[82px] z-[35] pointer-events-auto sheet-enter">
      <div className="liquid-glass-strong glass-sheen rounded-3xl p-4 space-y-3 border border-sky-400/35 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white leading-tight">
                Configura tu ubicación una sola vez
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                {statusMessage || 'La guardaremos permanentemente para que siempre esté lista.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar aviso de ubicación"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={isRequesting}
          onClick={onRequestGps}
          className="btn-3d btn-3d-primary w-full h-11 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {isRequesting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Navigation className="w-4 h-4 fill-white" />
          )}
          {isRequesting ? 'Detectando tu ubicación...' : 'Usar y guardar mi GPS real'}
        </button>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            O escribe tu ciudad / dirección para guardarla fija:
          </div>
          <div className="relative">
            <div className="flex items-center gap-2 px-3 h-10 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-slate-900/12 dark:border-white/15 focus-within:ring-2 focus-within:ring-sky-500/45">
              {isLoading || picking ? (
                <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
              ) : (
                <Search className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Ej. San José, Madrid, Ciudad de México..."
                className="w-full bg-transparent outline-none text-xs text-slate-900 dark:text-white placeholder:text-slate-500"
              />
            </div>

            {suggestions.length > 0 && (
              <ul className="liquid-glass-strong absolute left-0 right-0 top-[44px] rounded-2xl overflow-hidden z-50 max-h-48 overflow-y-auto glass-scroll divide-y divide-slate-900/6 dark:divide-white/8">
                {suggestions.map((s) => {
                  const pred = s.placePrediction;
                  if (!pred) return null;
                  return (
                    <li key={pred.placeId || pred.text.text}>
                      <button
                        type="button"
                        onClick={() => void handleSelectCity(s)}
                        className="w-full text-left px-3 py-2.5 hover:bg-sky-500/12 transition-colors flex items-start gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-sky-600 mt-0.5 shrink-0" />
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
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            También puedes tocar «Usar y guardar mi GPS real» para elegir un punto exacto en el mapa o pegar un enlace.
          </p>
        </div>
      </div>
    </div>
  );
}
