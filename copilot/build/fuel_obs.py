"""Fuel and CO2 to 10,000 ft for the observed OEJN departures (1 Oct 2026), OpenAP + ERA5 wind.

Method follows the team's A3/A4 stage (src/sans_a2/fuel_weather.py, Hala): TAS = ground speed minus the
along-track ERA5 wind (pressure-level wind, 10 m wind below the lowest level), OpenAP FuelFlow.enroute()
from the take-off anchor to the first crossing of 10,000 ft barometric altitude, trapezoidal integral.
Added so that it is comparable with the Scenario generator (brake release to 10,000 ft): the take-off roll,
OpenAP FuelFlow.takeoff at full throttle for t = 2 d / v_lof (OpenAP WRAP default take-off distance/speed).
Mass: 70 / 80 / 90 % of OpenAP MTOW (actual mass unknown). Swap: the same observed track flown by the
newer type (A320->A20N, A321->A21N, B738->B38M).
"""
import numpy as np, pandas as pd, xarray as xr, json, sys
from openap import FuelFlow, WRAP, prop
MS_TO_KT, FT = 1.94384, 0.3048
inp = "./oejn-noise-population/data/inputs"
fl = pd.read_csv(f"{inp}/a2/a2_noise_flights.csv", dtype={"icao24": str})
fl = fl[fl.runway_status == "accepted_departure_candidate"]
obs = pd.read_parquet(f"{inp}/a2/a2_noise_departures.parquet")
ident = pd.read_csv(f"{inp}/a3_aircraft_identity.csv", dtype=str).drop_duplicates("icao24").set_index("icao24")
S = xr.open_dataset("./era5/era5t_oejn_2026-10-01_surface.nc").sortby("latitude")
P = xr.open_dataset("./era5/era5t_oejn_2026-10-01_pressure.nc").sortby("latitude")
def isa_p(ft): h = np.asarray(ft, float) * FT; return 1013.25 * (1 - 0.0065 * h / 288.15) ** (9.80665 / (287.05 * 0.0065))
SWAP = {"A320": "A20N", "A321": "A21N", "B738": "B38M"}
PROXY = {"B78X": "B789", "A339": "A333"}   # not in OpenAP 2.6.2: nearest family member, flagged
MF = (0.7, 0.8, 0.9)
def wind(o):
    tt = pd.to_datetime(o.timestamp_ms, unit="ms").to_numpy().clip(S.time.values.min(), S.time.values.max())  # ERA5 file covers 00-23 UTC; later reports use 23 UTC
    t = xr.DataArray(tt, dims="o")
    la, lo = xr.DataArray(o.latitude_deg.to_numpy(), dims="o"), xr.DataArray(o.longitude_deg.to_numpy(), dims="o")
    s = S[["10m_u_component_of_wind", "10m_v_component_of_wind"]].interp(time=t, latitude=la, longitude=lo)
    u, v = s["10m_u_component_of_wind"].values.copy(), s["10m_v_component_of_wind"].values.copy()
    p = isa_p(o.barometric_altitude_ft.to_numpy())
    lv = P.level.values; ins = (p >= lv.min()) & (p <= lv.max())
    if ins.any():
        q = P[["u_component_of_wind", "v_component_of_wind"]].interp(time=t[ins], level=xr.DataArray(p[ins], dims="o"), latitude=la[ins], longitude=lo[ins])
        u[ins], v[ins] = q["u_component_of_wind"].values, q["v_component_of_wind"].values
    return u, v
rows = []
cache = {}
def ffm(ac):
    if ac not in cache:
        cache[ac] = (FuelFlow(ac=ac, use_synonym=True), WRAP(ac=ac, use_synonym=True), prop.aircraft(ac, use_synonym=True))
    return cache[ac]
for f in fl.itertuples():
    typ = ident.icao_type.get(f.icao24) if f.icao24 in ident.index else None
    o = obs[(obs.flight_id == f.flight_id) & (obs.timestamp_ms >= f.anchor_ms)].sort_values("timestamp_ms")
    over = (o.barometric_altitude_ft.astype(float).fillna(0) > 10000).to_numpy()
    reached = bool(over.any())
    o = o.iloc[: int(over.argmax())] if reached else o
    o = o.dropna(subset=["barometric_altitude_ft", "barometric_rate_fpm", "ground_speed_kt", "track_deg"]).astype({"barometric_altitude_ft": float, "barometric_rate_fpm": float, "ground_speed_kt": float, "track_deg": float})
    r = {"flight_id": f.flight_id, "icao_type": typ, "runway": f.runway, "reached_10k": reached, "status": "ok"}
    if not isinstance(typ, str) or len(o) < 5:
        r["status"] = "no_type" if not isinstance(typ, str) else "few_points"; rows.append(r); continue
    try:
        u, v = wind(o)
        th = np.radians(o.track_deg.to_numpy())
        tas = o.ground_speed_kt.to_numpy() - (u * np.sin(th) + v * np.cos(th)) * MS_TO_KT
        ok = np.isfinite(tas) & (tas > 0)
        t = (o.timestamp_ms.to_numpy()[ok] - o.timestamp_ms.to_numpy()[ok][0]) / 1000
        alt, vs, tas = o.barometric_altitude_ft.to_numpy()[ok], o.barometric_rate_fpm.to_numpy()[ok], tas[ok]
        r.update(air_time_s=float(t[-1]), n_points=int(ok.sum()), top_ft=float(alt.max()))
        r["openap_proxy"] = PROXY.get(typ)
        for lab, ac in (("", PROXY.get(typ, typ)), ("swap_", SWAP.get(typ))):
            if ac is None: continue
            ff, w, pr = ffm(ac)
            vl, d = w.takeoff_speed()["default"], w.takeoff_distance()["default"] * 1000
            t_roll = 2 * d / vl
            for m in MF:
                fflow = np.asarray(ff.enroute(mass=m * pr["mtow"], tas=tas, alt=alt, vs=vs), float)
                roll = float(np.atleast_1d(ff.takeoff(tas=vl / 2 / 0.514444, alt=0, throttle=1))[0]) * t_roll
                r[f"{lab}fuel_{int(m*100)}"] = float(np.trapezoid(fflow, t)) + roll
            r[f"{lab}roll_kg"] = roll; r[f"{lab}openap"] = ac
    except Exception as e:
        r["status"] = f"error: {e}"
    rows.append(r)
df = pd.DataFrame(rows)
df.to_csv("./work/fuel_obs.csv", index=False)
print(df.status.value_counts().to_string())
ok = df[df.status == "ok"]
print("reached 10k:", ok.reached_10k.sum(), "of", len(ok))
print(ok.groupby("icao_type")[["fuel_80", "swap_fuel_80", "roll_kg", "air_time_s"]].median().round(0).to_string())
