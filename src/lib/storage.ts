import {
  DEFAULT_PREFERENCES,
  type FavoritePlace,
  type LatLngPoint,
  type TripRecord,
  type UserPreferences,
} from '../types/auraruta';

export interface SavedUserLocation extends LatLngPoint {
  label: string;
  source: 'gps' | 'manual';
  accuracyMeters?: number | null;
  updatedAtMs: number;
}

const KEYS = {
  prefs: 'auraruta_prefs_v1',
  favorites: 'auraruta_favorites_v1',
  history: 'auraruta_history_v1',
  savedLocation: 'auraruta_saved_location_v2',
  locationPromptDismissed: 'auraruta_loc_prompt_v2',
};

const LEGACY_KEYS = [
  'auraruta_saved_location_v1',
  'auraruta_loc_prompt_v1',
];

function purgeLegacyLocationKeys(): void {
  try {
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function loadSavedLocation(): SavedUserLocation | null {
  try {
    purgeLegacyLocationKeys();
    const raw = localStorage.getItem(KEYS.savedLocation);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedUserLocation>;
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lng) &&
      parsed.lat >= -90 &&
      parsed.lat <= 90 &&
      parsed.lng >= -180 &&
      parsed.lng <= 180
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label : 'Mi ubicación guardada',
        source: parsed.source === 'manual' ? 'manual' : 'gps',
        accuracyMeters:
          typeof parsed.accuracyMeters === 'number' && Number.isFinite(parsed.accuracyMeters)
            ? parsed.accuracyMeters
            : null,
        updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSavedLocation(loc: SavedUserLocation): void {
  try {
    localStorage.setItem(KEYS.savedLocation, JSON.stringify(loc));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSavedLocation(): void {
  try {
    localStorage.removeItem(KEYS.savedLocation);
  } catch {
    // ignore
  }
}

export function hasSeenLocationPrompt(): boolean {
  try {
    return localStorage.getItem(KEYS.locationPromptDismissed) === '1';
  } catch {
    return false;
  }
}

export function markLocationPromptSeen(): void {
  try {
    localStorage.setItem(KEYS.locationPromptDismissed, '1');
  } catch {
    // ignore
  }
}

export function loadLocalPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(KEYS.prefs);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(KEYS.prefs, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalFavorites(): FavoritePlace[] {
  try {
    const raw = localStorage.getItem(KEYS.favorites);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FavoritePlace[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalFavorites(items: FavoritePlace[]): void {
  try {
    localStorage.setItem(KEYS.favorites, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadLocalHistory(): TripRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TripRecord[];
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

export function saveLocalHistory(items: TripRecord[]): void {
  try {
    localStorage.setItem(KEYS.history, JSON.stringify(items.slice(0, 50)));
  } catch {
    // ignore
  }
}

export function clearLocalHistoryAndFavorites(): void {
  try {
    localStorage.removeItem(KEYS.history);
    localStorage.removeItem(KEYS.favorites);
  } catch {
    // ignore
  }
}
