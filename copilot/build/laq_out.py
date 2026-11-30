"""Aggregate the LAQ run (laq.py) into site/data/laq.json. Aggregates only: no flight id, time or track."""
import json, base64
from pathlib import Path
import numpy as np, pandas as pd
from openap import prop

W = Path("./work"); SITE = Path("./copilot/site/data")
df = pd.read_csv(W / "laq_obs.csv")
z = np.load(W / "laq_grids.npz"); ids = list(z["ids"]); A, T = z["air"], z["taxi"]
ix = {s: i for i, s in enumerate(ids)}
L0, PER = -2.0, 50.0           # code c>0 <-> C = 10**(L0 + (c-1)/PER) ug/m3; C < 0.01 -> 0


def enc(C):
    c = np.where(C >= 10 ** L0, np.clip(np.round((np.log10(np.maximum(C, 1e-12)) - L0) * PER) + 1, 1, 255), 0).astype(np.uint8)
    return base64.b64encode(c.tobytes()).decode()


def grid(fids, comp, lab=""):
    G = np.zeros(A.shape[1])
    for f in fids:
        k = ix[f"{f}|{lab}"]; G += (A[k] if comp == "air" else T[k] if comp == "taxi" else A[k] + T[k])
    return G


SP = ("fuel", "nox", "co", "hc")
for lab in ("", "swap_"):
    for k in SP:
        df[f"{lab}{k}"] = df[f"{lab}taxi_{k}"] + df[f"{lab}roll_{k}"] + df[f"{lab}air_{k}"]


def inv(d, lab=""):
    fu = float(d[f"{lab}fuel"].sum())
    return {"n": int(len(d)), "fuel_kg": round(fu, 1), "nox_kg": round(d[f"{lab}nox"].sum() / 1000, 2), "co_kg": round(d[f"{lab}co"].sum() / 1000, 2),
            "hc_kg": round(d[f"{lab}hc"].sum() / 1000, 3), "pm_kg_rough": round(fu * 0.03 / 1000, 3), "sox_kg": round(fu * 1.2 / 1000, 2),
            "nox_kg_taxi": round(d[f"{lab}taxi_nox"].sum() / 1000, 2), "nox_kg_takeoff_roll": round(d[f"{lab}roll_nox"].sum() / 1000, 2),
            "nox_kg_climb_to_3000ft": round(d[f"{lab}air_nox"].sum() / 1000, 2)}


classes = {}
for c, d in df.groupby("cls"):
    rec = {"n": {p: int((d.period == p).sum()) for p in ("day", "evening", "night")}, "air": {}, "taxi": {}, "inv": inv(d)}
    for p in ("day", "evening", "night"):
        f = d[d.period == p].flight_id
        rec["air"][p] = enc(grid(f, "air")); rec["taxi"][p] = enc(grid(f, "taxi"))
    classes[c] = rec
SWAP = {"A320": "A20N", "A321": "A21N", "B738": "B38M"}
swaps = {}
for t, s in SWAP.items():
    d = df[df.icao_type == t]
    if len(d) < 3: continue
    swaps[t] = {"to": s, "n": int(len(d)), "engine": d.engine.iloc[0], "engine_swap": d.swap_engine.iloc[0],
                "C": enc(grid(d.flight_id, "all")), "C_swap": enc(grid(d.flight_id, "all", "swap_")), "inv": inv(d), "inv_swap": inv(d, "swap_")}


def table(keys):
    rows = []
    for k, d in df.groupby(keys):
        if len(d) < 3: continue
        k = k if isinstance(k, tuple) else (k,)
        r = dict(zip(keys, k)); r.update(n=int(len(d)), nox_kg_per_departure_median=round(d.nox.median() / 1000, 2),
                                         nox_kg_total=round(d.nox.sum() / 1000, 1), co_kg_total=round(d.co.sum() / 1000, 1),
                                         fuel_kg_per_departure_median=round(d.fuel.median(), 0),
                                         taxi_roll_climb_share_pct=[round(100 * d[f"{c}_nox"].sum() / d.nox.sum()) for c in ("taxi", "roll", "air")])
        rows.append(r)
    return rows


tables = {",".join(k): table(list(k)) for k in (("icao_type",), ("runway",), ("period",), ("cls",), ("cls", "period"))}
# ICAO reference: departure part of the certification LTO (taxi 13 min @ idle, take-off 0.7 min @ 100 %, climb 2.2 min @ 85 %)
check = []
for t in ("A320", "A20N", "B77W", "A333", "B789"):
    d = df[df.icao_type == t]
    if len(d) < 3: continue
    ac = prop.aircraft({"B789": "B789"}.get(t, t)); e = prop.engine(d.engine.iloc[0]); ne = ac["engine"]["number"]
    ref = ne * (e["ff_idl"] * 780 * e["ei_nox_idl"] + e["ff_to"] * 42 * e["ei_nox_to"] + e["ff_co"] * 132 * e["ei_nox_co"]) / 1000
    check.append({"type": t, "engine": e["name"], "n": int(len(d)), "observed_median_nox_kg": round(d.nox.median() / 1000, 2), "icao_reference_nox_kg": round(ref, 2),
                  "ratio": round(d.nox.median() / 1000 / ref, 2)})
met = json.load(open(W / "laq_met.json"))
out = {"generated": "laq.py + laq_out.py", "enc": {"l0": L0, "per": PER},
       "classes": classes, "swaps": swaps, "tables": tables, "icao_check": check, "met": met,
       "coverage": {"departures": int(len(df)), "by_class": df.cls.value_counts().to_dict()},
       "total": inv(df),
       "method": ["Departures on 1 Oct 2026 only: taxi-out, take-off roll and climb to 3,000 ft above the airport. Arrivals, APU, ground vehicles and other sources are not included.",
                  "Emissions: ICAO Engine Emissions Databank indices via OpenAP; airborne NOx/CO/HC by Boeing Fuel Flow Method 2 on the recorded track (ERA5 wind), 80 % MTOW.",
                  "Taxi-out: 13 min at ICAO idle (half the ICAO 26 min LTO taxi time); taxi routes are not in the data, so taxi emissions are placed along the departure runway.",
                  "Dispersion: Gaussian plume, hourly ERA5 10 m wind, Pasquill-Gifford stability from wind speed and day/night, Briggs urban sigmas, plume limited to the distance the air travels within its hour. Result: 24-h mean NOx added by departures on that day, ug/m3. It is NOx, not NO2, and not total air quality (no background).",
                  "PM is a rough soot index (0.03 g/kg fuel); nvPM certification data are not used."]}
json.dump(out, open(SITE / "laq.json", "w"), separators=(",", ":"))
print((SITE / "laq.json").stat().st_size, json.dumps(out["total"]), json.dumps(check))
print(json.dumps(tables["cls,period"]))
