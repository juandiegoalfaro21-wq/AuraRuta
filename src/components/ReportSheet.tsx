import { useState } from 'react';
import { Crosshair, Loader2, LogIn, Navigation, X } from 'lucide-react';
import { ReportGlyph } from './ReportIcon';
import {
  ALL_REPORT_TYPES,
  REPORT_CATALOG,
  type FuelType,
  type LatLngPoint,
  type ReportType,
} from '../types/auraruta';
import { useLanguage } from '../lib/i18nContext';
import type { I18nKey } from '../lib/i18n';

interface ReportSheetProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onSignIn: () => Promise<void>;
  gpsPosition: LatLngPoint | null;
  mapCenter: LatLngPoint;
  gpsHeading: number | null;
  onSubmitReport: (payload: {
    type: ReportType;
    lat: number;
    lng: number;
    heading?: number | null;
    note?: string;
    fuelPrice?: number | null;
    fuelType?: FuelType | null;
    speedLimit?: number | null;
  }) => Promise<void>;
}

const FUEL_TYPES: Array<{ id: FuelType; label: string }> = [
  { id: 'regular', label: 'Regular' },
  { id: 'premium', label: 'Premium' },
  { id: 'diesel', label: 'Diésel' },
  { id: 'ev', label: 'Carga EV' },
];

export function ReportSheet({
  open,
  onClose,
  isSignedIn,
  onSignIn,
  gpsPosition,
  mapCenter,
  gpsHeading,
  onSubmitReport,
}: ReportSheetProps) {
  const { t } = useLanguage();
  const [selectedType, setSelectedType] = useState<ReportType | null>(null);
  const [useMapCenter, setUseMapCenter] = useState(!gpsPosition);
  const [note, setNote] = useState('');
  const [fuelPrice, setFuelPrice] = useState('');
  const [fuelType, setFuelType] = useState<FuelType>('regular');
  const [speedLimit, setSpeedLimit] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const quickTypes = ALL_REPORT_TYPES.filter((t) => REPORT_CATALOG[t].quickSlot);
  const extraTypes = ALL_REPORT_TYPES.filter((t) => !REPORT_CATALOG[t].quickSlot);

  const handleQuickSend = async (type: ReportType) => {
    setError(null);
    if (!isSignedIn) {
      setSelectedType(type);
      return;
    }
    const target = !useMapCenter && gpsPosition ? gpsPosition : mapCenter;
    // If radar or fuel, open detail fields first so user can add speed limit or fuel price
    if (type === 'fuel' || type === 'radar') {
      setSelectedType(type);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReport({
        type,
        lat: target.lat,
        lng: target.lng,
        heading: gpsHeading,
        note: note.trim() || undefined,
      });
      setNote('');
      setSelectedType(null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'AUTH_REQUIRED'
          ? 'Inicia sesión con Google para publicar reportes reales.'
          : 'No se pudo enviar el reporte. Revisa tu conexión e intenta de nuevo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDetailedSubmit = async () => {
    if (!selectedType) return;
    setError(null);
    if (!isSignedIn) {
      setError('Inicia sesión con Google para publicar en el mapa comunitario.');
      return;
    }
    const target = !useMapCenter && gpsPosition ? gpsPosition : mapCenter;
    const parsedFuel = selectedType === 'fuel' && fuelPrice ? Number(fuelPrice) : null;
    const parsedSpeed = selectedType === 'radar' && speedLimit ? Number(speedLimit) : null;

    if (selectedType === 'fuel' && (!parsedFuel || !Number.isFinite(parsedFuel) || parsedFuel <= 0)) {
      setError('Ingresa un precio de combustible válido.');
      return;
    }
    if (selectedType === 'radar' && parsedSpeed !== null && (!Number.isFinite(parsedSpeed) || parsedSpeed < 10 || parsedSpeed > 200)) {
      setError('El límite de velocidad debe estar entre 10 y 200 km/h.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitReport({
        type: selectedType,
        lat: target.lat,
        lng: target.lng,
        heading: gpsHeading,
        note: note.trim() || undefined,
        fuelPrice: parsedFuel,
        fuelType: selectedType === 'fuel' ? fuelType : null,
        speedLimit: parsedSpeed,
      });
      setNote('');
      setFuelPrice('');
      setSpeedLimit('');
      setSelectedType(null);
      onClose();
    } catch {
      setError('No se pudo publicar el reporte. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-5 bg-slate-950/35 backdrop-blur-sm">
      <div className="liquid-glass-strong glass-sheen w-full max-w-lg xl:max-w-xl rounded-3xl overflow-hidden sheet-enter max-h-[88dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-900/8 dark:border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
              {selectedType ? t(`rep_${selectedType}` as I18nKey) : t('reportOnRoad')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {selectedType
                ? t(`rep_${selectedType}_desc` as I18nKey)
                : t('reportSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedType(null);
              setError(null);
              onClose();
            }}
            aria-label="Cerrar panel de reporte"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto glass-scroll space-y-4">
          {!isSignedIn && (
            <div className="rounded-2xl p-3.5 bg-sky-500/12 border border-sky-500/25 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-800 dark:text-sky-100 leading-snug">
                {t('connectGoogleToReport')}
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="btn-3d btn-3d-primary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t('signIn')}
              </button>
            </div>
          )}

          {/* Location selector */}
          <div className="flex items-center gap-2 p-1 rounded-2xl bg-slate-900/6 dark:bg-white/8">
            <button
              type="button"
              disabled={!gpsPosition}
              onClick={() => setUseMapCenter(false)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold transition-all min-h-[40px] ${
                !useMapCenter && gpsPosition
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 disabled:opacity-40'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              {t('myCurrentGps')}
            </button>
            <button
              type="button"
              onClick={() => setUseMapCenter(true)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold transition-all min-h-[40px] ${
                useMapCenter || !gpsPosition
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              {t('mapCenter')}
            </button>
          </div>

          {!selectedType ? (
            <>
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2.5">
                  {t('quickReport')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {quickTypes.map((type) => {
                    const meta = REPORT_CATALOG[type];
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleQuickSend(type)}
                        className="btn-3d rounded-2xl p-3.5 flex flex-col items-center justify-center gap-2 text-white min-h-[96px] shadow-lg"
                        style={{ background: meta.bgGradient }}
                      >
                        <ReportGlyph type={type} className="w-7 h-7" />
                        <span className="text-xs font-bold whitespace-nowrap">{t(`rep_${type}_short` as I18nKey)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2.5">
                  {t('moreAlerts')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {extraTypes.map((type) => {
                    const meta = REPORT_CATALOG[type];
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={submitting}
                        onClick={() => setSelectedType(type)}
                        className="btn-3d btn-3d-glass rounded-2xl p-3 flex items-center gap-2.5 text-left min-h-[52px]"
                      >
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                          style={{ background: meta.bgGradient }}
                        >
                          <ReportGlyph type={type} className="w-4 h-4" />
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight truncate">
                          {t(`rep_${type}_short` as I18nKey)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {selectedType === 'fuel' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Tipo de combustible
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {FUEL_TYPES.map((ft) => (
                        <button
                          key={ft.id}
                          type="button"
                          onClick={() => setFuelType(ft.id)}
                          className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all min-h-[40px] ${
                            fuelType === ft.id
                              ? 'btn-3d btn-3d-emerald'
                              : 'btn-3d btn-3d-glass'
                          }`}
                        >
                          {ft.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Precio real observado (litro o galón)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={fuelPrice}
                      onChange={(e) => setFuelPrice(e.target.value)}
                      placeholder="Ej. 1.85"
                      className="w-full h-11 px-3.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-900/12 dark:border-white/15 text-sm font-mono-num text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/50"
                    />
                  </div>
                </div>
              )}

              {selectedType === 'radar' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Límite de velocidad del radar (opcional, km/h)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="200"
                    value={speedLimit}
                    onChange={(e) => setSpeedLimit(e.target.value)}
                    placeholder="Ej. 80"
                    className="w-full h-11 px-3.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-900/12 dark:border-white/15 text-sm font-mono-num text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-rose-500/50"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nota breve (opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={160}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ej. Carril derecho, sentido norte..."
                  className="w-full p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/50 resize-none"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedType(null);
                      setError(null);
                    }}
                    className="btn-3d btn-3d-glass flex-1 h-12 rounded-2xl text-sm font-semibold"
                  >
                    {t('back')}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDetailedSubmit()}
                    className="btn-3d btn-3d-primary flex-1 h-12 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('publishReport')}
                  </button>
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
