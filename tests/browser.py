"""Shared: a private test browser with the extension loaded. Never the user's own Chrome."""
import tempfile
from contextlib import contextmanager
from pathlib import Path
from playwright.sync_api import sync_playwright

EXT = Path(__file__).resolve().parent.parent / "extension"

@contextmanager
def browser(width=1366, height=820, dark=False, scale=1):
    with sync_playwright() as p, tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        ctx = p.chromium.launch_persistent_context(
            profile, channel="chromium", headless=True, viewport={"width": width, "height": height}, device_scale_factor=scale,
            color_scheme="dark" if dark else "light",
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
        worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker", timeout=15000)
        try:
            yield ctx, worker
        finally:
            ctx.close()

def button(page, name):
    return page.locator(f"zip-solver [data-do={name}]")
