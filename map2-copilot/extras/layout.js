// Layout add-on: Mode menu (with Dashboard), cleanup, settings popover, Sources additions.

const MODE_LABELS = { illustrative: 'Published procedures', scenario: 'Scenario (what-if)' };

// Wording comes only from REVIEWER_ACTIONS.md (spec 6.7). No other claim about Part 156. Shared with dashboard.js.
export const CROSSWALK = [
  ['Masar output', 'CAESP pillar', 'GACAR Part 156', 'What a formal assessment still needs'],
  ['CO₂ per departure, levers', 'GHG emissions', '—', 'a full flight, real masses, a yearly fleet'],
  ['Noise contours, residents (Lden, Lnight, N70, LAmax)', 'Noise', 'The one-day study illustrates the noise-mapping method',
    'a formal noise map for an applicable aerodrome needs a forecast horizon of at least five years; all movements incl. arrivals'],
  ['NOx near the airport (LTO below 3,000 ft)', 'Local air quality', '—', 'nvPM, APU and ground vehicles, measured background (NCEC)'],
];

export const NEXT_STEPS = [
  'Request NCEC station data for 1 Oct 2026.',
  'Request NCM weather.',
  'Define a continuous-climb case for SFAC.',
  'Model nvPM.',
];

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

export function initLayout(select, onChange) {
  document.body.classList.add('mx-clean');
  const api = setupModeMenu(select, onChange);
  setupCleanup();
  setupSettings();
  setupSources();
  return api;
}

function setupModeMenu(select, onChange) {
  const label = select.closest('label');
  const text = [...label.childNodes].find((n) => n.nodeType === 3);
  if (text) text.textContent = 'MODE';
  for (const o of select.options) if (MODE_LABELS[o.value]) o.textContent = MODE_LABELS[o.value];
  const dash = el('option', { value: 'dashboard', textContent: 'Dashboard' });
  const scenario = [...select.options].find((o) => o.value === 'scenario');
  scenario ? scenario.after(dash) : select.append(dash);

  const original = select.onchange;
  let applied = select.value; // last non-dashboard mode the base page knows about
  select.onchange = (e) => {
    const value = select.value;
    // Dashboard never reaches the base handler, so the previous mode's UI and selection stay as they were.
    if (value !== 'dashboard' && value !== applied) {
      applied = value;
      original?.call(select, e);
    }
    onChange(value);
  };
  return {
    setMode(name) {
      if (![...select.options].some((o) => o.value === name)) return console.warn(`masarExtras: unknown mode "${name}"`);
      select.value = name;
      select.onchange();
    },
  };
}

function setupCleanup() {
  const airport = document.getElementById('airport');
  if (airport) airport.title = 'Drag to orbit · right-drag to pan · scroll to zoom';
  // Flight card while a route has started (playing, paused or scrubbed); hidden again once it is back at 0 and stopped.
  const viewport = document.getElementById('viewport');
  const sync = () => {
    const states = window.map2?.getState?.() ?? {};
    viewport?.classList.toggle('mx-flying', Object.values(states).some((s) => s.playing || s.elapsed > 0));
  };
  sync();
  setInterval(sync, 500);
}

function setupSettings() {
  const bar = document.querySelector('.view-controls');
  const altitude = document.querySelector('.altitude-control');
  if (!bar || !altitude) return;
  const gear = el('button', { id: 'mx-settings', title: 'Settings' });
  // Inline SVG, not the "⚙" glyph, which some platforms draw as a colour emoji.
  gear.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  gear.setAttribute('aria-label', 'Settings');
  gear.setAttribute('aria-expanded', 'false');
  const pop = el('div', { className: 'mx-pop', hidden: true }, altitude);
  const toggle = (open) => {
    pop.hidden = !open;
    gear.setAttribute('aria-expanded', String(open));
    gear.classList.toggle('active', open);
  };
  gear.onclick = () => toggle(pop.hidden);
  document.addEventListener('pointerdown', (e) => {
    if (!pop.hidden && !bar.contains(e.target)) toggle(false);
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && toggle(false));
  document.getElementById('focus')?.after(gear);
  bar.append(pop);
}

function setupSources() {
  const links = document.getElementById('source-links');
  if (!links) return;
  const [head, ...rows] = CROSSWALK;
  const table = el('table', { className: 'mx-crosswalk' },
    el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { textContent: h })))),
    el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', { textContent: c }))))));
  links.before(
    el('h3', { textContent: 'Weather' }),
    el('p', { textContent: 'Published-route scenarios are calm air. 1 Oct fuel and air quality use ERA5 wind.' }),
    el('h3', { textContent: 'CAESP and GACA crosswalk' }),
    table,
    el('h3', { textContent: 'Next steps' }),
    el('ul', { className: 'mx-next' }, ...NEXT_STEPS.map((s) => el('li', { textContent: s }))),
  );
}
