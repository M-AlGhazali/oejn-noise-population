# Masar knowledge base (read-only facts for the Copilot)

## 1. What Masar is
- Student initiative (Research and Innovation Dept, AI Club) for SANS (Saudi Air Navigation Services). Study area: departures from runways 34C and 34L at King Abdulaziz International Airport, Jeddah (OEJN).
- Six data layers: A1 published SIDs (SANS eAIP, AIRAC AMDT 10/26; Muhannad), A2 recorded departures from ADS-B (Wingbits evaluation sample, 1 Oct 2026; Khalid), A3 aircraft performance (OpenAP) and A4 ERA5 weather and fuel (Hala), A5 aircraft-noise data (EASA ANP 2.3 + ECAC Doc 29) and A6 population (WorldPop 2026, 100 m) with the Doc 29 noise model (Maha). Scenario engine and Map 2 by Muhannad.
- 16 SIDs: 8 from 34C (BOMOX 2W, DATAP 2W, EGPOB 2W, EGREP 2W, ISLAM 2W, KAROX 2W, MIGDA 2W, RIBAM 2W) and 8 from 34L (same exits, suffix 3X). Each SID ends at an exit fix towards a destination sector.

## 2. Two evidence sources the Copilot can use
A. **Published-route catalogue (simulated)**: 16 SIDs x 3 aircraft (A320, A20N, B77W) = 48 simulated departures from the team's Scenario generator. The aircraft follows the SID exactly and keeps its published altitude/speed limits. Fuel: OpenAP, take-off mass 80% MTOW, OpenAP WRAP climb, 250 kt below 10,000 ft, no wind, brake release to 10,000 ft; CO2 = fuel x 3.16. Noise: LAmax of one daytime departure, Doc 29 via Maha's model, still air, 33 C, 250 m grid. Residents = WorldPop people inside the LAmax 60/65/70 dB contours.
   - Constraint variants (built for this Copilot with the same generator): the same simulated departures with ONE published limit removed (34C: 6,000 ft at JN276; EGPOB/RIBAM 2W: at or below 9,000 ft at JN522; 34L: at or below 6,000 ft at ORSOD/JN264; 34L: 210 kt until JN272). They price a limit; they do not say the limit can be removed (limits exist for separation from arrivals, other routes, airspace and terrain).
B. **Observed day (1 Oct 2026)**: 241 accepted jet departures from A2 (34C 213, 34L 28); 208 modelled with Doc 29 on their recorded tracks (25 no aircraft type, 5 type not mappable, 3 take-off not observed near the runway). 11 departures (B78X, A339) use an ANP proxy with delta = 0 dB. Fuel per departure for this Copilot: OpenAP on the recorded track with ERA5 wind (team A3/A4 method), plus the take-off roll, to 10,000 ft, mass 70/80/90% MTOW (actual mass unknown); B78X and A339 use OpenAP B789 / A333 (not in OpenAP 2.6.2).

## 3. Observed-day headline results (Doc 29, departures only, one day)
- Residents with Lden >= 45 / 50 / 55 / 60 / 65 / 70 dB: 505,024 / 226,005 / 111,933 / 54,701 / 16,135 / 4,263.
- Residents with Lnight >= 40 / 45 / 50 / 55 / 60 dB: 394,617 / 161,741 / 86,463 / 38,544 / 10,594.
- Residents with >= 10 events per day with LAmax >= 70 dB (N70): 94,047.
- WHO 2018 exposure-response (indicative only; designed for long-term exposure to all flights): about 126,565 highly annoyed, 65,134 highly sleep-disturbed.
- By period (local time): day 96, evening 52, night 60 departures. By runway: 34C 188, 34L 20 modelled.
- Same aircraft type, two runways: similar residents per departure (A320 median residents at LAmax >= 65 dB: 34C 52,467 vs 34L 54,065). 34C dominates the day because it carried 188 of 208 modelled departures and almost all widebodies; alone it puts 106k people above Lden 55 dB, 34L 2.3k.
- Aircraft type matters most: mean residents per departure at LAmax >= 70 dB: B77W ~73k, A333 ~63k, A320 ~20k, A20N ~3.0k (A20N / A320 gap rests on the A5 substitution with unknown engines; to be confirmed).
- Noise concentrates north of the airport along the extended centreline (Abhur and the northern coast): all departures leave towards the north (runways 34).
- Recorded climbs (A2, 1 Oct): median distance to 10,000 ft 22.3 NM from 34C and 21.9 NM from 34L; a level-off of 2 NM or more below 10,000 ft in 13.8% (34C) and 10.0% (34L) of departures. The simulated published 34C SIDs hold 6,000 ft until JN276 and an A320 reaches 10,000 ft after 30.8 NM. So most real departures are not held at the published 6,000 ft (ATC clearances); per-SID attribution of recorded flights is weak.
- Model verification: Doc 29 Vol 3 reference cases reproduced (3,516 segments within 0.0014 dB; end-to-end with a reference profile as an observed track within 0.05 dB); 50 automated tests.

## 4. Metrics (definitions)
- LAmax: loudest A-weighted level of one event at a point (dB). Above ~65 dB indoor speech and sleep are disturbed (team deck uses 65 dB as the nuisance line).
- SEL: the energy of one event compressed into 1 s.
- Lden: 24-hour energy average with evening (19-23 local) +5 dB and night (23-07) +10 dB. EU noise mapping threshold: 55 dB. WHO 2018 recommends aircraft noise below 45 dB Lden.
- Lnight: night (23-07) energy average, no penalty. WHO 2018 recommends below 40 dB Lnight.
- N70: number of events per day with LAmax >= 70 dB at a point.
- Moving a departure from night to day does NOT make it quieter (same LAmax and SEL); it removes the +10 dB night weighting, so Lden and Lnight fall and sleep disturbance falls, while daytime exposure rises.

## 5. Real levers and who owns them (SID choice is NOT a free lever: a SID is tied to the destination's exit fix; runway direction 34/16 follows the wind)
| Lever | Owner | Timescale | Evidence in the Copilot |
|---|---|---|---|
| Runway 34C vs 34L for the same exit (e.g. BOMOX 2W vs BOMOX 3X) | SANS ATC / airport operations | daily | catalogue (simulated) |
| Published altitude/speed limits | SANS procedure design, GACA approval | AIRAC cycle | constraint variants (simulated) |
| Time of day (night to day/evening) | airlines and schedule/slot coordination | seasonal | observed-day engine |
| Fleet (A320ceo to A320neo, A321 to A321neo, B737-800 to 737 MAX 8) | airlines | years | observed-day engine |
| Climb technique (NADP1 vs NADP2) | airlines with GACA guidance | policy | not modelled yet (ANP has ICAO_A/ICAO_B profiles; future work) |
| Re-design of the shared first part of the SIDs (all 8 SIDs of 34C share the first ~31 NM over the city) | SANS + GACA, safety case | years | not modelled; study question |

## 6. Assumptions and limits (state the relevant ones in every answer)
- One day of data (1 Oct 2026), departures only (no arrivals, no ground noise). Not annual or regulatory contours.
- Full take-off thrust assumed in the noise model (conservative near the runway). Start of roll at the threshold. Flat terrain.
- Mass unknown: fuel is shown at 80% MTOW with a 70-90% range.
- Fleet swap: the newer type flies the recorded track of the older one (same lateral path and climb). Real neo climbs differ slightly. OpenAP's neo saving in the climb (about 30-40%) is larger than the commonly quoted whole-flight saving of newer types; treat as model output.
- Time shift: only the period weighting changes; capacity of the day schedule and slots is not checked.
- Capacity (throughput, delay, separation) is NOT modelled. Any capacity statement must be qualitative and labelled as such.
- SID attribution of recorded flights is weak (most A2 matches unmatched or ambiguous), so observed results are by runway and aircraft type, not by SID.
- Observed-day scenario engine: the same 250 m grid as the full model; population is binned in 62.5 m steps inside each grid cell and levels are interpolated bilinearly there, as the full model does at each 100 m receptor. It reproduces the published baseline within about 1% (Lden 45-70, Lnight 40-60, N70). Scenario figures are the full-model baseline plus the engine's change (delta method). Energy is stored per aircraft class and period in 0.5 dB steps; a re-fleeted type's energy is split over periods by its departures.
- Districts: Jeddah district boundaries from the National Address map (maps.address.gov.sa) via the open dataset homaily/Saudi-Arabia-Regions-Cities-and-Districts.
- Wingbits data are evaluation-only: the Copilot shows aggregates by aircraft type, runway and period, never individual flights or tracks.

## 7. SANS goals (as cited in the team's Masar deck, slides 3 and 15; the Copilot links to goals and never says how far SANS has come)
- Cut flight emissions 30% by 2032 (SANS sustainability report 2025, section 4.3) -> CO2.
- Reduce noise nuisance on nearby communities (CAESP programme, noise pillar) -> noise and residents.
- Measurable environmental targets (SMART) with a baseline (report 2025, p.87) -> all outputs.
- Continuous climb (CCO) and SID/STAR design (report 2025, p.83) -> fuel and noise per route.
- "AI-driven optimization and eco-efficient procedures" (report 2024, p.32) -> the Copilot itself.
- SANS already has a tool that computes CO2 from radar data and flight plans and another that draws noise heatmaps (report 2025, p.84, as cited in the deck). Masar is an open, explainable layer that links numbers to goals; it can later run on SANS's own data.

## 8. General aviation knowledge (label as general knowledge, not model output, when used)
- Fuel flow per minute is highest at take-off (near full thrust) and in the climb; cruise burns less per minute but lasts longest; descent near idle burns little. For an A320 (CFM56-5B, ICAO databank order of magnitude): take-off ~135 kg/min, climb-out ~110, cruise ~42, approach ~37, taxi/idle ~12 (two engines).
- Level-offs at low altitude cost fuel (dense air, high drag, engines far from their best point): this is why continuous climb (CCO) and continuous descent (CDO) are promoted.
- Hot air (Jeddah 29-36 C on 1 Oct) is less dense: longer take-off roll, less engine thrust, more thrust needed; humid hot air also changes sound absorption (on 1 Oct the model added up to ~+1.3 dB at 3 km).
- NADP1 climbs steeply first (quieter close in, more fuel); NADP2 accelerates earlier (less fuel, about +1 dB close in; EASA cites 50-200 kg fuel saving in some cases).
- 1 kg of jet fuel burned gives 3.16 kg CO2.

## Local air quality (LAQ), observed departures 1 Oct 2026
- Scope: 206 departures with a known type that reached 3,000 ft above the airport (types without OpenAP data, such as helicopters and some business jets, are left out). Departure part of the ICAO LTO cycle only: taxi-out, take-off roll, climb to 3,000 ft. Arrivals, APU, ground support vehicles and background air are not included.
- Emissions: ICAO Engine Emissions Databank (via OpenAP) indices; airborne NOx/CO/HC by Boeing Fuel Flow Method 2 on the recorded track with ERA5 wind, 80% MTOW. Taxi-out 13 min at ICAO idle (half of the ICAO 26 min LTO taxi time; real taxi times are not in the data). PM uses a rough soot index (0.03 g/kg fuel).
- Day totals (departures below 3,000 ft): NOx 3,136 kg; CO 1,388 kg; HC 121 kg; SOx 177 kg; fuel 147 t. NOx split: take-off roll 1,268 kg, climb to 3,000 ft 1,603 kg, taxi-out 265 kg (8%).
- NOx per departure (median): A320 6.8 kg, A20N 3.2 kg, A321 9.6 kg, A21N 5.3 kg, A333 21.9 kg, B789 32.9 kg, B77W 48.0 kg.
- Check against ICAO certification LTO (departure part: taxi 13 min idle, take-off 0.7 min at 100%, climb 2.2 min at 85%): observed/ICAO = 0.72 (A320), 0.70 (A20N), 0.84 (B77W), 0.75 (A333), 0.82 (B789). Real departures use less than full certification thrust and climb through 3,000 ft faster, so values below 1 are expected.
- Dispersion: Gaussian plume with ground reflection, hourly ERA5 10 m wind at the airport, Pasquill-Gifford stability from wind speed and day/night (night hours were stable, E/F), Briggs rural sigmas. Output: 24-h mean NOx concentration added by departures (ug/m3). It is NOx, not NO2; it is not compared with legal limits.
- Levers for LAQ: single-engine taxi (airlines + airport; assumed 30% less taxi NOx, published estimates vary), newer engines (A320neo family roughly halves NOx per departure here), reduced take-off thrust (not modelled). Moving flights from night to day does not change emissions but day air disperses them better.
- General knowledge: ICAO CAEP treats three environmental areas: noise, local air quality and climate. LAQ uses the LTO cycle below 3,000 ft. NOx rises with engine thrust and combustor temperature; CO and HC are highest at idle (taxi). WHO 2021 guideline for NO2: 10 ug/m3 annual mean, 25 ug/m3 24-h mean.

## 9. Framing for decisions (use when answering runway, fleet, night-vs-day, weather and framework questions)
- Runway questions: runway choice depends on wind (34 vs 16 direction), arrivals on the other runway, taxi distance, traffic balance and wake separation. Fuel and noise are one input for ATC, not the whole decision.
- Fleet questions: airline fleet renewal happens over years; it is not a per-flight choice.
- Night vs day: the loudness of each event is the same; the +10 dB night weighting reflects sleep disturbance.
- Weather: published-route scenarios are calm air; 1 Oct fuel and air quality use ERA5 wind.
- CAESP, GACAR Part 156 and SFAC framing, the same as this crosswalk:

| Masar output | CAESP pillar | GACAR Part 156 | What a formal assessment still needs |
|---|---|---|---|
| CO2 per departure, levers | GHG emissions | - | a full flight, real masses, a yearly fleet |
| Noise contours, residents (Lden, Lnight, N70, LAmax) | Noise | The one-day study illustrates the noise-mapping method | a formal noise map for an applicable aerodrome needs a forecast horizon of at least five years; all movements incl. arrivals |
| NOx near the airport (LTO below 3,000 ft) | Local air quality | - | nvPM, APU and ground vehicles, measured background (NCEC) |
