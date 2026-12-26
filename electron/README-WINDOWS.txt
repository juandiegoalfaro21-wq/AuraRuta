AuraRuta v4.6.0 para Windows (.exe)
====================================

Este paquete contiene el contenedor de escritorio Electron oficial de AuraRuta v4.6.0
listo para generar dos ejecutables de Windows 10/11 x64:

1. AuraRuta-Setup.exe     -> Instalador clásico (permite elegir carpeta, crea acceso directo en Escritorio y Menú Inicio).
2. AuraRuta-Portable.exe  -> Versión portable (no requiere instalación, se abre con doble clic).

Novedades y compatibilidad técnica incluida (v4.6.0):
- Nueva imagen e ícono oficial de AuraRuta en alta definición con diseño luminoso 3D.
- Nuevo cuadro destacado «Volver al carro» (Punto fijo): aparece automáticamente cuando mueves o alejas el mapa para ver toda la zona o revisar hasta dónde llega la ruta; al tocarlo regresas al instante al punto donde vas manejando.
- Mejor adaptación para pantallas grandes y tablets, con movimiento y zoom táctil fluidos.
- Exploración libre del mapa: al alejar o mover el mapa para verlo completo en grande, ya no se regresa solo al punto del carro.
- Selector global de idioma con 123 idiomas del mundo: cambia toda la aplicación, el mapa e indicaciones de Google Maps, el micrófono y la voz hablada de Sofía al instante (incluida orientación RTL).
- Pantallas 1080p, 1440p, 4K y ultrawide con escalado DPI nítido y ventana adaptable (F11 pantalla completa).
- Aceleración gráfica WebGL / Direct3D 11 para GPUs modernas dedicadas e integradas y altas tasas de refresco.
- Soporte para pantallas táctiles, varios monitores, audio inmediato y recuperación automática ante reinicios del controlador gráfico.

Cómo se compila automáticamente en GitHub:
- Al sincronizar el proyecto con GitHub (rama main o master), se ejecuta el flujo
  .github/workflows/build-exe.yml en un servidor Windows (windows-latest).
- Cuando termina (~3 a 5 minutos), ambos .exe quedan publicados en:
  * GitHub -> Pestaña "Releases" (etiqueta windows-latest, AuraRuta Windows v4.6.0)
  * GitHub -> Pestaña "Actions" -> "Compilar AuraRuta Windows (.exe)" -> Artifacts (AuraRuta-Windows-EXE-v4.6.0)

Compilar manualmente en tu PC (opcional):
1. Instala Node.js 20 o 22.
2. En la raíz del proyecto ejecuta: npm run build
3. Copia todo el contenido de dist/ dentro de electron/www/
4. Dentro de electron/ ejecuta:
   npm install
   npm run build:win
5. Encontrarás AuraRuta-Setup.exe y AuraRuta-Portable.exe en electron/release/
