"""Published-route catalogue (team Scenario generator, 48 simulated departures) in the Copilot's km frame."""
import json, numpy as np
from pathlib import Path
from pyproj import Transformer
T = Path("./team2/map-2/scenarios"); OUT = Path("./copilot/build/out")
st = json.load(open(OUT / "static_pop.json")); E0, N0 = st["arp_utm"]
TO = Transformer.from_crs(4326, 32637, always_xy=True)
def km(lon, lat):
    x, y = TO.transform(lon, lat); return round((x - E0) / 1000, 2), round((y - N0) / 1000, 2)
idx = json.load(open(T / "index.json"))
rows = []
for s in idx["scenarios"]:
    prof = [[p[0], p[1], *km(p[2], p[3])] for p in s["profile"]]
    gj = json.load(open(T / s["geojson"]))
    cont = {}
    for f in gj["features"]:
        g = f["geometry"]; polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        rings = []
        for poly in polys:
            ring = poly[0]
            pts = [km(lo, la) for lo, la in ring[:: max(1, len(ring) // 160)]]
            rings.append([v for p in pts for v in p])
        cont[str(f["properties"]["lamax_db"])] = rings
    rows.append({"id": s["id"], "runway": s["runway"], "sid": s["sid"], "aircraft": s["aircraft"], "to10k": s["to10k"],
                 "residents": s["residents"], "area_km2": s["contour_area_km2"], "noise_aircraft": s["noise_aircraft"],
                 "profile": prof, "fixes": s["fixes"], "notes": s["notes"], "flags": s["flags"],
                 "places": [{k: p[k] for k in ("name", "name_ar", "lamax_db", "km_from_track")} for p in s["places"][:6]],
                 "contours": cont})
out = {"generated_utc": idx["generated_utc"], "assumptions": idx["assumptions"], "aircraft": idx["aircraft"], "scenarios": rows}
json.dump(out, open(OUT / "catalog.json", "w"), separators=(",", ":"), ensure_ascii=False)
print(len(rows), round((OUT / "catalog.json").stat().st_size / 1e3), "kB")
