"""Takes the README pictures from today's real game, signed out. usage: pictures.py solve|path|next|settings|settings-dark"""
import io, re, sys, time
from pathlib import Path
from PIL import Image
from browser import browser, button

what = sys.argv[1]
IMAGES = Path(__file__).resolve().parent.parent / "images"
IMAGES.mkdir(exist_ok=True)

def board_area(page):
    """The board and the buttons beside it, cropped just above the game's own Undo and Hint."""
    r = page.evaluate("""() => {
      const g = document.querySelector('[data-cell-idx]').parentElement.getBoundingClientRect();
      const p = document.querySelector('zip-solver').shadowRoot.querySelector('.panel').getBoundingClientRect();
      return [g.left, g.top, p.right, g.bottom]; }""")
    return {"x": r[0] - 13, "y": r[1] - 13, "width": r[2] - r[0] + 26, "height": r[3] - r[1] + 26}

def arrows(page, numbers):
    """Arrow keys that follow the shown path until it has met this many numbers."""
    d, dots = page.evaluate("""() => { const s = document.querySelector('zip-solver').shadowRoot;
      return [s.querySelector('svg > path').getAttribute('d'), [...s.querySelectorAll('circle')].map(c => c.getAttribute('cx') + ' ' + c.getAttribute('cy'))]; }""")
    at = re.findall(r"[\d.]+ [\d.]+", d)
    near = lambda a, b: all(abs(float(x) - float(y)) < 2 for x, y in zip(a.split(), b.split()))
    keys, met = [], 1
    for a, b in zip(at, at[1:]):
        if met == numbers: break
        (x0, y0), (x1, y1) = [map(float, p.split()) for p in (a, b)]
        keys.append(("ArrowRight" if x1 > x0 else "ArrowLeft") if abs(x1 - x0) > abs(y1 - y0) else ("ArrowDown" if y1 > y0 else "ArrowUp"))
        met += any(near(b, c) for c in dots)
    return keys

with browser(dark=what == "settings-dark", scale=2) as (ctx, worker):
    page = ctx.new_page()
    if what.startswith("settings"):
        page.set_viewport_size({"width": 320, "height": 560})
        page.goto(worker.url.rsplit("/", 1)[0] + "/popup.html"); page.wait_for_timeout(500)
        page.evaluate("render({ board: true })")
        page.locator("body").screenshot(path=str(IMAGES / f"{what}.png"))
        sys.exit()
    worker.evaluate("chrome.storage.local.set({ speed: 'timed', seconds: 11 })")
    page.goto("https://www.linkedin.com/games/zip", wait_until="domcontentloaded", timeout=40000)
    page.get_by_text("Start game", exact=True).first.click(timeout=25000)
    button(page, "solve").wait_for(timeout=15000); page.wait_for_timeout(800)
    area = board_area(page)
    if what == "solve":
        frames, grab = [], lambda: Image.open(io.BytesIO(page.screenshot(clip=area, type="png"))).convert("RGB")
        frames.append(grab())
        button(page, "solve").click(); page.mouse.move(5, 400)
        while True:
            try:
                if page.evaluate("document.querySelectorAll('[data-cell-idx]').length") == 0: break
                frames.append(grab())
            except Exception: break
        full = [f for f in frames if f.size == frames[0].size]
        small = [f.resize((f.width // 2, f.height // 2), Image.LANCZOS) for f in full]
        for old in (IMAGES.parent / "tests/out").glob("clip_*.png"): old.unlink()
        for i, f in enumerate(small): f.save(IMAGES.parent / f"tests/out/clip_{i:03d}.png")
        print("frames", len(small), small[0].size)
        sys.exit()
    button(page, "path").click(); page.wait_for_timeout(400)
    if what == "next":
        keys = arrows(page, 3)
        button(page, "path").click()
        page.locator("[data-cell-idx='0']").evaluate("c => c.parentElement.focus()")
        for k in keys: page.keyboard.press(k); page.wait_for_timeout(120)
        page.wait_for_timeout(500); button(page, "next").click(); page.wait_for_timeout(400)
    page.mouse.move(5, 400); page.wait_for_timeout(300)
    page.screenshot(path=str(IMAGES / f"{what}.png"), clip=area)
