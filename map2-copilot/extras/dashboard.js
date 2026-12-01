// Dashboard mode (spec 6.6, 6.7): a light glass page over #viewport, with lever toggles in the sidebar.
// Lazy-loaded by extras.js the first time Mode = Dashboard. Every figure is modelled and labelled as such.
import { BASIS, buildModel, scale, runwayTable } from './dashboard-model.mjs';
import { CROSSWALK } from './layout.js';

// Load the stylesheet (same cache-busting query as this module) before the module resolves, so nothing flashes.
await new Promise((done) => {
  const href = new URL(`dashboard.css${new URL(import.meta.url).search}`, import.meta.url).href;
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
  link.onload = link.onerror = done;
  document.head.append(link);
});

const NIGHT_SPEC = { shift: [{ share: 0.5, from: 'night', to: 'day' }] };
const PERIODS = [['day', 'Day'], ['month', 'Month'], ['year', 'Year']];
const AIRCRAFT = [['A320', 'A320'], ['A20N', 'A20N'], ['B77W', 'B77W']];
const AIRCRAFT_NAMES = { A320: 'A320', A20N: 'A320neo', B77W: 'B777-300ER' };
const LEVERS = [
  ['fleet', 'Fleet', 'Every A320 flies as an A320neo'],
  ['runway', 'Runway balance', '20% of 34C narrowbodies use 34L, same exit'],
  ['night', 'Night shift', 'Half of the night departures move to the day'],
];
const DECIDERS = [
  ['Runway for the same exit', 'SANS ATC', 'daily'],
  ['Published altitude and speed limits', 'SANS + GACA', 'per AIRAC cycle'],
  ['Night to day schedule', 'Airlines + slots', 'seasonal'],
  ['Fleet renewal', 'Airlines', 'over years'],
];
const VERDICT_CLASS = { '34L better on both': 'l', '34C better on both': 'c', 'fuel vs residents': 'w' };
const LINKS = {
  caesp: 'https://www.icao.int/sites/default/files/environmental-protection/Meetings/2024%20ICAO%20LTAG%20Stocktaking%20Event%20on%20Aviation%20CO%E2%82%82%20Emissions%20Reductions/GACA-CAESP-Implementation_LTAG-Presentation_ICOA-template_20241001.pdf',
  part156: 'https://gaca.gov.sa/-/media/Files/PDF/LawsAndRegulation/Aviation-Safety-and-Environmental-Sustainability/GACAR-Safety-Regulations/Part_156_-_Environmental_Sustainability_Regulations.pdf?as=0&hash=8B08C4C66E47208BF3E60C2976D997CA',
};

// --- formatting: thousands separators, one unit per period (t for a day, kt for a month or a year) ---
const MINUS = '−';
const N0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const N1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = (n) => N0.format(n);
const mass = (kg, period) => {
  if (period === 'day') return `${N0.format(kg / 1e3)} t`;
  const kt = kg / 1e6;
  return `${(kt < 100 ? N1 : N0).format(kt)} kt`;
};
const people = (n) => (n >= 1000 ? `${N1.format(n / 1000)}k` : N0.format(n));
const signed = (n, fmt) => `${n > 0 ? '+' : n < 0 ? MINUS : ''}${fmt(Math.abs(n))}`;
const pct = (share) => `${N0.format(share * 100)}%`;

// Data from index.json goes into innerHTML only through esc().
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

function segmented(label, options, value, onPick) {
  const box = el('div', { className: 'mx-seg', role: 'group' });
  box.setAttribute('aria-label', label);
  const buttons = options.map(([v, text]) => {
    const b = el('button', { type: 'button', textContent: text });
    b.onclick = () => {
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      onPick(v);
    };
    b.setAttribute('aria-pressed', String(v === value));
    return b;
  });
  box.append(...buttons);
  return box;
}

const PAGE = `
<div class="mx-dash-in">
  <div class="mx-hd">
    <div><small>OEJN · DEPARTURES · ILLUSTRATIVE 2025 · MODELLED</small><h2>From numbers to decisions</h2></div>
    <div data-slot="period"></div>
  </div>
  <div class="mx-kpis">
    <div class="mx-card"><small>DEPARTURES</small><b data-v="dep">—</b><em data-v="dep-sub"></em></div>
    <div class="mx-card"><small>FUEL TO 10,000 FT</small><b data-v="fuel">—</b><em data-v="fuel-sub"></em></div>
    <div class="mx-card"><small>CO₂</small><b data-v="co2">—</b><em data-v="co2-sub"></em></div>
    <div class="mx-card"><small>RESIDENTS ≥65 dB PER DEPARTURE</small><b data-v="res">—</b><em data-v="res-sub"></em><em class="mx-base" data-v="res-base"></em></div>
  </div>
  <div class="mx-row mx-row-2">
    <div class="mx-card">
      <div class="mx-t"><span>CO₂ TO 10,000 FT · BASELINE → WITH LEVERS <span data-v="wf-unit"></span></span><span class="mx-tag">Illustrative · modelled</span></div>
      <div class="mx-wf">
        ${['base', 'fleet', 'runway', 'night', 'result'].map((k) => `<div class="mx-wf-col"><div class="mx-wf-bar mx-wf-${k}" data-bar="${k}"><i data-v="wf-${k}"></i></div></div>`).join('')}
      </div>
      <div class="mx-wf-x"><span>Baseline</span><span>Fleet</span><span>Runway</span><span>Night shift</span><span>Result</span></div>
      <p class="mx-note">Night shift moves noise to a less harmful time; it saves no fuel.</p>
    </div>
    <div class="mx-card mx-goal">
      <div class="mx-t"><span>SANS GOAL · −30% CO₂ BY 2032</span></div>
      <div class="mx-ring" data-v="ring"><div><b data-v="ring-pct">—</b><small>of the 30% cut</small></div></div>
      <p class="mx-goal-cut" data-v="ring-cut"></p>
      <p class="mx-note">Modelled potential of these levers for the climb phase at OEJN. Not SANS progress.</p>
    </div>
    <div class="mx-card mx-night" data-slot="night" hidden>
      <div class="mx-t"><span>NIGHT SHIFT</span><span class="mx-tag">1 Oct observed day, modelled</span></div>
      <div data-v="night-body"></div>
    </div>
  </div>
  <div class="mx-row mx-row-3">
    <div class="mx-card mx-perdep">
      <div class="mx-t"><span>FUEL PER DEPARTURE · AVERAGE OF 8 EXITS (kg)</span><span class="mx-tag">Modelled</span></div>
      <div class="mx-bars" data-v="perdep"></div>
      <div class="mx-key"><span class="c">34C</span><span class="l">34L</span></div>
    </div>
    <div class="mx-card">
      <div class="mx-t"><span>WHO DECIDES</span></div>
      ${DECIDERS.map(([what, who, when]) => `<div class="mx-who"><span>${what}</span><span><span class="mx-chip">${who}</span><span class="mx-chip o">${when}</span></span></div>`).join('')}
    </div>
  </div>

  <section class="mx-sec">
    <div class="mx-hd">
      <div><small>RUNWAY CHOICE · SAME EXIT, TWO RUNWAYS · ONE DEPARTURE · MODELLED</small><h2>34L always burns less fuel; for A320neo and B777 it puts more residents under noise.</h2></div>
      <div data-slot="aircraft"></div>
    </div>
    <div class="mx-card mx-table-card">
      <table class="mx-tbl">
        <thead><tr><th>EXITS</th><th><i class="c"></i>34C FUEL</th><th><i class="l"></i>34L FUEL</th><th><i class="c"></i>34C RESIDENTS ≥65 dB</th><th><i class="l"></i>34L RESIDENTS ≥65 dB</th><th>TRADE-OFF</th></tr></thead>
        <tbody data-v="runway-rows"></tbody>
      </table>
      <p class="mx-note">Most exits share the first ~31 NM, where the climb to 10,000 ft ends, so their numbers match.</p>
    </div>
  </section>

  <section class="mx-sec">
    <div class="mx-hd"><div><small>FRAMEWORKS</small><h2>CAESP and GACA crosswalk</h2></div></div>
    <div class="mx-card mx-table-card">
      <table class="mx-tbl mx-cw">
        <thead><tr>${CROSSWALK[0].map((h) => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${CROSSWALK.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
  </section>

  <footer class="mx-foot" data-v="foot"></footer>
</div>`;

export function mountDashboard(host) {
  const state = { period: 'year', aircraft: 'A320', levers: { fleet: true, runway: true, night: false } };
  let index = null;
  let loadError = null;
  let night = null; // { kpis } once the engine has run, or { error }

  // --- main page ---
  const page = el('section', { className: 'mx-dash' });
  page.setAttribute('aria-label', 'Dashboard: the year at a glance');
  page.innerHTML = PAGE;
  const $ = (sel) => page.querySelector(sel);
  const v = (key) => page.querySelector(`[data-v="${key}"]`);
  $('[data-slot="period"]').replaceWith(segmented('Period', PERIODS, state.period, (p) => { state.period = p; render(); }));
  $('[data-slot="aircraft"]').replaceWith(segmented('Aircraft', AIRCRAFT, state.aircraft, (a) => { state.aircraft = a; renderTable(); }));
  host.append(page);

  // --- sidebar: kept under the MODE select, swapped in by CSS while the dashboard shows ---
  const side = el('div', { className: 'mx-dside' },
    el('h2', { textContent: 'The year at a glance.' }),
    el('p', { textContent: 'What Jeddah departures cost in fuel, CO₂ and noise, and what each lever could save.' }),
    el('small', { textContent: 'LEVERS' }),
    ...LEVERS.map(([key, name, hint]) => {
      const box = el('input', { type: 'checkbox', checked: state.levers[key] });
      box.onchange = () => {
        state.levers[key] = box.checked;
        render();
      };
      return el('label', { className: 'mx-lever' }, box, el('span', { className: 'mx-switch' }),
        el('span', {}, el('b', { textContent: name }), el('span', { textContent: hint })));
    }),
    el('p', { className: 'mx-dside-note', textContent: 'Illustrative · modelled. The basis and sources are at the end of the page.' }),
  );
  const head = document.querySelector('.sidebar > .section-head');
  head ? head.after(side) : document.querySelector('.sidebar')?.prepend(side);

  fetch(new URL('scenarios/index.json', document.baseURI))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`scenarios/index.json: HTTP ${r.status}`))))
    .then((j) => { index = j; renderAll(); })
    .catch((e) => { loadError = e; console.warn('masarExtras dashboard:', e); render(); });

  function renderAll() {
    render();
    renderPerDeparture();
    renderTable();
    renderFoot();
  }

  function render() {
    renderNight();
    if (!index) {
      if (loadError) v('dep-sub').textContent = 'Scenario data could not be loaded.';
      return;
    }
    const { period, levers } = state;
    const m = buildModel(index, levers);
    const now = scale(m.perDay, period);
    const base = scale({ departures: m.perDay.departures, fuelKg: m.base.fuelKg, co2Kg: m.base.co2Kg }, period);
    const per = (kg) => scale({ departures: 0, fuelKg: kg, co2Kg: 0 }, period).fuelKg;

    v('dep').textContent = int(now.departures);
    v('dep-sub').textContent = period === 'day'
      ? `≈ ${int(scale(m.perDay, 'year').departures)} a year`
      : `≈ ${int(m.perDay.departures)} a day`;

    const saving = (key, kg) => {
      const sub = v(key);
      sub.classList.toggle('good', kg > 0);
      sub.textContent = kg > 0 ? `${MINUS}${mass(kg, period)} with levers` : 'Fleet and runway levers off';
    };
    v('fuel').textContent = mass(now.fuelKg, period);
    saving('fuel-sub', base.fuelKg - now.fuelKg);
    v('co2').textContent = mass(now.co2Kg, period);
    saving('co2-sub', base.co2Kg - now.co2Kg);

    v('res').textContent = people(m.perDay.res65PerDep);
    const resSub = v('res-sub');
    resSub.classList.remove('good', 'bad');
    if (levers.runway) {
      const without = buildModel(index, { ...levers, runway: false }).perDay.res65PerDep;
      const d = m.perDay.res65PerDep - without;
      resSub.classList.add(d > 0 ? 'bad' : 'good');
      resSub.textContent = `${signed(d, people)} from runway balance`;
    } else {
      resSub.textContent = 'Traffic-weighted average';
    }
    v('res-base').textContent = `Baseline ${people(m.base.res65PerDep)} (no levers)`;

    // Waterfall: true scale from zero, so the lever bars are as small as the savings are.
    const fleet = per(m.savings.fleetCo2Kg);
    const runway = per(m.savings.runwayCo2Kg);
    const total = base.co2Kg;
    const bar = (key, from, to, label, off) => {
      const b = page.querySelector(`[data-bar="${key}"]`);
      b.style.bottom = `${(from / total) * 100}%`;
      b.style.height = `${((to - from) / total) * 100}%`;
      b.classList.toggle('mx-off', !!off);
      v(`wf-${key}`).textContent = label;
    };
    v('wf-unit').textContent = `(${period === 'day' ? 't' : 'kt'} PER ${period.toUpperCase()})`;
    bar('base', 0, total, mass(total, period));
    bar('fleet', total - fleet, total, levers.fleet ? `${MINUS}${mass(fleet, period)}` : 'off', !levers.fleet);
    bar('runway', total - fleet - runway, total - fleet, levers.runway ? `${MINUS}${mass(runway, period)}` : 'off', !levers.runway);
    bar('night', now.co2Kg, now.co2Kg, levers.night ? '0' : 'off', !levers.night);
    bar('result', 0, now.co2Kg, mass(now.co2Kg, period));

    const share = Math.max(0, m.goalShare);
    v('ring').style.setProperty('--p', Math.min(100, share * 100).toFixed(2));
    v('ring-pct').textContent = pct(share);
    const cut = (1 - m.perDay.co2Kg / m.base.co2Kg) * 100;
    v('ring-cut').textContent = `${cut > 0 ? MINUS : ''}${N1.format(cut)}% of baseline CO₂, against a ${MINUS}${N0.format(BASIS.sansTarget * 100)}% target`;
  }

  // Night lever: the Copilot's observed-day engine, run once and cached. Not scaled to the year.
  function renderNight() {
    const card = $('[data-slot="night"]');
    card.hidden = !state.levers.night;
    page.classList.toggle('mx-with-night', state.levers.night);
    if (!state.levers.night) return;
    const body = v('night-body');
    if (!night) {
      body.textContent = engineLate ? 'Not available (Copilot data not loaded)' : 'Loading…';
      // The engine takes a moment on first use: paint "Loading…" and the switch first, then run it.
      if (!nightQueued && !engineLate) {
        nightQueued = true;
        setTimeout(() => {
          nightQueued = false;
          runNight();
          if (night) render();
        }, 30);
      }
      return;
    }
    if (night.error) {
      body.textContent = `Not available: ${night.error}`;
      return;
    }
    const k = night.kpis.lnight_ge_40;
    const top = Math.max(k.base, k.scenario) || 1;
    body.innerHTML = `
      <p class="mx-night-line">Residents above Lnight 40 dB: <b>${int(k.base)}</b> → <b>${int(k.scenario)}</b></p>
      <div class="mx-bars">
        <div class="mx-bar"><span>Before</span><div class="mx-tr"><i style="width:${(k.base / top) * 100}%"></i></div><span>${int(k.base)}</span></div>
        <div class="mx-bar"><span>Shifted</span><div class="mx-tr"><i class="good" style="width:${(k.scenario / top) * 100}%"></i></div><span>${int(k.scenario)}</span></div>
      </div>
      <p class="mx-note">${signed(k.change_pct, (x) => N1.format(x))}% · half of the night departures move to the day. 40 dB is the WHO night guideline.</p>`;
  }

  let nightQueued = false;
  let waitingForEngine = false;
  let engineLate = false; // no cp:ready 20 s after the first try; cleared (and retried) if it arrives later
  function runNight() {
    let result = null;
    let error = null;
    try {
      result = window.cpEngine?.runScenario(NIGHT_SPEC, 'dash-night');
    } catch (e) {
      error = e;
    }
    if (result?.kpis?.lnight_ge_40) {
      night = { kpis: result.kpis };
      return;
    }
    // Before cp:ready the engine has no data yet: keep "Loading…" and run again when the event arrives.
    // After 20 s without it, say so; a late cp:ready still fills the card.
    if (!window.masarExtras?.cpReady) {
      if (!waitingForEngine) {
        waitingForEngine = true;
        window.addEventListener('cp:ready', () => { engineLate = false; render(); }, { once: true });
        setTimeout(() => {
          if (night || window.masarExtras?.cpReady) return;
          engineLate = true;
          render();
        }, 20000);
      }
      return;
    }
    night = { error: error?.message ?? 'the engine returned no Lnight result' };
    console.warn('masarExtras dashboard: night shift', error);
  }

  function renderPerDeparture() {
    const avg = (rwy, ac) => {
      const xs = index.scenarios.filter((s) => s.runway === rwy && s.aircraft === ac);
      return xs.reduce((sum, s) => sum + s.to10k.fuel_kg, 0) / xs.length;
    };
    const rows = Object.keys(AIRCRAFT_NAMES).map((ac) => ({ ac, c: avg('34C', ac), l: avg('34L', ac) }));
    const top = Math.max(...rows.flatMap((r) => [r.c, r.l]));
    v('perdep').innerHTML = rows.map(({ ac, c, l }) => `
      <div class="mx-pair">
        <span>${AIRCRAFT_NAMES[ac]}</span>
        <div class="mx-tr2"><i class="c" style="width:${(c / top) * 100}%"></i><i class="l" style="width:${(l / top) * 100}%"></i></div>
        <span><b class="c">${int(c)}</b> · <b class="l">${int(l)}</b></span>
      </div>`).join('');
  }

  function renderTable() {
    if (!index) return;
    const lower = (a, b) => (a < b ? ' class="lo"' : '');
    v('runway-rows').innerHTML = runwayTable(index, state.aircraft).map(({ exits, c, l, verdict }) => `
      <tr>
        <td class="mx-exits">${esc(exits.join(', '))}</td>
        <td${lower(c.fuelKg, l.fuelKg)}>${int(c.fuelKg)} kg</td>
        <td${lower(l.fuelKg, c.fuelKg)}>${int(l.fuelKg)} kg</td>
        <td${lower(c.res65, l.res65)}>${int(c.res65)}</td>
        <td${lower(l.res65, c.res65)}>${int(l.res65)}</td>
        <td><span class="mx-chip ${VERDICT_CLASS[verdict] ?? ''}">${esc(verdict)}</span></td>
      </tr>`).join('');
  }

  function renderFoot() {
    const src = index.sources ?? {};
    const mix = Object.fromEntries(Object.entries(BASIS.mix).map(([k, s]) => [k, N0.format(s * 100)]));
    const split = BASIS.runwaySplit;
    const daysMonth = BASIS.daysPerMonth;
    v('foot').innerHTML = `
      <h3>Basis</h3>
      <p>Illustrative year scaled to 2025 OEJN traffic of about 310,000 flights (Arab News, Jeddah Airports Company), so about
      ${int(BASIS.departuresPerDay * BASIS.daysPerYear)} departures a year and ${int(BASIS.departuresPerDay)} a day. Month = ${int(BASIS.departuresPerDay)} × ${daysMonth}.
      Per-departure values come from the ${index.scenarios.length} modelled route scenarios: brake release to 10,000 ft, calm air, 80% MTOW,
      CO₂ = fuel × ${BASIS.co2PerKgFuel}. The runway split is 34C ${N0.format(split['34C'] * 100)}% / 34L ${N0.format(split['34L'] * 100)}% (the 1 Oct observed split).
      Exits are split evenly across the 8 SIDs. The aircraft mix maps the 1 Oct observed types to the three modelled types:
      narrowbody ceo → A320 (${mix.A320}%), narrowbody neo → A20N (${mix.A20N}%), widebody → B77W (${mix.B77W}%).
      Fleet lever: every A320 flies as an A20N. Runway balance: ${N0.format(BASIS.runwayShare * 100)}% of 34C narrowbody departures move to 34L for the same exit.
      Night shift: half of the night departures move to the day on the 1 Oct observed day (the Copilot's engine); it changes no fuel or CO₂ here.
      Residents ≥65 dB are WorldPop 2025 people inside the 65 dB LAmax contour of one departure (ECAC Doc 29, daytime, still air), averaged over the traffic.</p>
      <h3>Sources</h3>
      <ul>
        <li>Traffic: Arab News, Jeddah Airports Company (2025 OEJN flights).</li>
        <li>Procedures: ${esc(src.procedures ?? 'SANS AIP')}.</li>
        <li>Fuel: ${esc(src.fuel_model ?? 'OpenAP')}. Noise and residents: ${esc(src.noise_model ?? 'oejn-noise-population')}; population: ${esc(src.population ?? 'WorldPop')}.</li>
        <li>Runway split, aircraft mix and the night shift: departures observed on 1 Oct 2026, aggregates only.</li>
        <li>Crosswalk: <a href="${LINKS.caesp}" target="_blank" rel="noopener">GACA CAESP framework</a> and <a href="${LINKS.part156}" target="_blank" rel="noopener">GACAR Part 156</a>.</li>
      </ul>`;
  }

  return {
    show() {
      document.body.classList.add('mx-dash-on');
      render();
    },
    hide() {
      document.body.classList.remove('mx-dash-on');
    },
  };
}
