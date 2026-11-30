# Masar Copilot

An analyst assistant for the Masar study (OEJN departures, runways 34C and 34L). You ask a question in Arabic or English. The Copilot runs the team's models through a set of tools, draws the result on the map, and answers with numbers and an explanation. It also says who owns each decision.

- **Standalone page:** [`site/`](site). On claude.ai it runs as an artifact, where the chat uses Claude through the page's `sample` capability.
- **Inside Map 2:** [`../map2-copilot/`](../map2-copilot). It is a copy of the team's Map 2 with the Copilot as a drawer that draws on the 3D scene. On GitHub Pages the map, the scenario lab, the route comparison and the constraint prices all work. The chat itself needs claude.ai, so the drawer links to the standalone page.

## What it can answer

| Tool | Question it answers | Evidence |
|---|---|---|
| `observed_scenario` | What if a share of the night departures moved to the day, or A320 / A321 / B737-800 became A320neo / A321neo / 737 MAX 8? | 208 departures observed on 1 Oct 2026 (Doc 29). Fuel from OpenAP on the recorded tracks |
| `air_quality` | How much NOx, CO, HC and PM do departures emit near the airport, and which districts get the most NOx? | 206 departures of 1 Oct 2026: ICAO engine data, Boeing Fuel Flow Method 2 on the recorded tracks, Gaussian plume with ERA5 wind |
| `published_routes` | 34C or 34L for the same exit? A320, A20N or B77W? | the 48 simulated departures of the team's Scenario generator |
| `constraint_prices` | What does a published altitude or speed limit cost in fuel, time and residents? | 84 extra simulated departures, each with one limit removed (same generator) |
| `protect_district` | Which options keep a district under X dB at night (or over the day)? | searches about 300 combinations of the observed-day levers |
| `climb_profiles` | Do real climbs match the published profile? Distance and time to 10,000 ft, level-offs | catalogue profiles + recorded climbs by type and runway (median and inter-quartile range) |
| `recommend_options` | What works best for night noise, day noise, fuel, air quality or a balance? | 10 observed-day options (including single-engine taxi) ranked by the goal, plus the published limits with the largest fuel price |
| `district_ranking` | Which districts are most exposed? | 170 Jeddah districts (National Address boundaries) |
| `observed_summary` | Facts by aircraft type, runway, period or class | aggregated tables; groups under 3 departures are withheld |

**Rules the Copilot follows:**

- **Numbers come from tools only.** Claude never writes a number of its own. After each answer, the page checks every number against the tool results and the knowledge base ([`build/kb.md`](build/kb.md)), and underlines any number it cannot trace.
- **Only real levers.** The levers are the runway, the published limits, the time of day and the fleet. A SID is tied to its destination, so the Copilot never suggests switching a flight's SID.
- **Capacity is not modelled.** The Copilot gives no capacity numbers.

## Chat

The Copilot opens from a small launcher button in the corner. It is a panel with a new-chat button, settings, an expand toggle and a close button.

**Language.** English by default; Arabic from the language button or from settings.

**Scope.** It answers only questions in Masar's domain:

- aircraft noise and noise metrics;
- fuel and CO₂;
- procedures, and climb and descent profiles;
- runway and airspace use;
- aircraft types and engines;
- population exposure;
- the SANS, GACA, ICAO, EASA and ECAC context;
- Masar's own data and methods.

Anything else gets a one-line decline with two in-scope examples.

**Answer modes**

| Mode | What it does |
|---|---|
| **Auto** (default) | Uses the tools for Masar questions and domain knowledge for the rest, labelled as such. |
| **Masar data** | Uses the tools only. |
| **General** | Domain knowledge with no tools, for example arrivals, NADP and fuel by flight phase. |

**Answer length.** Concise or detailed.

**Under each answer**

- Evidence chips for each tool that ran. Clicking one jumps to the matching card on the board.
- A verification line: how many figures were traced to model outputs, and which ones were not (underlined).
- A copy button.
- Three suggested follow-up questions.

**AI providers**, chosen in settings:

| Provider | How it connects |
|---|---|
| Automatic | Claude on claude.ai, otherwise the first key found |
| Anthropic | Your own key, through the Messages API |
| OpenAI | Your own key, through the Responses API (GPT-6.2 Sol or Astra) |

- Keys are stored only in that browser (`localStorage`). They are sent only to `api.anthropic.com` or `api.openai.com`.
- **Never put a key in this repository or in the page.** For one shared team key, put a small server-side proxy in front of the API.
- On claude.ai the browser blocks calls to other hosts, so keys work on GitHub Pages or a local server. Claude works on claude.ai without a key.

## How the numbers are made

- **Observed-day engine.** The engine starts from the per-flight SEL and LAmax grids of the Doc 29 run (250 m grid), summed by aircraft class (narrowbody, widebody) and by period.
  - Re-fleeted types are re-modelled on the same recorded track.
  - Population is binned in 62.5 m steps inside each grid cell, and levels are interpolated bilinearly, as the full model does.
  - **Reproducing the published baseline:** within about 1%.
  - **Check of two scenarios against full-resolution recomputations** ([`build/verify.py`](build/verify.py)):

    | Scenario | Residents at Lden ≥ 55 dB: engine | Full model |
    |---|---|---|
    | 50% of night widebody departures moved to the day | 99,829 | 99,835 |
    | All A320 → A320neo | 105,941 | 105,874 |

  - Scenario results are reported as the full-model baseline plus the engine's change.
- **Fuel on recorded tracks** ([`build/fuel_obs.py`](build/fuel_obs.py)). OpenAP with ERA5 wind (the team's A3/A4 method), plus the take-off roll, up to 10,000 ft, at a take-off mass of 70, 80 or 90% of MTOW. The A320 median is 549 kg, against 643 kg for the simulated published route.
- **Constraint prices** ([`build/constraints.py`](build/constraints.py)). These are the team's `tools/scenarios/generate_scenarios.py` runs with one published limit removed. Example for an A320:
  - the 9,000 ft limit on EGPOB 2W costs 585 kg;
  - the 6,000 ft limit at JN276 costs 72 kg.

  These are prices, not recommendations: limits protect separation.

- **Local air quality** ([`build/laq.py`](build/laq.py), [`build/laq_out.py`](build/laq_out.py)).
  - **Emissions:** the departure part of the ICAO LTO cycle, up to 3,000 ft above the airport.
    - **Taxi-out:** 13 minutes at ICAO idle. This is half of the ICAO 26-minute LTO taxi time, because taxi times are not in the data.
    - **Take-off roll:** OpenAP take-off fuel flow with the ICAO take-off emission indices.
    - **Climb on the recorded track:** OpenAP fuel flow with ERA5 wind, and NOx, CO and HC by the Boeing Fuel Flow Method 2 using ICAO Engine Emissions Databank indices.
  - **Day total:** 3,136 kg NOx from 206 departures.
  - **Check against the ICAO certification LTO:** the departure part per type gives a ratio of observed to ICAO of 0.70–0.84. This is expected, because real departures use less than full certification thrust.
  - **Dispersion:** a Gaussian plume with ground reflection, using hourly ERA5 10 m wind, Pasquill-Gifford stability from wind speed and day or night, and Briggs urban dispersion coefficients. Each plume reaches only as far as the air travels within its hour. The result is the 24-hour mean NOx added by departures, in µg/m³.
  - **Not included:** arrivals, APU, ground vehicles and background air. The result is NOx, not NO₂, and is not a check against legal limits.
  - **Levers in the engine:** single-engine taxi (assumed 30% less taxi NOx), re-fleet, and time of day. Time of day changes dispersion only.

## Rebuild

The scripts expect this layout in one working folder (paths are at the top of each script):

```
./oejn-noise-population      this repo (data/inputs/ holds the evaluation inputs, not in git)
./team2                      clone of M-AlGhazali/Research-and-Innovation-department-SANS-project
./era5                       A4 ERA5 files (era5t_oejn_2026-10-01_surface.nc, _pressure.nc)
./dl/sa/repo                 clone of homaily/Saudi-Arabia-Regions-Cities-and-Districts
./work                       scratch
```

```bash
python copilot/build/run_base.py base <identity csv>       # Doc 29 run with per-flight grids
python copilot/build/prep_swap.py && python copilot/build/run_base.py swap ./work/swap_inp/identity_swap.csv
python copilot/build/fuel_obs.py                           # fuel on recorded tracks
python copilot/build/constraints.py                        # constraint variants
python copilot/build/static_layers.py && python copilot/build/catalog.py && python copilot/build/observed.py && python copilot/build/climb_obs.py
python copilot/build/laq.py && python copilot/build/laq_out.py   # local air quality
python copilot/build/verify.py                             # independent check
python copilot/build/build_map2.py ./team2/map-2 ./oejn-noise-population/map2-copilot
```

## Data and licences

- **Observed day:** aggregates of the Wingbits evaluation sample (via A2). No flight ids, times, registrations or tracks are in `site/data/`.
- **Districts:** National Address boundaries (maps.address.gov.sa), via [homaily/Saudi-Arabia-Regions-Cities-and-Districts](https://github.com/homaily/Saudi-Arabia-Regions-Cities-and-Districts) (GPL-2.0).
- **Other sources:** as in the main README (EASA ANP 2.3, ECAC Doc 29, WorldPop, OpenAP, ERA5, OpenStreetMap).
- **Map 2:** copied unchanged from the team repository (`map2-copilot/SOURCE.json` lists the SHA-256 of each copied file). Two small asserted patches are applied: `studio.js` exposes the scene, and `index.html` loads the drawer.
