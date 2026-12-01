// Bottom row: one player pill (left) and one speed pill (right) that drive the hub's published transport
// or the scenario card, depending on the mode. The centre stays free for the Copilot bar (--mx-bar-w).

const SCENARIO_SPEEDS = [10, 30, 60];
const EDGE = 28; // pill offset from the viewport edge
const GAP = 24; // clear space between a pill and the bar

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

const fire = (node, type) => node?.dispatchEvent(new Event(type, { bubbles: true }));

export function initBottomRow() {
  const viewport = document.getElementById('viewport');
  if (!viewport) return console.warn('masarExtras: #viewport not found, bottom row skipped');
  // The pill width comes from --mx-pill-w (extras.css; narrower below 1180 px), so the bar maths follows the same width.
  viewport.style.setProperty('--mx-bar-w', `min(520px, 100% - 2 * (var(--mx-pill-w) + ${EDGE + GAP}px))`);
  document.body.classList.add('mx-bottom');

  const hub = {
    play: document.getElementById('play'),
    restart: document.getElementById('restart'),
    scrub: document.getElementById('scrub'),
    speed: document.getElementById('speed'),
    loop: document.getElementById('loop'),
  };
  const scenario = () => ({
    play: document.querySelector('.scenario-card .primary'),
    restart: document.querySelector('.scenario-transport button:not(.primary)'),
    speed: document.querySelector('.scenario-card select'),
  });

  // Player pill
  const play = el('button', { type: 'button', className: 'mx-play', textContent: '▶ Play' });
  play.setAttribute('aria-label', 'Play or pause');
  const restart = el('button', { type: 'button', className: 'mx-restart', textContent: '↺', title: 'Restart' });
  restart.setAttribute('aria-label', 'Restart');
  const scrub = el('input', { type: 'range', className: 'mx-scrub', min: 0, max: 1000, value: 0 });
  scrub.setAttribute('aria-label', 'Position in the departure');
  const player = el('div', { id: 'mx-player', className: 'mx-pill' }, play, restart, scrub);

  // Speed pill
  const speed = el('select', { className: 'mx-speed-select' });
  speed.setAttribute('aria-label', 'Playback speed');
  const loopBox = el('input', { type: 'checkbox' });
  const loop = el('label', { className: 'mx-loop' }, loopBox, ' Loop');
  const speedPill = el('div', { id: 'mx-speed', className: 'mx-pill' }, speed, loop);

  viewport.append(player, speedPill);

  let mode = 'illustrative';
  const isScenario = () => mode === 'scenario';
  const target = () => (isScenario() ? scenario() : hub);

  play.onclick = () => target().play?.click();
  restart.onclick = () => target().restart?.click();
  scrub.addEventListener('input', () => {
    if (isScenario() || !hub.scrub) return;
    hub.scrub.value = scrub.value;
    fire(hub.scrub, 'input'); // studio.js listens on oninput
  });
  speed.onchange = () => {
    const t = target().speed;
    if (!t) return;
    t.value = speed.value;
    fire(t, 'change');
  };
  loopBox.onchange = () => {
    if (!hub.loop) return;
    hub.loop.checked = loopBox.checked;
    fire(hub.loop, 'change');
  };

  const fillSpeeds = () => {
    const src = target().speed;
    const options = isScenario()
      ? SCENARIO_SPEEDS.map((n) => [String(n), `${n}×`])
      : [...(src?.options ?? [])].map((o) => [o.value, o.textContent]);
    speed.replaceChildren(...options.map(([value, text]) => el('option', { value, textContent: text })));
    if (src) speed.value = src.value;
  };

  // Mirror the live state of the driven controls.
  let observer = null;
  const sync = () => {
    const t = target();
    if (t.play) play.textContent = t.play.textContent;
    if (t.speed && speed.value !== t.speed.value && document.activeElement !== speed) speed.value = t.speed.value;
    if (!isScenario()) {
      if (hub.scrub && document.activeElement !== scrub) scrub.value = hub.scrub.value;
      if (hub.loop) loopBox.checked = hub.loop.checked;
    }
  };
  const watch = () => {
    observer?.disconnect();
    observer = new MutationObserver(sync);
    const t = target();
    if (t.play) observer.observe(t.play, { childList: true, characterData: true, subtree: true });
  };
  // The hub moves #scrub every frame and swaps #loop when the aircraft changes, which a button observer misses.
  setInterval(sync, 250);

  window.masarExtras.onMode((name) => {
    mode = name;
    const live = name === 'illustrative' || name === 'scenario';
    player.hidden = speedPill.hidden = !live;
    document.body.classList.toggle('mx-scenario', name === 'scenario');
    scrub.hidden = loop.hidden = name === 'scenario';
    if (!live) return;
    fillSpeeds();
    watch();
    sync();
  });
}
