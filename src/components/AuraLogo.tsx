interface AuraLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function AuraLogo({ size = 34, showWordmark = true }: AuraLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <div
        style={{ width: size, height: size }}
        className="relative rounded-xl flex items-center justify-center shrink-0 overflow-hidden shadow-md shadow-sky-600/25 border border-white/55 dark:border-white/25"
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="auraBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0f2544" />
              <stop offset="52%" stopColor="#0a5fd6" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
            <linearGradient id="auraRibbon" x1="10" y1="30" x2="30" y2="9" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#bae6fd" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="auraArc" x1="6" y1="24" x2="34" y2="14" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#ffffff" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="10" fill="url(#auraBg)" />
          <path
            d="M5 24.5C11.5 16.5 23 11.5 35 16.5"
            stroke="url(#auraArc)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M20 7.5L30.5 30.2L20 25.4L9.5 30.2L20 7.5Z"
            fill="url(#auraRibbon)"
          />
          <path
            d="M20 7.5L20 25.4L30.5 30.2L20 7.5Z"
            fill="#0284c7"
            fillOpacity="0.34"
          />
          <circle cx="20" cy="20" r="2.1" fill="#0b4ab5" />
        </svg>
      </div>
      {showWordmark && (
        <span className="font-display text-[19px] font-bold tracking-[-0.025em] text-slate-900 dark:text-white leading-none">
          Aura<span className="text-sky-600 dark:text-sky-400">Ruta</span>
        </span>
      )}
    </div>
  );
}
