import { useState } from 'react';
import { Check, Loader2, ThumbsDown, Trash2, X } from 'lucide-react';
import { ReportGlyph } from './ReportIcon';
import {
  REPORT_CATALOG,
  estimateApproxMinutes,
  formatDistance,
  formatRelativeAge,
  haversineMeters,
  type LatLngPoint,
  type RoadReport,
} from '../types/auraruta';
import { useLanguage } from '../lib/i18nContext';
import type { I18nKey } from '../lib/i18n';

interface ReportDetailCardProps {
  report: RoadReport;
  userPosition: LatLngPoint | null;
  currentSpeedKmh: number;
  myVote?: 'still_there' | 'not_there';
  isOwner: boolean;
  isSignedIn: boolean;
  onSignIn: () => Promise<void>;
  onVote: (report: RoadReport, vote: 'still_there' | 'not_there') => Promise<void>;
  onClearOwn: (reportId: string) => Promise<void>;
  onClose: () => void;
}

const FUEL_LABELS: Record<string, string> = {
  regular: 'Regular',
  premium: 'Premium',
  diesel: 'Diésel',
  ev: 'Carga EV',
};

export function ReportDetailCard({
  report,
  userPosition,
  currentSpeedKmh,
  myVote,
  isOwner,
  isSignedIn,
  onSignIn,
  onVote,
  onClearOwn,
  onClose,
}: ReportDetailCardProps) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState<'still' | 'not' | 'clear' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = REPORT_CATALOG[report.type];
  const repLabel = t(`rep_${report.type}` as I18nKey);
  const distanceMeters = userPosition
    ? haversineMeters(userPosition, { lat: report.lat, lng: report.lng })
    : null;
  const approxMinutes =
    distanceMeters !== null ? estimateApproxMinutes(distanceMeters, currentSpeedKmh) : null;

  const handleVote = async (vote: 'still_there' | 'not_there') => {
    setError(null);
    if (!isSignedIn) {
      await onSignIn();
      return;
    }
    setBusy(vote === 'still_there' ? 'still' : 'not');
    try {
      await onVote(report, vote);
      if (vote === 'not_there' && report.notThereCount + 1 >= 3 && report.notThereCount + 1 > report.stillThereCount) {
        onClose();
      }
    } catch {
      setError('No se pudo registrar tu confirmación.');
    } finally {
      setBusy(null);
    }
  };

  const handleClear = async () => {
    setError(null);
    setBusy('clear');
    try {
      await onClearOwn(report.id);
      onClose();
    } catch {
      setError('No se pudo retirar tu reporte.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="liquid-glass-strong glass-sheen w-full max-w-md rounded-3xl p-4 sheet-enter space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md ${
              report.type === 'police' ? 'police-beacon' : ''
            }`}
            style={{ background: meta.bgGradient }}
          >
            <ReportGlyph type={report.type} className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
              {repLabel}
            </h3>
            <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 flex items-center flex-wrap gap-1.5">
              <span>{formatRelativeAge(report.createdAtMs)}</span>
              <span aria-hidden="true">·</span>
              <span>{report.createdByName}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar alerta"
          className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Distance & ETA inline metadata */}
      <div className="flex items-center gap-4 text-xs text-slate-700 dark:text-slate-300 border-y border-slate-900/8 dark:border-white/10 py-2.5">
        <div>
          <span className="text-slate-500 dark:text-slate-400">{t('distance')} </span>
          <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
            {distanceMeters !== null ? formatDistance(distanceMeters) : '—'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400">{t('approx')} </span>
          <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
            {approxMinutes !== null ? `${approxMinutes} min` : '—'}
          </span>
        </div>
        {report.speedLimit && (
          <div>
            <span className="text-slate-500 dark:text-slate-400">{t('speedLimit')} </span>
            <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
              {report.speedLimit} km/h
            </span>
          </div>
        )}
        {report.fuelPrice && (
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {FUEL_LABELS[report.fuelType ?? 'regular']}{' '}
            </span>
            <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
              ${report.fuelPrice.toFixed(2)}
            </span>
          </div>
        )}
      </div>

      {report.note && (
        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
          {report.note}
        </p>
      )}

      {/* Confirmation buttons */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleVote('still_there')}
          className={`btn-3d flex-1 h-11 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${
            myVote === 'still_there' ? 'btn-3d-emerald' : 'btn-3d-glass'
          }`}
        >
          {busy === 'still' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Check className="w-4 h-4" />
          )}
          <span>{t('stillThere')}</span>
          <span className="font-mono-num opacity-80">({report.stillThereCount})</span>
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleVote('not_there')}
          className={`btn-3d flex-1 h-11 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${
            myVote === 'not_there' ? 'btn-3d-amber' : 'btn-3d-glass'
          }`}
        >
          {busy === 'not' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ThumbsDown className="w-4 h-4" />
          )}
          <span>{t('notThere')}</span>
          <span className="font-mono-num opacity-80">({report.notThereCount})</span>
        </button>

        {isOwner && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleClear()}
            aria-label="Retirar mi reporte"
            className="btn-3d btn-3d-glass w-11 h-11 rounded-2xl flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0"
          >
            {busy === 'clear' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {error && (
        <div className="text-xs text-rose-600 dark:text-rose-300 font-medium">{error}</div>
      )}
    </div>
  );
}
