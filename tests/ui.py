"""Popup, settings and tab behaviour. usage: ui.py popup|dark|spa boards.json OUTDIR"""
import json, sys, time
from pathlib import Path
from browser import browser, button

what, boards, out = sys.argv[1], json.loads(Path(sys.argv[2]).read_text()), Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
HTML = (Path(__file__).parent / "fakegame.html").read_text(encoding="utf-8")
GAME = HTML.replace("window.PARAMS", json.dumps({"build": "new", "lag": 5, "board": boards[2]}), 1)
def ok(name, passed, extra=""): print("ok  " if passed else "FAIL", name, extra)

with browser(dark=what == "dark") as (ctx, worker):
    base = worker.url.rsplit("/", 1)[0]
    ctx.route("https://www.linkedin.com/**", lambda r: r.fulfill(content_type="text/html", body="<h1>Feed</h1>" if "/feed" in r.request.url else GAME))
    page = ctx.new_page()
    find_tab = "(async () => { [tab] = await chrome.tabs.query({url: 'https://www.linkedin.com/games/*'}); render(await sendToPage(tab, {action: 'state'})); })()"
    def popup():
        p = ctx.new_page(); p.set_viewport_size({"width": 320, "height": 560}); p.goto(f"{base}/popup.html"); p.wait_for_timeout(500); return p

    if what in ("popup", "dark"):
        p = popup(); p.locator("body").screenshot(path=str(out / f"{what}_away.png"))
        ok("away from the game only Open Zip shows", p.locator("#open").is_visible() and not p.locator("[data-do=solve]").is_visible())
        page.goto("https://www.linkedin.com/games/zip/"); button(page, "solve").wait_for()
        p.evaluate(find_tab); p.wait_for_timeout(400)
        p.get_by_text("Timed").click(); p.locator("[name=seconds]").fill("7"); p.get_by_text("One cell").click()
        p.locator("[name=color][value='#be185d']").check(force=True); p.wait_for_timeout(200)
        p.locator("body").screenshot(path=str(out / f"{what}_game.png"))
        p.locator("[name=seconds]").fill("0"); p.locator("[name=seconds]").blur(); p.wait_for_timeout(200)
        saved = worker.evaluate("chrome.storage.local.get()")
        ok("choices are saved, a bad time is not", saved == {"speed": "timed", "seconds": 7, "nextStep": "cell", "color": "#be185d"}, saved)
        ok("the popup shows what was saved", p.locator("[name=nextStep][value=cell]").is_checked() and p.locator("[name=speed][value=timed]").is_checked())
        ok("the old time comes back", p.locator("[name=seconds]").input_value() == "7")
        ok("three shortcuts listed", p.locator("#shortcuts dd").all_inner_texts() == ["Alt+S", "Alt+P", "Alt+N"], p.locator("#shortcuts dd").all_inner_texts())
        page.bring_to_front(); button(page, "next").click(); page.wait_for_timeout(300)
        d = page.evaluate("document.querySelector('zip-solver').shadowRoot.querySelector('svg > path').getAttribute('d')")
        ok("Next step shows one cell", d.count("L") == 1, d)
        page.screenshot(path=str(out / f"{what}_page.png"))
        button(page, "path").click(); page.wait_for_timeout(300); page.screenshot(path=str(out / f"{what}_path.png")); button(page, "path").click()
        p.locator("[name=buttons]").uncheck(); page.wait_for_timeout(500)
        ok("buttons can be hidden", not button(page, "solve").is_visible())
        p.evaluate(find_tab); p.wait_for_timeout(300)
        with p.expect_event("close", timeout=5000): p.locator("[data-do=solve]").click()
        t = time.time(); page.wait_for_function("window.SOLVED", timeout=15000)
        ok("Solve from the popup, buttons hidden, timed", True, f"{time.time() - t:.1f}s")
    if what == "spa":
        page.goto("https://www.linkedin.com/feed/"); page.wait_for_timeout(700)
        ok("nothing added on the feed", page.locator("zip-solver").count() == 0)
        page.evaluate("html => { history.pushState({}, '', '/games/zip/'); const d = new DOMParser().parseFromString(html, 'text/html'); document.head.append(d.querySelector('style')); document.body.innerHTML = '<div id=app></div>'; const s = document.createElement('script'); s.textContent = '{' + d.querySelector('script').textContent + '}'; document.body.append(s); }", GAME)
        button(page, "solve").wait_for(timeout=3000); button(page, "solve").click()
        page.wait_for_function("window.SOLVED", timeout=10000); ok("solves after moving there without a page load", True)
        page.evaluate("history.pushState({}, '', '/feed/')"); page.wait_for_timeout(700)
        ok("buttons leave with the game", not button(page, "solve").is_visible())
