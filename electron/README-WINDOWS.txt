AuraRuta para Windows (.exe)
=============================

Este paquete contiene el contenedor de escritorio Electron oficial de AuraRuta
listo para generar dos ejecutables de Windows x64:

1. AuraRuta-Setup.exe     -> Instalador clásico (permite elegir carpeta, crea acceso directo en Escritorio y Menú Inicio).
2. AuraRuta-Portable.exe  -> Versión portable (no requiere instalación, se abre con doble clic).

Cómo se compila automáticamente en GitHub:
- Al sincronizar el proyecto con GitHub (rama main o master), se ejecuta el flujo
  .github/workflows/build-exe.yml en un servidor Windows (windows-latest).
- Cuando termina (~3 a 5 minutos), ambos .exe quedan publicados en:
  * GitHub -> Pestaña "Releases" (etiqueta windows-latest)
  * GitHub -> Pestaña "Actions" -> "Compilar AuraRuta Windows (.exe)" -> Artifacts

Compilar manualmente en tu PC (opcional):
1. Instala Node.js 20 o 22.
2. En la raíz del proyecto ejecuta: npm run build
3. Copia todo el contenido de dist/ dentro de electron/www/
4. Dentro de electron/ ejecuta:
   npm install
   npm run build:win
5. Encontrarás AuraRuta-Setup.exe y AuraRuta-Portable.exe en electron/release/
