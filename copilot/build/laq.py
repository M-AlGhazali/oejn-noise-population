"""Local air quality (LAQ) for the observed OEJN departures, 1 Oct 2026.

1. Emissions, departure part of the ICAO LTO cycle (below 3,000 ft above the airport):
   * taxi-out: ICAO idle (7 %) fuel flow and emission indices of the engine (ICAO Engine Emissions Databank via
     OpenAP), 13 min = half of the ICAO 26 min LTO taxi/idle time (taxi times are not in the data);
   * take-off roll: OpenAP take-off fuel flow at full throttle for t = 2 d / v_lof, ICAO take-off emission indices;
   * airborne, lift-off to 3,000 ft: OpenAP FuelFlow.enroute on the recorded track (TAS from ERA5 wind, as A3/A4),
     NOx / CO / HC by the Boeing Fuel Flow Method 2 (OpenAP Emission), mass 80 % MTOW.
   PM: OpenAP soot index (0.03 g/kg, rough). SOx: 1.2 g/kg.
2. Dispersion: Gaussian plume with ground reflection, hourly ERA5 10 m wind, Pasquill-Gifford stability from wind
   speed and day/night, Briggs urban sigmas, plume limited to the distance the air travels in its hour, wind power law at source height, 20 m initial plume spread.
   Every emission is treated as a release spread over its hour; the result is the 24-h mean NOx concentration
   added by departures on that day (micrograms per m3), on the 250 m Copilot grid.
3. Outputs, aggregates only: class x period x component (taxi / air) grids, swap grids (A320->A20N, A321->A21N,
   B738->B38M), inventories by type/class/period with n < 3 withheld, ICAO-reference check.
"""
import json, base64
from pathlib import Path
import numpy as np, pandas as pd, xarray as xr
from openap import FuelFlow, WRAP, prop, Emission

W = Path("./work"); OUT = Path("./copilot/build/out")
inp = "./oejn-noise-population/data/inputs"
MS_TO_KT, FT = 1.94384, 0.3048
ELEV_FT = 48                       # OEJN aerodrome elevation (AIP), ft
TOP_FT = ELEV_FT + 3000
TAXI_S = 13 * 60
NARROW = {"A319", "A320", "A20N", "A321", "A21N", "B737", "B738", "B739", "B38M", "B39M", "CL60", "CL61"}
SWAP = {"A320": "A20N", "A321": "A21N", "B738": "B38M"}
PROXY = {"B78X": "B789", "A339": "A333"}
MASS = 0.8

fl = pd.read_csv(f"{inp}/a2/a2_noise_flights.csv", dtype={"icao24": str})
fl = fl[fl.runway_status == "accepted_departure_candidate"]
obs = pd.read_parquet(f"{inp}/a2/a2_noise_departures.parquet")
ident = pd.read_csv(f"{inp}/a3_aircraft_identity.csv", dtype=str).drop_duplicates("icao24").set_index("icao24")
S = xr.open_dataset("./era5/era5t_oejn_2026-10-01_surface.nc").sortby("latitude")
P = xr.open_dataset("./era5/era5t_oejn_2026-10-01_pressure.nc").sortby("latitude")
fr = pd.read_csv(W / "base/out/data/noise/processed/flight_results.csv", dtype={"icao24": str})
period = fr.set_index("flight_id").period.to_dict()
st = json.load(open(OUT / "static_pop.json")); E0, N0 = st["arp_utm"]; n, HW, SP = st["n"], st["half_width_km"], st["spacing_km"]
xc = (np.arange(n) * SP - HW) * 1000.0
GX, GY = np.meshgrid(xc, xc)        # metres east / north of ARP, row = y index (same order as the noise grids)
GX, GY = GX.ravel(), GY.ravel()


def isa_p(ft): h = np.asarray(ft, float) * FT; return 1013.25 * (1 - 0.0065 * h / 288.15) ** (9.80665 / (287.05 * 0.0065))


def wind(o):
    tt = pd.to_datetime(o.timestamp_ms, unit="ms").to_numpy().clip(S.time.values.min(), S.time.values.max())
    t = xr.DataArray(tt, dims="o")
    la, lo = xr.DataArray(o.latitude_deg.to_numpy(), dims="o"), xr.DataArray(o.longitude_deg.to_numpy(), dims="o")
    s = S[["10m_u_component_of_wind", "10m_v_component_of_wind"]].interp(time=t, latitude=la, longitude=lo)
    u, v = s["10m_u_component_of_wind"].values.copy(), s["10m_v_component_of_wind"].values.copy()
    p = isa_p(o.barometric_altitude_ft.to_numpy()); lv = P.level.values; ins = (p >= lv.min()) & (p <= lv.max())
    if ins.any():
        q = P[["u_component_of_wind", "v_component_of_wind"]].interp(time=t[ins], level=xr.DataArray(p[ins], dims="o"), latitude=la[ins], longitude=lo[ins])
        u[ins], v[ins] = q["u_component_of_wind"].values, q["v_component_of_wind"].values
    return u, v


# hourly surface wind at the airport and stability class
ap = S.interp(latitude=21.6796, longitude=39.1565)
U10 = np.hypot(ap["10m_u_component_of_wind"].values, ap["10m_v_component_of_wind"].values)
UDIR = np.arctan2(ap["10m_u_component_of_wind"].values, ap["10m_v_component_of_wind"].values)   # direction the wind blows TO (rad from north)
HOURS = pd.to_datetime(ap.time.values).hour


def stab(h_utc, u):
    day = 3 <= h_utc < 15                       # Jeddah local 06-18 (UTC+3)
    if day: return "B" if u < 3 else "C" if u < 5 else "D"
    return "F" if u < 2 else "E" if u < 3 else "D"


STAB = [stab(h, u) for h, u in zip(HOURS, U10)]
P_EXP = {"A": .15, "B": .15, "C": .20, "D": .25, "E": .30, "F": .30}   # urban wind profile exponents


def sig(c, x):
    """Briggs (1973) urban dispersion coefficients: the receptors are in the city of Jeddah."""
    r = (1 + 0.0004 * x) ** -0.5
    if c in "AB": sy, sz = .32 * x * r, .24 * x * (1 + .001 * x) ** .5
    elif c == "C": sy, sz = .22 * x * r, .20 * x
    elif c == "D": sy, sz = .16 * x * r, .14 * x * (1 + .0003 * x) ** -.5
    else: sy, sz = .11 * x * r, .08 * x * (1 + .0015 * x) ** -.5
    return np.hypot(sy, 20.0), np.hypot(sz, 20.0)


def plume(src):
    """src: rows (x_m, y_m, h_m, g_nox, hour) -> 24-h mean ground NOx, ug/m3, on the grid."""
    C = np.zeros(n * n)
    for x0, y0, h, q, hr in src:
        if q <= 0: continue
        k = int(min(23, max(0, hr))); c = STAB[k]; th = UDIR[k]
        uz = max(1.0, U10[k] * (max(10.0, min(h, 300.0)) / 10) ** P_EXP[c])
        dx, dy = GX - x0, GY - y0
        xd = dx * np.sin(th) + dy * np.cos(th); yd = -dx * np.cos(th) + dy * np.sin(th)
        m = (xd > 1) & (xd < min(30000.0, uz * 3600.0))   # steady plume only as far as the air travels within the hour
        sy, sz = sig(c, xd[m])
        cc = (q / 3600.0) / (np.pi * uz * sy * sz) * np.exp(-0.5 * (yd[m] / sy) ** 2) * np.exp(-0.5 * (h / sz) ** 2)
        C[m] += cc * 1e6 / 24.0       # g/m3 -> ug/m3, hourly mean -> 24-h mean
    return C


cache = {}
def models(ac):
    if ac not in cache:
        cache[ac] = (FuelFlow(ac=ac, use_synonym=True), WRAP(ac=ac, use_synonym=True), prop.aircraft(ac, use_synonym=True), Emission(ac=ac, use_synonym=True))
    return cache[ac]


def flight_sources(o, ac, hr0):
    """Emission sources for one departure flown by type ac. Returns dict of totals and source lists."""
    ff, w, pr, em = models(ac); eng = em.engine; ne = em.n_eng
    # taxi-out (ICAO idle)
    fq = eng["ff_idl"] * ne * TAXI_S
    taxi = {"fuel": fq, "nox": fq * eng["ei_nox_idl"], "co": fq * eng["ei_co_idl"], "hc": fq * eng["ei_hc_idl"]}
    # take-off roll
    vl, d = w.takeoff_speed()["default"], w.takeoff_distance()["default"] * 1000
    t_roll = 2 * d / vl
    ffr = float(np.atleast_1d(ff.takeoff(tas=vl / 2 / 0.514444, alt=0, throttle=1))[0])
    roll = {"fuel": ffr * t_roll, "nox": ffr * t_roll * eng["ei_nox_to"], "co": ffr * t_roll * eng["ei_co_to"], "hc": ffr * t_roll * eng["ei_hc_to"]}
    # airborne to 3,000 ft
    u, v = wind(o); th = np.radians(o.track_deg.to_numpy())
    tas = o.ground_speed_kt.to_numpy() - (u * np.sin(th) + v * np.cos(th)) * MS_TO_KT
    ok = np.isfinite(tas) & (tas > 0); o = o[ok]; tas = tas[ok]
    t = (o.timestamp_ms.to_numpy() - o.timestamp_ms.to_numpy()[0]) / 1000
    alt, vs = o.barometric_altitude_ft.to_numpy(), o.barometric_rate_fpm.to_numpy()
    fflow = np.asarray(ff.enroute(mass=MASS * pr["mtow"], tas=tas, alt=alt, vs=vs), float)
    rn = np.asarray(em.nox(fflow, tas, alt), float); rc = np.asarray(em.co(fflow, tas, alt), float); rh = np.asarray(em.hc(fflow, tas, alt), float)
    dt = np.gradient(t) if len(t) > 1 else np.ones(1)
    air = {"fuel": float(np.sum(fflow * dt)), "nox": float(np.sum(rn * dt)), "co": float(np.sum(rc * dt)), "hc": float(np.sum(rh * dt))}
    ex, ny = o.easting_m.to_numpy() - E0, o.northing_m.to_numpy() - N0
    hgt = np.maximum(0, (alt - ELEV_FT) * FT)
    # source lists (x, y, h, g NOx, hour)
    hr = hr0 + t / 3600
    s_air = [(ex[i], ny[i], max(10.0, hgt[i]), rn[i] * dt[i], hr[i]) for i in range(len(t))]
    # runway heading from the first points, roll back from the lift-off point, taxi along the runway (taxi routes not in the data)
    j = min(len(ex) - 1, 8); hd = np.arctan2(ex[j] - ex[0], ny[j] - ny[0])
    s_roll = [(ex[0] - np.sin(hd) * d * f, ny[0] - np.cos(hd) * d * f, 10.0, roll["nox"] / 10, hr0) for f in np.linspace(0.05, 1, 10)]
    s_taxi = [(ex[0] - np.sin(hd) * d + np.sin(hd) * L, ny[0] - np.cos(hd) * d + np.cos(hd) * L, 5.0, taxi["nox"] / 20, hr0 - TAXI_S / 3600 / 2) for L in np.linspace(0, 3300, 20)]
    return {"taxi": taxi, "roll": roll, "air": air, "s_air": s_air + s_roll, "s_taxi": s_taxi, "eng": eng["name"]}


rows, src = [], {}
for f in fl.itertuples():
    typ = ident.icao_type.get(f.icao24) if f.icao24 in ident.index else None
    if not isinstance(typ, str) or f.flight_id not in period: continue
    o = obs[(obs.flight_id == f.flight_id) & (obs.timestamp_ms >= f.anchor_ms)].sort_values("timestamp_ms")
    o = o.dropna(subset=["barometric_altitude_ft", "barometric_rate_fpm", "ground_speed_kt", "track_deg"]).astype(
        {"barometric_altitude_ft": float, "barometric_rate_fpm": float, "ground_speed_kt": float, "track_deg": float})
    above = (o.barometric_altitude_ft > TOP_FT).to_numpy()
    if not above.any() or len(o) < 5: continue
    o = o.iloc[: int(above.argmax()) + 1]
    hr0 = pd.to_datetime(o.timestamp_ms.iloc[0], unit="ms").hour + pd.to_datetime(o.timestamp_ms.iloc[0], unit="ms").minute / 60
    rec = {"flight_id": f.flight_id, "icao_type": typ, "runway": f.runway, "period": period[f.flight_id],
           "cls": "narrowbody" if typ in NARROW else "widebody"}
    try:
        for lab, ac in (("", PROXY.get(typ, typ)), ("swap_", SWAP.get(typ))):
            if ac is None: continue
            r = flight_sources(o, ac, hr0)
            for comp in ("taxi", "roll", "air"):
                for k, v in r[comp].items(): rec[f"{lab}{comp}_{k}"] = v
            rec[f"{lab}engine"] = r["eng"]
            src[(f.flight_id, lab)] = (plume(r["s_air"]), plume(r["s_taxi"]))
    except Exception as e:
        print("skip", f.flight_id, typ, e); continue
    rows.append(rec)
    if len(rows) % 25 == 0: print(len(rows))

df = pd.DataFrame(rows)
df.to_csv(W / "laq_obs.csv", index=False)
print("flights", len(df))
np.savez_compressed(W / "laq_grids.npz", ids=np.array([f"{a}|{b}" for a, b in src]), air=np.array([v[0] for v in src.values()], np.float32), taxi=np.array([v[1] for v in src.values()], np.float32))
json.dump({"stability": STAB, "u10": [round(float(x), 2) for x in U10]}, open(W / "laq_met.json", "w"))
