import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Briefcase, Home, Loader2, MapPin, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { FavoritePlace, LatLngPoint } from '../types/auraruta';

export interface SelectedDestination {
  label: string;
  address: string;
  location: LatLngPoint;
}

interface SearchBarProps {
  biasCenter: LatLngPoint | null;
  favorites: FavoritePlace[];
  selectedDestination: SelectedDestination | null;
  onSelectDestination: (dest: SelectedDestination) => void;
  onClearDestination: () => void;
}

export function SearchBar({
  biasCenter,
  favorites,
  selectedDestination,
  onSelectDestination,
  onClearDestination,
}: SearchBarProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(selectedDestination?.label ?? '');
  const [open, setOpen] = useState(false);
  const [fetchingPlace, setFetchingPlace] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(open ? query : '', biasCenter);

  useEffect(() => {
    if (selectedDestination) {
      setQuery(selectedDestination.label);
    } else if (!open) {
      setQuery('');
    }
  }, [selectedDestination, open]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setFetchingPlace(true);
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
            place.displayName || suggestion.placePrediction.mainText?.text || suggestion.placePrediction.text.text;
          const address = place.formattedAddress || suggestion.placePrediction.text.text;
          onSelectDestination({ label, address, location: { lat, lng } });
          setQuery(label);
          setOpen(false);
          resetSession();
        }
      } catch (err) {
        console.error('Place fetchFields error:', err);
      } finally {
        setFetchingPlace(false);
      }
    },
    [placesLib, onSelectDestination, resetSession]
  );

  const homeFav = favorites.find((f) => f.category === 'home');
  const workFav = favorites.find((f) => f.category === 'work');

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div className="liquid-glass glass-sheen rounded-2xl flex items-center gap-2.5 px-3.5 h-12 transition-all focus-within:ring-2 focus-within:ring-sky-500/45">
        {isLoading || fetchingPlace ? (
          <Loader2 className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
        ) : (
          <Search className="w-4.5 h-4.5 text-slate-600 dark:text-slate-300 shrink-0" />
        )}
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Buscar dirección o lugar..."
          aria-label="Buscar destino"
          className="w-full bg-transparent border-0 outline-none text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 min-w-0"
        />
        {(query || selectedDestination) && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              resetSession();
              onClearDestination();
              setOpen(false);
            }}
            aria-label="Limpiar destino"
            className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="liquid-glass-strong absolute left-0 right-0 top-[56px] rounded-2xl overflow-hidden z-50 sheet-enter max-h-[60vh] overflow-y-auto glass-scroll">
          {(homeFav || workFav) && query.trim().length < 2 && (
            <div className="p-2.5 flex items-center gap-2 border-b border-slate-900/8 dark:border-white/10">
              {homeFav && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectDestination({
                      label: homeFav.label,
                      address: homeFav.address,
                      location: { lat: homeFav.lat, lng: homeFav.lng },
                    });
                    setOpen(false);
                  }}
                  className="btn-3d btn-3d-glass flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
                >
                  <Home className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  {homeFav.label}
                </button>
              )}
              {workFav && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectDestination({
                      label: workFav.label,
                      address: workFav.address,
                      location: { lat: workFav.lat, lng: workFav.lng },
                    });
                    setOpen(false);
                  }}
                  className="btn-3d btn-3d-glass flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
                >
                  <Briefcase className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  {workFav.label}
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="p-4 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <span>No se pudo consultar el buscador de lugares.</span>
              <button
                type="button"
                onClick={retry}
                className="btn-3d btn-3d-glass px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap"
              >
                Reintentar
              </button>
            </div>
          )}

          {!error && suggestions.length > 0 && (
            <ul className="divide-y divide-slate-900/6 dark:divide-white/8">
              {suggestions.map((suggestion) => {
                const pred = suggestion.placePrediction;
                if (!pred) return null;
                const main = pred.mainText?.text || pred.text.text;
                const secondary = pred.secondaryText?.text || '';
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-sky-500/10 dark:hover:bg-sky-400/12 transition-colors min-h-[48px]"
                    >
                      <MapPin className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {main}
                        </div>
                        {secondary && (
                          <div className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                            {secondary}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!error && !isLoading && query.trim().length >= 2 && suggestions.length === 0 && (
            <div className="p-4 text-xs text-slate-600 dark:text-slate-400 text-center">
              Sin coincidencias para "{query.trim()}".
            </div>
          )}

          {!error && query.trim().length < 2 && !homeFav && !workFav && (
            <div className="p-4 text-xs text-slate-600 dark:text-slate-400">
              Escribe al menos 2 letras para buscar direcciones reales o toca un punto en el mapa.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
