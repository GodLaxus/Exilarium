"""Confirm that logo and metadata change without moving the legacy profile store."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import os, json
from playwright.sync_api import sync_playwright, expect

name="Exiles Compendium"
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
fixture=json.loads(Path('scripts/fixtures/legacy-profile.json').read_text())
with sync_playwright() as lib:
    browser=lib.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    context=browser.new_context()
    context.route('https://assets.poe.ninja/poe2/items/**',lambda route:route.fulfill(body=Path('assets/market-art/divine.webp').read_bytes(),content_type='image/webp'))
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(f"if(!localStorage.getItem('lootlens3'))localStorage.setItem('lootlens3',{json.dumps(json.dumps(fixture))});")
    page.goto(origin)
    assert page.title().startswith(name)
    expect(page.locator('header .brand-wordmark')).to_have_text(name)
    expect(page.locator('nav.top-nav')).to_be_visible()
    expect(page.locator('meta[property="og:title"]')).to_have_attribute('content',name)
    expect(page.locator('footer.community-identity')).to_contain_text('Copyright © 2026 '+name)
    expect(page.locator('meta[property="og:url"]')).to_have_attribute('content','./')
    expect(page.locator('link[rel=canonical]')).to_have_attribute('href','./')
    expect(page.locator('meta[property="og:image"]')).to_have_attribute('content','./assets/exiles-compendium-hero-ruins.webp')
    expect(page.locator('meta[name="twitter:image"]')).to_have_attribute('content','./assets/exiles-compendium-hero-ruins.webp')
    assert page.locator('header .brand-mark svg path').get_attribute('d')==page.locator('footer svg path').get_attribute('d')
    for width in [320,360,390,760,1200,1440]:
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('''()=>{const word=document.querySelector(".brand-wordmark"),r=word.getBoundingClientRect(),h=document.querySelector(".hero-banner").getBoundingClientRect();return r.left>=h.left-1&&r.right<=h.right+1&&word.scrollWidth<=word.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1}'''),width
    mf=page.request.get(origin+'manifest.webmanifest')
    assert mf.ok and mf.json()['name']==name and mf.json()['start_url']=='./'
    mark=page.request.get(origin+'assets/exiles-compendium-mark.svg')
    assert mark.ok and name in mark.text()
    assert page.request.get(origin+'assets/exiles-compendium-hero-ruins.webp').ok
    assert page.evaluate("JSON.parse(localStorage.getItem('lootlens3')).profiles")==fixture['profiles']
    page.reload()
    assert page.evaluate("JSON.parse(localStorage.getItem('lootlens3')).profiles")==fixture['profiles']
    assert not errors,errors
    browser.close()
server.shutdown()
print('PASS rebrand: logo and wordmark at 320–1440px, metadata/assets, legacy v3 data unchanged after reload')
