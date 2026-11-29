"""Observed climb profiles (aggregates): median barometric altitude against along-track distance from the take-off
anchor, by aircraft type (>= 3 departures) and by runway, plus level-off statistics below 10,000 ft.
Source: A2 recorded departures (Wingbits evaluation data) of the 208 Doc 29-modelled flights. No individual tracks."""
import json, numpy as np, pandas as pd
from pathlib import Path
inp = Path("./oejn-noise-population/data/inputs/a2") if Path("./oejn-noise-population").exists() else Path("./oejn-noise-population/data/inputs/a2")
W = Path("./work") if Path("./work").exists() else Path("./work")
fr = pd.read_csv(W / "base/out/data/noise/processed/flight_results.csv"); ok = fr[fr.path_status == "OK"][["flight_id", "icao_type", "runway", "period", "anchor_ms"]]
ob = pd.read_parquet(inp / "a2_noise_departures.parquet", columns=["flight_id", "timestamp_ms", "easting_m", "northing_m", "barometric_altitude_ft", "barometric_rate_fpm"])
ob = ob[ob.flight_id.isin(ok.flight_id)]
BINS = np.arange(0, 41, 1.0)   # NM
rows, lev = {}, []
for f in ok.itertuples():
    o = ob[(ob.flight_id == f.flight_id) & (ob.timestamp_ms >= f.anchor_ms)].sort_values("timestamp_ms")
    o = o.dropna(subset=["barometric_altitude_ft"])
    if len(o) < 5: continue
    d = np.r_[0, np.cumsum(np.hypot(np.diff(o.easting_m), np.diff(o.northing_m)))] / 1852
    z = o.barometric_altitude_ft.astype(float).to_numpy()
    z = pd.Series(z).rolling(5, center=True, min_periods=1).median().to_numpy()
    rows[f.flight_id] = np.interp(BINS, d, z, right=np.nan)
    # level-off: >= 2 NM flown within +-150 ft below 10,000 ft (above 2,000 ft)
    best = None
    for lvl in range(2000, 10000, 500):
        m = np.abs(z - lvl) <= 150
        if m.sum() < 2: continue
        span = d[m].max() - d[m].min()
        if span >= 2 and (best is None or span > best[1]): best = (lvl, span)
    t = (o.timestamp_ms.to_numpy() - o.timestamp_ms.iloc[0]) / 1000
    i10 = np.argmax(z >= 10000) if (z >= 10000).any() else None
    lev.append({"flight_id": f.flight_id, "level_ft": best[0] if best else None, "level_nm": round(best[1], 1) if best else 0,
                "nm_to_10k": float(d[i10]) if i10 is not None else None, "s_to_10k": float(t[i10]) if i10 is not None else None})
L = pd.DataFrame(lev).merge(ok, on="flight_id")
def agg(ids):
    A = np.array([rows[i] for i in ids if i in rows])
    with np.errstate(all="ignore"):
        q = np.nanpercentile(A, [25, 50, 75], axis=0)
    cnt = np.sum(np.isfinite(A), axis=0)
    keep = cnt >= 3
    return {"n": int(len(A)), "nm": BINS[keep].tolist(), "p25": np.round(q[0][keep]).tolist(), "p50": np.round(q[1][keep]).tolist(), "p75": np.round(q[2][keep]).tolist()}
def stats(d):
    lv = d[d.level_nm > 0]
    top = lv.level_ft.value_counts().head(3)
    return {"departures": int(len(d)), "share_with_level_off_below_10k_pct": round(100 * len(lv) / len(d), 1),
            "most_common_level_off_ft": {str(int(k)): int(v) for k, v in top.items()},
            "median_level_off_length_nm": round(float(lv.level_nm.median()), 1) if len(lv) else None,
            "median_distance_to_10000ft_nm": round(float(d.nm_to_10k.median()), 1) if d.nm_to_10k.notna().any() else None,
            "median_time_to_10000ft_s": round(float(d.s_to_10k.median())) if d.s_to_10k.notna().any() else None}
out = {"by_type": {}, "by_runway": {}}
for t, d in L.groupby("icao_type"):
    if len(d) >= 3: out["by_type"][t] = {**agg(d.flight_id), **stats(d)}
for r, d in L.groupby("runway"):
    if len(d) >= 3: out["by_runway"][r] = {**agg(d.flight_id), **stats(d)}
out["all"] = {**agg(L.flight_id), **stats(L)}
out["note"] = "Observed (A2, 1 Oct 2026): barometric altitude (ft, 1013 hPa datum) against along-track distance from the take-off anchor; median and inter-quartile range; groups of 3 or more departures."
Path("./copilot/build/out/climb_obs.json").write_text(json.dumps(out, separators=(",", ":")))
print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk not in ("nm", "p25", "p50", "p75")} for k, v in out["by_runway"].items()}, indent=1))
print({t: (v["n"], v["median_distance_to_10000ft_nm"], v["share_with_level_off_below_10k_pct"]) for t, v in out["by_type"].items()})
