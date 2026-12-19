"""Offline paste-first Appraisal → Trade handoff and decoded outbound filters."""
import base64
import gzip
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

FIXTURE = Path('scripts/fixtures/vortex-bite.txt').read_text().replace(
    '{ Suffix Modifier "of Victory" (Tier: 7) — Life }\nGain 9(7-9) Life per enemy killed',
    '{ Suffix Modifier "of Vitality" (Tier: 3) — Life }\n+100 to maximum Life',
)
SENT_LIFE = 'explicit.stat_3299347043'

def decode(url):
    path = urlsplit(url).path.split('/')
    token = path[-1]
    return json.loads(gzip.decompress(base64.urlsafe_b64decode(token + '=' * (-len(token) % 4)))), unquote(path[-2])

def section(page, key):
    return page.locator(f'[data-trade-section="{key}"] [data-trade-disclosure]')

def paste(page, text):
    page.evaluate('(t)=>navigator.clipboard.writeText(t)', text)
    page.keyboard.press('Control+V')

def local_route(route, origin):
    if route.request.url.startswith(origin + '/'):
        route.continue_()
    else:
        route.abort()

server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width in (1360, 390):
        ctx = browser.new_context(viewport={'width': width, 'height': 950}, permissions=['clipboard-write'])
        ctx.route('**/*', lambda r: local_route(r, origin))
        page = ctx.new_page()
        page.set_default_timeout(4500)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(origin + '/')
        page.evaluate("document.getElementById('tradeExperimental').click()")
        q = page.locator
        paste(page, FIXTURE)
        expect(q('#appSummary')).to_contain_text('Vortex Bite')
        q('input[name=quickBaseMatch][value=exact]').check()
        life = q('#app [data-quick-mod][aria-label*="Maximum life" i]:visible').first
        expect(life).to_be_visible()
        life.check()
        # Add a native buyout range in Appraisal. The handoff should retain both bounds.
        currency = q('#quickPriceCurrency')
        if currency.input_value() != 'exalted':
            page.once('dialog', lambda d: d.accept())
            currency.select_option('exalted')
        q('#quickPriceMin').fill('1')
        q('#quickPriceMax').fill('5')
        initial, league = decode(page.evaluate('T.url(current.compare.filter)'))
        q('#appEditTrade').click()
        expect(q('#search')).to_be_visible()
        for key in ('type_filters', 'equipment_filters', 'req_filters', 'trade_filters', 'stats'):
            expect(section(page, key)).to_be_checked()
        if section(page, 'endgame_filters').count():
            expect(section(page, 'endgame_filters')).to_have_count(0)
        expect(q('#fcategory')).to_have_value('Dagger')
        expect(q('#frarity')).to_have_value('Rare')
        expect(q('#fbase')).to_have_value('Phantom Kris')
        expect(q('#fpriceCurrency')).to_have_value('exalted')
        expect(q('#f_buyoutMin')).to_have_value('1')
        expect(q('#f_budget')).to_have_value('5')
        expect(q('#f_reqMin')).to_be_visible()
        expect(q('#f_reqMin')).to_have_value('')
        expect(q('#f_level')).to_have_value('49')
        expect(q('#filterFields')).to_contain_text('Maximum Darkness')
        page.evaluate('window.open=()=>null')
        q('#openTrade').click()
        wire, sent_league = decode(q('#tradeLink').get_attribute('href'))
        assert sent_league == league and wire['type'] == 'Phantom Kris', wire
        assert wire['filters']['type_filters']['filters']['category'] == {'option': 'weapon.dagger'}, wire
        assert wire['filters']['type_filters']['filters']['rarity'] == {'option': 'rare'}, wire
        assert wire['filters']['trade_filters']['filters']['price'] == {'option': 'exalted', 'min': 1, 'max': 5}, wire
        for k, v in initial['filters']['equipment_filters']['filters'].items():
            assert wire['filters']['equipment_filters']['filters'][k] == v, wire
        assert wire['filters']['req_filters']['filters']['lvl'] == {'max': 49}, wire
        assert all(f in [r for g in wire['stats'] for r in g['filters']] for h in initial['stats'] for f in h['filters']), wire
        assert any(f['id'] == SENT_LIFE for g in wire['stats'] for f in g['filters']), wire
        assert 'Maximum Darkness' not in json.dumps(wire)
        assert not any('darkness' in f['id'].lower() for g in wire['stats'] for f in g['filters'])
        # The core fix: explicitly edit both ranges on Trade, not back in Appraisal.
        q('#f_buyoutMin').fill('2')
        q('#f_budget').fill('40')
        q('#f_level').fill('71')
        q('#f_reqMin').fill('42')
        q('#openTrade').click()
        edited, _ = decode(q('#tradeLink').get_attribute('href'))
        assert edited['filters']['trade_filters']['filters']['price'] == {'option':'exalted','min':2,'max':40}, edited
        assert edited['filters']['req_filters']['filters']['lvl'] == {'min':42,'max':71}, edited
        assert edited['stats'] == wire['stats']
        # Direct paste retains the Trade route, updates the item category, and does not leak dagger-only weapon fields.
        charm = 'Item Class: Amulets\nRarity: Rare\nQuiet Test\nLapis Amulet\n--------\nRequires: Level 24\n--------\n{ Prefix Modifier "Vigorous" (Tier: 3) — Life }\n+90 to maximum Life\n'
        q('#search h1').click()
        paste(page, charm)
        expect(q('#search')).to_be_visible()
        expect(q('#fcategory')).to_have_value('Amulet')
        expect(q('#f_level')).to_have_value('24')
        expect(q('#f_buyoutMin')).to_have_value('')
        expect(q('#f_budget')).to_have_value('')
        expect(section(page, 'type_filters')).to_be_checked()
        expect(section(page, 'stats')).to_be_checked()
        assert q('#f_pdps').count() == 0
        paste(page, charm+'--------\n~b/o 2 chaos\n')
        expect(q('#fpriceCurrency')).to_have_value('chaos')
        expect(q('#f_budget')).to_have_value('2')
        q('#openTrade').click()
        ask, _ = decode(q('#tradeLink').get_attribute('href'))
        assert ask['filters']['trade_filters']['filters']['price'] == {'option':'chaos','max':2},ask
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
        ctx.close()
    browser.close()
server.shutdown()
print('PASS Appraisal → Edit filters in Trade / direct Trade paste at 1360px and 390px')
