import { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Briefcase,
  Check,
  Clock,
  Filter,
  Fuel,
  Gauge,
  Globe,
  Home,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Navigation,
  Settings,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  SunMoon,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ReportGlyph, VehicleGlyph } from './ReportIcon';
import { speakNavigation } from '../lib/voice';
import { useLanguage } from '../lib/i18nContext';
import type { I18nKey } from '../lib/i18n';
import {
  ALL_REPORT_TYPES,
  REPORT_CATALOG,
  formatDistance,
  formatDuration,
  formatRelativeAge,
  type FavoritePlace,
  type LatLngPoint,
  type ReportType,
  type ThemeMode,
  type TripRecord,
  type UserPreferences,
  type VehicleMode,
} from '../types/auraruta';

export type DrawerTab = 'saved' | 'filters' | 'stats' | 'settings' | 'privacy' | 'copilot';

interface DrawerModalProps {
  open: boolean;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onClose: () => void;
  user: User | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  // Favorites & History
  favorites: FavoritePlace[];
  history: TripRecord[];
  gpsPosition: LatLngPoint | null;
  selectedDest: { label: string; address: string; location: LatLngPoint } | null;
  onNavigateToPoint: (dest: { label: string; address: string; location: LatLngPoint }) => void;
  onAddFavorite: (fav: Omit<FavoritePlace, 'id' | 'createdAtMs'>) => Promise<void>;
  onRemoveFavorite: (id: string) => Promise<void>;
  onRemoveTrip: (id: string) => Promise<void>;
  // Filters
  visibleTypes: Record<ReportType, boolean>;
  onToggleReportType: (type: ReportType) => void;
  onSetAllReportTypes: (enabled: boolean) => void;
  showTrafficLayer: boolean;
  onToggleTrafficLayer: () => void;
  reportCounts: Record<ReportType, number>;
  // Trip stats
  isNavigating: boolean;
  tripElapsedSeconds: number;
  tripDistanceMeters: number;
  avgSpeedKmh: number;
  currentFuelSavedLiters: number;
  // Preferences
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  manualSpeedLimit: number | null;
  onChangeManualSpeedLimit: (val: number | null) => void;
  // Privacy
  gpsPaused: boolean;
  gpsStatusText: string;
  savedLocationLabel: string | null;
  locationPrivacyEnabled: boolean;
  onToggleLocationPrivacy: (next: boolean) => void | Promise<void>;
  onToggleGpsPause: () => void;
  onResetSavedLocation: () => void;
  onOpenLocationModal: () => void;
  onOpenLanguageModal: () => void;
  onClearLocalData: () => void;
}

const TABS: Array<{ id: DrawerTab; labelKey: I18nKey; icon: typeof Bookmark }> = [
  { id: 'saved', labelKey: 'tab_saved', icon: Bookmark },
  { id: 'filters', labelKey: 'tab_filters', icon: Filter },
  { id: 'stats', labelKey: 'tab_stats', icon: BarChart3 },
  { id: 'settings', labelKey: 'tab_settings', icon: Settings },
  { id: 'privacy', labelKey: 'tab_privacy', icon: ShieldCheck },
  { id: 'copilot', labelKey: 'tab_copilot', icon: Sparkles },
];

export function DrawerModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  user,
  onSignIn,
  onSignOut,
  favorites,
  history,
  gpsPosition,
  selectedDest,
  onNavigateToPoint,
  onAddFavorite,
  onRemoveFavorite,
  onRemoveTrip,
  visibleTypes,
  onToggleReportType,
  onSetAllReportTypes,
  showTrafficLayer,
  onToggleTrafficLayer,
  reportCounts,
  isNavigating,
  tripElapsedSeconds,
  tripDistanceMeters,
  avgSpeedKmh,
  currentFuelSavedLiters,
  preferences,
  onUpdatePreferences,
  manualSpeedLimit,
  onChangeManualSpeedLimit,
  gpsPaused,
  gpsStatusText,
  savedLocationLabel,
  locationPrivacyEnabled,
  onToggleLocationPrivacy,
  onToggleGpsPause,
  onResetSavedLocation,
  onOpenLocationModal,
  onOpenLanguageModal,
  onClearLocalData,
}: DrawerModalProps) {
  const { language, t } = useLanguage();
  const [favCategory, setFavCategory] = useState<'home' | 'work' | 'saved'>('home');
  const [favLabel, setFavLabel] = useState('');
  const [savingFav, setSavingFav] = useState(false);

  if (!open) return null;

  const totalHistoryDistance = history.reduce((acc, t) => acc + t.distanceMeters, 0);
  const totalHistoryFuel = history.reduce((acc, t) => acc + t.fuelSavedLiters, 0);

  const handleSaveCurrent = async (source: 'dest' | 'gps') => {
    const point = source === 'dest' ? selectedDest?.location : gpsPosition;
    if (!point) return;
    setSavingFav(true);
    try {
      const defaultLabel =
        favCategory === 'home'
          ? 'Casa'
          : favCategory === 'work'
          ? 'Trabajo'
          : source === 'dest' && selectedDest
          ? selectedDest.label
          : 'Ubicación guardada';
      await onAddFavorite({
        label: favLabel.trim() || defaultLabel,
        address:
          source === 'dest' && selectedDest
            ? selectedDest.address
            : `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`,
        lat: point.lat,
        lng: point.lng,
        category: favCategory,
      });
      setFavLabel('');
    } finally {
      setSavingFav(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2.5 sm:p-5 bg-slate-950/38 backdrop-blur-sm">
      <div className="liquid-glass-strong glass-sheen w-full max-w-xl xl:max-w-2xl rounded-3xl overflow-hidden sheet-enter flex flex-col max-h-[88dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-900/8 dark:border-white/10">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
            {activeTab === 'saved' && t('hdr_saved')}
            {activeTab === 'filters' && t('hdr_filters')}
            {activeTab === 'stats' && t('hdr_stats')}
            {activeTab === 'settings' && t('hdr_settings')}
            {activeTab === 'privacy' && t('hdr_privacy')}
            {activeTab === 'copilot' && t('hdr_copilot')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="px-4 py-2.5 flex items-center gap-1 overflow-x-auto glass-scroll border-b border-slate-900/8 dark:border-white/10">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-all ${
                  active
                    ? 'btn-3d btn-3d-primary'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>

        {/* Content body */}
        <div className="p-5 overflow-y-auto glass-scroll space-y-5 flex-1">
          {/* SAVED TAB */}
          {activeTab === 'saved' && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {t('saveCurrentOrDest')}
                  </h3>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => void onSignIn()}
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      {t('syncGoogle')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-900/6 dark:bg-white/8">
                  {(
                    [
                      { id: 'home', label: t('home'), icon: Home },
                      { id: 'work', label: t('work'), icon: Briefcase },
                      { id: 'saved', label: t('place'), icon: MapPin },
                    ] as const
                  ).map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFavCategory(cat.id)}
                        className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] transition-all ${
                          favCategory === cat.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  maxLength={60}
                  value={favLabel}
                  onChange={(e) => setFavLabel(e.target.value)}
                  placeholder={t('customNamePlaceholder')}
                  className="w-full h-10 px-3.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingFav}
                    onClick={() => {
                      if (!gpsPosition) {
                        onClose();
                        onOpenLocationModal();
                        return;
                      }
                      void handleSaveCurrent('gps');
                    }}
                    className="btn-3d btn-3d-glass flex-1 h-10 rounded-xl text-xs font-semibold disabled:opacity-45"
                  >
                    {gpsPosition ? t('saveMyGps') : t('addGpsLocation')}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedDest || savingFav}
                    onClick={() => void handleSaveCurrent('dest')}
                    className="btn-3d btn-3d-primary flex-1 h-10 rounded-xl text-xs font-semibold disabled:opacity-45"
                  >
                    {t('saveDest')}
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-900/8 dark:border-white/10 pt-4">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('favoritePlaces', { n: favorites.length })}
                </h3>
                {favorites.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    Aún no has guardado favoritos. Añade tu Casa, Trabajo o sitios frecuentes arriba.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-900/6 dark:divide-white/8">
                    {favorites.map((fav) => {
                      const Icon =
                        fav.category === 'home'
                          ? Home
                          : fav.category === 'work'
                          ? Briefcase
                          : MapPin;
                      return (
                        <div
                          key={fav.id}
                          className="py-2.5 flex items-center justify-between gap-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateToPoint({
                                label: fav.label,
                                address: fav.address,
                                location: { lat: fav.lat, lng: fav.lng },
                              });
                              onClose();
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <div className="w-9 h-9 rounded-xl bg-sky-500/14 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                              <Icon className="w-4.5 h-4.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {fav.label}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {fav.address}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRemoveFavorite(fav.id)}
                            aria-label={`Eliminar ${fav.label}`}
                            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-900/8 dark:border-white/10 pt-4">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Historial de rutas ({history.length})
                </h3>
                {history.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    Tus viajes completados aparecerán aquí automáticamente.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-900/6 dark:divide-white/8">
                    {history.map((trip) => (
                      <div key={trip.id} className="py-2.5 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateToPoint({
                              label: trip.destLabel,
                              address: trip.destLabel,
                              location: { lat: trip.destLat, lng: trip.destLng },
                            });
                            onClose();
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <div className="w-9 h-9 rounded-xl bg-slate-900/8 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {trip.destLabel}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono-num">{formatDistance(trip.distanceMeters)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{formatDuration(trip.durationSeconds)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatRelativeAge(trip.createdAtMs)}</span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveTrip(trip.id)}
                          aria-label="Eliminar viaje"
                          className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* FILTERS TAB */}
          {activeTab === 'filters' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/5 dark:bg-white/6">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t('liveTrafficLayer')}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t('liveTrafficDesc')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleTrafficLayer}
                  className={`btn-3d px-4 py-2 rounded-xl text-xs font-bold min-h-[38px] ${
                    showTrafficLayer ? 'btn-3d-emerald' : 'btn-3d-glass'
                  }`}
                >
                  {showTrafficLayer ? t('active') : t('hidden')}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('visibleAlerts')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSetAllReportTypes(true)}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {t('showAll')}
                  </button>
                  <span className="text-slate-400">·</span>
                  <button
                    type="button"
                    onClick={() => onSetAllReportTypes(false)}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:underline"
                  >
                    {t('hideAll')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_REPORT_TYPES.map((type) => {
                  const meta = REPORT_CATALOG[type];
                  const active = visibleTypes[type];
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onToggleReportType(type)}
                      className={`btn-3d rounded-2xl p-3 flex items-center justify-between gap-2.5 text-left min-h-[54px] transition-all ${
                        active ? 'btn-3d-glass ring-1 ring-sky-500/35' : 'opacity-50 bg-slate-900/5 dark:bg-white/5 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ background: meta.bgGradient }}
                        >
                          <ReportGlyph type={type} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {meta.label}
                          </div>
                          <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            {reportCounts[type] ?? 0} activos
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'border border-slate-400/50 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STATS TAB */}
          {activeTab === 'stats' && (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2.5">
                  {isNavigating ? t('tripInProgress') : t('currentSession')}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl p-4 bg-slate-900/5 dark:bg-white/6 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">{t('avgSpeed')}</div>
                    <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                      {avgSpeedKmh} <span className="text-xs font-medium text-slate-500">km/h</span>
                    </div>
                  </div>
                  <div className="rounded-2xl p-4 bg-slate-900/5 dark:bg-white/6 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">{t('distTraveled')}</div>
                    <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                      {formatDistance(tripDistanceMeters)}
                    </div>
                  </div>
                  <div className="rounded-2xl p-4 bg-slate-900/5 dark:bg-white/6 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">{t('tripTime')}</div>
                    <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                      {tripElapsedSeconds > 0 ? formatDuration(tripElapsedSeconds) : '0 min'}
                    </div>
                  </div>
                  <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/20 space-y-1">
                    <div className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <Fuel className="w-3.5 h-3.5" />
                      {t('estFuelSaved')}
                    </div>
                    <div className="font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                      {currentFuelSavedLiters.toFixed(2)} <span className="text-xs font-medium">L</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-900/8 dark:border-white/10 pt-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('activeVehicle')}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['auto', 'moto', 'bici', 'pie'] as VehicleMode[]).map((mode) => {
                    const active = preferences.vehicleMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => void onUpdatePreferences({ vehicleMode: mode })}
                        className={`btn-3d rounded-2xl py-3 px-2 flex flex-col items-center gap-1.5 text-xs font-semibold min-h-[64px] ${
                          active ? 'btn-3d-primary' : 'btn-3d-glass'
                        }`}
                      >
                        <VehicleGlyph mode={mode} className="w-5 h-5" />
                        {t(`veh_${mode}` as I18nKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-900/8 dark:border-white/10 pt-4 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>
                  {t('totalHistory')} <strong className="font-mono-num text-slate-900 dark:text-white">{formatDistance(totalHistoryDistance)}</strong>
                </span>
                <span>
                  {t('totalSaved')} <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">{totalHistoryFuel.toFixed(2)} L</strong>
                </span>
              </div>
            </div>
          )}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-5">
              {/* Language Selector Card */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-sky-500/12 border border-sky-500/25">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {t('appLanguage')}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {language.nativeName} · {t('appLanguageDesc')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLanguageModal()}
                  className="btn-3d btn-3d-primary px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 min-h-[40px] whitespace-nowrap"
                >
                  {t('change')}
                </button>
              </div>

              {/* Theme mode */}
              <div className="space-y-2 border-t border-slate-900/8 dark:border-white/10 pt-4">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('appearance')}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: t('themeAuto'), icon: SunMoon },
                      { id: 'light', label: t('themeLight'), icon: Sun },
                      { id: 'dark', label: t('themeDark'), icon: Moon },
                    ] as Array<{ id: ThemeMode; label: string; icon: typeof Sun }>
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void onUpdatePreferences({ themeMode: item.id })}
                        className={`btn-3d rounded-2xl py-2.5 px-3 flex items-center justify-center gap-1.5 text-xs font-semibold min-h-[44px] ${
                          preferences.themeMode === item.id ? 'btn-3d-primary' : 'btn-3d-glass'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Internal Audio Volume */}
              <div className="space-y-2.5 border-t border-slate-900/8 dark:border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {t('voiceVolume')}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                    {preferences.voiceMuted ? t('muted') : `${Math.round(preferences.voiceVolume * 100)}%`}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void onUpdatePreferences({ voiceMuted: !preferences.voiceMuted })}
                    aria-label={preferences.voiceMuted ? t('unmuteVoice') : t('muteVoice')}
                    className="btn-3d btn-3d-glass w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  >
                    {preferences.voiceMuted ? (
                      <VolumeX className="w-4.5 h-4.5 text-slate-500" />
                    ) : (
                      <Volume2 className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={preferences.voiceMuted ? 0 : preferences.voiceVolume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      void onUpdatePreferences({ voiceVolume: val, voiceMuted: val === 0 });
                    }}
                    className="flex-1 accent-sky-600 h-2 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      speakNavigation(
                        t('voiceTestPhrase'),
                        preferences.voiceVolume,
                        false,
                        true,
                        language.speechLang
                      )
                    }
                    className="btn-3d btn-3d-glass px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap min-h-[40px]"
                  >
                    {t('testVoice')}
                  </button>
                </div>
              </div>

              {/* Alert Radius & Speed threshold */}
              <div className="space-y-3 border-t border-slate-900/8 dark:border-white/10 pt-4">
                <div>
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                    Radio de alertas por voz
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[300, 600, 1000, 2000].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => void onUpdatePreferences({ alertRadiusMeters: r })}
                        className={`btn-3d py-2 rounded-xl text-xs font-mono-num font-semibold min-h-[40px] ${
                          preferences.alertRadiusMeters === r ? 'btn-3d-primary' : 'btn-3d-glass'
                        }`}
                      >
                        {r < 1000 ? `${r} m` : `${r / 1000} km`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5" />
                    Aviso manual de límite de velocidad
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[null, 40, 50, 60, 80, 100, 120].map((lim) => (
                      <button
                        key={String(lim)}
                        type="button"
                        onClick={() => onChangeManualSpeedLimit(lim)}
                        className={`btn-3d px-3 py-1.5 rounded-xl text-xs font-mono-num font-semibold min-h-[36px] ${
                          manualSpeedLimit === lim ? 'btn-3d-amber' : 'btn-3d-glass'
                        }`}
                      >
                        {lim === null ? 'Auto' : `${lim}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Route modifiers */}
              <div className="space-y-2 border-t border-slate-900/8 dark:border-white/10 pt-4">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t('routePrefs')}
                </div>
                {(
                  [
                    { key: 'avoidTolls', label: t('avoidTolls') },
                    { key: 'avoidHighways', label: t('avoidHighways') },
                    { key: 'avoidFerries', label: t('avoidFerries') },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="flex items-center justify-between py-1.5">
                    <span className="text-sm text-slate-800 dark:text-slate-200">{item.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdatePreferences({ [item.key]: !preferences[item.key] })
                      }
                      className={`btn-3d px-3.5 py-1.5 rounded-xl text-xs font-semibold min-h-[36px] ${
                        preferences[item.key] ? 'btn-3d-primary' : 'btn-3d-glass'
                      }`}
                    >
                      {preferences[item.key] ? t('yes') : t('no')}
                    </button>
                  </div>
                ))}
              </div>

              {/* Realistic Christmas Mode */}
              <div className="border-t border-slate-900/8 dark:border-white/10 pt-4">
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Snowflake className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {t('christmasMode')}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {t('christmasDesc')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdatePreferences({ christmasMode: !preferences.christmasMode })
                    }
                    className={`btn-3d px-4 py-2 rounded-xl text-xs font-bold shrink-0 min-h-[40px] ${
                      preferences.christmasMode ? 'btn-3d-emerald' : 'btn-3d-glass'
                    }`}
                  >
                    {preferences.christmasMode ? t('active') : t('activate')}
                  </button>
                </div>
              </div>

              {/* About / Version & Creator card */}
              <div className="rounded-2xl p-4 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 space-y-1.5 text-center">
                <div className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  AuraRuta <span className="font-mono-num text-sky-600 dark:text-sky-400">v4.6.0</span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Creada por <strong className="text-slate-900 dark:text-white">Juan Diego Alfaro</strong>
                </div>
              </div>

              {/* Account section */}
              <div className="border-t border-slate-900/8 dark:border-white/10 pt-4 flex items-center justify-between gap-3">
                {user ? (
                  <>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {user.displayName || 'Usuario AuraRuta'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      className="btn-3d btn-3d-glass px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 min-h-[40px]"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Salir
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Inicia sesión para sincronizar favoritos y publicar reportes comunitarios.
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSignIn()}
                      className="btn-3d btn-3d-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 min-h-[40px]"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Entrar
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* PRIVACY TAB */}
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="rounded-3xl p-5 bg-emerald-500/12 border border-emerald-500/28 flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-600/30">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <div>
                  <div className="font-display text-xl font-bold text-emerald-800 dark:text-emerald-200 leading-tight">
                    {locationPrivacyEnabled ? 'Máxima privacidad activa' : 'Protegido'}
                  </div>
                  <p className="text-xs text-emerald-900/80 dark:text-emerald-100/85 mt-1 leading-relaxed">
                    {locationPrivacyEnabled
                      ? 'Nadie más puede ver tus lugares visitados, tu punto de origen ni tu nombre en los reportes comunitarios.'
                      : 'Tu ubicación GPS en vivo se procesa localmente en tu dispositivo y nunca se muestra a otros usuarios.'}
                  </p>
                </div>
              </div>

              {/* Optional Location Privacy Lock Switch */}
              <div
                className={`rounded-3xl p-4 border transition-colors ${
                  locationPrivacyEnabled
                    ? 'bg-emerald-500/14 border-emerald-500/40'
                    : 'bg-white/55 dark:bg-white/6 border-slate-900/10 dark:border-white/12'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Lock
                      className={`w-5 h-5 mt-0.5 shrink-0 ${
                        locationPrivacyEnabled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                        <span>Bloquear ubicación para otros</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            locationPrivacyEnabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {locationPrivacyEnabled ? 'Activado' : 'Opcional'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        Activa esta opción para impedir que otras personas vean por dónde vas, tu ubicación de salida o tus lugares guardados, incluso si tu perfil está en modo <strong>Público</strong>. Tus reportes salen como <strong>Conductor anónimo</strong>. Tu propia navegación GPS sigue funcionando normal solo para ti.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={locationPrivacyEnabled}
                    aria-label="Activar o desactivar privacidad de ubicación"
                    onClick={() => void onToggleLocationPrivacy(!locationPrivacyEnabled)}
                    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 mt-0.5 ${
                      locationPrivacyEnabled
                        ? 'bg-emerald-600'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                        locationPrivacyEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-900/8 dark:divide-white/10 text-sm">
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Navigation className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Ubicación GPS revocable
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Estado actual: {gpsStatusText}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleGpsPause}
                    className={`btn-3d px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 min-h-[38px] ${
                      gpsPaused ? 'btn-3d-primary' : 'btn-3d-glass'
                    }`}
                  >
                    {gpsPaused ? 'Reanudar' : 'Pausar'}
                  </button>
                </div>

                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Ubicación guardada permanente
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {savedLocationLabel || 'Sin ubicación fija todavía'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onResetSavedLocation}
                    className="btn-3d btn-3d-glass px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 min-h-[38px]"
                  >
                    Cambiar
                  </button>
                </div>

                <div className="py-3 flex items-start gap-2.5">
                  <Lock className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Reportes sin datos personales
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Las alertas públicas jamás incluyen tu correo, teléfono ni ruta personal.
                    </div>
                  </div>
                </div>

                <div className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Borrar caché local
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Limpia favoritos e historial guardados en este navegador
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearLocalData}
                    className="btn-3d btn-3d-glass px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0 min-h-[38px]"
                  >
                    Limpiar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* COPILOT TAB */}
          {activeTab === 'copilot' && (
            <div className="space-y-4">
              <div className="rounded-3xl p-5 bg-gradient-to-br from-sky-500/14 via-indigo-500/10 to-cyan-500/14 border border-sky-500/25 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-sky-600/30">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
                      {t('aiSoon')}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {t('copilotSubtitle')}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {t('copilotBody')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
