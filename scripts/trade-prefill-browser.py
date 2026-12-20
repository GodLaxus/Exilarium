"""Exercise the exact Pages artifact and the kill switch without hitting official Trade."""
import base64
import gzip
import json
import os
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

root = Path(sys.argv[1]).resolve()
origin = "https://example.github.io/Exiles-Compendium/"
official = "https://www.pathofexile.com/trade2/search/poe2"
fixture = (Path(__file__).resolve().parent.parent / "browser-build/scripts/fixtures/tempest-sever.txt").read_text()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"])
    for width, mode in [(1920, "on"), (390, "on"), (390, "off"), (390, "fallback")]:
        context = browser.new_context(
            viewport={"width": width, "height": 1080},
            permissions=["clipboard-read", "clipboard-write"],
        )
        urls = []
        missing = []

        def serve(route):
            request = route.request
            if request.url.startswith(origin):
                relative = unquote(urlsplit(request.url).path.removeprefix("/Exiles-Compendium/"))
                path = (root / (relative or "index.html")).resolve()
                if path.is_relative_to(root) and path.is_file():
                    if relative == "assets/trade-link-prefill.js" and mode in ("off", "fallback"):
                        script = path.read_text()
                        if mode == "off":
                            script = script.replace("const ENABLE_PREFILL_URLS = true;", "const ENABLE_PREFILL_URLS = false;")
                        else:
                            script = script.replace("Object.freeze({url})", "Object.freeze({url(){throw Error('fixture failure')}})")
                        return route.fulfill(body=script, content_type="application/javascript")
                    return route.fulfill(path=path)
                missing.append(request.url)
                return route.fulfill(status=404, body="missing")
            if request.url.startswith(official):
                assert request.method == "GET" and request.is_navigation_request()
                urls.append(request.url)
                return route.fulfill(body="mocked Trade page", content_type="text/plain")
            return route.abort()

        context.route("**/*", serve)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(origin)
        page.wait_for_function('window.dashboardReady && document.documentElement.dataset.buildWorkspace === "true"')
        # A clean load must not create or persist a Trade draft in any switch mode.
        assert page.evaluate("P().filters == null")
        assert page.evaluate("""() => {
          const raw = JSON.parse(localStorage.getItem('lootlens3') || 'null');
          return !raw || Object.values(raw.profiles).every(p => p.filters == null);
        }""")
        q = page.locator
        q("#twEntry").click()
        q("[data-tw-mode=appraise]").click()
        page.evaluate("txt=>CompendiumWorkspace.acceptItem(C.parseItem(txt))", fixture)
        expect(q("#twSource")).to_contain_text("Tempest Sever")
        q("#refineBaseExact").click()
        prefill = q("#prefillRefineTradeLink")
        plain = q("#plainRefineTradeLink")
        expect(plain).to_have_attribute("href", official)
        expect(q("footer .about-legal")).not_to_have_attribute("open", "")
        if mode == "off":
            expect(prefill).to_be_hidden()
            expect(q("#refinePrefillHelp")).to_be_hidden()
            assert page.evaluate("typeof globalThis.CompendiumTradePrefill") == "undefined"
        else:
            expect(prefill).to_be_visible()
            expect(q("#refinePrefillHelp")).to_contain_text("undocumented Trade URL")
            with page.expect_popup() as popup:
                prefill.click()
            popup.value.wait_for_load_state()
            popup.value.close()
        if mode == "on":
            assert len(urls) == 1 and urls[0].startswith(official + "/"), urls
            token = urlsplit(urls[0]).path.split("/")[-1]
            query = json.loads(gzip.decompress(base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))))
            assert query["type"] == "Hexed Blade", query
            equipment = query["filters"]["equipment_filters"]["filters"]
            assert {"pdps", "crit", "aps"} <= equipment.keys(), equipment
        if mode == "fallback":
            expect(q("#refineTradeNote")).to_contain_text("Prefill unavailable. Copied.")
            assert urls == [official], urls
        with page.expect_popup() as popup:
            plain.click()
        popup.value.wait_for_load_state()
        popup.value.close()
        assert urls[-1] == official
        expect(q("#refineTradeNote")).to_contain_text("Copied.")
        clipboard = page.evaluate("navigator.clipboard.readText()")
        assert "Exact base: Hexed Blade" in clipboard and "Physical DPS" in clipboard, clipboard
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors and not missing, (errors, missing)
        print(f"PASS {width}px {mode}: Trade destination, clipboard fallback, layout, and assets", flush=True)
        context.close()
