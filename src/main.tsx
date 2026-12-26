import { createRoot } from 'react-dom/client';
import { ApkAuthRelay } from './components/ApkAuthRelay.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './lib/i18nContext.tsx';
import App from './App.tsx';
import './index.css';

// Tier 1 Google Maps Platform quota & auth failure listener
(window as unknown as Record<string, unknown>).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

const isApkAuthRelay =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('apk_auth') === '1';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <LanguageProvider>
      {isApkAuthRelay ? <ApkAuthRelay /> : <App />}
    </LanguageProvider>
  </ErrorBoundary>
);
