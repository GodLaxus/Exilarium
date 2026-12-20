"""Offline GitHub Pages subpath regression for My Build equipment artwork."""
import os
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit, unquote

from playwright.sync_api import expect, sync_playwright

stage = Path(sys.argv[1]).resolve()
assert (stage/'index.html').is_file(), f'Missing staged index: {stage}'
host = 'https://example.github.io'
prefix = '/Exiles-Compendium/'
url = host + prefix
keys = ['main','off','helmet','body','gloves','boots','amulet','ring1','ring2','belt','lifeFlask','manaFlask','charm1','charm2','charm3']
chromium = os.environ.get('CHROMIUM_PATH')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=chromium, args=['--no-sandbox'])
    for viewport in ({'width':1920,'height':1080},{'width':390,'height':844}):
        url_assets = {}
        for fail_helmet in (False,True):
            ctx = browser.new_context(viewport=viewport)
            served = Counter()
            not_found = []
            deliberately_failed = []
            def route(r):
                target = urlsplit(r.request.url)
                if target.netloc != 'example.github.io':
                    return r.abort() # no provider network required
                path = unquote(target.path)
                if not path.startswith(prefix):
                    not_found.append(path)
                    return r.fulfill(status=404, body='Wrong Pages path')
                asset = (stage/(path.removeprefix(prefix) or 'index.html')).resolve()
                if not asset.is_relative_to(stage) or not asset.is_file():
                    not_found.append(path)
                    return r.fulfill(status=404,body='Asset missing')
                if fail_helmet and asset.name == 'helmet.webp':
                    deliberately_failed.append(path)
                    return r.fulfill(status=404, body='Intentional helmet artwork loss')
                served[path] += 1
                return r.fulfill(path=str(asset))
            ctx.route('**/*',route)
            page=ctx.new_page()
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url)
            q=page.locator
            expect(q('#gear')).to_be_visible()
            grid=q('#gearGrid')
            all_slots=grid.locator('[data-slot]')
            expect(all_slots).to_have_count(15)
            assert all_slots.evaluate_all('(rows)=>rows.map(s=>s.dataset.slot)')==keys
            assert q('#buildSlotPicker option').evaluate_all('(rows)=>rows.map(s=>s.value)')==keys
            def wait_decode(art):
                art.scroll_into_view_if_needed()
                expect(art).to_be_visible()
                expect(art).to_have_js_property('complete',True)
                assert art.evaluate('(i)=>i.naturalWidth>0 && i.naturalHeight>0'),art.get_attribute('src')
            def images(keys):
                seen={}
                for key in keys:
                    slot=grid.locator(f'[data-slot={key}]')
                    art=slot.locator('img[data-slot-art]')
                    wait_decode(art)
                    src=art.get_attribute('src')
                    assert src and not src.startswith(('/', 'http:', 'https:', 'data:')),src
                    actual=art.evaluate('(i)=>i.currentSrc')
                    assert actual.startswith(url), actual
                    assert urlsplit(actual).path in served, actual
                    seen[key]=src
                return seen
            if not fail_helmet:
                url_assets=images(keys)
                q('#buildSlotPicker').select_option('helmet')
                expect(grid.locator('[data-slot=helmet]')).to_have_attribute('aria-pressed','true')
                q('#setII').click()
                keys2=['main2','off2']+keys[2:]
                assert all_slots.evaluate_all('(rows)=>rows.map(s=>s.dataset.slot)')==keys2
                assert q('#buildSlotPicker option').evaluate_all('(rows)=>rows.map(s=>s.value)')==keys2
                got=images(keys2)
                assert got['main2']==url_assets['main'], got
                assert got['off2']==url_assets['off'], got
                assert all(got[key]==url_assets[key] for key in keys[2:])
                q('#buildSlotPicker').select_option('off2')
                expect(grid.locator('[data-slot=off2]')).to_have_attribute('aria-pressed','true')
                grid.locator('[data-slot=helmet]').click()
                expect(q('#buildSlotPicker')).to_have_value('helmet')
            else:
                images([key for key in keys if key != 'helmet'])
                helmet=grid.locator('[data-slot=helmet]')
                helmet.scroll_into_view_if_needed()
                expect(helmet.locator('.slot-glyph svg')).to_be_visible()
                # A loading error shows the original vector, not a broken image.
                assert helmet.locator('img[data-slot-art]').evaluate_all(
                    '(imgs)=>imgs.every(i=>!i.getClientRects().length || getComputedStyle(i).visibility==="hidden")')
                assert deliberately_failed and all(p.endswith('/helmet.webp') for p in deliberately_failed)
                helmet.click()
                expect(q('#buildSlotPicker')).to_have_value('helmet')
            assert not not_found,not_found
            assert not errors,errors
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            ctx.close()
        print(f"PASS {viewport['width']}×{viewport['height']}: 15 decoded relative slot images under Pages subpath, Set II reused artwork, activated slot sync, SVG on intentional helmet 404.")
    browser.close()
