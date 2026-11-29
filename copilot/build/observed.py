"""Observed-day scenario data for the Copilot (aggregates only).

From the Doc 29 run on the 1 Oct 2026 departures (team copy of the noise model, per-flight grids kept locally):
  * class x period energy grids (narrowbody incl. business jets / widebody) on a 500 m grid  -> time-of-day lever
  * N70 count grid per class
  * for A320, A321, B738: all-period energy and N70 of the type, and of the same flights re-modelled as
    A20N, A21N, B38M (same recorded track)                                                 -> fleet lever
  * fuel to 10,000 ft (OpenAP, ERA5 wind, mass 70/80/90 % MTOW) summed per class/type
  * summary tables by type / runway / period / class with n < 3 rows suppressed
No flight id, time, registration or track leaves this script.
"""
import base64, json, sys
from pathlib import Path
import numpy as np, pandas as pd, yaml
W = Path("./work"); OUT = Path("./copilot/build/out")
NARROW = {"A319", "A320", "A20N", "A321", "A21N", "B737", "B738", "B739", "B38M", "B39M", "CL60", "CL61"}
SWAP = {"A320": "A20N", "A321": "A21N", "B738": "B38M"}
LMIN, STEP = 30.0, 0.5            # code c>0 <-> 10*lg(E) = LMIN + (c-1)*STEP


def load_run(tag):
    nd = W / tag / "out/data/noise"
    fr = pd.read_csv(nd / "processed/flight_results.csv", dtype={"icao24": str})
    g = pd.read_parquet(nd / "processed/noise_grid.parquet", columns=["x_utm37n_m", "y_utm37n_m"])
    return nd, fr, g


nd, fr, g = load_run("base")
st = json.load(open(OUT / "static_pop.json")); E0, N0 = st["arp_utm"]; n500, HW, SP = st["n"], st["half_width_km"], st["spacing_km"]
kx, ky = (g.x_utm37n_m.to_numpy() - E0) / 1000, (g.y_utm37n_m.to_numpy() - N0) / 1000
ix, iy = np.round((kx + HW) / SP), np.round((ky + HW) / SP)
on = (np.abs(kx - (ix * SP - HW)) < 1e-6) & (np.abs(ky - (iy * SP - HW)) < 1e-6) & (ix >= 0) & (ix < n500) & (iy >= 0) & (iy < n500)
dst = (iy[on] * n500 + ix[on]).astype(int)
assert len(dst) == n500 * n500, (len(dst), n500 * n500)


def sub(a):
    out = np.zeros(n500 * n500); out[dst] = a[on]; return out


def grids(nd, ids):
    E = np.zeros(n500 * n500); N = np.zeros(n500 * n500)
    for f in ids:
        z = np.load(nd / "interim" / f"{f}.npz")
        sel, lm = sub(np.nan_to_num(z["sel"].astype(float), nan=-99)), sub(np.nan_to_num(z["lmax"].astype(float), nan=-99))
        E += np.where(sel > -90, 10 ** (sel / 10), 0.0); N += (lm >= 70)
    return E, N


def enc(E):
    L = np.where(E > 0, 10 * np.log10(np.maximum(E, 1e-30)), -1e9)
    c = np.where(L >= LMIN, np.clip(np.round((L - LMIN) / STEP) + 1, 1, 255), 0).astype(np.uint8)
    return base64.b64encode(c.tobytes()).decode()


def encN(N): return base64.b64encode(np.clip(np.round(N), 0, 255).astype(np.uint8).tobytes()).decode()


ok = fr[fr.path_status == "OK"].copy()
ok["cls"] = np.where(ok.icao_type.isin(NARROW), "narrowbody", "widebody")
fuel = pd.read_csv(W / "fuel_obs.csv")
ok = ok.merge(fuel[["flight_id", "status", "fuel_70", "fuel_80", "fuel_90", "swap_fuel_70", "swap_fuel_80", "swap_fuel_90", "openap_proxy"]], on="flight_id", how="left")
ok["fuel_ok"] = ok.status.eq("ok")
print("modelled", len(ok), "with fuel", ok.fuel_ok.sum())

classes = {}
for c, d in ok.groupby("cls"):
    rec = {"n": {p: int((d.period == p).sum()) for p in ("day", "evening", "night")}, "E": {}}
    for p in ("day", "evening", "night"):
        E, _ = grids(nd, d[d.period == p].flight_id); rec["E"][p] = enc(E)
    _, N = grids(nd, d.flight_id); rec["N70"] = encN(N)
    f = d[d.fuel_ok]
    rec["fuel"] = {"n": int(len(f)), **{k: round(float(f[k].sum()), 1) for k in ("fuel_70", "fuel_80", "fuel_90")}}
    classes[c] = rec
    print(c, rec["n"], rec["fuel"])

# fleet swaps: same flights, newer type
ndS, frS, _ = load_run("swap")
okS = frS[frS.path_status == "OK"].set_index("flight_id")
swaps = {}
for t, tn in SWAP.items():
    d = ok[ok.icao_type == t]
    both = [f for f in d.flight_id if f in okS.index]
    assert len(both) == len(d), (t, len(both), len(d))
    E, N = grids(nd, d.flight_id); ES, NS = grids(ndS, d.flight_id)
    f = d[d.fuel_ok]
    nper = {p: int((d.period == p).sum()) for p in ("day", "evening", "night")}
    per = {}
    if min(nper.values()) >= 3:   # per-period grids only when every period holds at least 3 departures
        for p in ("day", "evening", "night"):
            ids = d[d.period == p].flight_id
            per[p] = [enc(grids(nd, ids)[0]), enc(grids(ndS, ids)[0])]
    swaps[t] = {"to": tn, "cls": "narrowbody", "n": nper, "per_period": per or None,
                "E": enc(E), "N70": encN(N), "E_swap": enc(ES), "N70_swap": encN(NS),
                "anp": [str(d.anp_acft_id.iloc[0]), str(okS.loc[both[0], "anp_acft_id"])],
                "fuel": {"n": int(len(f)), **{k: round(float(f[k].sum()), 1) for k in ("fuel_70", "fuel_80", "fuel_90")},
                         **{f"swap_{k}": round(float(f[f"swap_{k}"].sum()), 1) for k in ("fuel_70", "fuel_80", "fuel_90")}},
                "pop_lamax70_mean": [round(float(d.pop_lamax_ge_70.mean())), round(float(okS.loc[both, "pop_lamax_ge_70"].mean()))],
                "pop_lamax65_mean": [round(float(d.pop_lamax_ge_65.mean())), round(float(okS.loc[both, "pop_lamax_ge_65"].mean()))]}
    print(t, "->", tn, swaps[t]["anp"], swaps[t]["fuel"], swaps[t]["pop_lamax70_mean"])

# summary tables (n < 3 suppressed)
def table(keys):
    rows = []
    for k, d in ok.groupby(keys):
        k = k if isinstance(k, tuple) else (k,)
        f = d[d.fuel_ok]
        r = {kk: v for kk, v in zip(keys, k)}; r["departures"] = int(len(d))
        if len(d) >= 3:
            r.update({"residents_lamax65_mean": round(float(d.pop_lamax_ge_65.mean())), "residents_lamax70_mean": round(float(d.pop_lamax_ge_70.mean())),
                      "residents_lamax65_median": round(float(d.pop_lamax_ge_65.median())),
                      "fuel_to_10k_kg_mean_80pct": round(float(f.fuel_80.mean()), 0) if len(f) else None,
                      "fuel_to_10k_kg_range_70_90pct": [round(float(f.fuel_70.mean())), round(float(f.fuel_90.mean()))] if len(f) else None,
                      "fuel_to_10k_kg_total_80pct": round(float(f.fuel_80.sum())), "fuel_departures": int(len(f)),
                      "openap_proxy": sorted(set(f.openap_proxy.dropna())) or None})
        else:
            r["note"] = "fewer than 3 departures: values withheld (evaluation data, aggregates only)"
        rows.append(r)
    return rows
tables = {",".join(k): table(list(k)) for k in (("icao_type",), ("runway",), ("period",), ("cls",), ("icao_type", "runway"), ("cls", "period"), ("cls", "runway"), ("runway", "period"), ("icao_type", "period"))}

# baseline check on the 500 m grid (same arithmetic as the page)
rx = st["rx"]; SUBN = rx["sub"]
rcode = np.frombuffer(base64.b64decode(rx["code"]), "<u4").astype(np.int64); rpop = np.frombuffer(base64.b64decode(rx["pop"]), "<f4").astype(float)
rcell, rs = rcode // (SUBN * SUBN), rcode % (SUBN * SUBN)
rfx, rfy = ((rs % SUBN) + 0.5) / SUBN, ((rs // SUBN) + 0.5) / SUBN
def at(G):  # bilinear at the receptor bins, as the page does
    return (G[rcell] * (1 - rfx) * (1 - rfy) + G[rcell + 1] * rfx * (1 - rfy) + G[rcell + n500] * (1 - rfx) * rfy + G[rcell + n500 + 1] * rfx * rfy)
dec = lambda b: np.frombuffer(base64.b64decode(b), np.uint8).astype(float)
Edec = lambda b: np.where(dec(b) > 0, 10 ** ((LMIN + (dec(b) - 1) * STEP) / 10), 0.0)
Ed = sum(Edec(classes[c]["E"]["day"]) for c in classes); Ee = sum(Edec(classes[c]["E"]["evening"]) for c in classes); En = sum(Edec(classes[c]["E"]["night"]) for c in classes)
with np.errstate(divide="ignore"):
    Lden = 10 * np.log10((Ed + Ee * 10 ** 0.5 + En * 10) / 86400); Ln = 10 * np.log10(En / 28800)
N70 = sum(dec(classes[c]["N70"]) for c in classes)
ex = pd.read_csv(nd / "processed/population_exposure.csv")
pub = lambda m, b: float(ex[(ex.metric == m) & (ex.band == b)].population.iloc[0])
Lden, Ln, N70 = at(np.where(np.isfinite(Lden), Lden, -999)), at(np.where(np.isfinite(Ln), Ln, -999)), at(N70)
pop = rpop
check = {"Lden": {t: [round(float(pop[Lden >= t].sum())), round(pub("Lden", f">={t} (cumulative)"))] for t in (45, 50, 55, 60, 65, 70)},
         "Lnight": {t: [round(float(pop[Ln >= t].sum())), round(pub("Lnight", f">={t} (cumulative)"))] for t in (40, 45, 50, 55, 60)},
         "N70": {t: [round(float(pop[N70 >= t - 1e-9].sum())), round(pub("N70", f">={t} events"))] for t in (1, 5, 10, 20, 50)},
         "WHO": {"who_highly_annoyed": round(pub("WHO2018_highly_annoyed_indicative", "Lden 40-75 dB")), "who_highly_sleep_disturbed": round(pub("WHO2018_highly_sleep_disturbed_indicative", "Lnight 40-65 dB"))}}
print(json.dumps(check))
man = json.loads((nd / "validation/noise_manifest.json").read_text())
out = {"note": "Aggregates of the 1 Oct 2026 observed departures (Wingbits evaluation data via A2). No individual flights.",
       "enc": {"lmin": LMIN, "step": STEP}, "classes": classes, "swaps": swaps, "tables": tables, "check_500m_vs_full_model": check,
       "coverage": {"modelled": int(len(ok)), "with_fuel": int(ok.fuel_ok.sum()), "status_counts": man["status_counts"]},
       "fuel_method": "OpenAP FuelFlow on the recorded track (TAS = GS - along-track ERA5 wind), take-off roll added, anchor to 10,000 ft; mass 70/80/90 % MTOW; B78X/A339 via OpenAP B789/A333."}
json.dump(out, open(OUT / "observed.json", "w"), separators=(",", ":"))
print(round((OUT / "observed.json").stat().st_size / 1e3), "kB")
