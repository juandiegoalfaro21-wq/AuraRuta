import { getLanguageOption } from './languages';

export const BASE_STRINGS = {
  // General & Brand
  searchPlaceholder: 'Buscar dirección o lugar...',
  searchLabel: 'Buscar destino',
  clearDestination: 'Limpiar destino',
  searchError: 'No se pudo consultar el buscador de lugares.',
  retry: 'Reintentar',
  noMatches: 'Sin coincidencias para "{q}".',
  searchHint: 'Escribe al menos 2 letras para buscar direcciones reales o toca un punto en el mapa.',
  protected: 'Protegido',
  aiSoon: 'IA — Próximamente',
  account: 'Cuenta',
  signIn: 'Entrar',
  signOut: 'Salir',
  openMenu: 'Abrir menú',
  close: 'Cerrar',
  cancel: 'Cancelar',
  back: 'Volver',
  yes: 'Sí',
  no: 'No',
  active: 'Activa',
  hidden: 'Oculta',
  activate: 'Activar',
  language: 'Idioma',
  changeLanguage: 'Cambiar idioma',
  searchLanguage: 'Buscar idioma...',
  languageUpdated: 'Idioma cambiado a {lang}.',
  languageLoading: 'Traduciendo la aplicación a {lang}...',
  allLanguagesCount: '{count} idiomas disponibles',
  voiceTestPhrase: 'AuraRuta activo. Indicaciones por voz y alertas de ruta configuradas en tu idioma.',

  // Route & Navigation
  routeTo: 'Ruta hacia',
  needOrigin: 'Necesitamos tu punto de salida real para calcular la ruta.',
  addGps: 'Agregar ubicación / GPS',
  calculatingRoutes: 'Calculando mejores rutas...',
  otherRoute: 'Otra ruta',
  startRoute: 'Iniciar ruta',
  finishRoute: 'Finalizar',
  arrives: 'Llega',
  trafficDelay: '+{m} min tráfico',
  toll: 'Peaje',
  noAlerts: 'Sin alertas',
  noActiveAlertsZone: 'Sin alertas activas en esta zona',
  startingRouteSpeech: 'Iniciando ruta hacia {dest}. {step}',
  inDistance: 'En {d}, ',
  reportAtDistance: '{phrase} A {d}.',
  routeStartedToast: 'Ruta iniciada hacia {dest}',
  tripSavedToast: 'Viaje guardado en tu historial.',
  chooseDestFirst: 'Primero elige un destino arriba.',
  addLocationToStart: 'Agrega tu ubicación o activa el GPS para iniciar.',
  waitForRoute: 'Espera un segundo mientras termina de calcular la ruta.',
  noRouteFound: 'No se encontró una ruta disponible entre estos puntos.',
  routeComputeError: 'No se pudo calcular la ruta. Revisa tu conexión o elige otro destino.',
  routeSwitchedToast: 'Nueva ruta: {summary}',
  onlyOneRouteToast: 'Solo hay una ruta real disponible aquí.',
  findingOtherRouteSpeech: 'Buscando otra ruta diferente hacia {dest}. En un segundo te doy otra vía real.',
  onlyOneRouteSpeech: 'Revisé por varios lados, pero Google Maps solo encuentra esta vía disponible hacia {dest} en este momento.',
  routeAltErrorSpeech: 'No pude consultar rutas alternas en este momento. Intenta de nuevo en unos segundos.',

  // Report Action & Sheet
  report: 'Reportar',
  reportOnRoad: 'Reportar en la vía',
  reportSubtitle: 'Un toque para alertar en tiempo real a otros conductores',
  connectGoogleToReport: 'Conecta tu cuenta de Google para publicar y confirmar alertas reales en vivo.',
  myCurrentGps: 'Mi GPS actual',
  mapCenter: 'Centro del mapa',
  quickReport: 'Reporte rápido (1 toque)',
  moreAlerts: 'Más alertas en la vía',
  fuelType: 'Tipo de combustible',
  fuelPriceLabel: 'Precio real observado (litro o galón)',
  radarLimitLabel: 'Límite de velocidad del radar (opcional, km/h)',
  briefNote: 'Nota breve (opcional)',
  notePlaceholder: 'Ej. Carril derecho, sentido norte...',
  publishReport: 'Publicar reporte',
  reportedToast: '{label} reportado en el mapa.',
  stillThere: 'Sigue ahí',
  notThere: 'Ya no está',
  distance: 'Distancia',
  approx: 'Aprox.',
  speedLimit: 'Límite',

  // Report Types
  rep_police: 'Policía / Control',
  rep_police_short: 'Policía',
  rep_police_desc: 'Patrulla, retén o control policial en la vía',
  rep_police_voice: 'Atención, control policial reportado más adelante.',
  rep_radar: 'Radar / Cámara',
  rep_radar_short: 'Radar',
  rep_radar_desc: 'Cámara o radar de velocidad fijo o móvil',
  rep_radar_voice: 'Atención, radar de velocidad más adelante. Revisa tu velocidad.',
  rep_traffic: 'Tráfico pesado',
  rep_traffic_short: 'Tráfico',
  rep_traffic_desc: 'Congestión fuerte o fila detenida',
  rep_traffic_voice: 'Tráfico pesado reportado en tu camino.',
  rep_hazard: 'Peligro en la vía',
  rep_hazard_short: 'Peligro',
  rep_hazard_desc: 'Objeto, derrame, animales o riesgo inesperado',
  rep_hazard_voice: 'Precaución, peligro en la vía reportado más adelante.',
  rep_accident: 'Accidente',
  rep_accident_short: 'Accidente',
  rep_accident_desc: 'Colisión o incidente con vehículos involucrados',
  rep_accident_voice: 'Atención, accidente reportado más adelante. Reduce la velocidad.',
  rep_pothole: 'Hueco / Bache',
  rep_pothole_short: 'Bache',
  rep_pothole_desc: 'Bache profundo o daño en la calzada',
  rep_pothole_voice: 'Precaución, hueco o bache reportado adelante.',
  rep_roadwork: 'Obras en la vía',
  rep_roadwork_short: 'Obras',
  rep_roadwork_desc: 'Trabajos viales, maquinaria o desvío parcial',
  rep_roadwork_voice: 'Obras en la vía reportadas más adelante.',
  rep_closed: 'Calle cerrada',
  rep_closed_short: 'Cerrada',
  rep_closed_desc: 'Vía bloqueada o cierre total al tránsito',
  rep_closed_voice: 'Atención, calle cerrada reportada adelante. Considera una ruta alternativa.',
  rep_stopped_vehicle: 'Vehículo detenido',
  rep_stopped_vehicle_short: 'Detenido',
  rep_stopped_vehicle_desc: 'Auto o camión averiado en carril o berma',
  rep_stopped_vehicle_voice: 'Precaución, vehículo detenido más adelante.',
  rep_fuel: 'Precio combustible',
  rep_fuel_short: 'Gasolina',
  rep_fuel_desc: 'Comparte el precio real de esta estación',
  rep_fuel_voice: 'Estación de combustible reportada cerca de ti.',

  // Vehicles
  veh_auto: 'Auto',
  veh_moto: 'Moto',
  veh_bici: 'Bici',
  veh_pie: 'A pie',

  // Drawer Tabs & Headers
  tab_saved: 'Guardados',
  tab_filters: 'Filtros',
  tab_stats: 'Viaje',
  tab_settings: 'Ajustes',
  tab_privacy: 'Privacidad',
  tab_copilot: 'IA',
  hdr_saved: 'Favoritos e historial',
  hdr_filters: 'Filtros de mapa y alertas',
  hdr_stats: 'Estadísticas del viaje',
  hdr_settings: 'Ajustes, idioma y audio',
  hdr_privacy: 'Privacidad y seguridad',
  hdr_copilot: 'Modo copiloto',

  // Saved Tab
  saveCurrentOrDest: 'Guardar ubicación actual o destino',
  syncGoogle: 'Sincronizar con Google',
  home: 'Casa',
  work: 'Trabajo',
  place: 'Sitio',
  customNamePlaceholder: 'Nombre personalizado (opcional)',
  saveMyGps: 'Guardar mi GPS',
  addGpsLocation: 'Agregar ubicación GPS',
  saveDest: 'Guardar destino',
  favoritePlaces: 'Lugares favoritos ({n})',
  noFavorites: 'Aún no has guardado favoritos. Añade tu Casa, Trabajo o sitios frecuentes arriba.',
  routeHistory: 'Historial de rutas ({n})',
  noHistory: 'Tus viajes completados aparecerán aquí automáticamente.',

  // Filters Tab
  liveTrafficLayer: 'Capa de tráfico en vivo',
  liveTrafficDesc: 'Congestión vial real proporcionada por el mapa',
  visibleAlerts: 'Alertas comunitarias visibles',
  showAll: 'Mostrar todas',
  hideAll: 'Ocultar todas',
  activeCount: '{n} activos',

  // Stats Tab
  tripInProgress: 'Viaje en curso',
  currentSession: 'Sesión actual',
  avgSpeed: 'Velocidad promedio',
  distTraveled: 'Distancia recorrida',
  tripTime: 'Tiempo de viaje',
  estFuelSaved: 'Ahorro estimado',
  activeVehicle: 'Vehículo activo',
  totalHistory: 'Acumulado histórico:',
  totalSaved: 'Ahorro total:',

  // Settings Tab
  appearance: 'Apariencia del mapa y paneles',
  themeAuto: 'Auto',
  themeLight: 'Día',
  themeDark: 'Noche',
  appLanguage: 'Idioma de la app y voz',
  appLanguageDesc: 'Cambia menús, mapa, micrófono y voz hablada',
  voiceVolume: 'Volumen interno de voz',
  muted: 'Silencio',
  testVoice: 'Probar',
  alertRadius: 'Radio de alertas por voz',
  manualSpeedLimit: 'Aviso manual de límite de velocidad',
  routePrefs: 'Preferencias de ruta',
  avoidTolls: 'Evitar peajes',
  avoidHighways: 'Evitar autopistas',
  avoidFerries: 'Evitar ferries',
  christmasMode: 'Modo Navideño realista',
  christmasDesc: 'Nieve suave, pinos y luces sin tapar el mapa ni la navegación',
  signInToSync: 'Inicia sesión para sincronizar favoritos y publicar reportes comunitarios.',

  // Privacy & Copilot
  privacyDesc: 'Tu ubicación GPS en vivo se procesa localmente en tu dispositivo y nunca se muestra a otros usuarios.',
  gpsRevocable: 'Ubicación GPS revocable',
  currentStatus: 'Estado actual:',
  pause: 'Pausar',
  resume: 'Reanudar',
  savedPermLocation: 'Ubicación guardada permanente',
  noSavedLocationYet: 'Sin ubicación fija todavía',
  change: 'Cambiar',
  reportsNoPii: 'Reportes sin datos personales',
  reportsNoPiiDesc: 'Las alertas públicas jamás incluyen tu correo, teléfono ni ruta personal.',
  clearLocalCache: 'Borrar caché local',
  clearLocalCacheDesc: 'Limpia favoritos e historial guardados en este dispositivo',
  clear: 'Limpiar',
  copilotSubtitle: 'Copiloto inteligente de rutas AuraRuta',
  copilotBody: 'Este espacio está reservado para el copiloto por voz con asistencia inteligente de rutas: anticipará desvíos por tráfico, explicará alternativas en lenguaje natural y priorizará los caminos más seguros y eficientes según tu vehículo.',

  // Avatar Assistant (Sofía)
  sofiaName: 'Sofía',
  sofiaReady: 'Lista para guiarte en tu ruta.',
  sofiaGreeting: 'Hola, soy Sofía. Cuando inicies tu ruta te iré repitiendo cada giro y alerta en voz alta.',
  sofiaChip: 'Sofía · Voz',
  showSofia: 'Mostrar Sofía',
  listening: 'Escuchando...',
  speaking: 'Hablando...',
  routeAssistant: 'Asistente de ruta',
  listenPrompt: 'Te escucho... dime qué necesitas',
  repeat: 'Repetir',
  allowMic: 'Permitir micrófono',
  writePlaceholder: 'Escribe para leer...',
  micBlocked: 'Permiso de micrófono bloqueado. Pulsa «Permitir micrófono» o usa texto.',
  micNoSpeech: 'No escuché tu voz. Toca el micrófono y habla cerca.',
  micBusy: 'Micrófono ocupado o no disponible. Usa el botón de texto.',
  micRetry: 'No escuché con claridad. Intenta de nuevo.',
  micTimeout: 'Se cerró el micrófono por tiempo. Toca para hablar de nuevo.',
  micUnavailable: 'No se pudo abrir el micrófono aquí. Escribe tu pregunta para responderte.',
  understoodPrefix: 'Entendido, dijiste: {q}.',
  nextStepPrefix: 'Siguiente paso: {step}',
  heardPrefix: 'Te escuché: {q}.',
  muteVoice: 'Silenciar voz',
  unmuteVoice: 'Activar voz',
  pickOnMapBanner: 'Toca cualquier punto del mapa para fijar tu ubicación',
  trafficShownToast: 'Capa de tráfico activada.',
  trafficHiddenToast: 'Capa de tráfico oculta.',
  fixedPoint: 'Punto fijo',
  returnToCar: 'Volver al carro',
  fixedPointLocked: 'Fijo en el carro',
  fixedPointFree: 'Ir al carro',
  fixedPointToast: 'Enfocado en tu carro (Punto fijo).',
} as const;

export type I18nKey = keyof typeof BASE_STRINGS;
export type TranslationDict = Partial<Record<I18nKey, string>>;

const EN_DICT: Record<I18nKey, string> = {
  searchPlaceholder: 'Search address or place...',
  searchLabel: 'Search destination',
  clearDestination: 'Clear destination',
  searchError: 'Could not query place search.',
  retry: 'Retry',
  noMatches: 'No results for "{q}".',
  searchHint: 'Type at least 2 letters to search real addresses or tap a point on the map.',
  protected: 'Protected',
  aiSoon: 'AI — Coming soon',
  account: 'Account',
  signIn: 'Sign in',
  signOut: 'Sign out',
  openMenu: 'Open menu',
  close: 'Close',
  cancel: 'Cancel',
  back: 'Back',
  yes: 'Yes',
  no: 'No',
  active: 'On',
  hidden: 'Off',
  activate: 'Enable',
  language: 'Language',
  changeLanguage: 'Change language',
  searchLanguage: 'Search language...',
  languageUpdated: 'Language switched to {lang}.',
  languageLoading: 'Translating the app into {lang}...',
  allLanguagesCount: '{count} languages available',
  voiceTestPhrase: 'AuraRuta active. Voice guidance and road alerts are ready in your language.',
  routeTo: 'Route to',
  needOrigin: 'We need your starting point to calculate the route.',
  addGps: 'Add location / GPS',
  calculatingRoutes: 'Calculating best routes...',
  otherRoute: 'Other route',
  startRoute: 'Start route',
  finishRoute: 'End',
  arrives: 'ETA',
  trafficDelay: '+{m} min traffic',
  toll: 'Toll',
  noAlerts: 'No alerts',
  noActiveAlertsZone: 'No active alerts in this area',
  startingRouteSpeech: 'Starting route to {dest}. {step}',
  inDistance: 'In {d}, ',
  reportAtDistance: '{phrase} {d} ahead.',
  routeStartedToast: 'Route started to {dest}',
  tripSavedToast: 'Trip saved to your history.',
  chooseDestFirst: 'Choose a destination above first.',
  addLocationToStart: 'Add your location or turn on GPS to start.',
  waitForRoute: 'Wait a moment while the route finishes calculating.',
  noRouteFound: 'No route available between these points.',
  routeComputeError: 'Could not calculate the route. Check your connection or pick another destination.',
  routeSwitchedToast: 'New route: {summary}',
  onlyOneRouteToast: 'Only one real route is available here.',
  findingOtherRouteSpeech: 'Searching for another route to {dest}. I will switch in a second.',
  onlyOneRouteSpeech: 'I checked multiple sides, and Google Maps only has this route to {dest} right now.',
  routeAltErrorSpeech: 'I could not check alternate routes right now. Try again in a moment.',
  report: 'Report',
  reportOnRoad: 'Report on the road',
  reportSubtitle: 'One tap to alert nearby drivers in real time',
  connectGoogleToReport: 'Connect your Google account to post and confirm live alerts.',
  myCurrentGps: 'My current GPS',
  mapCenter: 'Map center',
  quickReport: 'Quick report (1 tap)',
  moreAlerts: 'More road alerts',
  fuelType: 'Fuel type',
  fuelPriceLabel: 'Observed price (liter or gallon)',
  radarLimitLabel: 'Speed camera limit (optional, km/h)',
  briefNote: 'Short note (optional)',
  notePlaceholder: 'e.g. Right lane, heading north...',
  publishReport: 'Post report',
  reportedToast: '{label} reported on the map.',
  stillThere: 'Still there',
  notThere: 'Not there',
  distance: 'Distance',
  approx: 'Approx.',
  speedLimit: 'Limit',
  rep_police: 'Police / Checkpoint',
  rep_police_short: 'Police',
  rep_police_desc: 'Patrol or police checkpoint on the road',
  rep_police_voice: 'Attention, police reported ahead.',
  rep_radar: 'Speed camera / Radar',
  rep_radar_short: 'Radar',
  rep_radar_desc: 'Fixed or mobile speed camera',
  rep_radar_voice: 'Attention, speed camera ahead. Check your speed.',
  rep_traffic: 'Heavy traffic',
  rep_traffic_short: 'Traffic',
  rep_traffic_desc: 'Heavy congestion or stopped line',
  rep_traffic_voice: 'Heavy traffic reported on your route.',
  rep_hazard: 'Road hazard',
  rep_hazard_short: 'Hazard',
  rep_hazard_desc: 'Object, spill, animals, or unexpected hazard',
  rep_hazard_voice: 'Caution, road hazard reported ahead.',
  rep_accident: 'Accident',
  rep_accident_short: 'Accident',
  rep_accident_desc: 'Collision or vehicle incident',
  rep_accident_voice: 'Attention, accident reported ahead. Slow down.',
  rep_pothole: 'Pothole',
  rep_pothole_short: 'Pothole',
  rep_pothole_desc: 'Deep pothole or damaged pavement',
  rep_pothole_voice: 'Caution, pothole reported ahead.',
  rep_roadwork: 'Roadwork',
  rep_roadwork_short: 'Roadwork',
  rep_roadwork_desc: 'Construction work or partial detour',
  rep_roadwork_voice: 'Roadwork reported ahead.',
  rep_closed: 'Road closed',
  rep_closed_short: 'Closed',
  rep_closed_desc: 'Blocked street or full closure',
  rep_closed_voice: 'Attention, road closed ahead. Consider another route.',
  rep_stopped_vehicle: 'Stopped vehicle',
  rep_stopped_vehicle_short: 'Stopped',
  rep_stopped_vehicle_desc: 'Broken-down car or truck on lane or shoulder',
  rep_stopped_vehicle_voice: 'Caution, stopped vehicle ahead.',
  rep_fuel: 'Fuel price',
  rep_fuel_short: 'Fuel',
  rep_fuel_desc: 'Share the current price at this station',
  rep_fuel_voice: 'Fuel station reported near you.',
  veh_auto: 'Car',
  veh_moto: 'Moto',
  veh_bici: 'Bike',
  veh_pie: 'Walk',
  tab_saved: 'Saved',
  tab_filters: 'Filters',
  tab_stats: 'Trip',
  tab_settings: 'Settings',
  tab_privacy: 'Privacy',
  tab_copilot: 'AI',
  hdr_saved: 'Favorites & history',
  hdr_filters: 'Map & alert filters',
  hdr_stats: 'Trip statistics',
  hdr_settings: 'Settings, language & audio',
  hdr_privacy: 'Privacy & security',
  hdr_copilot: 'Copilot mode',
  saveCurrentOrDest: 'Save current location or destination',
  syncGoogle: 'Sync with Google',
  home: 'Home',
  work: 'Work',
  place: 'Place',
  customNamePlaceholder: 'Custom name (optional)',
  saveMyGps: 'Save my GPS',
  addGpsLocation: 'Add GPS location',
  saveDest: 'Save destination',
  favoritePlaces: 'Favorite places ({n})',
  noFavorites: 'No favorites saved yet. Add Home, Work, or frequent places above.',
  routeHistory: 'Route history ({n})',
  noHistory: 'Completed trips will appear here automatically.',
  liveTrafficLayer: 'Live traffic layer',
  liveTrafficDesc: 'Real road congestion from the map',
  visibleAlerts: 'Visible community alerts',
  showAll: 'Show all',
  hideAll: 'Hide all',
  activeCount: '{n} active',
  tripInProgress: 'Trip in progress',
  currentSession: 'Current session',
  avgSpeed: 'Average speed',
  distTraveled: 'Distance traveled',
  tripTime: 'Trip time',
  estFuelSaved: 'Estimated savings',
  activeVehicle: 'Active vehicle',
  totalHistory: 'Total history:',
  totalSaved: 'Total saved:',
  appearance: 'Map & panel appearance',
  themeAuto: 'Auto',
  themeLight: 'Day',
  themeDark: 'Night',
  appLanguage: 'App & voice language',
  appLanguageDesc: 'Changes menus, map, microphone and spoken voice',
  voiceVolume: 'Voice volume',
  muted: 'Muted',
  testVoice: 'Test',
  alertRadius: 'Voice alert radius',
  manualSpeedLimit: 'Manual speed limit warning',
  routePrefs: 'Route preferences',
  avoidTolls: 'Avoid tolls',
  avoidHighways: 'Avoid highways',
  avoidFerries: 'Avoid ferries',
  christmasMode: 'Realistic Christmas Mode',
  christmasDesc: 'Soft snow, pines and lights without blocking navigation',
  signInToSync: 'Sign in to sync favorites and post community reports.',
  privacyDesc: 'Your live GPS location is processed locally on your device and never shown to others.',
  gpsRevocable: 'Revocable GPS location',
  currentStatus: 'Current status:',
  pause: 'Pause',
  resume: 'Resume',
  savedPermLocation: 'Saved permanent location',
  noSavedLocationYet: 'No fixed location yet',
  change: 'Change',
  reportsNoPii: 'Anonymous reports',
  reportsNoPiiDesc: 'Public alerts never include your email, phone, or personal route.',
  clearLocalCache: 'Clear local cache',
  clearLocalCacheDesc: 'Clears favorites and history saved on this device',
  clear: 'Clear',
  copilotSubtitle: 'AuraRuta smart route copilot',
  copilotBody: 'This space is reserved for the voice copilot with smart route assistance: anticipating traffic detours, explaining options naturally, and prioritizing safer routes for your vehicle.',
  sofiaName: 'Sofia',
  sofiaReady: 'Ready to guide your route.',
  sofiaGreeting: 'Hi, I am Sofia. When you start your route I will read every turn and alert aloud.',
  sofiaChip: 'Sofia · Voice',
  showSofia: 'Show Sofia',
  listening: 'Listening...',
  speaking: 'Speaking...',
  routeAssistant: 'Route assistant',
  listenPrompt: 'Listening... tell me what you need',
  repeat: 'Repeat',
  allowMic: 'Allow microphone',
  writePlaceholder: 'Type to read aloud...',
  micBlocked: 'Microphone blocked. Tap Allow microphone or use text.',
  micNoSpeech: 'Did not hear you. Tap the mic and speak closer.',
  micBusy: 'Microphone busy or unavailable. Use the text button.',
  micRetry: 'Could not hear clearly. Please try again.',
  micTimeout: 'Microphone timed out. Tap to speak again.',
  micUnavailable: 'Could not open microphone here. Type your message instead.',
  understoodPrefix: 'Got it, you said: {q}.',
  nextStepPrefix: 'Next step: {step}',
  heardPrefix: 'I heard: {q}.',
  muteVoice: 'Mute voice',
  unmuteVoice: 'Unmute voice',
  pickOnMapBanner: 'Tap any point on the map to set your location',
  trafficShownToast: 'Traffic layer enabled.',
  trafficHiddenToast: 'Traffic layer hidden.',
  fixedPoint: 'Fixed point',
  returnToCar: 'Back to car',
  fixedPointLocked: 'Locked on car',
  fixedPointFree: 'Go to car',
  fixedPointToast: 'Centered on your car (Fixed point).',
};

// Built-in instant dictionaries for top global languages (100% offline-ready)
const BUILTIN_DICTS: Record<string, TranslationDict> = {
  es: BASE_STRINGS,
  en: EN_DICT,
  pt: {
    searchPlaceholder: 'Buscar endereço ou lugar...',
    routeTo: 'Rota para',
    otherRoute: 'Outra rota',
    startRoute: 'Iniciar rota',
    finishRoute: 'Finalizar',
    report: 'Reportar',
    protected: 'Protegido',
    aiSoon: 'IA — Em breve',
    signIn: 'Entrar',
    signOut: 'Sair',
    language: 'Idioma',
    changeLanguage: 'Mudar idioma',
    searchLanguage: 'Buscar idioma...',
    languageUpdated: 'Idioma alterado para {lang}.',
    voiceTestPhrase: 'AuraRuta ativo. Instruções por voz e alertas configurados em português.',
    tab_saved: 'Salvos',
    tab_filters: 'Filtros',
    tab_stats: 'Viagem',
    tab_settings: 'Ajustes',
    tab_privacy: 'Privacidade',
    tab_copilot: 'IA',
    hdr_settings: 'Ajustes, idioma e áudio',
    appLanguage: 'Idioma do app e voz',
    appLanguageDesc: 'Altera menus, mapa, microfone e voz falada',
    voiceVolume: 'Volume da voz',
    testVoice: 'Testar',
    avoidTolls: 'Evitar pedágios',
    avoidHighways: 'Evitar rodovias',
    avoidFerries: 'Evitar balsas',
    themeAuto: 'Auto',
    themeLight: 'Dia',
    themeDark: 'Noite',
    veh_auto: 'Carro',
    veh_moto: 'Moto',
    veh_bici: 'Bike',
    veh_pie: 'A pé',
    rep_police_short: 'Polícia',
    rep_police_voice: 'Atenção, polícia reportada à frente.',
    rep_radar_short: 'Radar',
    rep_radar_voice: 'Atenção, radar de velocidade à frente.',
    rep_traffic_short: 'Trânsito',
    rep_traffic_voice: 'Trânsito intenso reportado no seu caminho.',
    rep_hazard_short: 'Perigo',
    rep_accident_short: 'Acidente',
    rep_pothole_short: 'Buraco',
    rep_roadwork_short: 'Obras',
    rep_closed_short: 'Fechada',
    rep_fuel_short: 'Combustível',
    startingRouteSpeech: 'Iniciando rota para {dest}. {step}',
    sofiaGreeting: 'Olá, eu sou a Sofia. Ao iniciar sua rota vou ler cada curva e alerta em voz alta.',
    sofiaReady: 'Pronta para guiar sua rota.',
    repeat: 'Repetir',
    listening: 'Ouvindo...',
    speaking: 'Falando...',
    stillThere: 'Ainda está lá',
    notThere: 'Não está mais',
  },
  fr: {
    searchPlaceholder: 'Rechercher une adresse ou un lieu...',
    routeTo: 'Itinéraire vers',
    otherRoute: 'Autre route',
    startRoute: 'Démarrer',
    finishRoute: 'Terminer',
    report: 'Signaler',
    protected: 'Protégé',
    aiSoon: 'IA — Bientôt',
    signIn: 'Connexion',
    signOut: 'Déconnexion',
    language: 'Langue',
    changeLanguage: 'Changer de langue',
    searchLanguage: 'Rechercher une langue...',
    languageUpdated: 'Langue changée en {lang}.',
    voiceTestPhrase: 'AuraRuta actif. Le guidage vocal et les alertes sont prêts en français.',
    tab_saved: 'Favoris',
    tab_filters: 'Filtres',
    tab_stats: 'Trajet',
    tab_settings: 'Réglages',
    tab_privacy: 'Vie privée',
    tab_copilot: 'IA',
    hdr_settings: 'Réglages, langue et audio',
    appLanguage: "Langue de l'app et voix",
    appLanguageDesc: 'Change menus, carte, micro et voix parlée',
    voiceVolume: 'Volume de la voix',
    testVoice: 'Tester',
    avoidTolls: 'Éviter les péages',
    avoidHighways: 'Éviter les autoroutes',
    avoidFerries: 'Éviter les ferries',
    themeAuto: 'Auto',
    themeLight: 'Jour',
    themeDark: 'Nuit',
    veh_auto: 'Voiture',
    veh_moto: 'Moto',
    veh_bici: 'Vélo',
    veh_pie: 'À pied',
    rep_police_short: 'Police',
    rep_police_voice: 'Attention, police signalée plus loin.',
    rep_radar_short: 'Radar',
    rep_radar_voice: 'Attention, radar de vitesse devant vous.',
    rep_traffic_short: 'Trafic',
    rep_traffic_voice: 'Trafic dense signalé sur votre itinéraire.',
    startingRouteSpeech: "Démarrage de l'itinéraire vers {dest}. {step}",
    sofiaGreeting: 'Bonjour, je suis Sofia. Je vous guiderai à voix haute à chaque virage.',
    sofiaReady: 'Prête à vous guider.',
    repeat: 'Répéter',
    listening: 'Écoute...',
    speaking: 'Parle...',
  },
  de: {
    searchPlaceholder: 'Adresse oder Ort suchen...',
    routeTo: 'Route nach',
    otherRoute: 'Andere Route',
    startRoute: 'Starten',
    finishRoute: 'Beenden',
    report: 'Melden',
    protected: 'Geschützt',
    aiSoon: 'KI — Bald',
    signIn: 'Anmelden',
    signOut: 'Abmelden',
    language: 'Sprache',
    changeLanguage: 'Sprache ändern',
    searchLanguage: 'Sprache suchen...',
    languageUpdated: 'Sprache auf {lang} geändert.',
    voiceTestPhrase: 'AuraRuta aktiv. Sprachführung und Warnungen sind auf Deutsch bereit.',
    tab_saved: 'Gespeichert',
    tab_filters: 'Filter',
    tab_stats: 'Fahrt',
    tab_settings: 'Einstellungen',
    tab_privacy: 'Datenschutz',
    tab_copilot: 'KI',
    hdr_settings: 'Einstellungen, Sprache & Audio',
    appLanguage: 'App- und Sprachsprache',
    voiceVolume: 'Sprachlautstärke',
    testVoice: 'Testen',
    startingRouteSpeech: 'Route nach {dest} gestartet. {step}',
    sofiaGreeting: 'Hallo, ich bin Sofia. Ich lese dir jede Abzweigung und Warnung laut vor.',
    repeat: 'Wiederholen',
    listening: 'Hört zu...',
    speaking: 'Spricht...',
  },
  it: {
    searchPlaceholder: 'Cerca indirizzo o luogo...',
    routeTo: 'Percorso verso',
    otherRoute: 'Altra strada',
    startRoute: 'Avvia',
    finishRoute: 'Termina',
    report: 'Segnala',
    protected: 'Protetto',
    signIn: 'Accedi',
    signOut: 'Esci',
    language: 'Lingua',
    changeLanguage: 'Cambia lingua',
    searchLanguage: 'Cerca lingua...',
    languageUpdated: 'Lingua impostata su {lang}.',
    voiceTestPhrase: 'AuraRuta attivo. Guida vocale e avvisi pronti in italiano.',
    tab_saved: 'Salvati',
    tab_filters: 'Filtri',
    tab_stats: 'Viaggio',
    tab_settings: 'Impostazioni',
    tab_privacy: 'Privacy',
    tab_copilot: 'IA',
    hdr_settings: 'Impostazioni, lingua e audio',
    startingRouteSpeech: 'Avvio del percorso verso {dest}. {step}',
    repeat: 'Ripeti',
    listening: 'Ascolto...',
    speaking: 'Parlando...',
  },
  'zh-CN': {
    searchPlaceholder: '搜索地址或地点...',
    routeTo: '前往路线',
    otherRoute: '其他路线',
    startRoute: '开始导航',
    finishRoute: '结束',
    report: '上报',
    protected: '已保护',
    signIn: '登录',
    signOut: '退出',
    language: '语言',
    changeLanguage: '切换语言',
    searchLanguage: '搜索语言...',
    languageUpdated: '语言已切换为 {lang}。',
    voiceTestPhrase: 'AuraRuta 已启动，语音导航和路况提醒已切换为中文。',
    tab_saved: '收藏',
    tab_filters: '筛选',
    tab_stats: '行程',
    tab_settings: '设置',
    tab_privacy: '隐私',
    tab_copilot: 'AI',
    hdr_settings: '设置、语言与音频',
    startingRouteSpeech: '开始前往 {dest}。{step}',
    repeat: '重复',
    listening: '聆听中...',
    speaking: '播报中...',
  },
  ja: {
    searchPlaceholder: '住所や場所を検索...',
    routeTo: 'ルート先',
    otherRoute: '別ルート',
    startRoute: 'ナビ開始',
    finishRoute: '終了',
    report: '報告',
    protected: '保護済み',
    signIn: 'ログイン',
    signOut: 'ログアウト',
    language: '言語',
    changeLanguage: '言語を変更',
    searchLanguage: '言語を検索...',
    languageUpdated: '言語を {lang} に変更しました。',
    voiceTestPhrase: 'AuraRuta が有効です。日本語の音声案内と警告の準備ができました。',
    tab_saved: '保存済み',
    tab_filters: 'フィルター',
    tab_stats: '走行',
    tab_settings: '設定',
    tab_privacy: 'プライバシー',
    tab_copilot: 'AI',
    hdr_settings: '設定・言語・音声',
    startingRouteSpeech: '{dest} への案内を開始します。{step}',
    repeat: 'もう一度',
    listening: '聞き取り中...',
    speaking: '案内中...',
  },
  ko: {
    searchPlaceholder: '주소 또는 장소 검색...',
    routeTo: '경로 목적지',
    otherRoute: '다른 경로',
    startRoute: '안내 시작',
    finishRoute: '종료',
    report: '제보',
    protected: '보호됨',
    signIn: '로그인',
    signOut: '로그아웃',
    language: '언어',
    changeLanguage: '언어 변경',
    searchLanguage: '언어 검색...',
    languageUpdated: '언어가 {lang}(으)로 변경되었습니다.',
    voiceTestPhrase: 'AuraRuta가 활성화되었습니다. 한국어 음성 안내가 준비되었습니다.',
    tab_saved: '저장됨',
    tab_filters: '필터',
    tab_stats: '주행',
    tab_settings: '설정',
    tab_privacy: '개인정보',
    tab_copilot: 'AI',
    hdr_settings: '설정, 언어 및 오디오',
    startingRouteSpeech: '{dest}(으)로 경로 안내를 시작합니다. {step}',
    repeat: '반복',
    listening: '듣는 중...',
    speaking: '말하는 중...',
  },
  ar: {
    searchPlaceholder: 'ابحث عن عنوان أو مكان...',
    routeTo: 'الطريق إلى',
    otherRoute: 'طريق آخر',
    startRoute: 'ابدأ الرحلة',
    finishRoute: 'إنهاء',
    report: 'إبلاغ',
    protected: 'محمي',
    signIn: 'تسجيل الدخول',
    signOut: 'خروج',
    language: 'اللغة',
    changeLanguage: 'تغيير اللغة',
    searchLanguage: 'ابحث عن لغة...',
    languageUpdated: 'تم تغيير اللغة إلى {lang}.',
    voiceTestPhrase: 'تطبيق AuraRuta جاهز. التوجيه الصوتي والتنبيهات مفعّلة باللغة العربية.',
    tab_saved: 'المحفوظات',
    tab_filters: 'التصفية',
    tab_stats: 'الرحلة',
    tab_settings: 'الإعدادات',
    tab_privacy: 'الخصوصية',
    tab_copilot: 'الذكاء',
    hdr_settings: 'الإعدادات واللغة والصوت',
    startingRouteSpeech: 'بدء المسار إلى {dest}. {step}',
    repeat: 'إعادة',
    listening: 'أستمع...',
    speaking: 'يتحدث...',
  },
  ru: {
    searchPlaceholder: 'Поиск адреса или места...',
    routeTo: 'Маршрут до',
    otherRoute: 'Другой путь',
    startRoute: 'Поехали',
    finishRoute: 'Завершить',
    report: 'Сообщить',
    protected: 'Защищено',
    signIn: 'Войти',
    signOut: 'Выйти',
    language: 'Язык',
    changeLanguage: 'Сменить язык',
    searchLanguage: 'Поиск языка...',
    languageUpdated: 'Язык изменён на {lang}.',
    voiceTestPhrase: 'AuraRuta активен. Голосовые подсказки и предупреждения готовы на русском языке.',
    tab_saved: 'Сохранённые',
    tab_filters: 'Фильтры',
    tab_stats: 'Поездка',
    tab_settings: 'Настройки',
    tab_privacy: 'Приватность',
    tab_copilot: 'ИИ',
    hdr_settings: 'Настройки, язык и звук',
    startingRouteSpeech: 'Начинаю маршрут до {dest}. {step}',
    repeat: 'Повторить',
    listening: 'Слушаю...',
    speaking: 'Говорю...',
  },
  hi: {
    searchPlaceholder: 'पता या स्थान खोजें...',
    routeTo: 'मार्ग गंतव्य',
    otherRoute: 'दूसरा रास्ता',
    startRoute: 'शुरू करें',
    finishRoute: 'समाप्त',
    report: 'रिपोर्ट',
    protected: 'सुरक्षित',
    signIn: 'साइन इन',
    signOut: 'साइन आउट',
    language: 'भाषा',
    changeLanguage: 'भाषा बदलें',
    searchLanguage: 'भाषा खोजें...',
    languageUpdated: 'भाषा बदलकर {lang} कर दी गई।',
    voiceTestPhrase: 'AuraRuta सक्रिय है। हिंदी में वॉयस नेविगेशन तैयार है।',
    tab_saved: 'सहेजे गए',
    tab_filters: 'फ़िल्टर',
    tab_stats: 'यात्रा',
    tab_settings: 'सेटिंग्स',
    tab_privacy: 'गोपनीयता',
    tab_copilot: 'AI',
    hdr_settings: 'सेटिंग्स, भाषा और ऑडियो',
    startingRouteSpeech: '{dest} के लिए रास्ता शुरू हो रहा है। {step}',
    repeat: 'दोहराएं',
    listening: 'सुन रहा हूँ...',
    speaking: 'बोल रहा हूँ...',
  },
};

const CACHE_PREFIX = 'auraruta_i18n_v31_';
const LANG_STORAGE_KEY = 'auraruta_lang_v31';
const SEPARATOR = '\n[[[SEP]]]\n';
const ALL_KEYS = Object.keys(BASE_STRINGS) as I18nKey[];

export function loadSavedLanguageCode(): string {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved) return getLanguageOption(saved).code;
  } catch {
    // ignore
  }
  return 'es';
}

export function saveLanguageCode(code: string): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, code);
  } catch {
    // ignore
  }
}

export function getBuiltinDict(code: string): TranslationDict {
  const opt = getLanguageOption(code);
  if (opt.code === 'es' || opt.code.startsWith('es-')) return BASE_STRINGS;
  if (opt.code === 'en' || opt.code.startsWith('en-')) return EN_DICT;
  const base = opt.code.split('-')[0];
  return BUILTIN_DICTS[opt.code] ?? BUILTIN_DICTS[base] ?? {};
}

export function loadCachedTranslations(code: string): TranslationDict {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + code);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as TranslationDict;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCachedTranslations(code: string, dict: TranslationDict): void {
  try {
    localStorage.setItem(CACHE_PREFIX + code, JSON.stringify(dict));
  } catch {
    // ignore quota
  }
}

async function translateBatchViaPublicEndpoint(
  texts: string[],
  targetLang: string
): Promise<string[] | null> {
  if (texts.length === 0) return [];
  const joined = texts.join(SEPARATOR);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(joined)}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const combined = (data[0] as Array<unknown>)
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('');
    const parts = combined.split(/\s*\[\[\[SEP\]\]\]\s*/);
    if (parts.length !== texts.length) {
      return null;
    }
    return parts.map((p, idx) => p.trim() || texts[idx]);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Translates any missing UI keys into ANY of the 120+ world languages using
 * batched dynamic translation, cached permanently in localStorage.
 */
export async function ensureLanguageBundle(code: string): Promise<TranslationDict> {
  const opt = getLanguageOption(code);
  if (opt.code === 'es' || opt.code.startsWith('es-')) return BASE_STRINGS;
  if (opt.code === 'en' || opt.code.startsWith('en-')) return EN_DICT;

  const builtin = getBuiltinDict(opt.code);
  const cached = loadCachedTranslations(opt.code);
  const merged: TranslationDict = { ...builtin, ...cached };

  const missingKeys = ALL_KEYS.filter((k) => !merged[k]);
  if (missingKeys.length === 0) return merged;

  const targetCode = opt.code.split('-')[0] === 'zh' ? opt.code : opt.code.split('-')[0];

  // Translate in small reliable batches (~30 strings per request)
  const chunkSize = 30;
  let updated = false;
  for (let i = 0; i < missingKeys.length; i += chunkSize) {
    const sliceKeys = missingKeys.slice(i, i + chunkSize);
    const sourceTexts = sliceKeys.map((k) => EN_DICT[k]);
    const translated = await translateBatchViaPublicEndpoint(sourceTexts, targetCode);
    if (translated) {
      sliceKeys.forEach((k, idx) => {
        if (translated[idx]) {
          merged[k] = translated[idx];
          updated = true;
        }
      });
    } else {
      // Try single fallback query per chunk if separator got altered by a rare language
      for (let j = 0; j < sliceKeys.length; j += 10) {
        const subKeys = sliceKeys.slice(j, j + 10);
        const subTranslated = await translateBatchViaPublicEndpoint(
          subKeys.map((k) => EN_DICT[k]),
          targetCode
        );
        if (!subTranslated) break;
        subKeys.forEach((k, idx) => {
          if (subTranslated[idx]) {
            merged[k] = subTranslated[idx];
            updated = true;
          }
        });
      }
    }
  }

  if (updated) {
    saveCachedTranslations(opt.code, merged);
  }
  return merged;
}

/**
 * Translate a free-form dynamic sentence (like a spoken reply) into the target language.
 * Falls back immediately to the input text when offline or when target is Spanish/English.
 */
export async function translateTextLive(text: string, targetLangCode: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return clean;
  const opt = getLanguageOption(targetLangCode);
  if (opt.code === 'es' || opt.code.startsWith('es-')) return clean;

  const targetCode = opt.code.split('-')[0] === 'zh' ? opt.code : opt.code.split('-')[0];
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetCode
  )}&dt=t&q=${encodeURIComponent(clean)}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return clean;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return clean;
    const combined = (data[0] as Array<unknown>)
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return combined || clean;
  } catch {
    return clean;
  } finally {
    window.clearTimeout(timer);
  }
}

export function interpolate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : `{${key}}`
  );
}

export function resolveString(
  langCode: string,
  dict: TranslationDict,
  key: I18nKey,
  vars?: Record<string, string | number>
): string {
  const opt = getLanguageOption(langCode);
  const raw =
    dict[key] ??
    (opt.code === 'es' || opt.code.startsWith('es-') ? BASE_STRINGS[key] : EN_DICT[key]) ??
    BASE_STRINGS[key];
  return interpolate(raw, vars);
}
