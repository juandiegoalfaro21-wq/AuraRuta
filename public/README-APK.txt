AuraRuta — Paquete listo para convertir ZIP a APK
===================================================

Archivo principal en la raíz del ZIP:
  ./index.html

Recursos incluidos con rutas relativas (./):
  ./assets/                (JavaScript y CSS compilados con Liquid Glass y animaciones)
  ./manifest.json          (Manifiesto de aplicación móvil con íconos y tema)
  ./icon.svg               (Ícono vectorial de AuraRuta)
  ./icon-maskable.svg      (Ícono vectorial adaptable para Android)
  ./icons/icon-192.png     (Ícono PNG 192x192)
  ./icons/icon-512.png     (Ícono PNG 512x512)
  ./icons/icon-maskable-512.png (Ícono adaptable Android 512x512 con margen seguro)
  ./icons/apple-touch-icon.png  (Ícono PNG 180x180)

Configuración recomendada al convertir ZIP a APK:
  - Página de inicio: index.html
  - JavaScript: Habilitado
  - DOM Storage / localStorage: Habilitado (guarda ubicación, favoritos, historial y ajustes)
  - Permisos Android a activar:
      * INTERNET (mapas reales, tráfico en vivo, rutas y alertas comunitarias)
      * ACCESS_FINE_LOCATION y ACCESS_COARSE_LOCATION (GPS real del teléfono)
      * RECORD_AUDIO (dictado por voz en el asistente Sofía)
      * MODIFY_AUDIO_SETTINGS (volumen y voz de navegación)
  - Orientación: Vertical (portrait) o automática
  - Icono de app: icons/icon-512.png
