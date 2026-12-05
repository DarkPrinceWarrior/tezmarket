import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Keyboard-safe sheets: expose the visible viewport height to CSS (--vvh).
if (typeof window !== 'undefined' && window.visualViewport) {
  const root = document.documentElement;
  const sync = () => root.style.setProperty('--vvh', `${Math.round(window.visualViewport.height)}px`);
  sync();
  window.visualViewport.addEventListener('resize', sync);
}

if (import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {
        // restricted or private context: the app works without the cache
      });
  });
}
