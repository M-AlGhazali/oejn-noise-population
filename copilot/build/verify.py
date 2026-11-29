"""Independent check of the Copilot engine: recompute two scenarios at full resolution (250 m grid, bilinear to every
100 m receptor, like noise.run) from the per-flight grids, and compare with the page's delta-method figures."""
import sys, numpy as np, pandas as pd, yaml
from pathlib import Path
sys.path.insert(0, "./team2/noise-population/src")
from noise.run import bilinear_weights
W = Path("./work"); nd = W / "base/out/data/noise"; ndS = W / "swap/out/data/noise"
fr = pd.read_csv(nd / "processed/flight_results.csv"); ok = fr[fr.path_status == "OK"]
g = pd.read_parquet(nd / "processed/noise_grid.parquet", columns=["x_utm37n_m", "y_utm37n_m"])
NARROW = {"A319","A320","A20N","A321","A21N","B737","B738","B739","B38M","B39M","CL60","CL61"}
rec = pd.read_parquet("./team2/noise-population/data/a6/processed/a6_receptors.parquet", columns=["x_utm37n_m","y_utm37n_m","population"])
xs, ys = np.unique(g.x_utm37n_m), np.unique(g.y_utm37n_m)
inside = rec.x_utm37n_m.between(xs[0], xs[-1]) & rec.y_utm37n_m.between(ys[0], ys[-1]); rec = rec[inside]
ix = np.clip(np.searchsorted(xs, rec.x_utm37n_m) - 1, 0, len(xs) - 2); iy = np.clip(np.searchsorted(ys, rec.y_utm37n_m) - 1, 0, len(ys) - 2)
fx = (rec.x_utm37n_m.to_numpy() - xs[ix]) / (xs[1] - xs[0]); fy = (rec.y_utm37n_m.to_numpy() - ys[iy]) / (ys[1] - ys[0])
# grid order of the parquet: sorted by y then x?
order = np.lexsort((g.x_utm37n_m.to_numpy(), g.y_utm37n_m.to_numpy())); nx = len(xs)
pos = np.empty(len(g), int); pos[order] = np.arange(len(g))   # parquet row -> (y,x) raster index
def raster(a): out = np.empty(len(g)); out[pos] = a; return out
idx = lambda j, i: j * nx + i
W4 = [((1 - fx) * (1 - fy), idx(iy, ix)), (fx * (1 - fy), idx(iy, ix + 1)), ((1 - fx) * fy, idx(iy + 1, ix)), (fx * fy, idx(iy + 1, ix + 1))]
interp = lambda G: sum(w * G[k] for w, k in W4)
pop = rec.population.to_numpy()
E = {p: np.zeros(len(g)) for p in ("day","evening","night")}
cache = {}
def sel(ndir, f):
    z = np.load(ndir / "interim" / f"{f}.npz"); s = raster(np.nan_to_num(z["sel"].astype(float), nan=-99)); return np.where(s > -90, 10 ** (s / 10), 0.0)
def lden(E): return 10*np.log10(np.maximum(E["day"] + E["evening"]*10**0.5 + E["night"]*10, 1e-30)/86400)
def lnight(E): return 10*np.log10(np.maximum(E["night"], 1e-30)/28800)
base = {p: np.zeros(len(g)) for p in E}; sc1 = {p: np.zeros(len(g)) for p in E}; sc2 = {p: np.zeros(len(g)) for p in E}
for r in ok.itertuples():
    e = sel(nd, r.flight_id); base[r.period] += e
    if r.icao_type not in NARROW and r.period == "night": sc1["night"] += 0.5 * e; sc1["day"] += 0.5 * e
    else: sc1[r.period] += e
    sc2[r.period] += sel(ndS, r.flight_id) if r.icao_type == "A320" else e
def ex(Ed):
    L, N = interp(lden(Ed)), interp(lnight(Ed))
    return {"lden55": round(pop[L >= 55].sum()), "lden65": round(pop[L >= 65].sum()), "lnight50": round(pop[N >= 50].sum())}
print("base", ex(base)); print("widebody night 50% -> day", ex(sc1)); print("A320 -> A20N 100%", ex(sc2))
