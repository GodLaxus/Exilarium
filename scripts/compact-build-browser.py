"""Compact My Build polish regression for a staged Pages directory."""
import base64
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

stage = Path(sys.argv[1]).resolve()
origin = 'https://preview.example.invalid/Exiles-Compendium/'
art_fixtures = Path(sys.argv[2]) if len(sys.argv)>2 else None
art_sources = {'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lSZXJvbGxSYXJlIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/c0ca392a78/CurrencyRerollRare.png': 'chaos', 'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lNb2RWYWx1ZXMiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/2986e220b3/CurrencyModValues.png': 'divine', 'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb1JhcmUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/ad7c366789/CurrencyAddModToRare.png': 'exalted'}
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
ring = """Item Class: Rings
Rarity: Rare
Retention Fixture
Gold Ring
--------
Item Level: 55
--------
{ Prefix Modifier "Virile" (Tier: 2) }
+85 to maximum Life
"""
gear_keys = ['main','off','helmet','body','gloves','boots','amulet','ring1','ring2','belt','lifeFlask','manaFlask','charm1','charm2','charm3']
assert (stage / 'index.html').is_file(), f'Missing staged index.html: {stage}'
with sync_playwright() as pw:
    chromium = os.environ.get('CHROMIUM_PATH')
    browser = pw.chromium.launch(executable_path=chromium, args=['--no-sandbox'])
    for width, height in ((1920,1080), (390,844)):
        ctx = browser.new_context(viewport={'width':width,'height':height}, permissions=['clipboard-read','clipboard-write'])
        def route(r):
            if r.request.url in art_sources:
                if art_fixtures is not None:
                    art=art_fixtures/(art_sources[r.request.url]+'.png')
                    return r.fulfill(path=str(art),content_type='image/png')
                # In CI only, use a transparent transport fixture for the exact mapped URL.
                body=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM9sAAAAASUVORK5CYII=')
                return r.fulfill(body=body,content_type='image/png')
            if r.request.url.rstrip('/') == official and r.request.is_navigation_request():
                return r.fulfill(body='Official trade destination, intercepted offline')
            if r.request.url.startswith(origin):
                asset = (stage / (r.request.url.removeprefix(origin).split('?')[0] or 'index.html')).resolve()
                if asset.is_relative_to(stage) and asset.is_file():
                    return r.fulfill(path=str(asset))
            return r.abort()
        ctx.route('**/*',route)
        page=ctx.new_page()
        page.set_default_timeout(5000)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(origin,timeout=15000)
        q=page.locator
        expect(q('#gear')).to_be_visible()
        expect(q('#home')).to_be_hidden()
        expect(q('#nav [data-tab=home]')).to_be_hidden()
        no_overflow=lambda:page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        nav=lambda key:q(f'#nav [data-tab="{key}"]')
        build=lambda:nav('gear').click()
        build()
        expect(q('#gear')).to_be_visible()
        expect(q('#buildReadiness')).to_be_visible()
        expect(q('#buildSlotPicker')).to_be_visible()
        expect(q('#buildBudgetMenu > summary')).to_be_visible()
        # Verify the brand assets against the same Pages-style subpath as the workspace.
        logo=q('.build-brand img')
        expect(logo).to_be_visible()
        assert logo.evaluate('(img)=>img.decode().then(()=>img.naturalWidth > 0)')
        banner=q('#nav' if width>=768 else '.build-brand')
        assert banner.evaluate(r'''async el=>{
          const css=getComputedStyle(el,"::before"), match=css.backgroundImage.match(/url\("([^"]+)"\)/);
          if(!match || !match[1].endsWith('/Exiles-Compendium/assets/exiles-compendium-hero-ruins.webp'))return false;
          const image=new Image();image.src=match[1];await image.decode();
          return image.naturalWidth>0&&css.backgroundSize==='cover'&&css.backgroundPosition==='50% 38%'&&css.filter==='brightness(0.78) contrast(1.08)';
        }''')
        assert q('#nav :is([data-tab=gear],#twEntry,#buildCurrencyNav,[data-tab=economy])').evaluate_all(
          '(buttons)=>buttons.length===4&&buttons.every(b=>!!b.getClientRects().length)')
        expect(q('#buildCharacterMenu > summary')).to_be_visible()
        wordmark=q('.build-brand strong')
        assert wordmark.evaluate('(name)=>getComputedStyle(name).fontWeight==="650"')
        if width==1920:
            assert banner.evaluate('''nav=>{
                const centers=[...nav.children].filter(e=>e.getClientRects().length).map(e=>{
                  const r=e.getBoundingClientRect();return r.top+r.height/2;
                });
                return Math.max(...centers)-Math.min(...centers)<=2;
            }''')
            if os.environ.get('COMPENDIUM_HEADER_SCREENSHOT'):
                banner.screenshot(path=os.environ['COMPENDIUM_HEADER_SCREENSHOT'],animations='disabled')

        footer=q('.build-collapsed-footer')
        footer_logo=footer.locator('.build-footer-brand img')
        footer_logo.scroll_into_view_if_needed()
        assert footer_logo.evaluate('(img)=>img.decode().then(()=>img.naturalWidth > 0 && img.getBoundingClientRect().width===32)')
        legal=footer.locator('.about-legal')
        expect(legal).not_to_have_attribute('open','')
        expect(footer.locator('#tradeDisclosure')).to_be_visible()
        expect(footer.locator('#supportCompendium')).to_be_visible()
        legal.locator('summary').click()
        expect(legal.get_by_role('link',name='Source-available license')).to_be_visible()
        expect(legal.locator('#compendiumRevision')).to_be_visible()
        legal.locator('summary').click()
        page.evaluate('scrollTo(0,0)')

        if width>=768:
            expect(q('.build-brand small')).to_be_visible()
            assert 72<=banner.bounding_box()['height']<=96
            assert q('.build-columns').evaluate('e=>getComputedStyle(e).gridTemplateColumns.split(" ").length')==3
            assert q('#gearSearch').bounding_box()['y']+q('#gearSearch').bounding_box()['height']<=height
        else:
            expect(q('.build-brand small')).to_be_hidden()
            assert banner.bounding_box()['height']==64
        assert no_overflow(), 'My Build creates horizontal page scroll'
        expect(q('#gearGrid [data-slot]')).to_have_count(15)
        assert q('#gearGrid [data-slot]').evaluate_all("(els)=>els.map(e=>e.dataset.slot)")==gear_keys
        assert q('#gearGrid [data-slot]').evaluate_all("(els)=>els.every(e=>e.dataset.equipped==='no')"), 'Fresh profile should not imply equipped demo gear.'
        expect(q('#buildSlotPicker')).to_have_value('main')
        if width==1920:
            assert q('#gearGrid').bounding_box()['y']+q('#gearGrid').bounding_box()['height']<=height
        expect(q('#gearPaste')).to_be_hidden()
        q('#buildPasteDrawer > summary').click()
        expect(q('#gearPaste')).to_be_visible()
        q('#buildPasteDrawer > summary').click()
        expect(q('#gearPaste')).to_be_hidden()
        for drawer in ('#buildCharacterSheet','#buildJewelryActions'):
            expect(q(drawer)).not_to_have_attribute('open','')
        progress=q('#buildReadiness progress')
        expect(progress).to_have_attribute('value','0')
        def grid_sync(keys):
            assert q('#gearGrid [data-slot]').evaluate_all('(els)=>els.map(e=>e.dataset.slot)')==keys
            assert q('#buildSlotPicker option').evaluate_all('(els)=>els.map(e=>e.value)')==keys
        grid_sync(gear_keys)
        q('#gearGrid [data-slot=lifeFlask]').click()
        expect(q('#buildSlotPicker')).to_have_value('lifeFlask')
        q('#buildSlotPicker').select_option('manaFlask')
        expect(q('#gearGrid [data-slot=manaFlask]')).to_have_attribute('aria-pressed','true')
        q('#setII').click()
        grid_sync(['main2','off2']+gear_keys[2:])
        expect(q('#buildSlotPicker')).to_have_value('main2')
        q('#buildSlotPicker').select_option('off2')
        expect(q('#gearGrid [data-slot=off2]')).to_have_attribute('aria-pressed','true')
        q('#setI').click()
        q('#buildSlotPicker').select_option('helmet')
        expect(q('#gearGrid [data-slot=helmet]')).to_have_attribute('aria-pressed','true')
        # Save the profile-wide fallback and verify it survives a full document reload.
        q('#buildBudgetMenu > summary').click()
        expect(q('#buildGlobalBudget')).to_have_value('20')
        q('#buildGlobalBudget').fill('35')
        expect(q('#buildBudgetEstimate')).to_contain_text('35 Exalted')
        q('#buildBudgetForm button[type=submit]').click()
        expect(q('#buildBudgetTotal')).to_contain_text('35 Ex')
        page.reload(timeout=15000)
        expect(q('#gear')).to_be_visible()
        expect(q('#buildBudgetTotal')).to_contain_text('35 Ex')
        expect(q('#buildBudgetMenu')).not_to_have_attribute('open','')
        q('#buildSlotPicker').select_option('helmet')
        if not q('#buildPasteDrawer').evaluate('(d)=>d.open'):
            q('#buildPasteDrawer > summary').click()
        q('#gearPaste').fill(helmet)
        q('#gearPaste').press('Enter')
        expect(progress).to_have_attribute('value','1')
        expect(q('#gearGrid [data-slot=helmet]')).to_contain_text('Pandemonium Corona')
        expect(q('#gearPaste')).to_be_hidden()
        before=page.evaluate('JSON.stringify(P().gear)')
        q('#gearSearch').click()
        expect(q('#twSource')).to_have_text('Equipped upgrade search · Pandemonium Corona')
        expect(q('#fcategory')).to_have_value('Helmet')
        expect(q('#f_budget')).to_have_value('35')
        q('#copyRefineFilters').click()
        copied=page.evaluate('navigator.clipboard.readText()')
        for text in ('Helmet', 'Corsair Cap', 'Min 421', 'Min 107', 'Fire resistance (explicit): Min 18',
                     'Lightning resistance (explicit): Min 33', 'Max 35'):
            assert text in copied,copied
        expect(q('#tradeNotSent')).to_contain_text('75 DEX')
        expect(q('#plainRefineTradeLink')).to_have_attribute('href',official)
        with ctx.expect_page() as trade:
            q('#plainRefineTradeLink').click()
        trade.value.wait_for_load_state('domcontentloaded')
        assert trade.value.url.rstrip('/')==official
        trade.value.close()
        build()
        q('#buildSlotPicker').select_option('helmet')
        if not q('#slotBudget').is_visible():
            # Slot limits may live in a progressive disclosure separate from item text.
            closed=q('#gear details:not([open])').filter(has=q('#slotBudget'))
            while closed.count():
                closed.first.locator(':scope > summary').click()
        q('#slotBudget').fill('22')
        q('#saveSlotBudget').click()
        q('#gearSearch').click()
        expect(q('#f_budget')).to_have_value('22')
        assert page.evaluate('JSON.stringify(P().gear)')==before
        build()
        q('#buildSlotPicker').select_option('ring1')
        expect(q('#slotBudget')).to_have_value('')
        if not q('#buildPasteDrawer').evaluate('(d)=>d.open'):
            q('#buildPasteDrawer > summary').click()
        q('#gearPaste').fill(ring)
        q('#equip').click()
        expect(q('#gearGrid [data-slot=ring1]')).to_contain_text('Retention Fixture')
        expect(progress).to_have_attribute('value','2')
        q('#buildSlotPicker').select_option('helmet')
        expect(q('#slotBudget')).to_have_value('22')
        if not q('#unequip').is_visible():
            q('#buildPasteDrawer > summary').click()
        dlg=[]
        page.once('dialog',lambda d:(dlg.append(d.type),d.dismiss()))
        q('#unequip').click()
        assert dlg==['confirm'], dlg
        expect(q('#gearGrid [data-slot=helmet]')).to_contain_text('Pandemonium Corona')
        page.once('dialog',lambda d:(dlg.append(d.type),d.accept()))
        q('#unequip').click()
        assert dlg==['confirm','confirm'], dlg
        expect(q('#gearGrid [data-slot=helmet]')).to_have_attribute('data-equipped','no')
        expect(q('#gearGrid [data-slot=ring1]')).to_contain_text('Retention Fixture')
        expect(q('#buildSlotPicker')).to_have_value('helmet')
        expect(progress).to_have_attribute('value','1')
        build()
        q('#buildAppraiseQuick').click()
        expect(q('#app')).to_be_visible()
        build()
        q('#buildTradeQuick').click()
        expect(q('#search')).to_be_visible()
        for btn,target in (('#twEntry','#search'),('#buildCurrencyNav','#prefs'),('#nav [data-tab=economy]','#economy')):
            build();q(btn).click();expect(q(target)).to_be_visible()
        def decoded_art(selector):
            imgs=q(selector)
            expect(imgs).to_have_count(3)
            for image in imgs.all():
                image.scroll_into_view_if_needed()
                expect(image).to_be_visible()
            assert imgs.evaluate_all('(imgs)=>imgs.every(i=>i.complete && i.naturalWidth>0 && i.naturalHeight>0)'), selector
            urls=set(imgs.evaluate_all('(imgs)=>imgs.map(i=>i.currentSrc)'))
            assert urls==set(art_sources), (selector,urls)
        build()
        decoded_art('#buildMarketSidebar img[data-currency-icon]')
        q('#buildCurrencyNav').click()
        decoded_art('#walletFields img[data-currency-icon]')
        build()
        q('#buildCharacterMenu > summary').click()
        q('#buildOpenSheet').click()
        expect(q('#buildCharacterSheet')).to_be_visible()
        expect(q('#buildCharacterMenu')).not_to_have_attribute('open','')
        q('#buildCharacterSheet').get_by_role('button',name='Close',exact=True).click()
        expect(q('#buildCharacterSheet')).to_be_hidden()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        ctx.close()
        print(f'PASS {width}x{height}: Home, Build order and weapon sets, slot sync, progressive paste, profile budget, helmet Trade/copy, quick links')
    browser.close()
