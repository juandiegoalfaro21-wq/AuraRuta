import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  BarChart3,
  Clock,
  Crosshair,
  Filter,
  Flag,
  Globe,
  Layers,
  Loader2,
  LocateFixed,
  Lock,
  LogIn,
  Menu,
  Navigation,
  Plus,
  Route as RouteIcon,
  ShieldCheck,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuraLogo } from './components/AuraLogo';
import { AvatarAssistant } from './components/AvatarAssistant';
import { ChristmasOverlay } from './components/ChristmasOverlay';
import { DrawerModal, type DrawerTab } from './components/DrawerModal';
import { LanguageModal } from './components/LanguageModal';
import { LocationModal, type CandidateLocation } from './components/LocationModal';
import { LocationSetupPrompt } from './components/LocationSetupPrompt';
import { ManeuverBanner } from './components/ManeuverBanner';
import { ReportDetailCard } from './components/ReportDetailCard';
import { ReportGlyph, VehicleGlyph } from './components/ReportIcon';
import { ReportSheet } from './components/ReportSheet';
import { RouteController, type VoiceSearchRequest } from './components/RouteController';
import { SearchBar, type SelectedDestination } from './components/SearchBar';
import { SpeedometerWidget } from './components/SpeedometerWidget';
import { AuthGateModal } from './components/AuthGateModal';
import { ProfileModal } from './components/ProfileModal';
import { useFirestoreData } from './hooks/useFirestoreData';
import { isEmbeddedFrame, useGeolocation } from './hooks/useGeolocation';
import { useUserProfile } from './hooks/useUserProfile';
import {
  getNativeAuthBridge,
  hasNativeGoogleSignInBridge,
  signInWithGoogle,
  signInWithGoogleIdToken,
  signOutUser,
  startNativeApkGoogleSignIn,
} from './lib/firebase';
import {
  countReportsAlongRoute,
  formatRouteSwitchSpeech,
  parseRouteChangeIntent,
  pickBestAlternativeRoute,
  routeSignature,
  type RouteChangeIntent,
} from './lib/routeScorer';
import { playNavChime, speakNavigation, stopSpeaking } from './lib/voice';
import { useLanguage } from './lib/i18nContext';
import { translateTextLive, type I18nKey } from './lib/i18n';
import {
  ALL_REPORT_TYPES,
  REPORT_CATALOG,
  VEHICLE_META,
  estimateApproxMinutes,
  estimateFuelSavedLiters,
  formatDistance,
  formatDuration,
  formatEtaTime,
  getAutoIsDark,
  haversineMeters,
  type ComputedRouteOption,
  type LatLngPoint,
  type ReportType,
  type RoadReport,
  type VehicleMode,
} from './types/auraruta';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const FALLBACK_CENTER: LatLngPoint = { lat: 19.4326, lng: -99.1332 }; // Neutral world view until GPS resolves

interface RecenterRequest {
  id: number;
  point: LatLngPoint | null;
  zoom?: number;
}

function MapCameraHelper({
  gpsPosition,
  fallbackPosition,
  previewPosition,
  followGps,
  onUserExplore,
  onCenterChange,
  recenterRequest,
}: {
  gpsPosition: LatLngPoint | null;
  fallbackPosition: LatLngPoint | null;
  previewPosition: LatLngPoint | null;
  followGps: boolean;
  onUserExplore: () => void;
  onCenterChange: (pt: LatLngPoint) => void;
  recenterRequest: RecenterRequest | null;
}) {
  const map = useMap();
  const hasAutoCenteredRef = useRef(false);
  const programmaticMoveUntilRef = useRef(0);
  // Updated synchronously during render so recenter never reads a stale coordinate!
  const latestTargetRef = useRef<LatLngPoint | null>(gpsPosition ?? fallbackPosition);
  latestTargetRef.current = gpsPosition ?? fallbackPosition;

  const markProgrammaticMove = useCallback((ms = 900) => {
    programmaticMoveUntilRef.current = Date.now() + ms;
  }, []);

  // Initial auto-center ONCE on first real GPS fix
  useEffect(() => {
    if (!map || !gpsPosition || hasAutoCenteredRef.current) return;
    hasAutoCenteredRef.current = true;
    markProgrammaticMove(1000);
    map.panTo(gpsPosition);
    map.setZoom(15);
  }, [map, gpsPosition, markProgrammaticMove]);

  // Pan smoothly to detected/picked preview location while LocationModal is open
  useEffect(() => {
    if (!map || !previewPosition) return;
    markProgrammaticMove(900);
    map.panTo(previewPosition);
    const currentZoom = map.getZoom() ?? 12;
    if (currentZoom < 15) map.setZoom(15);
  }, [map, previewPosition, markProgrammaticMove]);

  // Explicit recenter trigger ("Punto fijo", GPS detect, save location, start route)
  // Always centers on the EXACT requested point (never a stale ref or wrong spot!)
  useEffect(() => {
    if (!map || !recenterRequest) return;
    const target = recenterRequest.point ?? latestTargetRef.current;
    if (target) {
      markProgrammaticMove(1000);
      map.panTo(target);
      map.setZoom(recenterRequest.zoom ?? 16);
    }
  }, [map, recenterRequest, markProgrammaticMove]);

  // Keep centered while Punto fijo is actively following GPS in navigation (never changes zoom!)
  useEffect(() => {
    if (!map || !gpsPosition || !followGps) return;
    markProgrammaticMove(700);
    map.panTo(gpsPosition);
  }, [map, gpsPosition, followGps, markProgrammaticMove]);

  // Unlock free exploration immediately when user drags, scrolls wheel, pinches, or zooms out
  useEffect(() => {
    if (!map) return;

    const dragListener = map.addListener('dragstart', () => {
      onUserExplore();
    });

    const zoomListener = map.addListener('zoom_changed', () => {
      if (Date.now() > programmaticMoveUntilRef.current) {
        onUserExplore();
      }
    });

    const idleListener = map.addListener('idle', () => {
      const c = map.getCenter();
      if (c) onCenterChange({ lat: c.lat(), lng: c.lng() });
    });

    const mapDiv = map.getDiv();
    const handleWheel = () => onUserExplore();
    const handleTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length >= 2) onUserExplore();
    };
    mapDiv?.addEventListener('wheel', handleWheel, { passive: true });
    mapDiv?.addEventListener('touchmove', handleTouchMove, { passive: true });

    return () => {
      dragListener.remove();
      zoomListener.remove();
      idleListener.remove();
      mapDiv?.removeEventListener('wheel', handleWheel);
      mapDiv?.removeEventListener('touchmove', handleTouchMove);
    };
  }, [map, onUserExplore, onCenterChange]);

  return null;
}

export default function App() {
  const { language, t } = useLanguage();
  // Tier 1 quota banner state (top-level so child unmount never hides it)
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const {
    user,
    authReady,
    reports,
    reportsLoading,
    reportsError,
    myVotes,
    favorites,
    history,
    preferences,
    updatePreferences,
    createReport,
    voteReport,
    clearOwnReport,
    addFavorite,
    removeFavorite,
    recordTrip,
    removeTrip,
    clearLocalData,
  } = useFirestoreData();

  const {
    myProfile,
    myPlaces,
    profileLoading,
    updateMyProfile,
    recordVisitedPlace,
    removeVisitedPlace,
    loadPublicProfiles,
    loadProfileById,
  } = useUserProfile(user, authReady);

  const [startupGatePassed, setStartupGatePassed] = useState<boolean>(false);

  // Clear any legacy persisted guest bypass and reset gate on bfcache restore
  useEffect(() => {
    try {
      window.sessionStorage.removeItem('auraruta_guest_mode');
    } catch {
      // ignore storage errors
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setStartupGatePassed(false);
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);
  const [locationPrivacy, setLocationPrivacy] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('auraruta_location_privacy') === '1';
    } catch {
      return false;
    }
  });
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [sharedProfileUid, setSharedProfileUid] = useState<string | null>(() => {
    try {
      const uidParam = new URLSearchParams(window.location.search).get('perfil');
      return uidParam && /^[a-zA-Z0-9_-]{1,128}$/.test(uidParam) ? uidParam : null;
    } catch {
      return null;
    }
  });

  // Keep local privacy lock aligned with signed-in Firestore profile setting
  useEffect(() => {
    if (!myProfile) return;
    setLocationPrivacy(Boolean(myProfile.hideLocation));
    try {
      window.localStorage.setItem('auraruta_location_privacy', myProfile.hideLocation ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [myProfile?.hideLocation, myProfile?.ownerId]);

  useEffect(() => {
    if (sharedProfileUid) {
      setProfileModalOpen(true);
    }
  }, [sharedProfileUid]);

  // Navigation & Route state
  const [destination, setDestination] = useState<SelectedDestination | null>(null);
  const [customOrigin, setCustomOrigin] = useState<LatLngPoint | null>(null);
  const [routes, setRoutes] = useState<ComputedRouteOption[]>([]);
  const [routeNotice, setRouteNotice] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [followGps, setFollowGps] = useState(true);
  const [recenterRequest, setRecenterRequest] = useState<RecenterRequest | null>(null);
  const recenterCounterRef = useRef(0);
  const requestRecenter = useCallback((point?: LatLngPoint | null, zoom = 16) => {
    recenterCounterRef.current += 1;
    setRecenterRequest({
      id: recenterCounterRef.current,
      point: point ?? null,
      zoom,
    });
  }, []);
  const [routeRefreshToken, setRouteRefreshToken] = useState(0);
  const [voiceSearchRequest, setVoiceSearchRequest] = useState<VoiceSearchRequest | null>(null);
  const [mapCenter, setMapCenter] = useState<LatLngPoint>(FALLBACK_CENTER);

  // Real GPS tracking
  const geo = useGeolocation(isNavigating);

  // UI sheets & overlays
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('saved');
  const [languageModalOpen, setLanguageModalOpen] = useState(false);
  const [showTrafficLayer, setShowTrafficLayer] = useState(true);
  const [manualSpeedLimit, setManualSpeedLimit] = useState<number | null>(null);
  const [avatarVisible, setAvatarVisible] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locationPromptHiddenSession, setLocationPromptHiddenSession] = useState(false);
  const [locationDetecting, setLocationDetecting] = useState(false);
  const [locationFallbackNote, setLocationFallbackNote] = useState(false);
  const [locationModalError, setLocationModalError] = useState<{
    reason: string;
    message: string;
  } | null>(null);
  const [locationCandidate, setLocationCandidate] = useState<CandidateLocation | null>(null);
  const [locationPreviewPoint, setLocationPreviewPoint] = useState<LatLngPoint | null>(null);
  const [pickingLocationOnMap, setPickingLocationOnMap] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [proximityBanner, setProximityBanner] = useState<{
    report: RoadReport;
    distanceMeters: number;
  } | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());

  const [visibleTypes, setVisibleTypes] = useState<Record<ReportType, boolean>>(() => {
    const initial = {} as Record<ReportType, boolean>;
    ALL_REPORT_TYPES.forEach((t) => {
      initial[t] = true;
    });
    return initial;
  });

  const announcedReportIdsRef = useRef<Record<string, boolean>>({});
  const announcedStepIndexRef = useRef<number>(-1);
  const toastTimerRef = useRef<number | null>(null);
  const voiceSearchCounterRef = useRef(0);
  const rejectedRouteSignaturesRef = useRef<Set<string>>(new Set());
  const detourGroupRef = useRef<1 | 2>(1);
  const pendingVoiceRerouteRef = useRef<{
    intent: RouteChangeIntent;
    excludeSignature: string;
    excludeIndex: number;
    currentAvoidHits: number;
    attempt: 1 | 2;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Receive real Google ID token returned by Chrome into the Android APK via auraruta://auth
  useEffect(() => {
    let active = true;
    const consumeToken = async (rawToken: string | undefined | null) => {
      if (!rawToken || !rawToken.trim()) return;
      try {
        await signInWithGoogleIdToken(rawToken.trim());
        if (!active) return;
        setStartupGatePassed(true);
        showToast('Sesión iniciada con Google.');
      } catch {
        if (!active) return;
        showToast('No se pudo validar la cuenta de Google. Intenta de nuevo.');
      }
    };

    const pending = getNativeAuthBridge()?.consumePendingGoogleIdToken?.();
    if (pending) {
      void consumeToken(pending);
    }

    const onTokenEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ idToken?: string }>).detail;
      if (detail?.idToken) {
        void consumeToken(detail.idToken);
      }
    };

    window.addEventListener('auraruta-google-token', onTokenEvent);
    return () => {
      active = false;
      window.removeEventListener('auraruta-google-token', onTokenEvent);
    };
  }, [showToast]);

  const handleToggleLocationPrivacy = useCallback(
    async (next: boolean) => {
      setLocationPrivacy(next);
      try {
        window.localStorage.setItem('auraruta_location_privacy', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (user && myProfile) {
        try {
          await updateMyProfile({ hideLocation: next });
        } catch {
          // error handled cleanly by hook
        }
      }
      showToast(
        next
          ? 'Privacidad de ubicación activada.'
          : 'Privacidad de ubicación desactivada.'
      );
    },
    [user, myProfile, updateMyProfile, showToast]
  );

  // Auto day/night clock check
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const isDark = useMemo(() => {
    if (preferences.themeMode === 'dark') return true;
    if (preferences.themeMode === 'light') return false;
    // Trigger recompute on clock tick
    void nowTick;
    return getAutoIsDark();
  }, [preferences.themeMode, nowTick]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Filter active reports
  const filteredReports = useMemo(
    () => reports.filter((r) => visibleTypes[r.type]),
    [reports, visibleTypes]
  );

  const reportCounts = useMemo(() => {
    const counts = {} as Record<ReportType, number>;
    ALL_REPORT_TYPES.forEach((t) => {
      counts[t] = 0;
    });
    for (const r of reports) {
      counts[r.type] = (counts[r.type] ?? 0) + 1;
    }
    return counts;
  }, [reports]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) ?? null,
    [reports, selectedReportId]
  );

  // Derive active route
  const activeRoute = routes[selectedRouteIndex] ?? routes[0] ?? null;

  // Compute nearest radar speed limit if user hasn't set manual override
  const effectiveSpeedLimit = useMemo(() => {
    if (manualSpeedLimit !== null) return manualSpeedLimit;
    if (!geo.position) return null;
    let nearestRadar: RoadReport | null = null;
    let minD = 900;
    for (const r of reports) {
      if (r.type === 'radar' && typeof r.speedLimit === 'number') {
        const d = haversineMeters(geo.position, { lat: r.lat, lng: r.lng });
        if (d < minD) {
          minD = d;
          nearestRadar = r;
        }
      }
    }
    return nearestRadar?.speedLimit ?? null;
  }, [manualSpeedLimit, geo.position, reports]);

  // Active turn-by-turn step selection based on real GPS position
  const activeStepInfo = useMemo(() => {
    if (!activeRoute || activeRoute.steps.length === 0) {
      return { stepIndex: 0, step: null, distanceMeters: null };
    }
    if (!geo.position) {
      return {
        stepIndex: 0,
        step: activeRoute.steps[0],
        distanceMeters: activeRoute.steps[0].distanceMeters,
      };
    }
    let bestIdx = 0;
    let bestDist = Infinity;
    activeRoute.steps.forEach((step, idx) => {
      if (step.endLocation) {
        const d = haversineMeters(geo.position!, step.endLocation);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      }
    });
    return {
      stepIndex: bestIdx,
      step: activeRoute.steps[bestIdx],
      distanceMeters: Number.isFinite(bestDist) ? bestDist : activeRoute.steps[bestIdx].distanceMeters,
    };
  }, [activeRoute, geo.position]);

  // Voice announcement for turn-by-turn maneuvers during active navigation
  useEffect(() => {
    if (!isNavigating || !activeStepInfo.step) return;
    if (activeStepInfo.stepIndex === announcedStepIndexRef.current) return;
    announcedStepIndexRef.current = activeStepInfo.stepIndex;
    const dist = activeStepInfo.distanceMeters;
    const prefix = dist && dist > 60 ? t('inDistance', { d: formatDistance(dist) }) : '';
    speakNavigation(
      `${prefix}${activeStepInfo.step.instruction}`,
      preferences.voiceVolume,
      preferences.voiceMuted,
      false,
      language.speechLang
    );
  }, [isNavigating, activeStepInfo, preferences.voiceVolume, preferences.voiceMuted, language.speechLang, t]);

  // Proximity alert detector for community police, radar, hazards, accidents, etc.
  useEffect(() => {
    if (!geo.position || reports.length === 0) {
      setProximityBanner(null);
      return;
    }

    const radius = preferences.alertRadiusMeters;
    let closest: { report: RoadReport; distanceMeters: number } | null = null;

    for (const r of reports) {
      if (!visibleTypes[r.type] || r.type === 'fuel') continue;
      const d = haversineMeters(geo.position, { lat: r.lat, lng: r.lng });
      if (d <= radius) {
        if (
          !closest ||
          REPORT_CATALOG[r.type].priority < REPORT_CATALOG[closest.report.type].priority ||
          (REPORT_CATALOG[r.type].priority === REPORT_CATALOG[closest.report.type].priority &&
            d < closest.distanceMeters)
        ) {
          closest = { report: r, distanceMeters: d };
        }
      }
    }

    setProximityBanner(closest);

    if (closest && !announcedReportIdsRef.current[closest.report.id]) {
      announcedReportIdsRef.current[closest.report.id] = true;
      const distText = formatDistance(closest.distanceMeters);
      playNavChime('alert', preferences.voiceVolume, preferences.voiceMuted);
      const phrase = t(`rep_${closest.report.type}_voice` as I18nKey);
      speakNavigation(
        t('reportAtDistance', { phrase, d: distText }),
        preferences.voiceVolume,
        preferences.voiceMuted,
        true,
        language.speechLang
      );
    }
  }, [geo.position, reports, visibleTypes, preferences.alertRadiusMeters, preferences.voiceVolume, preferences.voiceMuted, language.speechLang, t]);

  // Trip elapsed seconds & estimated fuel saved
  const tripElapsedSeconds =
    isNavigating && geo.tripStartMs ? Math.max(0, Math.floor((nowTick - geo.tripStartMs) / 1000)) : 0;

  const trafficDeltaSeconds = activeRoute
    ? Math.max(0, (activeRoute.durationMillis - activeRoute.staticDurationMillis) / 1000)
    : 0;

  const currentFuelSavedLiters = useMemo(() => {
    const dist = isNavigating && geo.tripDistanceMeters > 20 ? geo.tripDistanceMeters : activeRoute?.distanceMeters ?? 0;
    return estimateFuelSavedLiters(dist, preferences.vehicleMode, trafficDeltaSeconds);
  }, [isNavigating, geo.tripDistanceMeters, activeRoute?.distanceMeters, preferences.vehicleMode, trafficDeltaSeconds]);

  const originPoint = geo.position ?? customOrigin;

  const isAwayFromCar = useMemo(() => {
    if (!originPoint) return false;
    if (!followGps) return true;
    return haversineMeters(mapCenter, originPoint) > 150;
  }, [originPoint, followGps, mapCenter]);

  const handleSignIn = useCallback(async () => {
    if (hasNativeGoogleSignInBridge()) {
      startNativeApkGoogleSignIn();
      showToast('Abriendo Google en tu navegador para iniciar sesión...');
      return;
    }
    await signInWithGoogle();
    try {
      window.sessionStorage.removeItem('auraruta_guest_mode');
    } catch {
      // ignore storage errors
    }
    setStartupGatePassed(true);
    showToast('Sesión iniciada correctamente.');
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      try {
        window.sessionStorage.removeItem('auraruta_guest_mode');
      } catch {
        // ignore storage errors
      }
      setStartupGatePassed(false);
      showToast('Sesión cerrada.');
    } catch {
      showToast('Error al cerrar sesión.');
    }
  }, [showToast]);

  const handleStartNavigation = useCallback(() => {
    if (!destination) {
      showToast(t('chooseDestFirst'));
      return;
    }
    if (!originPoint) {
      showToast(t('addLocationToStart'));
      setLocationModalOpen(true);
      return;
    }
    if (!activeRoute) {
      showToast(t('waitForRoute'));
      setRouteRefreshToken((c) => c + 1);
      return;
    }

    try {
      geo.resetTripTracking();
    } catch {
      // Never block starting navigation if trip counters fail
    }
    // Pre-mark current step so the turn-by-turn effect doesn't immediately cancel the start greeting!
    announcedStepIndexRef.current = activeStepInfo.stepIndex;
    setIsNavigating(true);
    setAvatarVisible(true);
    setFollowGps(true);
    requestRecenter(originPoint, 16);
    showToast(t('routeStartedToast', { dest: destination.label }));

    // Instant chime guarantees audible confirmation even while TTS initializes inside APK
    playNavChime('start', preferences.voiceVolume, preferences.voiceMuted);

    const first = activeRoute.steps[0]?.instruction ?? '';
    try {
      speakNavigation(
        t('startingRouteSpeech', { dest: destination.label, step: first }),
        preferences.voiceVolume,
        preferences.voiceMuted,
        true,
        language.speechLang
      );
    } catch {
      // Never block starting navigation if TTS throws on mobile WebView
    }
  }, [activeRoute, activeStepInfo.stepIndex, destination, originPoint, geo, preferences.voiceVolume, preferences.voiceMuted, language.speechLang, showToast, t]);

  const handleFinishNavigation = useCallback(async () => {
    stopSpeaking();
    if (activeRoute && destination && originPoint) {
      const distanceMeters =
        geo.tripDistanceMeters >= 50 ? Math.round(geo.tripDistanceMeters) : activeRoute.distanceMeters;
      const durationSeconds =
        tripElapsedSeconds >= 10
          ? tripElapsedSeconds
          : Math.round(activeRoute.durationMillis / 1000);
      await recordTrip({
        originLabel: geo.position ? 'Mi ubicación GPS' : 'Punto seleccionado',
        destLabel: destination.label,
        originLat: originPoint.lat,
        originLng: originPoint.lng,
        destLat: destination.location.lat,
        destLng: destination.location.lng,
        distanceMeters,
        durationSeconds,
        avgSpeedKmh: geo.avgSpeedKmh,
        fuelSavedLiters: currentFuelSavedLiters,
        vehicleMode: preferences.vehicleMode,
      });
      if (user && !locationPrivacy) {
        void recordVisitedPlace({
          label: destination.label,
          address: destination.address || destination.label,
          lat: destination.location.lat,
          lng: destination.location.lng,
          distanceMeters,
          vehicleMode: preferences.vehicleMode,
        });
      }
      showToast('Viaje guardado en tu historial.');
    }
    setIsNavigating(false);
    setAvatarVisible(false);
    announcedStepIndexRef.current = -1;
  }, [
    activeRoute,
    destination,
    originPoint,
    geo.tripDistanceMeters,
    geo.position,
    geo.avgSpeedKmh,
    tripElapsedSeconds,
    recordTrip,
    recordVisitedPlace,
    user,
    locationPrivacy,
    currentFuelSavedLiters,
    preferences.vehicleMode,
    showToast,
  ]);

  const handleTriggerGpsDetect = useCallback(() => {
    setLocationModalError(null);
    setLocationFallbackNote(false);
    setLocationDetecting(true);
    // Called synchronously inside the user's tap gesture so mobile browsers show the native permission dialog
    const promise = geo.detectRealGps(() => setLocationFallbackNote(true));
    void promise.then((outcome) => {
      setLocationDetecting(false);
      if (outcome.ok) {
        const next: CandidateLocation = {
          point: outcome.point,
          address: `Coordenadas: ${outcome.point.lat.toFixed(6)}, ${outcome.point.lng.toFixed(6)}`,
          label: outcome.isApproximate ? 'Ubicación aproximada' : 'Mi ubicación GPS',
          source: 'gps',
          accuracyMeters: outcome.accuracyMeters,
          isApproximate: Boolean(outcome.isApproximate),
        };
        setLocationCandidate(next);
        setLocationPreviewPoint(outcome.point);
        setLocationModalError(null);
        requestRecenter(outcome.point, outcome.isApproximate ? 12 : 16);
      } else {
        setLocationModalError({ reason: outcome.reason, message: outcome.message });
      }
    });
    return promise;
  }, [geo, requestRecenter]);

  const handleSofiaVoiceInput = useCallback(
    (rawText: string): string => {
      const clean = rawText.trim();
      const norm = clean
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      const nextStep = activeStepInfo.step;
      const followingStep =
        activeRoute && activeStepInfo.stepIndex + 1 < activeRoute.steps.length
          ? activeRoute.steps[activeStepInfo.stepIndex + 1]
          : null;
      const nextTurnPhrase = nextStep
        ? `${activeStepInfo.distanceMeters && activeStepInfo.distanceMeters > 40 ? `En ${formatDistance(activeStepInfo.distanceMeters)}, ` : ''}${nextStep.instruction}`
        : '';

      // 1. Mute / Unmute commands
      if (/\b(silencia|silencio|callate|apaga la voz|quita la voz)\b/.test(norm)) {
        void updatePreferences({ voiceMuted: true });
        return 'Voz silenciada. Cuando quieras reactivarla toca el ícono de audio.';
      }
      if (/\b(activa la voz|enciende la voz|hablame|con voz)\b/.test(norm)) {
        void updatePreferences({ voiceMuted: false });
        return 'Listo, voz activada. Te voy guiando en tu ruta.';
      }

      // 2. Recenter map / current location
      if (/\b(centra|centrame|donde estoy|mi ubicacion|en que lugar estoy)\b/.test(norm)) {
        if (geo.position) {
          setFollowGps(true);
          requestRecenter(geo.position, 16);
          const where = geo.savedLocationLabel || 'tu ubicación actual';
          return nextTurnPhrase
            ? `Mapa centrado en ${where}. ${nextTurnPhrase}`
            : `Mapa centrado en ${where}.`;
        }
        return 'Todavía no tengo tu ubicación guardada. Toca el botón de GPS para agregarla.';
      }

      // 2.5. Real route-change / alternative / avoid-police / avoid-cars / easier-route commands
      const routeIntent = parseRouteChangeIntent(norm);
      if (routeIntent.isReroute) {
        if (!destination || !originPoint) {
          return 'Primero elige un destino arriba para poder buscarte otra ruta.';
        }

        if (routeIntent.resetToNormal) {
          pendingVoiceRerouteRef.current = null;
          rejectedRouteSignaturesRef.current.clear();
          detourGroupRef.current = 1;
          setVoiceSearchRequest(null);
          setSelectedRouteIndex(0);
          announcedStepIndexRef.current = -1;
          setRouteRefreshToken((c) => c + 1);
          showToast('Volviendo a la ruta principal.');
          return 'Listo, vuelvo a calcular la ruta principal más rápida con tráfico en vivo.';
        }

        const currentSig = activeRoute ? routeSignature(activeRoute) : '';
        if (currentSig) {
          rejectedRouteSignaturesRef.current.add(currentSig);
        }

        const currentAvoidHits =
          activeRoute && routeIntent.avoidTypes.length > 0
            ? countReportsAlongRoute(activeRoute, reports, routeIntent.avoidTypes)
            : 0;

        const requiresNewModifierFetch =
          routeIntent.avoidHighways || routeIntent.avoidTolls || routeIntent.avoidFerries;

        const instantChoice = pickBestAlternativeRoute(
          routes,
          reports,
          routeIntent,
          currentSig,
          selectedRouteIndex,
          rejectedRouteSignaturesRef.current
        );

        const instantIsClearlyDifferent =
          instantChoice !== null && instantChoice.overlapWithCurrent < 0.72;

        const instantSatisfiesAvoid =
          instantChoice !== null &&
          (routeIntent.avoidTypes.length === 0 ||
            instantChoice.avoidHits === 0 ||
            instantChoice.avoidHits < currentAvoidHits);

        const instantSatisfiesToll =
          !routeIntent.avoidTolls || (instantChoice !== null && !instantChoice.route.hasTollHint);

        // Switch instantly ONLY if we already have an unrejected, genuinely different side/corridor
        if (
          instantChoice &&
          instantIsClearlyDifferent &&
          !rejectedRouteSignaturesRef.current.has(routeSignature(instantChoice.route)) &&
          !routeIntent.avoidHighways &&
          !routeIntent.avoidFerries &&
          instantSatisfiesToll &&
          instantSatisfiesAvoid
        ) {
          pendingVoiceRerouteRef.current = null;
          setSelectedRouteIndex(instantChoice.index);
          announcedStepIndexRef.current = -1;
          const reply = formatRouteSwitchSpeech(instantChoice, routeIntent, currentAvoidHits);
          showToast(
            `Ruta cambiada${instantChoice.route.corridorLabel ? ` (${instantChoice.route.corridorLabel})` : ''}: ${instantChoice.route.summary}`
          );
          return reply;
        }

        // Launch parallel real alternative search (modifiers + perpendicular left/right via-waypoints)
        const nextToken = ++voiceSearchCounterRef.current;
        const activeGroup = detourGroupRef.current;
        detourGroupRef.current = activeGroup === 1 ? 2 : 1;

        const avoidHighwaysFlag = requiresNewModifierFetch
          ? preferences.avoidHighways || routeIntent.avoidHighways
          : !preferences.avoidHighways;
        const avoidTollsFlag = requiresNewModifierFetch
          ? preferences.avoidTolls || routeIntent.avoidTolls
          : preferences.avoidTolls || (preferences.avoidHighways ? true : false);
        const avoidFerriesFlag = preferences.avoidFerries || routeIntent.avoidFerries;

        pendingVoiceRerouteRef.current = {
          intent: routeIntent,
          excludeSignature: currentSig,
          excludeIndex: selectedRouteIndex,
          currentAvoidHits,
          attempt: 1,
        };
        setVoiceSearchRequest({
          token: nextToken,
          avoidHighways: avoidHighwaysFlag,
          avoidTolls: avoidTollsFlag,
          avoidFerries: avoidFerriesFlag,
          includeLateralDetours: true,
          detourGroup: activeGroup,
        });
        showToast(`Buscando otra ruta real ${routeIntent.reasonLabel}...`);
        return `Buscando otra ruta diferente ${routeIntent.reasonLabel} hacia ${destination.label}. En un segundo te doy otra vía real.`;
      }

      // 3. Police / radar / traffic / hazards nearby
      if (/\b(policia|reten|control|radar|camara|trafico|presa|peligro|accidente|obra|cerrada|bache|hueco|alerta)\b/.test(norm)) {
        if (proximityBanner) {
          const meta = REPORT_CATALOG[proximityBanner.report.type];
          return `${meta.voicePhrase} A ${formatDistance(proximityBanner.distanceMeters)}.`;
        }
        if (geo.position && reports.length > 0) {
          let nearest: { type: ReportType; dist: number } | null = null;
          for (const r of reports) {
            if (!visibleTypes[r.type] || r.type === 'fuel') continue;
            const d = haversineMeters(geo.position, { lat: r.lat, lng: r.lng });
            if (!nearest || d < nearest.dist) {
              nearest = { type: r.type, dist: d };
            }
          }
          if (nearest && nearest.dist <= 5000) {
            return `La alerta más cercana es ${REPORT_CATALOG[nearest.type].label.toLowerCase()} a ${formatDistance(nearest.dist)}.`;
          }
        }
        return 'No veo alertas de policías, radares ni peligros cerca de ti en este momento.';
      }

      // 4. Speed / speed limit
      if (/\b(velocidad|rapido|limite|kilometros por hora)\b/.test(norm)) {
        const limitPart = effectiveSpeedLimit
          ? ` El límite marcado es ${effectiveSpeedLimit} kilómetros por hora.`
          : '';
        return `Vas a ${geo.speedKmh} kilómetros por hora.${limitPart}`;
      }

      // 5. ETA / time / distance remaining
      if (/\b(cuanto falta|tiempo|distancia|a que hora llego|hora de llegada|eta|llegamos)\b/.test(norm)) {
        if (activeRoute && destination) {
          const durSec = activeRoute.durationMillis / 1000;
          return `Hacia ${destination.label} faltan ${formatDistance(activeRoute.distanceMeters)}, unos ${formatDuration(durSec)}. Llegas aproximadamente a las ${formatEtaTime(durSec)}.`;
        }
        return 'Todavía no hay una ruta activa. Elige un destino para decirte el tiempo y distancia exactos.';
      }

      // 6. Repeat last instruction
      if (/\b(repite|repetir|otra vez|que dijiste|no escuche)\b/.test(norm)) {
        return nextTurnPhrase || 'Aún no hay indicaciones de ruta activas para repetir.';
      }

      // 7. Next turn / where to go ahead ("por dónde voy", "dónde me meto", "a qué lado", "qué hago")
      if (/\b(por donde voy|donde voy|voy en ruta|donde me meto|por donde me meto|donde me tengo que ir|donde doblo|donde giro|a que lado|aquel lado|para que lado|derecha o izquierda|izquierda o derecha|que hago|que toca|me toca|mas adelante|que sigue|siguiente|proximo giro|hacia donde|indica|guiame|direccion|instruccion)\b/.test(norm)) {
        if (activeRoute && nextTurnPhrase) {
          const destPart = destination ? `Vas rumbo a ${destination.label}. ` : '';
          const afterPart = followingStep ? ` Después, ${followingStep.instruction}` : '';
          return `${destPart}${nextTurnPhrase}${afterPart}`;
        }
        return 'Aún no tienes una ruta iniciada. Busca tu destino arriba y te diré exactamente dónde doblar.';
      }

      // 8. Default: Repeat/confirm what the user told Sofía AND give the next live turn if navigating!
      if (nextTurnPhrase) {
        return `Entendido, dijiste: ${clean}. Siguiente paso: ${nextTurnPhrase}`;
      }
      return `Te escuché: ${clean}.`;
    },
    [
      activeStepInfo,
      activeRoute,
      destination,
      originPoint,
      routes,
      selectedRouteIndex,
      geo.position,
      geo.savedLocationLabel,
      geo.speedKmh,
      effectiveSpeedLimit,
      proximityBanner,
      reports,
      visibleTypes,
      preferences.avoidHighways,
      preferences.avoidTolls,
      preferences.avoidFerries,
      updatePreferences,
      showToast,
    ]
  );

  const speakLocalized = useCallback(
    (spanishOrLocalizedText: string, priority = true) => {
      if (language.code === 'es' || language.code.startsWith('es-')) {
        speakNavigation(
          spanishOrLocalizedText,
          preferences.voiceVolume,
          preferences.voiceMuted,
          priority,
          language.speechLang
        );
        return;
      }
      void translateTextLive(spanishOrLocalizedText, language.code).then((translated) => {
        speakNavigation(
          translated,
          preferences.voiceVolume,
          preferences.voiceMuted,
          priority,
          language.speechLang
        );
      });
    },
    [language.code, language.speechLang, preferences.voiceVolume, preferences.voiceMuted]
  );

  const handleFindAnotherRouteClick = useCallback(() => {
    if (!destination || !originPoint) return;
    const reply = handleSofiaVoiceInput('búscame otra ruta por otro lado');
    if (reply) {
      speakLocalized(reply, true);
    }
  }, [destination, originPoint, handleSofiaVoiceInput, speakLocalized]);

  const handleVoiceRoutesResult = useCallback(
    (mergedRoutes: ComputedRouteOption[], req: VoiceSearchRequest): number | null => {
      const pending = pendingVoiceRerouteRef.current;
      if (!pending) return null;

      const choice = pickBestAlternativeRoute(
        mergedRoutes,
        reports,
        pending.intent,
        pending.excludeSignature,
        pending.excludeIndex,
        rejectedRouteSignaturesRef.current
      );

      // If avoiding reports and attempt 1 didn't improve count yet, try wider group 2 corridors + flipped modifiers once
      if (
        choice &&
        pending.intent.avoidTypes.length > 0 &&
        choice.avoidHits >= pending.currentAvoidHits &&
        pending.attempt === 1
      ) {
        pending.attempt = 2;
        const nextToken = ++voiceSearchCounterRef.current;
        setVoiceSearchRequest({
          token: nextToken,
          avoidHighways: !req.avoidHighways,
          avoidTolls: req.avoidHighways ? true : !req.avoidTolls,
          avoidFerries: req.avoidFerries,
          includeLateralDetours: true,
          detourGroup: req.detourGroup === 1 ? 2 : 1,
        });
        return null;
      }

      if (choice) {
        pendingVoiceRerouteRef.current = null;
        announcedStepIndexRef.current = -1;
        const speech = formatRouteSwitchSpeech(
          choice,
          pending.intent,
          pending.currentAvoidHits
        );
        showToast(
          t('routeSwitchedToast', {
            summary: `${choice.route.corridorLabel ? `(${choice.route.corridorLabel}) ` : ''}${choice.route.summary}`,
          })
        );
        speakLocalized(speech, true);
        return choice.index;
      }

      // No distinct route found yet: retry once with wider perpendicular corridors (group 2)
      if (pending.attempt === 1) {
        pending.attempt = 2;
        const nextToken = ++voiceSearchCounterRef.current;
        setVoiceSearchRequest({
          token: nextToken,
          avoidHighways: !req.avoidHighways,
          avoidTolls: !req.avoidTolls,
          avoidFerries: true,
          includeLateralDetours: true,
          detourGroup: req.detourGroup === 1 ? 2 : 1,
        });
        return null;
      }

      pendingVoiceRerouteRef.current = null;
      const honestMsg = t('onlyOneRouteSpeech', { dest: destination?.label || '' });
      showToast(t('onlyOneRouteToast'));
      speakNavigation(honestMsg, preferences.voiceVolume, preferences.voiceMuted, true, language.speechLang);
      return null;
    },
    [reports, destination?.label, preferences.voiceVolume, preferences.voiceMuted, language.speechLang, speakLocalized, showToast, t]
  );

  const handleVoiceRoutesError = useCallback(() => {
    if (!pendingVoiceRerouteRef.current) return;
    pendingVoiceRerouteRef.current = null;
    const msg = t('routeAltErrorSpeech');
    showToast(msg);
    speakNavigation(msg, preferences.voiceVolume, preferences.voiceMuted, true, language.speechLang);
  }, [preferences.voiceVolume, preferences.voiceMuted, language.speechLang, showToast, t]);

  const handleOpenLocationModal = useCallback(
    (autoDetectWhenEmpty = true) => {
      setPickingLocationOnMap(false);
      setLocationModalError(null);
      setLocationFallbackNote(false);
      setLocationModalOpen(true);
      if (autoDetectWhenEmpty && !geo.position && !isEmbeddedFrame()) {
        void handleTriggerGpsDetect();
      }
    },
    [geo.position, handleTriggerGpsDetect]
  );

  const handleUserExplore = useCallback(() => {
    setFollowGps((prev) => (prev ? false : prev));
  }, []);

  const handleFixedPointClick = useCallback(() => {
    const target = geo.position ?? customOrigin;
    if (!target) {
      handleOpenLocationModal(true);
      return;
    }
    setFollowGps(true);
    requestRecenter(target, 16);
    showToast(t('fixedPointToast'));
  }, [geo.position, customOrigin, handleOpenLocationModal, requestRecenter, showToast, t]);

  const handleMapClick = useCallback(
    (ev: { detail: { latLng?: { lat: number; lng: number } | null } }) => {
      const pt = ev.detail.latLng;
      if (!pt) return;

      if (pickingLocationOnMap) {
        setPickingLocationOnMap(false);
        setLocationCandidate({
          point: pt,
          address: `Coordenadas: ${pt.lat.toFixed(6)}, ${pt.lng.toFixed(6)}`,
          label: 'Punto en el mapa',
          source: 'manual',
          accuracyMeters: null,
        });
        setLocationPreviewPoint(pt);
        setLocationModalError(null);
        setLocationModalOpen(true);
        return;
      }
    },
    [pickingLocationOnMap]
  );

  const openDrawer = useCallback((tab: DrawerTab) => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  }, []);

  const gpsStatusLabel =
    geo.status === 'active'
      ? `GPS activo (±${geo.accuracyMeters ? Math.round(geo.accuracyMeters) : '?'} m)`
      : geo.status === 'saved'
      ? `Guardada (${geo.savedLocationLabel || 'Lista'})`
      : geo.status === 'paused'
      ? 'Pausado'
      : geo.status === 'denied'
      ? 'GPS desactivado (usa mapa o búsqueda)'
      : geo.status === 'unavailable'
      ? 'Sin señal directa'
      : 'Lista para configurar';

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language={language.mapsLang}
      libraries={['marker', 'places', 'routes', 'geocoding']}
    >
      <div className="relative h-full w-full overflow-hidden bg-slate-200 dark:bg-slate-950 select-none">
        {/* Tier 1 Google Maps Quota Warning Banner (only shown on real quota/auth failure) */}
        {quotaExceeded && (
          <div className="fixed top-0 left-0 right-0 z-[70] bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs md:text-sm text-center shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Full-Viewport Real Google Map */}
        <div className="absolute inset-0 h-full w-full touch-none">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={FALLBACK_CENTER}
            defaultZoom={12}
            minZoom={2}
            gestureHandling="greedy"
            disableDefaultUI={true}
            colorScheme={isDark ? 'DARK' : 'LIGHT'}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={handleMapClick}
            className="h-full w-full"
          >
            <MapCameraHelper
              gpsPosition={geo.position}
              fallbackPosition={customOrigin}
              previewPosition={locationPreviewPoint}
              followGps={followGps && isNavigating && !locationModalOpen}
              onUserExplore={handleUserExplore}
              onCenterChange={setMapCenter}
              recenterRequest={recenterRequest}
            />

            <RouteController
              origin={originPoint}
              destination={destination?.location ?? null}
              vehicleMode={preferences.vehicleMode}
              avoidTolls={preferences.avoidTolls}
              avoidHighways={preferences.avoidHighways}
              avoidFerries={preferences.avoidFerries}
              selectedRouteIndex={selectedRouteIndex}
              showTrafficLayer={showTrafficLayer}
              isDark={isDark}
              isNavigating={isNavigating}
              mapsLang={language.mapsLang}
              onRoutesComputed={(list, notice) => {
                setRoutes(list);
                setRouteNotice(notice);
              }}
              onRouteLoading={setRouteLoading}
              onRouteError={setRouteError}
              onSelectRouteIndex={setSelectedRouteIndex}
              refreshToken={routeRefreshToken}
              voiceSearchRequest={voiceSearchRequest}
              onVoiceRoutesResult={handleVoiceRoutesResult}
              onVoiceRoutesError={handleVoiceRoutesError}
            />

            {/* Real User GPS Marker */}
            {geo.position && (
              <AdvancedMarker position={geo.position} zIndex={50} title="Tu ubicación GPS">
                <div className="relative flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-sky-500/20 border border-sky-400/50" />
                  <div
                    className="absolute w-8 h-8 rounded-full bg-gradient-to-b from-sky-400 to-blue-600 border-2 border-white shadow-lg shadow-sky-600/45 flex items-center justify-center"
                    style={{
                      transform: `rotate(${geo.heading ?? 0}deg)`,
                      transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    <Navigation className="w-4 h-4 text-white fill-white -mt-0.5" />
                  </div>
                </div>
              </AdvancedMarker>
            )}

            {/* Live draggable preview marker while reviewing detected / map-picked location */}
            {locationPreviewPoint && (
              <AdvancedMarker
                position={locationPreviewPoint}
                zIndex={58}
                title="Arrastra para ajustar tu ubicación exacta"
                draggable
                onDragEnd={(ev) => {
                  const pos = ev.latLng;
                  if (!pos) return;
                  const lat = typeof pos.lat === 'function' ? pos.lat() : Number((pos as unknown as LatLngPoint).lat);
                  const lng = typeof pos.lng === 'function' ? pos.lng() : Number((pos as unknown as LatLngPoint).lng);
                  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
                  const adjusted = { lat, lng };
                  setLocationPreviewPoint(adjusted);
                  setLocationCandidate((prev) => ({
                    point: adjusted,
                    address: `Coordenadas: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
                    label: prev?.label && !prev.isApproximate ? prev.label : 'Mi ubicación exacta',
                    source: 'manual',
                    accuracyMeters: null,
                    isApproximate: false,
                  }));
                }}
              >
                <div className="relative flex items-center justify-center cursor-grab active:cursor-grabbing">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/25 border-2 border-emerald-400 animate-ping" />
                  <div className="absolute w-9 h-9 rounded-full bg-emerald-600 border-2 border-white shadow-xl flex items-center justify-center text-white">
                    <Crosshair className="w-4.5 h-4.5" />
                  </div>
                </div>
              </AdvancedMarker>
            )}

            {/* Custom Origin Pin if GPS unavailable */}
            {!geo.position && customOrigin && (
              <AdvancedMarker position={customOrigin} zIndex={40} title="Punto de salida">
                <div className="w-7 h-7 rounded-full bg-emerald-600 border-2 border-white shadow-lg flex items-center justify-center text-white text-[10px] font-bold">
                  A
                </div>
              </AdvancedMarker>
            )}

            {/* Destination Pin */}
            {destination && (
              <AdvancedMarker position={destination.location} zIndex={45} title={destination.label}>
                <div className="flex flex-col items-center">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-600 border-2 border-white shadow-xl flex items-center justify-center text-white">
                    <Flag className="w-5 h-5" />
                  </div>
                  <div className="w-2.5 h-2.5 rotate-45 -mt-1.5 bg-orange-600 border-r border-b border-white" />
                </div>
              </AdvancedMarker>
            )}

            {/* Real-Time Community Report Markers */}
            {filteredReports.map((report) => {
              const meta = REPORT_CATALOG[report.type];
              const isSelected = selectedReportId === report.id;
              const isPolice = report.type === 'police';
              return (
                <AdvancedMarker
                  key={report.id}
                  position={{ lat: report.lat, lng: report.lng }}
                  zIndex={isSelected ? 60 : isPolice ? 38 : 30}
                  title={meta.label}
                >
                  <button
                    type="button"
                    aria-label={meta.label}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedReportId(report.id);
                    }}
                    className={`relative flex items-center justify-center rounded-2xl text-white border-2 border-white transition-transform hover:scale-110 ${
                      isPolice ? 'w-11 h-11 police-beacon' : 'w-10 h-10 shadow-lg'
                    } ${isSelected ? 'scale-115 ring-4 ring-sky-400/55' : ''}`}
                    style={{ background: meta.bgGradient }}
                  >
                    <ReportGlyph type={report.type} className={isPolice ? 'w-5.5 h-5.5' : 'w-5 h-5'} />
                    {report.type === 'fuel' && report.fuelPrice && (
                      <span className="absolute -bottom-2.5 px-1.5 py-0.5 rounded-md bg-emerald-950/90 text-[9px] font-mono-num font-bold text-emerald-200 border border-white/40 whitespace-nowrap shadow">
                        ${report.fuelPrice.toFixed(2)}
                      </span>
                    )}
                    {report.type === 'radar' && report.speedLimit && (
                      <span className="absolute -bottom-2.5 px-1.5 py-0.5 rounded-md bg-white text-[9px] font-mono-num font-bold text-slate-950 border border-rose-600 whitespace-nowrap shadow">
                        {report.speedLimit}
                      </span>
                    )}
                  </button>
                </AdvancedMarker>
              );
            })}
          </GoogleMap>
        </div>

        {/* Realistic non-blocking Christmas Mode overlay */}
        <ChristmasOverlay enabled={preferences.christmasMode} />

        {/* TOP BAR (Floating Liquid Glass Chrome) */}
        <div
          className={`fixed left-3 right-3 sm:left-4 sm:right-4 z-30 flex flex-col xl:flex-row xl:items-start xl:justify-between gap-2.5 pointer-events-none ${
            quotaExceeded ? 'top-12' : 'top-3 sm:top-4'
          }`}
        >
          {/* Left Zone: Brand + Search (or ManeuverBanner when navigating) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full xl:max-w-[560px] 2xl:max-w-[660px] pointer-events-auto">
            {!isNavigating ? (
              <>
                <div className="liquid-glass glass-sheen h-12 px-3.5 rounded-2xl flex items-center justify-between gap-3 shrink-0">
                  <AuraLogo size={30} />
                  {/* Mobile & tablet quick icons inside top bar to keep sticky height compact */}
                  <div className="flex xl:hidden items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenLocationModal(true)}
                      aria-label="Agregar ubicación GPS"
                      className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center ${
                        geo.position
                          ? 'bg-sky-500/16 text-sky-700 dark:text-sky-300'
                          : 'bg-sky-600 text-white shadow-sm'
                      }`}
                    >
                      <Crosshair className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguageModalOpen(true)}
                      aria-label={t('changeLanguage')}
                      className="min-w-[36px] min-h-[36px] rounded-xl bg-sky-500/16 text-sky-700 dark:text-sky-300 flex items-center justify-center"
                    >
                      <Globe className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDrawer('privacy')}
                      aria-label={t('protected')}
                      className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center transition-colors ${
                        locationPrivacy
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-emerald-500/16 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {locationPrivacy ? <Lock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openDrawer('copilot')}
                      aria-label={t('aiSoon')}
                      className="min-w-[36px] min-h-[36px] rounded-xl bg-sky-500/16 text-sky-700 dark:text-sky-300 flex items-center justify-center"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDrawer('saved')}
                      aria-label={t('openMenu')}
                      className="min-w-[36px] min-h-[36px] rounded-xl bg-slate-900/6 dark:bg-white/10 text-slate-800 dark:text-white flex items-center justify-center"
                    >
                      <Menu className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSharedProfileUid(null);
                        setProfileModalOpen(true);
                      }}
                      aria-label="Mi perfil"
                      className="min-w-[36px] min-h-[36px] rounded-xl overflow-hidden flex items-center justify-center bg-sky-600 text-white shadow-sm ring-1 ring-white/40"
                    >
                      {user?.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt={myProfile?.displayName || user.displayName || 'Perfil'}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 object-cover"
                        />
                      ) : user ? (
                        <span className="text-xs font-bold">
                          {(myProfile?.displayName?.[0] || user.displayName?.[0] || 'U').toUpperCase()}
                        </span>
                      ) : (
                        <UserRound className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <SearchBar
                    biasCenter={geo.position ?? mapCenter}
                    favorites={favorites}
                    selectedDestination={destination}
                    onSelectDestination={(dest) => {
                      pendingVoiceRerouteRef.current = null;
                      rejectedRouteSignaturesRef.current.clear();
                      detourGroupRef.current = 1;
                      setVoiceSearchRequest(null);
                      setDestination(dest);
                      setIsNavigating(false);
                    }}
                    onClearDestination={() => {
                      pendingVoiceRerouteRef.current = null;
                      rejectedRouteSignaturesRef.current.clear();
                      detourGroupRef.current = 1;
                      setVoiceSearchRequest(null);
                      setDestination(null);
                      setRoutes([]);
                      setIsNavigating(false);
                    }}
                  />
                </div>
                {/* Always-visible full-text location button on mobile & tablet */}
                <div className="flex xl:hidden items-center gap-2 pointer-events-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenLocationModal(true)}
                    className={`btn-3d h-10 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-bold whitespace-nowrap shadow-md ${
                      geo.position
                        ? 'btn-3d-glass text-sky-700 dark:text-sky-300'
                        : 'btn-3d-primary text-white'
                    }`}
                  >
                    <Crosshair className="w-4 h-4 shrink-0" />
                    <span>{geo.position ? 'Cambiar / Mi ubicación' : 'Agregar ubicación'}</span>
                  </button>
                </div>
              </>
            ) : (
              <ManeuverBanner
                step={activeStepInfo.step}
                distanceToStepMeters={activeStepInfo.distanceMeters}
                voiceMuted={preferences.voiceMuted}
                onToggleMute={() =>
                  void updatePreferences({ voiceMuted: !preferences.voiceMuted })
                }
              />
            )}
          </div>

          {/* Right Zone (Large tablets & Desktop): Location, Language, Privacy Shield, Copilot AI, Account */}
          <div className="hidden xl:flex items-center gap-2 pointer-events-auto shrink-0">
            <button
              type="button"
              onClick={() => handleOpenLocationModal(true)}
              className={`btn-3d h-11 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-semibold whitespace-nowrap ${
                geo.position
                  ? 'btn-3d-glass text-sky-700 dark:text-sky-300'
                  : 'btn-3d-primary text-white'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span>{geo.position ? 'Mi ubicación' : 'Agregar ubicación'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLanguageModalOpen(true)}
              className="btn-3d btn-3d-glass h-11 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap"
            >
              <Globe className="w-4 h-4" />
              <span>{language.nativeName}</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawer('privacy')}
              className={`btn-3d h-11 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-semibold whitespace-nowrap ${
                locationPrivacy
                  ? 'bg-emerald-600 text-white shadow-md border border-emerald-400/50'
                  : 'btn-3d-glass text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {locationPrivacy ? <Lock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
              {t('protected')}
            </button>

            <button
              type="button"
              onClick={() => openDrawer('copilot')}
              className="btn-3d btn-3d-glass h-11 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {t('aiSoon')}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  setSharedProfileUid(null);
                  setProfileModalOpen(true);
                }}
                aria-label="Abrir mi perfil"
                className="btn-3d btn-3d-glass h-11 pl-2 pr-3.5 rounded-2xl flex items-center gap-2 text-xs font-semibold whitespace-nowrap"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={myProfile?.displayName || user.displayName || 'Usuario'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-xl object-cover"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold">
                    {(myProfile?.displayName?.[0] || user.displayName?.[0] || 'U').toUpperCase()}
                  </span>
                )}
                <span>{myProfile?.displayName?.split(' ')[0] || user.displayName?.split(' ')[0] || t('account')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSharedProfileUid(null);
                  setProfileModalOpen(true);
                }}
                className="btn-3d btn-3d-primary h-11 px-4 rounded-2xl flex items-center gap-2 text-xs font-semibold whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                {t('signIn')}
              </button>
            )}
          </div>
        </div>

        {/* Location Setup Prompt (always shown when no real location is saved yet, just like before) */}
        <LocationSetupPrompt
          visible={
            !geo.position &&
            !locationPromptHiddenSession &&
            !destination &&
            !isNavigating &&
            !locationModalOpen &&
            !pickingLocationOnMap
          }
          statusMessage={geo.errorMessage}
          isRequesting={locationDetecting || geo.status === 'requesting'}
          onRequestGps={() => handleOpenLocationModal(true)}
          onSaveManualLocation={(pt, label) => {
            geo.setManualSavedLocation(pt, label);
            setCustomOrigin(null);
            setLocationPromptHiddenSession(false);
            requestRecenter(pt, 16);
            showToast(`Ubicación guardada: ${label}.`);
          }}
          onDismiss={() => {
            setLocationPromptHiddenSession(true);
            geo.dismissOneTimeSetup();
          }}
        />

        {/* Floating Banner while Picking Location on Map */}
        {pickingLocationOnMap && (
          <div className="fixed left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md top-[108px] sm:top-[76px] z-40 pointer-events-auto sheet-enter">
            <div className="liquid-glass-strong glass-sheen rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border border-emerald-500/45 shadow-2xl">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Crosshair className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  Toca cualquier punto del mapa para fijar tu ubicación
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickingLocationOnMap(false);
                  setLocationModalOpen(true);
                }}
                className="btn-3d btn-3d-glass px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Talking Human Avatar Assistant (appears automatically when starting a route or when previewed) */}
        <AvatarAssistant
          visible={avatarVisible}
          volume={preferences.voiceVolume}
          muted={preferences.voiceMuted}
          onToggleMute={() =>
            void updatePreferences({ voiceMuted: !preferences.voiceMuted })
          }
          onClose={() => setAvatarVisible(false)}
          lastInstruction={activeStepInfo.step?.instruction}
          onVoiceInput={handleSofiaVoiceInput}
        />

        {/* Compact reopen chip if user hid Sofía while navigating */}
        {isNavigating && !avatarVisible && (
          <div className="fixed left-3 sm:left-4 top-[102px] sm:top-[112px] z-[35] pointer-events-auto sheet-enter">
            <button
              type="button"
              onClick={() => setAvatarVisible(true)}
              className="liquid-glass-strong glass-sheen h-11 pl-2 pr-3.5 rounded-2xl flex items-center gap-2 shadow-xl"
            >
              <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-700 text-white text-xs font-display font-bold flex items-center justify-center shrink-0">
                S
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                Mostrar Sofía
              </span>
            </button>
          </div>
        )}

        {/* Quick preview chip so user can see and hear Sofía talking before starting a route */}
        {!isNavigating &&
          !avatarVisible &&
          !destination &&
          !locationModalOpen &&
          !pickingLocationOnMap &&
          !selectedReport &&
          !drawerOpen && (
            <div className="fixed left-3 sm:left-4 bottom-[96px] sm:bottom-[110px] z-[30] pointer-events-auto sheet-enter">
              <button
                type="button"
                onClick={() => {
                  setAvatarVisible(true);
                  speakNavigation(
                    t('sofiaGreeting'),
                    preferences.voiceVolume,
                    preferences.voiceMuted,
                    true,
                    language.speechLang
                  );
                }}
                className="liquid-glass-strong glass-sheen h-10 pl-1.5 pr-3 rounded-2xl flex items-center gap-2 shadow-lg hover:scale-[1.02] transition-transform"
              >
                <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-700 text-white text-xs font-display font-bold flex items-center justify-center shrink-0">
                  S
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                  {t('sofiaChip')}
                </span>
              </button>
            </div>
          )}

        {/* Proximity Alert Banner (Police / Radar / Hazard approaching) */}
        {proximityBanner && !selectedReport && (
          <div className="fixed left-1/2 -translate-x-1/2 top-[112px] sm:top-[78px] z-30 px-3 w-full max-w-sm pointer-events-auto sheet-enter">
            <button
              type="button"
              onClick={() => setSelectedReportId(proximityBanner.report.id)}
              className="w-full liquid-glass-strong rounded-2xl p-3 flex items-center gap-3 text-left ring-2 ring-white/60 shadow-2xl"
            >
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 ${
                  proximityBanner.report.type === 'police' ? 'police-beacon' : ''
                }`}
                style={{ background: REPORT_CATALOG[proximityBanner.report.type].bgGradient }}
              >
                <ReportGlyph type={proximityBanner.report.type} className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {REPORT_CATALOG[proximityBanner.report.type].label}
                </div>
                <div className="text-xs font-mono-num text-slate-600 dark:text-slate-300 mt-0.5">
                  A {formatDistance(proximityBanner.distanceMeters)} · ~
                  {estimateApproxMinutes(proximityBanner.distanceMeters, geo.speedKmh)} min
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Left Route Planning Panel (when destination selected & not navigating) */}
        {destination && !isNavigating && (
          <div className="fixed left-3 right-3 sm:right-auto sm:left-4 sm:w-[372px] xl:w-[410px] 2xl:w-[440px] bottom-[96px] sm:bottom-auto sm:top-[82px] z-30 pointer-events-auto sheet-enter">
            <div className="liquid-glass-strong glass-sheen rounded-3xl p-4 space-y-3.5 max-h-[60vh] overflow-y-auto glass-scroll">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                    {t('routeTo')}
                  </div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                    {destination.label}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    pendingVoiceRerouteRef.current = null;
                    rejectedRouteSignaturesRef.current.clear();
                    detourGroupRef.current = 1;
                    setVoiceSearchRequest(null);
                    setDestination(null);
                    setRoutes([]);
                  }}
                  aria-label="Cerrar ruta"
                  className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Vehicle Mode Selector */}
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-slate-900/6 dark:bg-white/8">
                {(['auto', 'moto', 'bici', 'pie'] as VehicleMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void updatePreferences({ vehicleMode: mode })}
                    className={`flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-semibold min-h-[38px] transition-all ${
                      preferences.vehicleMode === mode
                        ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <VehicleGlyph mode={mode} className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline">{VEHICLE_META[mode].label}</span>
                  </button>
                ))}
              </div>

              {!originPoint && (
                <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-500/14 border border-amber-500/25 rounded-2xl p-3 space-y-2">
                  <div>
                    Necesitamos tu punto de salida real para calcular la ruta.
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenLocationModal(true)}
                    className="btn-3d btn-3d-primary w-full h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Crosshair className="w-4 h-4" />
                    Agregar ubicación / GPS
                  </button>
                </div>
              )}

              {routeLoading && (
                <div className="py-5 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-4.5 h-4.5 animate-spin text-sky-600" />
                  Calculando mejores rutas...
                </div>
              )}

              {routeError && (
                <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/12 rounded-xl p-3 flex items-center justify-between gap-2">
                  <span>{routeError}</span>
                  <button
                    type="button"
                    onClick={() => setRouteRefreshToken((c) => c + 1)}
                    className="btn-3d btn-3d-glass px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0"
                  >
                    Reintentar
                  </button>
                </div>
              )}

              {routeNotice && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300">{routeNotice}</div>
              )}

              {/* Route Alternatives */}
              {!routeLoading && routes.length > 0 && (
                <div className="space-y-2 max-h-[210px] overflow-y-auto pr-0.5">
                  {routes.map((opt) => {
                    const active = opt.index === selectedRouteIndex;
                    const durSec = opt.durationMillis / 1000;
                    const diffMin = Math.round((opt.durationMillis - opt.staticDurationMillis) / 60000);
                    const policeCount =
                      reports.length > 0
                        ? countReportsAlongRoute(opt, reports, ['police'])
                        : 0;
                    const hazardCount =
                      reports.length > 0
                        ? countReportsAlongRoute(opt, reports, [
                            'police',
                            'radar',
                            'traffic',
                            'accident',
                            'pothole',
                            'roadwork',
                            'closed',
                            'hazard',
                            'stopped_vehicle',
                          ])
                        : 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedRouteIndex(opt.index)}
                        className={`w-full text-left rounded-2xl p-3 transition-all border ${
                          active
                            ? 'bg-sky-500/14 border-sky-500/45 shadow-sm'
                            : 'bg-white/40 dark:bg-white/5 border-transparent hover:bg-white/60 dark:hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                              {formatDuration(durSec)}
                            </span>
                            {opt.corridorLabel && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-500/14 text-sky-700 dark:text-sky-300 capitalize whitespace-nowrap">
                                {opt.corridorLabel}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-mono-num text-slate-600 dark:text-slate-300 shrink-0">
                            {formatDistance(opt.distanceMeters)} · Llega {formatEtaTime(durSec)}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-1.5 truncate">
                          <span className="truncate">{opt.summary}</span>
                          {diffMin >= 2 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400 shrink-0">
                                +{diffMin} min tráfico
                              </span>
                            </>
                          )}
                          {opt.hasTollHint && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">Peaje</span>
                            </>
                          )}
                          {policeCount > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-700 dark:text-sky-300 font-semibold shrink-0">
                                {policeCount} policía{policeCount === 1 ? '' : 's'}
                              </span>
                            </>
                          ) : hazardCount > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400 shrink-0">
                                {hazardCount} alerta{hazardCount === 1 ? '' : 's'}
                              </span>
                            </>
                          ) : reports.length > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-600 dark:text-emerald-400 shrink-0">
                                Sin alertas
                              </span>
                            </>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Primary CTAs — always usable whenever a real route exists */}
              {activeRoute && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={routeLoading}
                    onClick={handleFindAnotherRouteClick}
                    className="btn-3d btn-3d-glass h-12 px-3.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 text-slate-800 dark:text-white disabled:opacity-60"
                  >
                    <RouteIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    {t('otherRoute')}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNavigation}
                    className="btn-3d btn-3d-primary flex-1 h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
                  >
                    <Navigation className="w-4.5 h-4.5 fill-white" />
                    {t('startRoute')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right Edge Vertical Liquid Glass Controls */}
        <div className="fixed right-3 sm:right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1.5 sm:gap-2 max-h-[calc(100dvh-230px)] overflow-y-auto glass-scroll py-1 pointer-events-auto">
          <button
            type="button"
            onClick={() => handleOpenLocationModal(true)}
            title="GPS / Agregar ubicación"
            aria-label="GPS / Agregar ubicación"
            className={`btn-3d btn-3d-glass w-12 h-12 rounded-2xl flex items-center justify-center ${
              geo.status === 'active' || geo.status === 'saved'
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-slate-700 dark:text-slate-200 ring-2 ring-sky-500/45'
            }`}
          >
            <Crosshair className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowTrafficLayer((prev) => {
                const next = !prev;
                showToast(next ? 'Capa de tráfico activada.' : 'Capa de tráfico oculta.');
                return next;
              });
            }}
            title="Capa de tráfico"
            aria-label="Alternar capa de tráfico"
            className={`btn-3d w-12 h-12 rounded-2xl flex items-center justify-center ${
              showTrafficLayer ? 'btn-3d-emerald' : 'btn-3d-glass'
            }`}
          >
            <Layers className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => openDrawer('filters')}
            title="Filtros de alertas"
            aria-label="Abrir filtros de alertas"
            className="btn-3d btn-3d-glass w-12 h-12 rounded-2xl flex items-center justify-center text-sky-600 dark:text-sky-400 relative"
          >
            <Filter className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => openDrawer('stats')}
            title="Estadísticas de viaje"
            aria-label="Abrir estadísticas de viaje"
            className="btn-3d btn-3d-glass w-12 h-12 rounded-2xl flex items-center justify-center text-slate-800 dark:text-white"
          >
            <BarChart3 className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => openDrawer('settings')}
            title="Ajustes y audio"
            aria-label="Abrir ajustes"
            className="btn-3d btn-3d-glass w-12 h-12 rounded-2xl flex items-center justify-center text-slate-800 dark:text-white"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => void updatePreferences({ voiceMuted: !preferences.voiceMuted })}
            title={preferences.voiceMuted ? 'Activar voz' : 'Silenciar voz'}
            aria-label={preferences.voiceMuted ? 'Activar voz' : 'Silenciar voz'}
            className="btn-3d btn-3d-glass w-12 h-12 rounded-2xl flex items-center justify-center"
          >
            {preferences.voiceMuted ? (
              <VolumeX className="w-5 h-5 text-slate-500" />
            ) : (
              <Volume2 className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            )}
          </button>
        </div>

        {/* Selected Report Detail Sheet */}
        {selectedReport && (
          <div className="fixed left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md bottom-[102px] z-40 pointer-events-auto">
            <ReportDetailCard
              report={selectedReport}
              userPosition={geo.position}
              currentSpeedKmh={geo.speedKmh}
              myVote={myVotes[selectedReport.id]}
              isOwner={Boolean(user && user.uid === selectedReport.createdBy)}
              isSignedIn={Boolean(user)}
              onSignIn={handleSignIn}
              onVote={async (rep, vote) => {
                await voteReport(rep, vote);
                showToast(
                  vote === 'still_there' ? 'Gracias por confirmar la alerta.' : 'Reporte actualizado.'
                );
              }}
              onClearOwn={async (id) => {
                await clearOwnReport(id);
                showToast('Tu reporte ha sido retirado.');
              }}
              onClose={() => setSelectedReportId(null)}
            />
          </div>
        )}

        {/* BOTTOM BAR: Speedometer + Active Trip Bar + 3D Quick Report Button */}
        <div className="fixed bottom-3 sm:bottom-4 left-3 right-3 sm:left-4 sm:right-4 z-30 flex items-end justify-between gap-3 pointer-events-none">
          {/* Bottom-left: Live Speedometer + Speed Limit */}
          <div className="flex flex-col items-start gap-1.5">
            {!isNavigating && !reportsLoading && reports.length === 0 && !reportsError && (
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 liquid-glass px-3 py-1.5 rounded-xl">
                <span>Sin alertas activas en esta zona</span>
              </div>
            )}
            <SpeedometerWidget
              speedKmh={geo.speedKmh}
              speedLimit={effectiveSpeedLimit}
              isGpsActive={geo.status === 'active' || geo.status === 'saved'}
            />
          </div>

          {/* Bottom-center: Active Navigation Summary Strip */}
          {isNavigating && activeRoute && (
            <div className="liquid-glass-strong glass-sheen rounded-3xl px-4 py-2.5 flex items-center gap-3 sm:gap-5 pointer-events-auto sheet-enter">
              <div className="text-center">
                <div className="font-mono-num text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-none">
                  {formatEtaTime(activeRoute.durationMillis / 1000)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">ETA</div>
              </div>
              <div className="h-7 w-px bg-slate-900/12 dark:bg-white/15" />
              <div className="text-center">
                <div className="font-mono-num text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-none">
                  {formatDuration(activeRoute.durationMillis / 1000)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDistance(activeRoute.distanceMeters)}
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-slate-900/12 dark:bg-white/15" />
              <div className="hidden sm:flex items-center gap-1 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5" />
                {formatDuration(tripElapsedSeconds)}
              </div>
              <button
                type="button"
                onClick={() => void handleFinishNavigation()}
                className="btn-3d btn-3d-amber px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap min-h-[42px]"
              >
                {t('finishRoute')}
              </button>
            </div>
          )}

          {/* Bottom-right: Prominent Return-to-Car square when exploring map + compact Punto fijo anchor when locked + Reportar */}
          <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0">
            {isAwayFromCar ? (
              <button
                type="button"
                onClick={handleFixedPointClick}
                title={t('fixedPointFree')}
                aria-label={t('returnToCar')}
                aria-pressed={false}
                className="relative btn-3d btn-3d-primary w-[84px] h-[84px] sm:w-[92px] sm:h-[92px] xl:w-[98px] xl:h-[98px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1.5 shadow-2xl ring-2 ring-white/85 sheet-enter"
              >
                <span className="pointer-events-none absolute -inset-1 rounded-[18px] border-2 border-sky-400/80 animate-ping opacity-60" />
                <LocateFixed className="w-7 h-7 text-white drop-shadow" strokeWidth={2.5} />
                <span className="text-[11px] font-extrabold leading-[1.08] text-center tracking-tight text-white">
                  {t('returnToCar')}
                </span>
                <span className="text-[9px] font-semibold leading-none text-sky-100/95">
                  {t('fixedPoint')}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFixedPointClick}
                title={t('fixedPointLocked')}
                aria-label={t('fixedPoint')}
                aria-pressed={true}
                className="btn-3d btn-3d-glass w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1.5 shadow-xl text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/40"
              >
                <div className="relative flex items-center justify-center">
                  <LocateFixed className="w-5.5 h-5.5" strokeWidth={2.4} />
                  {originPoint && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-slate-900" />
                  )}
                </div>
                <span className="text-[10px] font-bold leading-tight text-center tracking-tight">
                  {t('fixedPoint')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setReportSheetOpen(true)}
              className="btn-3d btn-3d-amber h-[58px] px-5 rounded-3xl flex items-center gap-2 text-sm font-bold shrink-0 shadow-2xl"
            >
              <Plus className="w-5 h-5" strokeWidth={2.8} />
              <span>{t('report')}</span>
            </button>
          </div>
        </div>

        {/* Toast Feedback */}
        {toast && (
          <div className="fixed left-1/2 -translate-x-1/2 bottom-[88px] z-50 pointer-events-none sheet-enter">
            <div className="liquid-glass-strong px-4 py-2 rounded-2xl text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap shadow-xl">
              {toast}
            </div>
          </div>
        )}

        {/* Quick 1-Tap Report Sheet */}
        <ReportSheet
          open={reportSheetOpen}
          onClose={() => setReportSheetOpen(false)}
          isSignedIn={Boolean(user)}
          onSignIn={handleSignIn}
          gpsPosition={geo.position}
          mapCenter={mapCenter}
          gpsHeading={geo.heading}
          onSubmitReport={async (payload) => {
            const created = await createReport({
              ...payload,
              anonymous: locationPrivacy,
            });
            setSelectedReportId(created.id);
            showToast(`${REPORT_CATALOG[created.type].shortLabel} reportado en el mapa.`);
          }}
        />

        {/* Unified Drawer Modal (Guardados, Filtros, Stats, Ajustes, Privacidad, Copiloto IA) */}
        <DrawerModal
          open={drawerOpen}
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          onClose={() => setDrawerOpen(false)}
          user={user}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          favorites={favorites}
          history={history}
          gpsPosition={geo.position}
          selectedDest={destination}
          onNavigateToPoint={(dest) => {
            pendingVoiceRerouteRef.current = null;
            rejectedRouteSignaturesRef.current.clear();
            detourGroupRef.current = 1;
            setVoiceSearchRequest(null);
            setDestination(dest);
            setIsNavigating(false);
          }}
          onAddFavorite={async (fav) => {
            await addFavorite(fav);
            showToast('Guardado en favoritos.');
          }}
          onRemoveFavorite={async (id) => {
            await removeFavorite(id);
            showToast('Favorito eliminado.');
          }}
          onRemoveTrip={async (id) => {
            await removeTrip(id);
            showToast('Viaje eliminado del historial.');
          }}
          visibleTypes={visibleTypes}
          onToggleReportType={(type) =>
            setVisibleTypes((prev) => ({ ...prev, [type]: !prev[type] }))
          }
          onSetAllReportTypes={(enabled) => {
            const next = {} as Record<ReportType, boolean>;
            ALL_REPORT_TYPES.forEach((t) => {
              next[t] = enabled;
            });
            setVisibleTypes(next);
          }}
          showTrafficLayer={showTrafficLayer}
          onToggleTrafficLayer={() => setShowTrafficLayer((p) => !p)}
          reportCounts={reportCounts}
          isNavigating={isNavigating}
          tripElapsedSeconds={tripElapsedSeconds}
          tripDistanceMeters={geo.tripDistanceMeters}
          avgSpeedKmh={geo.avgSpeedKmh}
          currentFuelSavedLiters={currentFuelSavedLiters}
          preferences={preferences}
          onUpdatePreferences={updatePreferences}
          manualSpeedLimit={manualSpeedLimit}
          onChangeManualSpeedLimit={setManualSpeedLimit}
          gpsPaused={geo.status === 'paused'}
          gpsStatusText={gpsStatusLabel}
          savedLocationLabel={geo.savedLocationLabel}
          locationPrivacyEnabled={locationPrivacy}
          onToggleLocationPrivacy={handleToggleLocationPrivacy}
          onToggleGpsPause={() => {
            if (geo.status === 'paused') {
              geo.requestLocation(true);
              showToast('GPS reanudado.');
            } else {
              geo.pauseTracking();
              showToast('GPS pausado.');
            }
          }}
          onResetSavedLocation={() => {
            setDrawerOpen(false);
            handleOpenLocationModal(false);
          }}
          onOpenLocationModal={() => handleOpenLocationModal(true)}
          onOpenLanguageModal={() => {
            setDrawerOpen(false);
            setLanguageModalOpen(true);
          }}
          onClearLocalData={() => {
            clearLocalData();
            showToast('Datos locales borrados.');
          }}
        />

        {/* Global 120+ Language Switcher Modal */}
        <LanguageModal
          open={languageModalOpen}
          onClose={() => setLanguageModalOpen(false)}
          onSelected={(lang) => {
            showToast(t('languageUpdated', { lang: lang.nativeName }));
            const welcomeByLang =
              lang.code.startsWith('en')
                ? 'Language switched to English. Voice guidance and route alerts are now in English.'
                : lang.code.startsWith('pt')
                ? 'Idioma alterado para português. A voz e os alertas estão prontos.'
                : lang.code.startsWith('fr')
                ? 'Langue changée en français. Le guidage vocal est prêt.'
                : lang.code.startsWith('de')
                ? 'Sprache auf Deutsch geändert. Sprachführung ist bereit.'
                : lang.code.startsWith('it')
                ? 'Lingua cambiata in italiano. La guida vocale è pronta.'
                : lang.code.startsWith('zh')
                ? '语言已切换为中文。语音导航已准备好。'
                : lang.code.startsWith('ja')
                ? '言語を日本語に変更しました。音声案内が準備できました。'
                : lang.code.startsWith('ko')
                ? '언어가 한국어로 변경되었습니다. 음성 안내가 준비되었습니다.'
                : lang.code.startsWith('ar')
                ? 'تم تغيير اللغة إلى العربية. التوجيه الصوتي جاهز.'
                : lang.code.startsWith('ru')
                ? 'Язык изменён на русский. Голосовые подсказки готовы.'
                : lang.code.startsWith('hi')
                ? 'भाषा हिंदी में बदल गई है। वॉयस नेविगेशन तैयार है।'
                : lang.code.startsWith('es')
                ? 'Idioma cambiado a español. La voz y las alertas están listas.'
                : null;
            if (welcomeByLang) {
              speakNavigation(
                welcomeByLang,
                preferences.voiceVolume,
                preferences.voiceMuted,
                true,
                lang.speechLang
              );
            } else {
              void translateTextLive(
                `Language switched to ${lang.name}. Voice guidance and alerts are now ready.`,
                lang.code
              ).then((msg) => {
                speakNavigation(
                  msg,
                  preferences.voiceVolume,
                  preferences.voiceMuted,
                  true,
                  lang.speechLang
                );
              });
            }
          }}
        />

        {/* Real GPS / Add Location Modal */}
        <LocationModal
          open={locationModalOpen}
          onClose={() => {
            setLocationModalOpen(false);
            setLocationPreviewPoint(null);
            setLocationCandidate(null);
            setLocationModalError(null);
          }}
          savedPosition={geo.position}
          savedLabel={geo.savedLocationLabel}
          savedSource={geo.locationSource}
          savedAccuracyMeters={geo.accuracyMeters}
          initialDetecting={locationDetecting}
          externalCandidate={locationCandidate}
          externalError={locationModalError}
          externalFallbackNote={locationFallbackNote}
          onDetectGps={handleTriggerGpsDetect}
          onStartMapPick={() => {
            setLocationModalOpen(false);
            setLocationPreviewPoint(null);
            setPickingLocationOnMap(true);
            showToast(t('pickOnMapBanner'));
          }}
          onSaveCandidate={(cand) => {
            geo.saveConfirmedLocation(cand.point, cand.label, cand.source, cand.accuracyMeters);
            setCustomOrigin(null);
            setLocationCandidate(null);
            setLocationPreviewPoint(null);
            setFollowGps(true);
            requestRecenter(cand.point, 16);
            showToast(`Ubicación guardada: ${cand.label}.`);
          }}
          onClearSaved={() => {
            geo.clearPermanentLocation();
            setLocationCandidate(null);
            setLocationPreviewPoint(null);
            showToast('Ubicación guardada eliminada.');
          }}
          onPreviewPoint={setLocationPreviewPoint}
        />

        {/* Startup Account Gate: ALWAYS shown first on every launch (Web, APK, Windows) */}
        <AuthGateModal
          open={!startupGatePassed}
          authReady={authReady}
          currentUser={user}
          onContinueExisting={() => {
            setStartupGatePassed(true);
          }}
          onSignInGoogle={handleSignIn}
          onEmailAuthSuccess={(mode) => {
            setStartupGatePassed(true);
            showToast(
              mode === 'register'
                ? 'Cuenta creada. Revisa tu correo para verificarla.'
                : 'Sesión iniciada correctamente.'
            );
          }}
          onContinueGuest={async () => {
            if (user) {
              try {
                await signOutUser();
              } catch {
                // ignore sign-out errors when continuing as guest
              }
            }
            setStartupGatePassed(true);
          }}
        />

        {/* User Profile & Public/Private Visited Places Modal */}
        <ProfileModal
          open={profileModalOpen}
          onClose={() => {
            setProfileModalOpen(false);
            setSharedProfileUid(null);
          }}
          user={user}
          myProfile={myProfile}
          myPlaces={myPlaces}
          profileLoading={profileLoading}
          initialViewUserId={sharedProfileUid}
          onSignIn={async () => {
            try {
              await handleSignIn();
            } catch {
              showToast('No se pudo iniciar sesión con Google.');
            }
          }}
          onSignOut={handleSignOut}
          onUpdateProfile={updateMyProfile}
          locationPrivacyEnabled={locationPrivacy}
          onToggleLocationPrivacy={handleToggleLocationPrivacy}
          onRemovePlace={removeVisitedPlace}
          onLoadPublicProfiles={loadPublicProfiles}
          onLoadProfileById={loadProfileById}
          onNavigateToPlace={(dest) => {
            pendingVoiceRerouteRef.current = null;
            rejectedRouteSignaturesRef.current.clear();
            detourGroupRef.current = 1;
            setVoiceSearchRequest(null);
            setDestination(dest);
            setIsNavigating(false);
          }}
        />
      </div>
    </APIProvider>
  );
}
