interface SpeedometerWidgetProps {
  speedKmh: number;
  speedLimit: number | null;
  isGpsActive: boolean;
}

export function SpeedometerWidget({
  speedKmh,
  speedLimit,
  isGpsActive,
}: SpeedometerWidgetProps) {
  const isOverLimit = speedLimit !== null && speedKmh > speedLimit + 2;

  return (
    <div className="flex items-end gap-2 select-none pointer-events-auto">
      <div
        className={`liquid-glass-strong glass-sheen rounded-3xl w-[78px] h-[78px] flex flex-col items-center justify-center transition-colors ${
          isOverLimit ? 'ring-2 ring-rose-500/80' : ''
        }`}
      >
        <span
          className={`font-mono-num text-[28px] font-bold leading-none ${
            !isGpsActive
              ? 'text-slate-400 dark:text-slate-500'
              : isOverLimit
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-slate-900 dark:text-white'
          }`}
        >
          {isGpsActive ? speedKmh : '—'}
        </span>
        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
          km/h
        </span>
      </div>

      <div
        title={speedLimit ? `Límite: ${speedLimit} km/h` : 'Límite de velocidad no especificado'}
        className="w-11 h-11 rounded-full bg-white dark:bg-slate-100 border-[4px] border-rose-600 shadow-lg flex flex-col items-center justify-center leading-none"
      >
        <span className="font-mono-num text-[13px] font-bold text-slate-950">
          {speedLimit !== null ? speedLimit : '--'}
        </span>
      </div>
    </div>
  );
}
