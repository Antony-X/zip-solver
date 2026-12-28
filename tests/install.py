"""A game tab that was already open when the extension is installed, and again when it is updated. usage: install.py boards.json"""
import json, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import EXT, button

boards = json.loads(Path(sys.argv[1]).read_text())
HTML = (Path(__file__).parent / "fakegame.html").read_text(encoding="utf-8")
GAME = HTML.replace("window.PARAMS", json.dumps({"build": "new", "lag": 5, "board": boards[2]}), 1)
def ok(name, passed, extra=""): print("ok  " if passed else "FAIL", name, extra)
FIND = "(async () => { [tab] = await chrome.tabs.query({url: 'https://www.linkedin.com/games/*'}); render(await sendToPage(tab, {action: 'state'})); })()"

with sync_playwright() as p, tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
    ctx = p.chromium.launch_persistent_context(profile, channel="chromium", headless=True, args=["--enable-unsafe-extension-debugging"],
                                               ignore_default_args=["--disable-extensions"])
    ctx.route("https://www.linkedin.com/**", lambda r: r.fulfill(content_type="text/html", body=GAME))
    page = ctx.new_page(); page.goto("https://www.linkedin.com/games/zip/"); page.wait_for_timeout(500)
    cdp = ctx.browser.new_browser_cdp_session()
    for stage in ("installed", "updated"):
        ext = cdp.send("Extensions.loadUnpacked", {"path": str(EXT)})["id"]
        page.wait_for_timeout(1500)
        ok(f"{stage}: no stale buttons in the open tab", page.locator("zip-solver").count() == 0)
        pop = ctx.new_page(); pop.goto(f"chrome-extension://{ext}/popup.html"); pop.wait_for_timeout(300)
        pop.evaluate(FIND); pop.wait_for_timeout(1000)
        ok(f"{stage}: popup finds the open game", pop.locator("[data-do=solve]").is_visible())
        pop.close(); page.bring_to_front(); page.wait_for_timeout(400)
        ok(f"{stage}: one set of buttons", page.locator("zip-solver").count() == 1)
        page.evaluate("window.SOLVED = false; game.set([game.line[0]])"); page.wait_for_timeout(400)
        button(page, "solve").click(timeout=4000); page.wait_for_function("window.SOLVED", timeout=15000)
        ok(f"{stage}: solves without reloading the tab", True)
    ctx.close()
