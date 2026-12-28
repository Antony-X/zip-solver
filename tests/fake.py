"""Random boards on a stand-in page with LinkedIn's markup and rules. usage: fake.py VARIANT boards.json SECONDS"""
import json, random, sys, time
from pathlib import Path
from browser import browser

variant, boards, secs = sys.argv[1], json.loads(Path(sys.argv[2]).read_text()), float(sys.argv[3])
V = {"new": {"build": "new", "lag": 8}, "old": {"build": "old"}, "shadow": {"build": "new", "shadow": True},
     "nokeys": {"build": "new", "noKeys": True}, "hidden": {"build": "old", "hideWalls": True}, "frame": {"build": "old"},
     "handdrawn": {"build": "new", "lag": 3}, "wrongline": {"build": "old"},
     "wrongline_new": {"build": "new", "lag": 3}}[variant]
HTML = (Path(__file__).parent / "fakegame.html").read_text(encoding="utf-8")
rnd, bad, done, times, refused = random.Random(5), [], 0, [], 0

def wrong_line(b):
    """A legal walk that stops at random, which usually cannot be finished."""
    walls = {tuple(w) for w in b["walls"]} | {tuple(w[::-1]) for w in b["walls"]}
    line, want = [b["answer"][0]], 2
    for _ in range(rnd.randint(3, 14)):
        a = line[-1]; opts = []
        for to in ([a + 1] if a % b["cols"] < b["cols"] - 1 else []) + ([a - 1] if a % b["cols"] else []) + [a + b["cols"], a - b["cols"]]:
            if 0 <= to < b["rows"] * b["cols"] and to not in line and (a, to) not in walls and b["numbers"].get(str(to), want) == want: opts.append(to)
        if not opts: break
        line.append(rnd.choice(opts)); want += str(line[-1]) in b["numbers"]
    return line

with browser() as (ctx, worker):
    worker.evaluate("chrome.storage.local.set({speed: 'instant'})")
    now = {}
    def serve(route):
        if variant == "frame" and "/view/" not in route.request.url:
            return route.fulfill(content_type="text/html", body="<iframe style='width:900px;height:700px;border:0' src='/games/view/zip/desktop'></iframe>")
        route.fulfill(content_type="text/html", body=HTML.replace("window.PARAMS", json.dumps({**V, "board": now["b"]}), 1))
    ctx.route("https://www.linkedin.com/**", serve)
    page = ctx.new_page()
    end = time.time() + secs
    for i, b in enumerate(boards):
        if time.time() > end: break
        now["b"] = b
        page.goto("https://www.linkedin.com/games/zip/")
        f = page.frames[-1] if variant == "frame" else page
        f.wait_for_selector("[data-cell-idx]")
        if variant in ("handdrawn", "wrongline", "wrongline_new"):
            k = rnd.randint(2, len(b["answer"]) - 1)
            f.evaluate("l => game.set(l)", b["answer"][:k] if variant == "handdrawn" else wrong_line(b))
        t = time.time()
        worker.evaluate("async () => { const [t] = await chrome.tabs.query({active: true, currentWindow: true}); for (let i = 0; i < 20; i++) { const s = await sendToPage(t, {action: 'state'}); if (s?.board) return sendToPage(t, {action: 'solve'}); await new Promise(r => setTimeout(r, 100)); } }")
        try:
            f.wait_for_function("window.SOLVED", timeout=30000)
        except Exception:
            bad.append((i, b["rows"], b["cols"], f.evaluate("game.line.length"), page.evaluate("document.querySelector('zip-solver')?.shadowRoot.querySelector('p').textContent")))
        times.append(time.time() - t); done += 1; refused += f.evaluate("game.refused")
print(f"{variant}: {done} boards, failed {len(bad)} {bad[:4]}, refused moves {refused}, seconds average {sum(times) / done:.1f} max {max(times):.1f}")
