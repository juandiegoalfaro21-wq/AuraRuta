'use strict';

const { app, BrowserWindow, session, shell, dialog, screen } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Modern Windows 10/11 compatibility: 1080p/1440p/4K DPI scaling, touchscreens,
// high-refresh-rate displays, next-gen discrete/integrated GPUs (D3D11/ANGLE), and instant audio.
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('use-angle', 'd3d11');
  app.commandLine.appendSwitch('high-dpi-support', '1');
}
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-smooth-scrolling');
app.commandLine.appendSwitch('touch-events', 'enabled');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const ALLOWED_LOCAL_PERMISSIONS = new Set([
  'media',
  'geolocation',
  'clipboard-read',
  'clipboard-sanitized-write',
  'notifications',
  'speaker-selection',
]);

const POPUP_AUTH_HOSTS = [
  'accounts.google.com',
  'firebaseapp.com',
  'web.app',
  'googleapis.com',
];

let localServer = null;
let localOrigin = null;
let mainWindow = null;

function resolveWebRoot() {
  return path.join(__dirname, 'www');
}

function isAuthPopupUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return POPUP_AUTH_HOSTS.some(
      (host) => parsed.hostname === host || parsed.hostname.endsWith('.' + host)
    );
  } catch {
    return false;
  }
}

function startLocalStaticServer(webRoot) {
  return new Promise((resolve, reject) => {
    const resolvedRoot = path.resolve(webRoot);
    const indexPath = path.join(resolvedRoot, 'index.html');
    if (!fs.existsSync(indexPath)) {
      reject(new Error(`No se encontró index.html en ${resolvedRoot}`));
      return;
    }

    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let relPath = decodeURIComponent(reqUrl.pathname);
        if (relPath === '/' || relPath === '') {
          relPath = '/index.html';
        }

        const safePath = path.normalize(path.join(resolvedRoot, relPath));
        if (!safePath.startsWith(resolvedRoot)) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Acceso denegado');
          return;
        }

        let targetFile = safePath;
        if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
          // SPA fallback for client-side paths without file extensions
          if (!path.extname(relPath)) {
            targetFile = indexPath;
          } else {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('No encontrado');
            return;
          }
        }

        const ext = path.extname(targetFile).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        });
        fs.createReadStream(targetFile).pipe(res);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Error interno al leer el recurso local.');
        console.error('Local static server error:', err);
      }
    });

    server.on('error', reject);
    // Ephemeral port on loopback only (127.0.0.1 is a secure context in Chromium)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('No se pudo obtener el puerto local del servidor interno.'));
        return;
      }
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function configurePermissions(allowedOrigin) {
  const defaultSession = session.defaultSession;

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const reqOrigin = details?.requestingUrl || webContents.getURL() || '';
    const isLocal = reqOrigin.startsWith(allowedOrigin);
    if (isLocal && ALLOWED_LOCAL_PERMISSIONS.has(permission)) {
      callback(true);
      return;
    }
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const originToCheck = requestingOrigin || (webContents ? webContents.getURL() : '');
    const isLocal = originToCheck.startsWith(allowedOrigin);
    return isLocal && ALLOWED_LOCAL_PERMISSIONS.has(permission);
  });
}

function computeAdaptiveWindowSize() {
  try {
    const { width: workW, height: workH } = screen.getPrimaryDisplay().workAreaSize;
    // Adapts smoothly from 1080p up to 1440p, 4K, and ultrawide monitors
    const targetW = Math.min(Math.max(Math.round(workW * 0.8), 1120), Math.min(1680, workW));
    const targetH = Math.min(Math.max(Math.round(workH * 0.84), 700), Math.min(1040, workH));
    return {
      width: Math.min(targetW, workW),
      height: Math.min(targetH, workH),
    };
  } catch {
    return { width: 1280, height: 800 };
  }
}

function createMainWindow(startUrl) {
  const iconPath = path.join(__dirname, 'icon.ico');
  const { width, height } = computeAdaptiveWindowSize();

  const win = new BrowserWindow({
    width,
    height,
    minWidth: 900,
    minHeight: 600,
    center: true,
    title: 'AuraRuta v2.0.1 — Navegación GPS y Tráfico en Tiempo Real',
    backgroundColor: '#0b1220',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  win.removeMenu();

  // Keyboard support for F11 fullscreen and Escape exit (useful on 1440p/4K & ultrawide displays)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.key === 'Escape' && win.isFullScreen()) {
      win.setFullScreen(false);
    }
  });

  // Recover smoothly if the renderer crashes (e.g., after a GPU driver reset)
  win.webContents.on('render-process-gone', (_event, details) => {
    console.warn('Renderer process gone:', details?.reason);
    if (!win.isDestroyed() && details?.reason !== 'clean-exit') {
      setTimeout(() => {
        if (!win.isDestroyed()) {
          win.loadURL(startUrl).catch(() => {});
        }
      }, 400);
    }
  });

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          title: 'Iniciar sesión — AuraRuta',
          icon: fs.existsSync(iconPath) ? iconPath : undefined,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
          },
        },
      };
    }

    if (url.startsWith('https://') || url.startsWith('http://')) {
      if (!url.startsWith(localOrigin || '')) {
        shell.openExternal(url).catch(() => {});
        return { action: 'deny' };
      }
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (localOrigin && targetUrl.startsWith(localOrigin)) return;
    if (isAuthPopupUrl(targetUrl)) return;
    event.preventDefault();
    if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
      shell.openExternal(targetUrl).catch(() => {});
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  win.loadURL(startUrl).catch((err) => {
    console.error('Failed to load AuraRuta URL:', err);
    dialog.showErrorBox(
      'Error al abrir AuraRuta',
      'No se pudo cargar la aplicación local. Intenta reinstalar o volver a abrir AuraRuta.'
    );
  });

  return win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.auraruta.desktop');

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const webRoot = resolveWebRoot();
      const started = await startLocalStaticServer(webRoot);
      localServer = started.server;
      localOrigin = started.origin;

      configurePermissions(localOrigin);
      mainWindow = createMainWindow(`${localOrigin}/index.html`);

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0 && localOrigin) {
          mainWindow = createMainWindow(`${localOrigin}/index.html`);
        }
      });
    } catch (err) {
      console.error('Startup error:', err);
      dialog.showErrorBox(
        'No se pudo iniciar AuraRuta',
        err instanceof Error ? err.message : 'Error inesperado al iniciar el escritorio.'
      );
      app.quit();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('will-quit', () => {
    if (localServer) {
      try {
        localServer.close();
      } catch {
        // ignore
      }
      localServer = null;
    }
  });
}
