import pandas as pd, shutil, json
from pathlib import Path
inp = Path("./oejn-noise-population/data/inputs")
out = Path("./work/swap_inp"); (out/"a2").mkdir(parents=True, exist_ok=True)
ident = pd.read_csv(inp/"a3_aircraft_identity.csv", dtype=str)
SW = {"A320": ("A20N","Airbus A320-251N"), "A321": ("A21N","Airbus A321-251NX"), "B738": ("B38M","Boeing 737 MAX 8")}
sel = ident.icao_type.isin(SW)
keep = set(ident[sel].icao24)
new = ident.copy()
for k,(t,m) in SW.items():
    s = new.icao_type == k
    new.loc[s, "model"] = m; new.loc[s, "engine_type"] = ""; new.loc[s, "icao_type"] = t
new.to_csv(out/"identity_swap.csv", index=False)
fl = pd.read_csv(inp/"a2/a2_noise_flights.csv", dtype={"icao24": str})
fl[fl.icao24.isin(keep)].to_csv(out/"a2/a2_noise_flights.csv", index=False)
ob = pd.read_parquet(inp/"a2/a2_noise_departures.parquet")
ob[ob.icao24.isin(keep)].to_parquet(out/"a2/a2_noise_departures.parquet", index=False)
shutil.copy(inp/"a2/a2_noise_manifest.json", out/"a2/")
print(fl.icao24.isin(keep).sum(), "flights in swap set")
