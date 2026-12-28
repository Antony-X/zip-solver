"""Runs every check, several at a time. Add --live to also play today's real puzzle in a private, signed-out browser."""
import subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"; OUT.mkdir(exist_ok=True)
boards = OUT / "boards.json"
boards.write_text(subprocess.run(["node", "makeboards.mjs", "40", str(int(time.time()) % 100000)], cwd=HERE, capture_output=True, text=True, check=True).stdout)
py = [sys.executable, "-X", "utf8"]
jobs = {f"solver {s}x{s}": ["node", "stress.mjs", str(s), "15"] for s in (5, 6, 7, 8, 9, 10)}
jobs |= {f"page {v}": py + ["fake.py", v, str(boards), "20"] for v in ("new", "old", "shadow", "frame", "nokeys", "hidden", "handdrawn", "wrongline", "wrongline_new")}
jobs |= {f"ui {w}": py + ["ui.py", w, str(boards), str(OUT)] for w in ("popup", "dark", "spa")} | {"install": py + ["install.py", str(boards)]}
if "--live" in sys.argv:
    jobs |= {f"live {b} {w}": py + ["live.py", b, w, str(OUT)] for b, w in (("new", "instant"), ("new", "timed"), ("new", "deadend"), ("old", "auto"), ("old", "halfway"))}

def run(item):
    name, cmd = item
    try:
        r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True, encoding="utf-8", timeout=100)
        text = r.stdout + r.stderr
    except subprocess.TimeoutExpired:
        return name, False, "took too long"
    good = r.returncode == 0 and "FAIL" not in text and "NOT SHOWN" not in text
    if name.startswith("solver"): good &= "wrong 0, wrong from halfway 0" in text
    if name.startswith("page"): good &= "failed 0" in text
    if name.startswith("live"): good &= "SOLVED in 0:" in text
    return name, good, text.strip()

with ThreadPoolExecutor(8) as pool:
    results = list(pool.map(run, jobs.items()))
for name, good, text in results:
    print("ok  " if good else "FAIL", name, "|", (text.splitlines() or [""])[-1][:170] if good else text[-1200:])
bad = [r[0] for r in results if not r[1]]
print(f"{len(results) - len(bad)} of {len(results)} passed")
sys.exit(bool(bad))
