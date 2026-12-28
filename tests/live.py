"""Plays today's real Zip, signed out, in a private browser. usage: live.py new|old SCENARIO OUTDIR
Scenarios: instant fast timed auto path next deadend halfway shortcut narrow"""
import re, sys, time
from pathlib import Path
from browser import browser, button

build, what, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
URL = {"new": "https://www.linkedin.com/games/zip", "old": "https://www.linkedin.com/games/view/zip/desktop"}[build]
FILLED = "document.querySelectorAll('[data-testid=\"filled-cell\"], .trail-cell--filled').length"
save = {"instant": {"speed": "instant"}, "auto": {"auto": True, "speed": "instant"}, "timed": {"speed": "timed", "seconds": 12},
        "deadend": {"speed": "instant"}, "halfway": {"speed": "instant"}, "shortcut": {"speed": "instant"}}.get(what, {})
shot = lambda page, tag="": page.screenshot(path=str(out / f"{build}_{what}{tag}.png"))

with browser(700 if what == "narrow" else 1366) as (ctx, worker):
    worker.evaluate("s => chrome.storage.local.set(s)", save)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:200]))
    page.goto(URL, wait_until="domcontentloaded", timeout=40000)
    start = page.get_by_text("Start game", exact=True).first
    start.wait_for(timeout=25000)
    time.sleep(1)
    print("buttons on start screen:", button(page, "solve").count() and button(page, "solve").is_visible())
    start.click()
    t0 = time.time()
    if what != "auto":
        button(page, "solve").wait_for(timeout=15000)
        time.sleep(0.8)
    keys = lambda *names: [(page.locator("[data-cell-idx='0']").evaluate("c => c.parentElement.focus()"), page.keyboard.press(k), time.sleep(0.15)) for k in names]
    if what in ("instant", "fast", "timed", "narrow"):
        if what == "narrow": shot(page, "_before")
        button(page, "solve").click()
        if what == "fast": time.sleep(1.2); shot(page, "_during"); print("during:", page.evaluate(FILLED), "button:", button(page, "solve").inner_text())
    elif what == "shortcut":
        worker.evaluate("async () => { const [t] = await chrome.tabs.query({active: true, currentWindow: true}); return sendToPage(t, {action: 'solve'}); }")
    elif what == "path":
        button(page, "path").click(); time.sleep(0.6); shot(page)
        print("label:", button(page, "path").inner_text())
        keys("ArrowUp", "ArrowLeft", "ArrowUp"); time.sleep(0.8); shot(page, "_wrongway"); print("filled:", page.evaluate(FILLED))
        button(page, "path").click(); time.sleep(0.5); print("hidden again:", button(page, "path").inner_text())
    elif what == "next":
        button(page, "next").click(); time.sleep(0.5); shot(page)
    elif what == "halfway":
        keys("ArrowUp", "ArrowLeft"); print("drawn by hand:", page.evaluate(FILLED)); button(page, "solve").click()
    elif what == "deadend":
        # Up to 2, then right and round leaves the rest cut off.
        keys("ArrowUp", "ArrowRight", "ArrowDown", "ArrowDown"); print("drawn by hand:", page.evaluate(FILLED))
        button(page, "next").click(); time.sleep(0.6); shot(page, "_next"); button(page, "solve").click()
    if what not in ("path", "next"):
        page.wait_for_url("**/results/**", timeout=40000)
        took = time.time() - t0
        # The old build animates its result, so read the page text instead of waiting for one element.
        found = None
        for _ in range(40):
            found = re.search(r"Solved in\s*(\d+:\d\d)", page.evaluate("document.body ? document.body.innerText : ''"))
            if found: break
            time.sleep(0.25)
        print("SOLVED in", found.group(1) if found else "NOT SHOWN", f"wall clock {took:.1f}s")
        time.sleep(1); shot(page, "_done")
        print("buttons on results:", button(page, "solve").count() and button(page, "solve").is_visible())
    print("page errors:", errors[:3])
