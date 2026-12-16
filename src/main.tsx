import './boot';
import { createRoot } from 'react-dom/client';
import './global.css';
import { App, prefetchScreens } from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { registerServiceWorker } from './pwa';
import { store } from './data/hooks';
import { effectiveLang, loadLang } from './i18n';
import { holdScene, sceneClear } from './ui/sceneGate';
import './data/cloud';   // optional account sync: starts watching the save and the login
import './bootDone';

const root = createRoot(document.getElementById('root')!);
if (!store.getState().user.onboarded) holdScene('onboarding');   // (the onboarding's scene is all loaded before the splash goes: Onboarding.tsx lets go)
const path = location.pathname;

// Dev-only tools (UI kit, sprite atlas with uploads) are loaded dynamically and never ship in production builds.
if (import.meta.env.DEV && path.startsWith('/kit')) import('./pages/Kit').then(m => root.render(<m.Kit />));
else if (import.meta.env.DEV && path.startsWith('/urgency')) import('./pages/UrgencyLab').then(m => root.render(<m.UrgencyLab />));
else if (import.meta.env.DEV && path.startsWith('/anim')) import('./pages/AnimLab').then(m => root.render(<m.AnimLab />));
else if (import.meta.env.DEV && path.startsWith('/atlas')) import('./pages/Atlas').then(m => root.render(<m.Atlas />));
else {   // the saved language (Latin or Polish are separate small chunks) is in before the first screen, so nothing flashes in English
  const st = store.getState();
  void loadLang(effectiveLang(st.settings.language, st.stats.totalTasksCompleted)).finally(() => root.render(<ErrorBoundary><App /></ErrorBoundary>));
}

registerServiceWorker();

// a long press (or right click) on a picture must not offer "open image in new tab" or "download": the sprites are part of the game, not content
document.addEventListener('contextmenu', e => { const t = e.target; if (t instanceof HTMLImageElement || t instanceof HTMLCanvasElement) e.preventDefault(); });
document.addEventListener('dragstart', e => { if (e.target instanceof HTMLImageElement || (e.target instanceof Element && e.target.closest('.scope-layer'))) e.preventDefault(); });

// the splash sits beside #root so it can fade out: once its intro has had time to play (it starts when the font is ready), fade it away
requestAnimationFrame(() => requestAnimationFrame(() => {
  window.__splash?.('Bóbr is ready. Slap the tail!', 'first screen drawn');
  const el = document.getElementById('splash');
  if (!el) return;
  const leave = () => { el.classList.add('out'); setTimeout(() => el.remove(), 500); };
  const leaveWhenLoaded = () => { void sceneClear(20000).then(leave); };
  const started = Number(el.dataset.t);
  if (started) setTimeout(leaveWhenLoaded, Math.max(0, 1900 - (performance.now() - started)));
  else el.addEventListener('splashready', () => setTimeout(leaveWhenLoaded, 1900), { once: true });
}));
if (!import.meta.env.DEV) prefetchScreens();
