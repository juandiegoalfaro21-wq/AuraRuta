import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDistance, type RouteStepSummary } from '../types/auraruta';
import { useLanguage } from '../lib/i18nContext';

interface ManeuverBannerProps {
  step: RouteStepSummary | null;
  distanceToStepMeters: number | null;
  voiceMuted: boolean;
  onToggleMute: () => void;
}

function ManeuverIcon({ maneuver }: { maneuver: string }) {
  const m = maneuver.toUpperCase();
  if (m.includes('LEFT')) {
    return <CornerUpLeft className="w-7 h-7" strokeWidth={2.4} />;
  }
  if (m.includes('RIGHT')) {
    return <CornerUpRight className="w-7 h-7" strokeWidth={2.4} />;
  }
  if (m.includes('UTURN')) {
    return <RotateCcw className="w-7 h-7" strokeWidth={2.4} />;
  }
  if (m.includes('DESTINATION') || m.includes('ARRIVE')) {
    return <Flag className="w-7 h-7" strokeWidth={2.4} />;
  }
  return <ArrowUp className="w-7 h-7" strokeWidth={2.4} />;
}

export function ManeuverBanner({
  step,
  distanceToStepMeters,
  voiceMuted,
  onToggleMute,
}: ManeuverBannerProps) {
  const { t } = useLanguage();
  if (!step) return null;

  return (
    <div className="liquid-glass-strong glass-sheen rounded-3xl px-4 py-3 flex items-center gap-3.5 max-w-xl w-full sheet-enter">
      <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-sky-600/35">
        <ManeuverIcon maneuver={step.maneuver} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white leading-none">
          {formatDistance(distanceToStepMeters ?? step.distanceMeters)}
        </div>
        <div className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate mt-1">
          {step.instruction}
        </div>
      </div>
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={voiceMuted ? t('unmuteVoice') : t('muteVoice')}
        className="btn-3d btn-3d-glass w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
      >
        {voiceMuted ? (
          <VolumeX className="w-5 h-5 text-slate-500 dark:text-slate-400" />
        ) : (
          <Volume2 className="w-5 h-5 text-sky-600 dark:text-sky-400" />
        )}
      </button>
    </div>
  );
}
