import os, sys, yaml
from pathlib import Path
NP = Path("./team2/noise-population")
sys.path.insert(0, str(NP / "src"))
from noise.run import main
inp = Path("./oejn-noise-population/data/inputs")
tag = sys.argv[1]; ident = sys.argv[2]
work = Path(f"./work/{tag}"); work.mkdir(parents=True, exist_ok=True)
cfg = yaml.safe_load((NP / "config/noise.yaml").read_text())
cfg["run"]["save_flight_grids"] = True
cfg["run"]["workers"] = 2
(work / "noise.yaml").write_text(yaml.safe_dump(cfg))
os.environ.update(NOISE_A2_DIR=str((Path("./work/swap_inp") if tag=="swap" else inp) / "a2"), NOISE_METAR_CSV=str(inp / "ext_metar_oejn.csv"),
                  NOISE_IDENTITY_CSV=ident, NOISE_OUT_ROOT=str(work / "out"))
os.environ.pop("NOISE_IDENTITY_FILL_CSV", None)
main(work / "noise.yaml", work / "out")
