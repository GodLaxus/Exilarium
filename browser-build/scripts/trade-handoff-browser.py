"""Offline paste-first Appraisal → Trade handoff and manual filter text."""
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

FIXTURE = Path('scripts/fixtures/vortex-bite.txt').read_text().replace(
    '{ Suffix Modifier "of Victory" (Tier: 7) — Life }\nGain 9(7-9) Life per enemy killed',
    '{ Suffix Modifier "of Vitality" (Tier: 3) — Life }\n+100 to maximum Life',
)

def copied(page):
    expected = page.evaluate('filterText(readFilters({commit:false}))')
    page.locator('#copyRefineFilters').click()
    expect(page.locator('#refineTradeNote')).to_contain_text('Copied')
    actual = page.evaluate('navigator.clipboard.readText()')
    assert actual == expected
    return actual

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
        ctx = browser.new_context(viewport={'width': width, 'height': 950}, permissions=['clipboard-read','clipboard-write'])
        ctx.route('**/*', lambda r: local_route(r, origin))
        page = ctx.new_page()
        page.set_default_timeout(4500)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(origin + '/')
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
        style = '''el => {
          const s = getComputedStyle(el);
          return [s.backgroundColor,s.borderColor,s.color,s.borderRadius,s.fontWeight,s.textDecorationLine];
        }'''
        appraisal_style = q('#appSearchTop .quick-trade-link').evaluate(style)
        initial = page.evaluate('filterText(current.compare.filter)')
        q('#appEditTrade').click()
        expect(q('#search')).to_be_visible()
        link = q('#plainRefineTradeLink')
        assert link.evaluate(style) == appraisal_style
        if width == 390:
            assert link.bounding_box()['height'] >= 44
            assert link.bounding_box()['width'] == q('#copyRefineFilters').bounding_box()['width']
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
        initial_copy = copied(page)
        assert 'League: Conquerors of Wraeclast' in initial_copy
        assert 'Item category: Dagger' in initial_copy and 'Item rarity: Rare' in initial_copy
        assert 'Exact base: Phantom Kris' in initial_copy
        assert 'Buyout price: Exalted Orb only · Min 1 · Max 5' in initial_copy
        assert 'Required level: Max 49' in initial_copy
        assert 'Maximum life' in initial_copy and 'Maximum Darkness' not in initial_copy
        q('#refineBaseBroad').click()
        expect(q('#fbase')).to_have_value('')
        assert copied(page)==initial_copy.replace('Exact base: Phantom Kris\n','')
        page.reload()
        expect(q('#refineBaseExact')).to_have_text('Exact base (Phantom Kris)')
        q('#refineBaseExact').click()
        expect(q('#fbase')).to_have_value('Phantom Kris')
        assert copied(page)==initial_copy
        for key in ('req_filters','trade_filters'):
            section(page,key).check()
        for line in initial.splitlines():
            if line.startswith(('Physical DPS:', 'Final weapon critical chance:', 'Attacks per second:')):
                assert line in initial_copy

        # The core fix: explicitly edit both ranges on Trade, not back in Appraisal.
        q('#f_buyoutMin').fill('2')
        q('#f_budget').fill('40')
        q('#f_level').fill('71')
        q('#f_reqMin').fill('42')
        edited = copied(page)
        assert 'Buyout price: Exalted Orb only · Min 2 · Max 40' in edited
        assert 'Required level: Min 42 · Max 71' in edited
        assert edited.split('Stat filters', 1)[-1] == initial_copy.split('Stat filters', 1)[-1]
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
        assert 'Buyout price: Chaos Orb only · Max 2' in copied(page)
        q('#refineSearch').evaluate("(el)=>el.scrollIntoView({block:'start',behavior:'instant'})")
        y = q('#refineSearch').bounding_box()['y']
        assert page.evaluate('window.scrollY') > 100
        page.evaluate('(t)=>navigator.clipboard.writeText(t)', FIXTURE)
        page.keyboard.press('Shift+Insert')
        expect(q('#fcategory')).to_have_value('Dagger')
        expect(q('#refineTradeNote')).to_contain_text('Copied item filters are ready to edit.')
        expect(q('#status')).not_to_contain_text('Copied item filters are ready to edit.')
        assert abs(q('#refineSearch').bounding_box()['y'] - y) < 3
        expect(q('#plainRefineTradeLink')).to_have_attribute('href', 'https://www.pathofexile.com/trade2/search/poe2')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
        ctx.close()
    browser.close()
server.shutdown()
print('PASS Appraisal → Edit filters in Trade / direct Trade paste and Shift+Insert scroll preservation at 1360px and 390px')
