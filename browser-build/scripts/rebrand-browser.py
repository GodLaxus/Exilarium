"""Verify shipped branding and that the schema migration preserves legacy gear and budget."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json
import os
import subprocess
from playwright.sync_api import sync_playwright, expect

name = 'Exiles Compendium'
src = Path.cwd().resolve()
fixture = json.loads((src / 'scripts/fixtures/legacy-profile.json').read_text())
original = json.dumps(fixture)
base = 'https://godlaxus.github.io/Exiles-Compendium/'
with TemporaryDirectory() as out:
    staged = Path(out) / 'Exiles-Compendium'
    subprocess.run(['node', '-e', """require(process.argv[1]).stage({
        src:process.argv[2],destination:process.argv[3],revision:'local-unpublished',
        repository:'GodLaxus/Exiles-Compendium',cfg:{allowed:false}
    })""", str(src.parent / 'scripts/stage-ggg-pages.cjs'), str(src), str(staged)], check=True)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=out))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}/Exiles-Compendium/'
    with sync_playwright() as lib:
        browser = lib.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        context = browser.new_context()
        context.route('https://assets.poe.ninja/poe2/items/**', lambda route: route.fulfill(
            body=(src / 'assets/market-art/divine.webp').read_bytes(), content_type='image/webp'))
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(f"if(!localStorage.getItem('lootlens3'))localStorage.setItem('lootlens3',{json.dumps(original)});")
        page.goto(origin)
        assert page.title().startswith(name)
        brand = page.locator('nav.top-nav .build-brand')
        expect(brand.locator('strong')).to_have_text(name)
        expect(page.locator('nav.top-nav')).to_be_visible()
        expect(page.locator('meta[property="og:title"]')).to_have_attribute('content', name)
        footer = page.locator('footer.community-identity')
        expect(footer.locator('details.about-legal')).not_to_have_attribute('open', '')
        expect(footer).to_contain_text('Copyright © 2026 ' + name)
        expect(footer.locator('#tradeDisclosure')).to_be_visible()
        expect(page.locator('meta[property="og:url"]')).to_have_attribute('content', base)
        expect(page.locator('link[rel=canonical]')).to_have_attribute('href', base)
        for selector in ['meta[property="og:image"]','meta[name="twitter:image"]']:
            expect(page.locator(selector)).to_have_attribute('content', base + 'assets/exiles-compendium-social-preview.png')
        for emblem in [brand.locator('img'), footer.locator('.build-footer-brand img')]:
            expect(emblem).to_have_attribute('src','./assets/exiles-compendium-logo.png')
            emblem.scroll_into_view_if_needed()
            assert emblem.evaluate('(img) => img.decode().then(() => img.naturalWidth > 0)')
        expect(footer.locator('.build-footer-brand img')).to_have_attribute('width','32')
        for width in [320, 360, 390, 760, 1200, 1440]:
            page.set_viewport_size({'width': width, 'height': 900})
            assert brand.evaluate("""word=>{const r=word.getBoundingClientRect(),
                h=word.closest('nav').getBoundingClientRect();
                return r.left>=h.left-1&&r.right<=h.right+1&&word.scrollWidth<=word.clientWidth+1&&
                document.documentElement.scrollWidth<=innerWidth+1}"""), width
        mf = page.request.get(origin + 'manifest.webmanifest')
        assert mf.ok and mf.json()['name'] == name and mf.json()['start_url'] == './'
        assert mf.json()['icons'][0]['src'] == './assets/exiles-compendium-logo.png'
        for asset in ['exiles-compendium-hero-ruins.webp','exiles-compendium-social-preview.png']:
            assert page.request.get(origin + 'assets/' + asset).ok, asset
        migrated = page.evaluate("localStorage.getItem('lootlens3')")
        saved = json.loads(migrated)
        assert saved['schemaVersion'] == 4 and saved['active'] == fixture['active']
        assert set(saved['profiles']) == set(fixture['profiles'])
        for key, old in fixture['profiles'].items():
            new = saved['profiles'][key]
            assert new['schemaVersion'] == 4
            for field, value in old.items():
                if field not in {'wallet', 'gear'}:
                    assert new[field] == value, field
            assert {field: new['wallet'][field] for field in old['wallet'] if field != 'budget'} == {field: value for field, value in old['wallet'].items() if field != 'budget'}
            assert new['wallet']['budgetAmounts'] == dict(exalted=old['wallet']['budget'], chaos=0, divine=0, mirror=0)
            assert set(new['gear']) == set(old['gear'])
            for slot, item in old['gear'].items():
                assert new['gear'][slot] == ({**item, 'source': 'manual'} if item is not None else None), slot
        expect(page.locator('#profileSelect option:checked')).to_have_text(fixture['profiles'][fixture['active']]['name'])
        page.reload()
        assert page.evaluate("localStorage.getItem('lootlens3')") == migrated
        expect(page.locator('#profileSelect option:checked')).to_have_text(fixture['profiles'][fixture['active']]['name'])
        assert not errors, errors
        browser.close()
    server.shutdown()
print('PASS shipped branding: compact emblems, logo and metadata at 320–1440px, legacy profile preserved through migration and reload')
