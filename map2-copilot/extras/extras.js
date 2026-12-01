// Entry module for the Map 2 add-ons. Builds window.masarExtras and starts each add-on when its DOM exists.
import { RUNWAY_COLORS, runwayOf } from './theme.mjs';
import { declutter } from './declutter.mjs';
import { initLayout } from './layout.js';
import { initBottomRow } from './bottom-row.js';

const listeners = [];
let mode = 'illustrative';
let layout = null;

const emit = (name) => {
  mode = name;
  listeners.forEach((cb) => cb(name));
};

// Merge: the Copilot adapter (copilot.js runs first) may already have put debugLabelRects here.
window.masarExtras = Object.assign(window.masarExtras || {}, {
  RUNWAY_COLORS,
  runwayOf,
  declutter,
  // Route through the mode select so the original handler, the menu and the callbacks stay in step.
  setMode: (name) => layout?.setMode(name),
  // cb(mode) runs on every change and once now, so late subscribers sync.
  onMode: (cb) => {
    listeners.push(cb);
    cb(mode);
  },
});

// The Copilot adapter sends cp:ready once its data has loaded; remember it for add-ons that load later.
window.addEventListener('cp:ready', () => { window.masarExtras.cpReady = true; }, { once: true });

// Dashboard: loaded on first use (same cache-busting query as this module). Leaving it restores the page.
let dashboard = null;
window.masarExtras.onMode((name) => {
  if (name !== 'dashboard') return dashboard?.then((d) => d.hide(), () => {});
  dashboard ??= import(`./dashboard.js${new URL(import.meta.url).search}`)
    .then((m) => m.mountDashboard(document.getElementById('viewport')))
    .catch((e) => {
      dashboard = null; // let the next visit try again
      throw e;
    });
  dashboard.then((d) => mode === 'dashboard' && d.show())
    .catch((e) => console.warn('masarExtras: dashboard failed to load', e));
});

// Start once the base page has built the mode select. studio.js fires map2ready (and sets window.map2.three) after
// that, however slow the data load is; a frame check covers the select appearing first. Never gives up on a slow load.
const findSelect = () => document.querySelector('.observed-mode select');
let started = false;
function start() {
  const select = findSelect();
  if (started || !select) return false;
  started = true;
  layout = initLayout(select, emit);
  initBottomRow();
  emit(select.value); // the page may already have left the default mode
  return true;
}

if (!start()) {
  const ready = () => start() || console.warn('masarExtras: map2ready fired but the mode select is missing; add-ons skipped');
  if (window.map2?.three) ready();
  else window.addEventListener('map2ready', ready, { once: true });
  const t0 = performance.now();
  const tick = () => {
    if (started || start()) return;
    if (performance.now() - t0 < 120000) requestAnimationFrame(tick);
    else console.warn('masarExtras: mode select not found after 120 s; still waiting for map2ready');
  };
  requestAnimationFrame(tick);
}
