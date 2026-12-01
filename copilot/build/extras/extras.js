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

// Wait (up to 10 s) for a node the base page builds after load.
function whenReady(find, start, label) {
  const t0 = performance.now();
  const tick = () => {
    const el = find();
    if (el) return start(el);
    if (performance.now() - t0 > 10000) return console.warn(`masarExtras: ${label} not found, add-on skipped`);
    requestAnimationFrame(tick);
  };
  tick();
}

whenReady(() => document.querySelector('.observed-mode select'), (select) => {
  layout = initLayout(select, emit);
  initBottomRow();
  emit(select.value); // the page may already have left the default mode
}, 'mode select');
