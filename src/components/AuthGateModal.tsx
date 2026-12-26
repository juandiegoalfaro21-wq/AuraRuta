import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogIn,
  Mail,
  UserPlus,
  UserRound,
} from 'lucide-react';
import {
  formatFirebaseAuthError,
  OFFICIAL_WEB_APP_URL,
  registerWithEmail,
  resetPasswordWithEmail,
  signInWithEmail,
} from '../lib/firebase';
import { AuraLogo } from './AuraLogo';

interface AuthGateModalProps {
  open: boolean;
  authReady: boolean;
  currentUser: User | null;
  onContinueExisting: () => void;
  onSignInGoogle: () => Promise<void>;
  onEmailAuthSuccess: (mode: 'login' | 'register') => void;
  onContinueGuest: () => Promise<void> | void;
}

type AuthView = 'choose' | 'email_login' | 'email_register';

export function AuthGateModal({
  open,
  authReady,
  currentUser,
  onContinueExisting,
  onSignInGoogle,
  onEmailAuthSuccess,
  onContinueGuest,
}: AuthGateModalProps) {
  const [view, setView] = useState<AuthView>('choose');
  const [signingIn, setSigningIn] = useState(false);
  const [switchingGuest, setSwitchingGuest] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDomainHelp, setShowDomainHelp] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [authWaitExpired, setAuthWaitExpired] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open || authReady) return;
    const id = window.setTimeout(() => setAuthWaitExpired(true), 1500);
    return () => window.clearTimeout(id);
  }, [open, authReady]);

  if (!open) return null;

  const showControls = authReady || authWaitExpired;
  const busy = signingIn || switchingGuest;
  const firstName = currentUser?.displayName?.split(' ')[0] || 'tu cuenta';

  const clearNotices = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowDomainHelp(false);
  };

  const handleGoogle = async () => {
    clearNotices();
    setSigningIn(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
      setShowDomainHelp(formatted.isDomainOrWebView);
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearNotices();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Escribe tu correo y contraseña.');
      return;
    }
    setSigningIn(true);
    try {
      if (view === 'email_register') {
        await registerWithEmail(cleanEmail, password, displayName);
        onEmailAuthSuccess('register');
      } else {
        await signInWithEmail(cleanEmail, password);
        onEmailAuthSuccess('login');
      }
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleResetPassword = async () => {
    clearNotices();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Escribe tu correo arriba para enviarte un enlace de recuperación.');
      return;
    }
    setSigningIn(true);
    try {
      await resetPasswordWithEmail(cleanEmail);
      setInfoMsg('Listo: te enviamos un enlace a tu correo para crear una contraseña nueva.');
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyOfficialUrl = async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_WEB_APP_URL);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2400);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleGuest = async () => {
    clearNotices();
    setSwitchingGuest(true);
    try {
      await onContinueGuest();
    } finally {
      setSwitchingGuest(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
    >
      <div className="liquid-glass-strong glass-sheen w-full max-w-md rounded-3xl p-6 sm:p-7 space-y-4 shadow-2xl border border-white/25 sheet-enter my-auto">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <AuraLogo size={54} showWordmark={false} />
          <div>
            <h1
              id="auth-gate-title"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Bienvenido a Aura<span className="text-sky-600 dark:text-sky-400">Ruta</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {view === 'email_login'
                ? 'Ingresa tu correo y contraseña para entrar a tu cuenta.'
                : view === 'email_register'
                ? 'Crea tu cuenta con tu correo y una contraseña nueva.'
                : currentUser
                ? 'Confirma con qué cuenta deseas entrar o agrega otra cuenta.'
                : 'Inicia sesión con Google, usa tu correo y contraseña o entra como invitado.'}
            </p>
          </div>
        </div>

        {!showControls ? (
          <div className="py-6 flex flex-col items-center justify-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin text-sky-600 dark:text-sky-400" />
            <span>Verificando cuenta...</span>
          </div>
        ) : view === 'choose' ? (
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
                    {(currentUser.displayName?.[0] || currentUser.email?.[0] || 'U').toUpperCase()}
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
              <div className="rounded-2xl p-3 bg-rose-500/12 border border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 leading-snug space-y-2">
                <p className="text-center">{errorMsg}</p>
                {showDomainHelp && (
                  <div className="flex flex-col gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        clearNotices();
                        setView('email_login');
                      }}
                      className="btn-3d btn-3d-primary w-full h-9 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Entrar o crear cuenta con correo
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyOfficialUrl()}
                      className="btn-3d btn-3d-glass w-full h-9 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      {copiedUrl ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedUrl ? 'Enlace copiado (pégalo en Chrome)' : 'Copiar enlace para entrar con Google en navegador'}
                    </button>
                  </div>
                )}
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
                    <span>{signingIn ? 'Abriendo Google...' : 'Agregar o cambiar cuenta de Google'}</span>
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
                  <span>{signingIn ? 'Conectando con Google...' : 'Iniciar con Google'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  clearNotices();
                  setView('email_login');
                }}
                className="btn-3d btn-3d-glass w-full h-11 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-slate-800 dark:text-white disabled:opacity-65"
              >
                <Mail className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Usar correo y contraseña</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGuest()}
                className="btn-3d btn-3d-glass w-full h-10 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 text-slate-600 dark:text-slate-300 disabled:opacity-65"
              >
                {switchingGuest ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserRound className="w-4 h-4" />
                )}
                <span>Continuar como invitado</span>
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  clearNotices();
                  setView('choose');
                }}
                className="btn-3d btn-3d-glass h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver
              </button>

              <div className="flex gap-1 bg-slate-900/6 dark:bg-white/8 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    clearNotices();
                    setView('email_login');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    view === 'email_login'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearNotices();
                    setView('email_register');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    view === 'email_register'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>
            </div>

            {view === 'email_register' && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Tu nombre
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ej. Carlos Ramírez"
                  className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@correo.com"
                className="w-full h-11 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Contraseña {view === 'email_register' ? '(mínimo 6 caracteres)' : ''}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={view === 'email_register' ? 6 : 1}
                  autoComplete={view === 'email_register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-1.5 top-1.5 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-2xl px-3.5 py-2.5 bg-rose-500/12 border border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 leading-snug text-center">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-2xl px-3.5 py-2.5 bg-emerald-500/12 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-200 leading-snug text-center">
                {infoMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-3d btn-3d-primary w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-75"
            >
              {signingIn ? <Loader2 className="w-4.5 h-4.5 animate-spin" /> : null}
              <span>
                {signingIn
                  ? 'Procesando...'
                  : view === 'email_register'
                  ? 'Crear cuenta'
                  : 'Iniciar sesión'}
              </span>
            </button>

            {view === 'email_login' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResetPassword()}
                className="w-full text-center text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline py-1"
              >
                ¿Olvidaste tu contraseña?
              </button>
            )}
          </form>
        )}

        <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-snug">
          Tu correo nunca se muestra en perfiles públicos. Puedes activar la privacidad de ubicación cuando quieras.
        </p>
      </div>
    </div>
  );
}
