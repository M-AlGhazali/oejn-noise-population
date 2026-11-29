"""'Price of each constraint': the team's Scenario generator (tools/scenarios/generate_scenarios.py, read only)
re-run with one published limit removed at a time. Same flight model, fuel model and noise model as the 48
catalogue scenarios, so differences are like for like."""
import sys, json, os
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, "./team2/tools/scenarios")
import generate_scenarios as G
NP = Path("./team2/noise-population")
syn, noise_main = G.load_noise(NP)
a1 = pd.read_csv(G.ROOT / "data" / "A1_Procedures.csv")
def drop(df, runway, sids, wp, what):
    d = df.copy()
    m = (d.departure_runway == runway) & d.procedure_name.isin(sids) & (d.waypoint_id == wp)
    if what == "alt":
        d.loc[m, ["altitude_max_ft"]] = np.nan
        d.loc[m & d.altitude_operator.eq("at"), "altitude_operator"] = "at_or_above"
        d.loc[m & d.altitude_operator.eq("at_or_below"), "altitude_operator"] = None
    else:
        d.loc[m, ["speed_limit_kt"]] = np.nan; d.loc[m, "speed_operator"] = None
    assert m.any(), (runway, wp)
    return d
S34C = sorted(a1[a1.departure_runway == "34C"].procedure_name.unique()); S34L = sorted(a1[a1.departure_runway == "34L"].procedure_name.unique())
V = []
for s in S34C:
    V.append(("34C", s, "no_6000_JN276", "6,000 ft (exactly) at JN276", drop(a1, "34C", [s], "JN276", "alt")))
for s in ("EGPOB 2W", "RIBAM 2W"):
    V.append(("34C", s, "no_9000_JN522", "at or below 9,000 ft at JN522", drop(a1, "34C", [s], "JN522", "alt")))
    V.append(("34C", s, "no_6000_9000", "both: 6,000 ft at JN276 and 9,000 ft at JN522", drop(drop(a1, "34C", [s], "JN276", "alt"), "34C", [s], "JN522", "alt")))
for s in S34L:
    wp = "JN264" if s.split()[0] in ("EGPOB", "RIBAM", "KAROX") else "ORSOD"
    V.append(("34L", s, f"no_6000_{wp}", f"at or below 6,000 ft at {wp}", drop(a1, "34L", [s], wp, "alt")))
    V.append(("34L", s, "no_210kt_JN272", "at or below 210 kt until JN272", drop(a1, "34L", [s], "JN272", "spd")))
jobs = []
for rw, sid, vid, label, a in V:
    for ac in G.AIRCRAFT:
        df, info = G.simulate(a, rw, sid, ac)
        jobs.append({"runway": rw, "sid": sid, "ac": ac, "traj": df, "info": info, "variant": vid, "label": label})
        print(rw, sid, vid, ac, round(info["to10k"]["fuel_kg"], 1), info["notes"], flush=True)
work = Path("./work/cons"); (work / "inp" / "a2").mkdir(parents=True, exist_ok=True)
G.noise_inputs(syn, work / "inp", jobs)
nd = G.run_noise(noise_main, NP, work, 2)
res = pd.read_csv(nd / "processed" / "flight_results.csv").set_index("flight_id")
out = []
for j in jobs:
    r = res.loc[j["flight_id"]]; f = j["info"]["to10k"]; df = j["traj"]
    i10 = int(np.argmax(df.alt_msl_ft.to_numpy() >= 10000)); keep = sorted(set(range(0, len(df), 5)) | {i10, len(df) - 1})
    out.append({"runway": j["runway"], "sid": j["sid"], "aircraft": j["ac"], "variant": j["variant"], "removed": j["label"],
                "path_status": r.path_status, "fuel_kg": round(f["fuel_kg"], 1), "time_s": round(f["time_s"]), "distance_nm": round(f["distance_nm"], 1),
                "residents": {str(l): round(float(r[f"pop_lamax_ge_{l}"])) if r.path_status == "OK" else None for l in G.LEVELS},
                "notes": j["info"]["notes"], "flags": j["info"]["flags"],
                "profile": [[round(df.dist_nm[i], 2), round(df.alt_msl_ft[i])] for i in keep]})
Path("./work/constraint_variants.json").write_text(json.dumps(out, ensure_ascii=False))
print("done", len(out))
