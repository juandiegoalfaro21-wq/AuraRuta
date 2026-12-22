import { useEffect, useRef } from 'react';

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  alpha: number;
  phase: number;
}

export function ChristmasOverlay({ enabled }: { enabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = Math.min(72, Math.max(36, Math.floor(window.innerWidth / 24)));
    const flakes: Snowflake[] = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1.1 + Math.random() * 2.6,
      speedY: 0.45 + Math.random() * 0.9,
      driftX: (Math.random() - 0.5) * 0.45,
      alpha: 0.35 + Math.random() * 0.52,
      phase: Math.random() * Math.PI * 2,
    }));

    const render = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const t = performance.now() * 0.001;

      for (const f of flakes) {
        f.y += f.speedY;
        f.x += f.driftX + Math.sin(t + f.phase) * 0.28;
        if (f.y > window.innerHeight + 8) {
          f.y = -8;
          f.x = Math.random() * window.innerWidth;
        }
        if (f.x > window.innerWidth + 8) f.x = -8;
        if (f.x < -8) f.x = window.innerWidth + 8;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [enabled]);

  if (!enabled) return null;

  const bulbs = Array.from({ length: 14 }, (_, i) => i);
  const bulbColors = ['#fbbf24', '#ef4444', '#34d399', '#60a5fa'];

  return (
    <div
      className="fixed inset-0 pointer-events-none z-20 overflow-hidden"
      aria-hidden="true"
    >
      {/* Subtle falling snow canvas (strictly pointer-events: none) */}
      <canvas ref={canvasRef} className="w-full h-full opacity-90" />

      {/* Delicate warm fairy light string along very top edge */}
      <div className="fixed top-0 left-0 right-0 flex items-start justify-around px-6">
        {bulbs.map((idx) => (
          <div key={idx} className="flex flex-col items-center">
            <div className="w-px h-2 bg-emerald-900/40 dark:bg-emerald-300/30" />
            <span
              className="w-2 h-2.5 rounded-full xmas-light"
              style={{
                backgroundColor: bulbColors[idx % bulbColors.length],
                boxShadow: `0 0 8px 2px ${bulbColors[idx % bulbColors.length]}aa`,
                animationDelay: `${(idx % 5) * 0.35}s`,
              }}
            />
          </div>
        ))}
      </div>

      {/* Tasteful pine branch silhouette corners */}
      <svg
        className="fixed -top-2 -left-2 w-24 h-24 opacity-80 drop-shadow-sm"
        viewBox="0 0 120 120"
        fill="none"
      >
        <path
          d="M0 0 C22 10 42 22 64 18 C48 28 32 34 18 46 C22 62 14 78 0 92 Z"
          fill="#065f46"
          fillOpacity="0.82"
        />
        <path
          d="M0 0 C18 22 30 38 52 44 C34 46 22 52 10 68 Z"
          fill="#047857"
          fillOpacity="0.9"
        />
        <circle cx="28" cy="24" r="4" fill="#dc2626" />
        <circle cx="18" cy="36" r="3" fill="#fbbf24" />
      </svg>

      <svg
        className="fixed -top-2 -right-2 w-24 h-24 opacity-80 drop-shadow-sm scale-x-[-1]"
        viewBox="0 0 120 120"
        fill="none"
      >
        <path
          d="M0 0 C22 10 42 22 64 18 C48 28 32 34 18 46 C22 62 14 78 0 92 Z"
          fill="#065f46"
          fillOpacity="0.82"
        />
        <path
          d="M0 0 C18 22 30 38 52 44 C34 46 22 52 10 68 Z"
          fill="#047857"
          fillOpacity="0.9"
        />
        <circle cx="28" cy="24" r="4" fill="#dc2626" />
        <circle cx="18" cy="36" r="3" fill="#fbbf24" />
      </svg>
    </div>
  );
}
