"""Static layers of the Copilot bundle in the km frame (east/north of the ARP, UTM 37N):
population on the 500 m scenario grid, population by (cell, district), district outlines, basemap."""
import json, numpy as np, pandas as pd, yaml
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import shape, Polygon, Point
from shapely import STRtree
from shapely.ops import transform as sh_tr
NP = Path("./team2/noise-population"); OUT = Path("./copilot/build/out"); OUT.mkdir(parents=True, exist_ok=True)
cfg = yaml.safe_load((NP / "config/noise.yaml").read_text())
TO = Transformer.from_crs(4326, 32637, always_xy=True)
E0, N0 = TO.transform(cfg["aerodrome"]["arp_lon"], cfg["aerodrome"]["arp_lat"])
HW, SP = 40.0, 0.25                     # km: scenario grid half width and spacing
n = int(round(2 * HW / SP)) + 1         # 161
r = pd.read_parquet(NP / "data/a6/processed/a6_receptors.parquet", columns=["x_utm37n_m", "y_utm37n_m", "population"])
kx, ky = (r.x_utm37n_m.to_numpy() - E0) / 1000, (r.y_utm37n_m.to_numpy() - N0) / 1000
m = (np.abs(kx) <= HW + SP / 2) & (np.abs(ky) <= HW + SP / 2) & (r.population.to_numpy() > 0)
kx, ky, pop = kx[m], ky[m], r.population.to_numpy()[m]
ix = np.clip(np.round((kx + HW) / SP).astype(int), 0, n - 1); iy = np.clip(np.round((ky + HW) / SP).astype(int), 0, n - 1)
cell = iy * n + ix
P = np.bincount(cell, weights=pop, minlength=n * n)
print("population in scenario grid:", round(P.sum()))
# districts (National Address via homaily/Saudi-Arabia-Regions-Cities-and-Districts, GPL-2.0)
D = json.load(open("./dl/sa/repo/json/districts.json"))
jd = [d for d in D if str(d["city_id"]) == "18"]
polys, owner, names = [], [], []
for d in jd:
    b = json.loads(d["boundaries"]) if isinstance(d["boundaries"], str) else d["boundaries"]
    k = len(names); names.append((d["name_en"].replace(" Dist.", "").strip(), d["name_ar"].replace("حي ", "").strip()))
    for ring in (b if isinstance(b[0][0], list) else [b]):
        pts = [TO.transform(lon, lat) for lat, lon in ring]
        pg = Polygon([((x - E0) / 1000, (y - N0) / 1000) for x, y in pts]).buffer(0)
        if not pg.is_empty:
            polys.append(pg); owner.append(k)
tree = STRtree(polys)
pts = [Point(a, b) for a, b in zip(kx, ky)]
hit = tree.query(pts, predicate="within")
did = np.full(len(pts), -1); did[hit[0]] = np.array(owner)[hit[1]]
print("districts", len(names), "rings", len(polys), "receptor pop inside a district:", round(pop[did >= 0].sum()), "of", round(pop.sum()))
# receptors -> (lower-left grid point, 4x4 sub-position, district): the page interpolates the level grids
# bilinearly at each sub-position, as the full model does at each receptor (0.0625 km quantisation)
SUB = 4
fx, fy = (kx + HW) / SP, (ky + HW) / SP
x0, y0 = np.clip(np.floor(fx).astype(int), 0, n - 2), np.clip(np.floor(fy).astype(int), 0, n - 2)
sx, sy = np.clip(((fx - x0) * SUB).astype(int), 0, SUB - 1), np.clip(((fy - y0) * SUB).astype(int), 0, SUB - 1)
code = ((y0 * n + x0) * SUB + sy) * SUB + sx
key = pd.DataFrame({"code": code, "d": np.where(did >= 0, did, 255), "pop": pop}).groupby(["code", "d"]).pop.sum().reset_index()
key = key[key["pop"] >= 0.05]
import base64
rx = {"sub": SUB, "code": base64.b64encode(key.code.to_numpy().astype("<u4").tobytes()).decode(),
      "d": base64.b64encode(key.d.to_numpy().astype("u1").tobytes()).decode(),
      "pop": base64.b64encode(key["pop"].to_numpy().astype("<f4").tobytes()).decode(), "count": int(len(key))}
print("receptor bins", len(key), "pop", round(key["pop"].sum()))
dist = []
for i, (en, ar) in enumerate(names):
    parts = [p for p, o in zip(polys, owner) if o == i]
    rings, big = [], max(parts, key=lambda g: g.area)
    for p in parts:
        for g in (p.geoms if p.geom_type == "MultiPolygon" else [p]):
            s = g.simplify(0.05)
            if s.area > 0.02 or g is big:
                rings.append([v for xy in s.exterior.coords for v in (round(xy[0], 2), round(xy[1], 2))])
    c = big.representative_point()
    dist.append({"id": i, "en": en, "ar": ar, "x": round(c.x, 2), "y": round(c.y, 2), "pop": round(float(pop[did == i].sum())), "rings": rings})
json.dump({"n": n, "half_width_km": HW, "spacing_km": SP, "arp_utm": [E0, N0],
           "rx": rx, "districts": dist},
          open(OUT / "static_pop.json", "w"), separators=(",", ":"), ensure_ascii=False)

