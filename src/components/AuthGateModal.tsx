import { useState } from 'react';
import { Globe, Loader2, Lock, LogIn, UserRound } from 'lucide-react';
import { AuraLogo } from './AuraLogo';

interface AuthGateModalProps {
  open: boolean;
  onSignInGoogle: () => Promise<void>;
  onContinueGuest: () => void;
}

export function AuthGateModal({
  open,
  onSignInGoogle,
  onContinueGuest,
}: AuthGateModalProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    try {
      await onSignInGoogle();
    } catch {
      setErrorMsg('No se pudo abrir la ventana de Google. Puedes reintentar o continuar como invitado.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
    >
      <div className="liquid-glass-strong glass-sheen w-full max-w-md rounded-3xl p-6 sm:p-7 space-y-5 shadow-2xl border border-white/25 sheet-enter">
        <div className="flex flex-col items-center text-center space-y-3">
          <AuraLogo size={54} showWordmark={false} />
          <div>
            <h1
              id="auth-gate-title"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Bienvenido a Aura<span className="text-sky-600 dark:text-sky-400">Ruta</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Inicia sesión con tu cuenta de Google para guardar tu perfil, controlar si es <strong>Público</strong> o <strong>Privado</strong> y ver los lugares a los que has ido.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[11px]">
          <div className="rounded-2xl p-3 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="leading-snug font-medium">Perfil privado solo para ti</span>
          </div>
          <div className="rounded-2xl p-3 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="leading-snug font-medium">O público para compartir</span>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-rose-500/12 border border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 leading-snug text-center">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogle()}
            className="btn-3d btn-3d-primary w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-75"
          >
            {signingIn ? (
              <Loader2 className="w-4.5 h-4.5 animate-spin" />
            ) : (
              <LogIn className="w-4.5 h-4.5" />
            )}
            <span>{signingIn ? 'Conectando con Google...' : 'Iniciar con Google'}</span>
          </button>

          <button
            type="button"
            disabled={signingIn}
            onClick={onContinueGuest}
            className="btn-3d btn-3d-glass w-full h-11 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-slate-800 dark:text-white disabled:opacity-65"
          >
            <UserRound className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <span>Continuar como invitado</span>
          </button>
        </div>

        <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-snug">
          Tu correo de Google nunca se muestra en perfiles públicos. Puedes cambiar entre Público y Privado cuando quieras.
        </p>
      </div>
    </div>
  );
}
