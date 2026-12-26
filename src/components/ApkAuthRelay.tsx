import { useState } from 'react';
import { ArrowUpRight, CheckCircle2, Loader2, LogIn } from 'lucide-react';
import { formatFirebaseAuthError, signInWithGoogleForApkRelay } from '../lib/firebase';
import { AuraLogo } from './AuraLogo';

export function ApkAuthRelay() {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);

  const handleStartGoogle = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const { user, idToken } = await signInWithGoogleForApkRelay();
      if (!idToken) {
        setErrorMsg('Google no devolvió el token de verificación. Intenta nuevamente.');
        return;
      }
      const returnUrl = `auraruta://auth#id_token=${encodeURIComponent(idToken)}`;
      setUserName(user.displayName || user.email || 'tu cuenta de Google');
      setDeepLink(returnUrl);
      // Automatically return straight back to the installed Android APK
      window.location.href = returnUrl;
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center p-4 bg-slate-950 text-white">
      <div className="w-full max-w-md rounded-3xl p-6 sm:p-7 bg-slate-900/90 border border-white/15 shadow-2xl space-y-5 text-center">
        <div className="flex flex-col items-center space-y-2.5">
          <AuraLogo size={56} showWordmark={false} />
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Aura<span className="text-sky-400">Ruta</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {deepLink
              ? `Sesión iniciada como ${userName}. Volviendo automáticamente a la aplicación...`
              : 'Pulsa el botón para abrir el inicio de sesión real de Google y regresar automáticamente al APK.'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 leading-snug">
            {errorMsg}
          </div>
        )}

        {deepLink ? (
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 text-emerald-400 text-sm font-semibold">
              <CheckCircle2 className="w-5 h-5" />
              <span>¡Cuenta verificada con Google!</span>
            </div>
            <a
              href={deepLink}
              className="btn-3d btn-3d-primary w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
            >
              <span>Volver a AuraRuta APK</span>
              <ArrowUpRight className="w-4.5 h-4.5" />
            </a>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStartGoogle()}
            className="btn-3d btn-3d-primary w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-75"
          >
            {busy ? (
              <Loader2 className="w-4.5 h-4.5 animate-spin" />
            ) : (
              <LogIn className="w-4.5 h-4.5" />
            )}
            <span>{busy ? 'Abriendo Google...' : 'Abrir Google y seleccionar cuenta'}</span>
          </button>
        )}

        <p className="text-[11px] text-slate-400 leading-snug">
          AuraRuta v4.6.1 · Creada por Juan Diego Alfaro
        </p>
      </div>
    </div>
  );
}
