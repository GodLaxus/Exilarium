"""Regression: Build-slot searches must replace the old jewelry view, not hide filters."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

stage = Path(sys.argv[1]).resolve()
origin = 'https://preview.example.invalid/'
official = 'https://www.pathofexile.com/trade2/search/poe2'
helmet = """Item Class: Helmets
Rarity: Rare
Pandemonium Corona
Corsair Cap
--------
Quality: +9%
Evasion Rating: 421
--------
Requires: Level 60, 75 Dex
--------
Sockets: S
--------
Item Level: 68
--------
{ Prefix Modifier "Virile" (Tier: 2) }
+107 (100-119) to maximum Life
{ Suffix Modifier "of the Furnace" (Tier: 4) }
+18 (16-20)% to Fire Resistance
{ Suffix Modifier "of the Maelstrom" (Tier: 2) }
+33 (31-35)% to Lightning Resistance
{ Suffix Modifier "of the Savant" (Tier: 4) }
+25 (24-27) to Intelligence
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width in (1360, 390):
        ctx = browser.new_context(viewport={'width': width, 'height': 960}, permissions=['clipboard-read','clipboard-write'])
        def route(r):
            if r.request.url == official and r.request.is_navigation_request():
                return r.fulfill(body='Official Trade link intercepted for offline test')
            if r.request.url.startswith(origin):
                asset = stage / (r.request.url.removeprefix(origin).split('?')[0] or 'index.html')
                if asset.is_file():
                    return r.fulfill(path=str(asset))
            return r.abort()
        ctx.route('**/*', route)
        page = ctx.new_page()
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(origin)
        q = page.locator
        # A sample starts the jewelry controller without attaching any Trade draft.
        if q('#buildCharacterMenu').count():
            q('#buildCharacterMenu > summary').click()
            q('#buildOpenJewelry').click()
        elif q('#buildJewelryActions').count():
            q('#buildJewelryActions > summary').click()
        q('#upgradeHome [data-up-action=sample]').click()
        expect(q('#upgradeApp')).to_be_visible()
        q('#nav [data-tab=gear]').click()
        q('#gearGrid [data-slot=helmet]').click()
        if q('#buildPasteDrawer').count() and not q('#buildPasteDrawer').evaluate('(el)=>el.open'):
            q('#buildPasteDrawer > summary').click()
        q('#gearPaste').fill(helmet)
        q('#gearPaste').press('Enter')
        expect(q('#gearGrid [data-slot=helmet]')).to_contain_text('Pandemonium Corona')
        # The effective cap is the lower of global spending and the slot cap.
        q('#buildBudgetMenu > summary').click()
        q('#buildGlobalBudget').fill('50')
        q('#buildGlobalBudget').press('Enter')
        expect(q('#buildBudgetTotal')).to_contain_text('50 Ex')
        q('#slotBudget').fill('40')
        before = page.evaluate('JSON.stringify(P().gear)')
        q('#gearSearch').click()
        expect(q('[data-tw-mode=trade]')).to_have_attribute('aria-pressed','true')
        expect(q('#twSource')).to_have_text('Equipped upgrade search · Pandemonium Corona')
        expect(q('#twEquippedHelp')).to_be_visible()
        expect(q('#upgradeApp')).to_be_hidden()
        expect(q('#filterFields')).to_be_visible()
        expect(q('#fcategory')).to_have_value('Helmet')
        expect(q('#f_budget')).to_have_value('40')
        expect(q('#copyRefineFilters')).to_be_visible()
        q('#copyRefineFilters').click()
        copied = page.evaluate('navigator.clipboard.readText()')
        for text in ('Helmet', 'Corsair Cap', 'Min 421', 'Min 107', 'Fire resistance (explicit): Min 18', 'Lightning resistance (explicit): Min 33', 'Max 40'):
            assert text in copied, copied
        expect(q('#tradeNotSent')).to_contain_text('75 DEX')
        expect(q('#plainRefineTradeLink')).to_have_attribute('href', official)
        with ctx.expect_page() as trade:
            q('#plainRefineTradeLink').click()
        trade.value.wait_for_load_state('domcontentloaded')
        assert trade.value.url == official
        assert page.evaluate('JSON.stringify(P().gear)') == before
        assert not errors, errors
        print(f'PASS {width}px: helmet filters, item baseline, buyout cap, Copy filters and official Trade appear after leaving jewelry mode.')
        ctx.close()
