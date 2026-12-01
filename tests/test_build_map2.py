"""Build smoke tests for copilot/build/build_map2.py (needs MASAR_HUB_MAP2 = the hub repo's map-2/ folder)."""
import hashlib, json, os, subprocess, sys
from pathlib import Path
import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def out(tmp_path_factory):
    src = os.environ.get("MASAR_HUB_MAP2")
    if not src:
        pytest.skip("MASAR_HUB_MAP2 not set")
    dest = tmp_path_factory.mktemp("build") / "out"
    subprocess.run([sys.executable, "copilot/build/build_map2.py", src, str(dest)], cwd=ROOT, check=True)
    return dest


def test_copied_files_match_source_hashes(out):
    rec = json.loads((out / "SOURCE.json").read_text(encoding="utf-8"))["files_sha256"]
    for name, want in rec.items():
        if name in ("studio.js", "index.html"):
            continue
        assert hashlib.sha256((out / name).read_bytes()).hexdigest() == want, name


def test_generated_files_are_lf(out):
    files = [out / n for n in ("index.html", "studio.js", "copilot/copilot.js", "copilot/copilot.css")]
    files += [p for p in (out / "extras").rglob("*") if p.is_file()]
    assert len(files) > 4
    for p in files:
        assert b"\r\n" not in p.read_bytes(), p.name


def test_extras_injected_once(out):
    ix = (out / "index.html").read_text(encoding="utf-8")
    assert ix.count('src="extras/extras.js?v=') == 1
    assert ix.count('href="extras/extras.css?v=') == 1
    assert ix.index('src="extras/extras.js?v=') > ix.index('src="copilot/copilot.js?v=')
    assert (out / "extras" / "extras.js").is_file() and (out / "extras" / "extras.css").is_file()
    assert not list((out / "extras").glob("test-*"))


def test_kb_synced(out):
    assert (ROOT / "copilot/site/data/kb.txt").read_bytes() == (ROOT / "copilot/build/kb.md").read_bytes()
