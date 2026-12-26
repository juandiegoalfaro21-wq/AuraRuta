interface AuraLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function AuraLogo({ size = 34, showWordmark = true }: AuraLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <div
        style={{ width: size, height: size }}
        className="relative rounded-xl flex items-center justify-center shrink-0 overflow-hidden shadow-md shadow-black/40 border border-white/20 bg-[#0E1116]"
      >
        <img
          src="/icons/icon-192.png?v=461"
          alt="AuraRuta"
          width={size}
          height={size}
          className="w-full h-full object-cover"
          draggable={false}
        />
      </div>
      {showWordmark && (
        <span className="font-display text-[19px] font-bold tracking-[-0.025em] text-slate-900 dark:text-white leading-none">
          Aura<span className="text-sky-600 dark:text-sky-400">Ruta</span>
        </span>
      )}
    </div>
  );
}
