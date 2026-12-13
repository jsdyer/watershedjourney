"""Exercise the built explorer at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import os
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.wait_for_selector("#one option",state="attached")
                page.wait_for_function("document.querySelector('#confluence').textContent.includes('45.73')")
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.locator("#search").fill("nicomekl")
                page.locator("#useB").click()
                assert "No shared" in page.locator("#confluence").inner_text()
                page.locator("#region").select_option("ns")
                page.wait_for_function("document.querySelector('#confluence').textContent.includes('3.6')")
                page.locator("#play").click()
                page.wait_for_function("Number(document.querySelector('#progress').value)>0")
                page.locator("#play").click()
                shared=page.url
                page.reload()
                page.wait_for_function("document.querySelector('#confluence').textContent.includes('3.6')")
                assert page.url==shared
                page.set_viewport_size({"width": 390, "height": 844})
                page.screenshot(path=str(screenshots / "mobile.png"),full_page=True)
                page.locator("#region").select_option("nb")
                page.wait_for_function("document.querySelector('#confluence').textContent.includes('11.43')")
                page.locator("#table summary").click()
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                with page.expect_download() as event:
                    page.locator("#save").click()
                assert "Kennebecasis" in event.value.path().read_text()
                page.locator("#region").select_option("bc")
                page.wait_for_selector("#play")
                page.locator("#one").select_option("703625501")
                assert "1,403.54" in page.locator("#cards").inner_text()
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                assert not errors, errors
                browser.close()
            print("Watershed comparison, mobile layout, reload, playback and CSV passed")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
