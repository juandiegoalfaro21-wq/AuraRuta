import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Globe, Loader2, Lock, LogIn, UserPlus, UserRound } from 'lucide-react';
import { AuraLogo } from './AuraLogo';

interface AuthGateModalProps {
  open: boolean;
  authReady: boolean;
  currentUser: User | null;
  onContinueExisting: () => void;
  onSignInGoogle: () => Promise<void>;
  onContinueGuest: () => Promise<void> | void;
}

export function AuthGateModal({
  open,
  authReady,
  currentUser,
  onContinueExisting,
  onSignInGoogle,
  onContinueGuest,
}: AuthGateModalProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [switchingGuest, setSwitchingGuest] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authWaitExpired, setAuthWaitExpired] = useState(false);

  useEffect(() => {
    if (!open || authReady) return;
    const id = window.setTimeout(() => setAuthWaitExpired(true), 1500);
    return () => window.clearTimeout(id);
  }, [open, authReady]);

  if (!open) return null;

  const showControls = authReady || authWaitExpired;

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

  const handleGuest = async () => {
    setErrorMsg(null);
    setSwitchingGuest(true);
    try {
      await onContinueGuest();
    } finally {
      setSwitchingGuest(false);
    }
  };

  const busy = signingIn || switchingGuest;
  const firstName = currentUser?.displayName?.split(' ')[0] || 'tu cuenta';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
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
              {currentUser
                ? 'Confirma con qué cuenta deseas entrar o agrega otra cuenta de Google.'
                : 'Agrega o inicia sesión con tu cuenta de Google para empezar, o continúa como invitado.'}
            </p>
          </div>
        </div>

        {!showControls ? (
          <div className="py-6 flex flex-col items-center justify-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin text-sky-600 dark:text-sky-400" />
            <span>Verificando cuenta...</span>
          </div>
        ) : (
          <>
            {currentUser ? (
              <div className="rounded-2xl p-3.5 bg-white/60 dark:bg-white/8 border border-slate-900/8 dark:border-white/12 flex items-center gap-3">
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName || 'Cuenta'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-2xl object-cover border border-white/40 shadow-sm shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                    {(currentUser.displayName?.[0] || 'U').toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1 text-left">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {currentUser.displayName || 'Usuario AuraRuta'}
                  </div>
                  {currentUser.email && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {currentUser.email}
                    </div>
                  )}
                </div>
              </div>
            ) : (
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
            )}

            {errorMsg && (
              <div className="rounded-2xl px-3.5 py-2.5 bg-rose-500/12 border border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 leading-snug text-center">
                {errorMsg}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              {currentUser ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onContinueExisting}
                    className="btn-3d btn-3d-primary w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-75"
                  >
                    <span>Continuar como {firstName}</span>
                    <ArrowRight className="w-4.5 h-4.5" />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoogle()}
                    className="btn-3d btn-3d-glass w-full h-11 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-slate-800 dark:text-white disabled:opacity-65"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    )}
                    <span>{signingIn ? 'Abriendo cuentas...' : 'Agregar o cambiar cuenta de Google'}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogle()}
                  className="btn-3d btn-3d-primary w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-75"
                >
                  {signingIn ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  ) : (
                    <LogIn className="w-4.5 h-4.5" />
                  )}
                  <span>{signingIn ? 'Conectando con Google...' : 'Agregar cuenta / Iniciar con Google'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGuest()}
                className="btn-3d btn-3d-glass w-full h-11 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-slate-800 dark:text-white disabled:opacity-65"
              >
                {switchingGuest ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserRound className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                )}
                <span>Continuar como invitado</span>
              </button>
            </div>

            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-snug">
              Tu correo de Google nunca se muestra en perfiles públicos. Puedes activar la privacidad de ubicación cuando quieras.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
