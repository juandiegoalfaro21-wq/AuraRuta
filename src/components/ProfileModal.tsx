import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import type {
  RemoteProfileResult,
  UserProfileData,
  VisitedPlaceData,
} from '../hooks/useUserProfile';
import { resendVerificationEmail } from '../lib/firebase';
import { formatDistance, formatRelativeAge, type LatLngPoint } from '../types/auraruta';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  myProfile: UserProfileData | null;
  myPlaces: VisitedPlaceData[];
  profileLoading: boolean;
  initialViewUserId?: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (patch: {
    displayName?: string;
    bio?: string | null;
    isPublic?: boolean;
    hideLocation?: boolean;
  }) => Promise<void>;
  locationPrivacyEnabled: boolean;
  onToggleLocationPrivacy: (next: boolean) => void | Promise<void>;
  onRemovePlace: (placeId: string) => Promise<void>;
  onLoadPublicProfiles: () => Promise<UserProfileData[]>;
  onLoadProfileById: (targetUid: string) => Promise<RemoteProfileResult>;
  onNavigateToPlace: (dest: { label: string; address: string; location: LatLngPoint }) => void;
}

function AvatarBadge({
  photoURL,
  name,
  size = 'md',
}: {
  photoURL: string | null | undefined;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const cls =
    size === 'lg'
      ? 'w-16 h-16 rounded-2xl text-xl'
      : size === 'sm'
      ? 'w-10 h-10 rounded-xl text-sm'
      : 'w-12 h-12 rounded-2xl text-base';

  if (photoURL) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${cls} object-cover border border-white/40 shadow-md shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${cls} bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-bold flex items-center justify-center shadow-md shrink-0`}
    >
      {(name.trim()[0] || 'U').toUpperCase()}
    </div>
  );
}

export function ProfileModal({
  open,
  onClose,
  user,
  myProfile,
  myPlaces,
  profileLoading,
  initialViewUserId = null,
  onSignIn,
  onSignOut,
  onUpdateProfile,
  locationPrivacyEnabled,
  onToggleLocationPrivacy,
  onRemovePlace,
  onLoadPublicProfiles,
  onLoadProfileById,
  onNavigateToPlace,
}: ProfileModalProps) {
  const [tab, setTab] = useState<'me' | 'explore'>(initialViewUserId ? 'explore' : 'me');
  const [editingName, setEditingName] = useState('');
  const [editingBio, setEditingBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [resentVerification, setResentVerification] = useState(false);

  const [publicProfiles, setPublicProfiles] = useState<UserProfileData[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [viewedUserId, setViewedUserId] = useState<string | null>(initialViewUserId);
  const [remoteResult, setRemoteResult] = useState<RemoteProfileResult | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  useEffect(() => {
    if (open && initialViewUserId) {
      setTab('explore');
      setViewedUserId(initialViewUserId);
    } else if (open && !initialViewUserId) {
      setViewedUserId(null);
      setRemoteResult(null);
    }
  }, [open, initialViewUserId]);

  useEffect(() => {
    if (myProfile) {
      setEditingName(myProfile.displayName);
      setEditingBio(myProfile.bio ?? '');
    }
  }, [myProfile?.displayName, myProfile?.bio]);

  useEffect(() => {
    if (!open || tab !== 'explore' || viewedUserId) return;
    let active = true;
    setLoadingList(true);
    void onLoadPublicProfiles().then((items) => {
      if (!active) return;
      setPublicProfiles(items);
      setLoadingList(false);
    });
    return () => {
      active = false;
    };
  }, [open, tab, viewedUserId, onLoadPublicProfiles]);

  useEffect(() => {
    if (!open || !viewedUserId) return;
    let active = true;
    setLoadingRemote(true);
    setRemoteResult(null);
    void onLoadProfileById(viewedUserId).then((res) => {
      if (!active) return;
      setRemoteResult(res);
      setLoadingRemote(false);
    });
    return () => {
      active = false;
    };
  }, [open, viewedUserId, onLoadProfileById]);

  if (!open) return null;

  const handleSaveDetails = async () => {
    if (!myProfile) return;
    setSaving(true);
    try {
      await onUpdateProfile({
        displayName: editingName,
        bio: editingBio,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async (nextPublic: boolean) => {
    if (!myProfile || myProfile.isPublic === nextPublic) return;
    setSaving(true);
    try {
      await onUpdateProfile({ isPublic: nextPublic });
    } finally {
      setSaving(false);
    }
  };

  const handleShareProfile = async () => {
    if (!myProfile) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('perfil', myProfile.ownerId);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-2.5 sm:p-5 bg-slate-950/48 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div
        className="liquid-glass-strong glass-sheen w-full max-w-lg xl:max-w-2xl rounded-3xl overflow-hidden sheet-enter flex flex-col max-h-[88dvh] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-900/8 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2
              id="profile-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight truncate"
            >
              {tab === 'me' ? 'Mi perfil' : viewedUserId ? 'Perfil público' : 'Perfiles públicos'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar perfil"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 pb-2 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('me');
              setViewedUserId(null);
            }}
            className={`flex-1 h-10 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              tab === 'me'
                ? 'bg-sky-600 text-white shadow-md'
                : 'bg-slate-900/6 dark:bg-white/8 text-slate-700 dark:text-slate-300'
            }`}
          >
            <UserRound className="w-4 h-4" />
            Mi perfil
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('explore');
              setViewedUserId(null);
            }}
            className={`flex-1 h-10 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              tab === 'explore'
                ? 'bg-sky-600 text-white shadow-md'
                : 'bg-slate-900/6 dark:bg-white/8 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            Explorar públicos
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto glass-scroll space-y-4">
          {tab === 'me' && (
            <>
              {!user ? (
                <div className="rounded-3xl p-6 text-center space-y-4 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-900/8 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300">
                    <UserRound className="w-8 h-8" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Estás navegando como invitado
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                      Inicia sesión con tu cuenta de Google para tener tu foto arriba, elegir si tu perfil es <strong>Público</strong> o <strong>Privado</strong> y guardar los lugares que has visitado.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="btn-3d btn-3d-primary h-12 px-6 rounded-2xl text-sm font-bold inline-flex items-center gap-2"
                  >
                    <LogIn className="w-4.5 h-4.5" />
                    Iniciar con Google
                  </button>

                  <div className="pt-3 border-t border-slate-900/8 dark:border-white/10 text-left flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        Privacidad de ubicación
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        Bloquea que otros vean tus lugares o tu nombre al reportar. Tu GPS sigue funcionando solo para ti.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={locationPrivacyEnabled}
                      onClick={() => void onToggleLocationPrivacy(!locationPrivacyEnabled)}
                      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                        locationPrivacyEnabled
                          ? 'bg-emerald-600'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                          locationPrivacyEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ) : profileLoading || !myProfile ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                  Cargando tu perfil...
                </div>
              ) : (
                <>
                  {/* Identity card (email visible ONLY to owner) */}
                  <div className="rounded-3xl p-4 bg-white/60 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge photoURL={myProfile.photoURL} name={myProfile.displayName} size="lg" />
                      <div className="min-w-0">
                        <div className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                          {myProfile.displayName}
                        </div>
                        {user.email && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {user.email} (solo visible para ti)
                          </div>
                        )}
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold">
                          {myProfile.isPublic ? (
                            <span className="text-sky-600 dark:text-sky-400 inline-flex items-center gap-1">
                              <Globe className="w-3.5 h-3.5" /> Perfil público
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                              <Lock className="w-3.5 h-3.5" /> Perfil privado
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {!user.emailVerified && (
                    <div className="rounded-2xl p-3 bg-amber-500/12 border border-amber-500/30 flex items-center justify-between gap-2.5 text-xs">
                      <p className="text-amber-900 dark:text-amber-200 leading-snug">
                        Verifica tu correo para activar el guardado en la nube y los reportes.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          void resendVerificationEmail().then(() => {
                            setResentVerification(true);
                            window.setTimeout(() => setResentVerification(false), 3000);
                          });
                        }}
                        className="btn-3d btn-3d-glass h-8 px-2.5 rounded-xl text-[11px] font-bold shrink-0"
                      >
                        {resentVerification ? 'Enviado' : 'Reenviar'}
                      </button>
                    </div>
                  )}

                  {/* Privacy Toggle: Privado vs Público */}
                  <div className="rounded-3xl p-4 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 space-y-2.5">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Visibilidad de tu perfil y lugares visitados
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleToggleVisibility(false)}
                        className={`rounded-2xl p-3 text-left border transition-all ${
                          !myProfile.isPublic
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-950 dark:text-emerald-100 shadow-sm'
                            : 'bg-white/40 dark:bg-white/5 border-transparent text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Privado
                        </div>
                        <p className="text-[10px] leading-snug mt-1 opacity-85">
                          Nadie más puede ver tu perfil ni los lugares donde has ido.
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleToggleVisibility(true)}
                        className={`rounded-2xl p-3 text-left border transition-all ${
                          myProfile.isPublic
                            ? 'bg-sky-500/15 border-sky-500/50 text-sky-950 dark:text-sky-100 shadow-sm'
                            : 'bg-white/40 dark:bg-white/5 border-transparent text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          Público
                        </div>
                        <p className="text-[10px] leading-snug mt-1 opacity-85">
                          Todos pueden ver tu perfil y la lista de lugares visitados.
                        </p>
                      </button>
                    </div>

                    {myProfile.isPublic && (
                      <button
                        type="button"
                        onClick={() => void handleShareProfile()}
                        className="btn-3d btn-3d-glass w-full h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        {copiedLink ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedLink ? 'Enlace de tu perfil copiado' : 'Copiar enlace de mi perfil público'}
                      </button>
                    )}
                  </div>

                  {/* Location Privacy Lock Toggle */}
                  <div
                    className={`rounded-3xl p-4 border transition-colors ${
                      locationPrivacyEnabled
                        ? 'bg-emerald-500/14 border-emerald-500/40'
                        : 'bg-white/55 dark:bg-white/6 border-slate-900/8 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            locationPrivacyEnabled
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'bg-slate-900/8 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                            <span>Privacidad de ubicación</span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                locationPrivacyEnabled
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {locationPrivacyEnabled ? 'Activa' : 'Opcional'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                            Bloquea que otras personas vean por dónde vas, tu punto de origen o tus lugares visitados, incluso si tu perfil es Público. Tus reportes se publican como <strong>Conductor anónimo</strong>. Tu navegación GPS sigue funcionando igual solo en tu dispositivo.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={locationPrivacyEnabled}
                        aria-label="Activar o desactivar privacidad de ubicación"
                        onClick={() => void onToggleLocationPrivacy(!locationPrivacyEnabled)}
                        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 mt-1 ${
                          locationPrivacyEnabled
                            ? 'bg-emerald-600'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                            locationPrivacyEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-2xl p-3 text-center bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10">
                      <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                        {myPlaces.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Lugares
                      </div>
                    </div>
                    <div className="rounded-2xl p-3 text-center bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10">
                      <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                        {myProfile.tripsCount}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Viajes
                      </div>
                    </div>
                    <div className="rounded-2xl p-3 text-center bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10">
                      <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                        {formatDistance(myProfile.totalDistanceMeters)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Recorrido
                      </div>
                    </div>
                  </div>

                  {/* Editable name & bio */}
                  <div className="rounded-3xl p-4 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 space-y-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Nombre en tu perfil
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Descripción breve (opcional)
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={editingBio}
                        onChange={(e) => setEditingBio(e.target.value)}
                        placeholder="Ej. Amante de los viajes en carretera..."
                        className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-900/12 dark:border-white/15 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveDetails()}
                      className="btn-3d btn-3d-primary w-full h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-70"
                    >
                      {savedNotice ? <Check className="w-4 h-4" /> : null}
                      {savedNotice ? 'Perfil guardado' : 'Guardar cambios'}
                    </button>
                  </div>

                  {/* My Visited Places */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        Lugares a los que has ido ({myPlaces.length})
                      </h3>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {locationPrivacyEnabled
                          ? 'Bloqueado por privacidad'
                          : myProfile.isPublic
                          ? 'Visible para todos'
                          : 'Solo visible para ti'}
                      </span>
                    </div>
                    {myPlaces.length === 0 ? (
                      <div className="rounded-2xl p-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-white/40 dark:bg-white/5">
                        Cuando termines un viaje en AuraRuta, el lugar visitado aparecerá aquí automáticamente.
                      </div>
                    ) : (
                      <ul className="space-y-2 max-h-56 overflow-y-auto glass-scroll pr-0.5">
                        {myPlaces.map((pl) => (
                          <li
                            key={pl.id}
                            className="rounded-2xl p-3 bg-white/60 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {pl.label}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {formatDistance(pl.distanceMeters)} · {formatRelativeAge(pl.visitedAtMs)}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onNavigateToPlace({
                                    label: pl.label,
                                    address: pl.address,
                                    location: { lat: pl.lat, lng: pl.lng },
                                  });
                                  onClose();
                                }}
                                aria-label={`Ir a ${pl.label}`}
                                className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 flex items-center justify-center"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onRemovePlace(pl.id)}
                                aria-label={`Eliminar ${pl.label}`}
                                className="w-8 h-8 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Sign Out */}
                  <button
                    type="button"
                    onClick={async () => {
                      await onSignOut();
                      onClose();
                    }}
                    className="btn-3d btn-3d-glass w-full h-11 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Cerrar sesión
                  </button>
                </>
              )}
            </>
          )}

          {tab === 'explore' && (
            <>
              {viewedUserId ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => {
                      setViewedUserId(null);
                      setRemoteResult(null);
                    }}
                    className="btn-3d btn-3d-glass h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Volver a perfiles
                  </button>

                  {loadingRemote || !remoteResult ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                      <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                      Cargando perfil...
                    </div>
                  ) : remoteResult.state === 'private' ? (
                    <div className="rounded-3xl p-8 text-center space-y-2 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10">
                      <Lock className="w-10 h-10 mx-auto text-emerald-600 dark:text-emerald-400" />
                      <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Este perfil es privado
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Solo el propietario puede ver su perfil y los lugares que ha visitado.
                      </p>
                    </div>
                  ) : remoteResult.state === 'not_found' || remoteResult.state === 'error' ? (
                    <div className="rounded-3xl p-8 text-center space-y-2 bg-white/55 dark:bg-white/6">
                      <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Perfil no disponible
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No se encontró este perfil o está en modo privado.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-3xl p-4 bg-white/60 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 flex items-center gap-3">
                        <AvatarBadge
                          photoURL={remoteResult.profile.photoURL}
                          name={remoteResult.profile.displayName}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                            {remoteResult.profile.displayName}
                          </div>
                          {remoteResult.profile.bio && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                              {remoteResult.profile.bio}
                            </p>
                          )}
                          <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                            {remoteResult.profile.hideLocation && remoteResult.profile.ownerId !== user?.uid
                              ? 'Ubicaciones protegidas por privacidad'
                              : `${remoteResult.places.length} lugares · ${remoteResult.profile.tripsCount} viajes · ${formatDistance(remoteResult.profile.totalDistanceMeters)}`}
                          </div>
                        </div>
                      </div>

                      {remoteResult.profile.hideLocation && remoteResult.profile.ownerId !== user?.uid ? (
                        <div className="rounded-3xl p-6 text-center space-y-2 bg-emerald-500/12 border border-emerald-500/30">
                          <ShieldCheck className="w-10 h-10 mx-auto text-emerald-600 dark:text-emerald-400" />
                          <div className="font-display text-sm font-bold text-emerald-900 dark:text-emerald-100">
                            Ubicaciones protegidas por privacidad
                          </div>
                          <p className="text-xs text-emerald-900/80 dark:text-emerald-100/80 leading-relaxed max-w-sm mx-auto">
                            Este usuario activó el Modo Privacidad de ubicación. Nadie más puede ver por dónde va ni los lugares que visita.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                            Lugares visitados ({remoteResult.places.length})
                          </h3>
                          {remoteResult.places.length === 0 ? (
                            <div className="rounded-2xl p-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-white/40 dark:bg-white/5">
                              Este perfil aún no ha registrado lugares visitados.
                            </div>
                          ) : (
                          <ul className="space-y-2 max-h-64 overflow-y-auto glass-scroll pr-0.5">
                            {remoteResult.places.map((pl) => (
                              <li
                                key={pl.id}
                                className="rounded-2xl p-3 bg-white/60 dark:bg-white/6 border border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2.5"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {pl.label}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {formatDistance(pl.distanceMeters)} · {formatRelativeAge(pl.visitedAtMs)}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNavigateToPlace({
                                      label: pl.label,
                                      address: pl.address,
                                      location: { lat: pl.lat, lng: pl.lng },
                                    });
                                    onClose();
                                  }}
                                  className="btn-3d btn-3d-primary h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                                >
                                  <Navigation className="w-3 h-3" />
                                  Ir
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      )}
                    </>
                  )}
                </div>
              ) : loadingList ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                  Buscando perfiles públicos...
                </div>
              ) : publicProfiles.length === 0 ? (
                <div className="rounded-3xl p-8 text-center space-y-2 bg-white/55 dark:bg-white/6 border border-slate-900/8 dark:border-white/10">
                  <Globe className="w-10 h-10 mx-auto text-sky-600 dark:text-sky-400 opacity-75" />
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Todavía no hay perfiles públicos
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Cuando alguien ponga su perfil en modo <strong>Público</strong>, aparecerá aquí junto con los lugares a los que ha ido.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {publicProfiles.map((prof) => (
                    <li key={prof.ownerId}>
                      <button
                        type="button"
                        onClick={() => setViewedUserId(prof.ownerId)}
                        className="w-full text-left rounded-2xl p-3.5 bg-white/60 dark:bg-white/6 hover:bg-sky-500/10 border border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarBadge photoURL={prof.photoURL} name={prof.displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {prof.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {prof.hideLocation && prof.ownerId !== user?.uid
                                ? 'Ubicaciones protegidas'
                                : `${prof.placesCount} lugares visitados · ${formatDistance(prof.totalDistanceMeters)}`}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400 shrink-0">
                          Ver
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
