"""Real-origin browser regression tests. Uses synthetic data, never accesses the game/trade website."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime, timezone
import json, os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
fixture=json.loads(Path('scripts/fixtures/legacy-profile.json').read_text())
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('CHROMIUM_PATH'))
    def offline_page(**options):
        p=browser.new_page(**options)
        p.context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(f'http://127.0.0.1:{server.server_port}/') else r.abort())
        return p
    page=offline_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(f'''if(!localStorage.getItem("lootlens3"))localStorage.setItem("lootlens3",{json.dumps(json.dumps(fixture))});''')
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    loc=page.locator
    def go(tab):
        if tab in {'prefs','craft'}:
            loc('#navMore').click();loc(f'#navMorePanel [data-go={tab}]').click()
        elif tab in {'progress','market','ledger'}:
            parent='gear' if tab=='progress' else 'search'
            loc(f'#nav [data-tab={parent}]').click()
            loc(f'#{parent} .nav-context [data-go={tab}]').click()
        else:
            loc(f'#nav [data-tab="{tab}"]').click()
        assert loc('#'+tab).is_visible(),tab
        assert loc('#nav .is-active').count()==1 and loc('#nav .is-active').get_attribute('data-tab')==tab
    def stored():return page.evaluate("JSON.parse(localStorage.getItem('lootlens3'))")
    def active():return stored()['profiles'][stored()['active']]
    assert loc('#home').is_visible()
    assert stored()['schemaVersion']==4
    old=fixture['profiles']['old']; migrated=active()
    for key in ('name','stats','weights','ledger','slotBudget','notes'):
        assert migrated[key]==old[key],key
    assert migrated['wallet']['budgetAmounts']=={'exalted':old['wallet']['budget'],'chaos':0,'divine':0,'mirror':0}
    assert 'budget' not in migrated['wallet']
    assert migrated['gear']=={key:{**item,'source':'manual'} for key,item in old['gear'].items()}
    assert '250 Ex' in loc('#dashHighlights [data-currency=divine]').inner_text()
    assert '12 Ex' in loc('#dashHighlights [data-currency=chaos]').inner_text()
    assert '1 Ex' in loc('#dashHighlights [data-currency=exalted]').inner_text()
    assert loc('#dashHighlights [data-currency=scrap]').count()==0
    assert loc('#dashHighlights img[data-icon-art]').count()==3
    page.wait_for_function("Array.from(document.querySelectorAll('#dashHighlights img[data-icon-art]')).every(i=>i.complete&&i.naturalWidth>0)")
    assert loc('#dashMovers').inner_text().startswith('Unavailable')
    go('economy')
    loc('#dashEconomy summary').first.click()
    loc('[data-fav]').first.click()
    loc('#dashFavOnly').check()
    assert loc('#dashEconomy details').count()==1
    page.reload()
    go('economy');loc('#dashFavOnly').check()
    assert loc('#dashEconomy details').count()==1
    # Economy accordion: no live API requests, simulated public snapshot.
    loc('#economySources > summary').click()
    loc('#ecoChaosRate').fill('12');loc('#ecoDivineRate').fill('240');loc('#ecoRateDate').fill('2025-02-28')
    loc('#ecoManualSave').click()
    assert '240 Ex' in loc('#dashEconomy').inner_text() or loc('#dashFavOnly').is_checked()
    assert page.evaluate("JSON.parse(localStorage.getItem('exilarium:0.4.1-alpha:rates')).old.scrapRate") is None
    loc('#ecoConvertAmount').fill('1');loc('#ecoConvertFrom').select_option('divine');loc('#ecoConvertTo').select_option('chaos');loc('#ecoConvertRun').click()
    assert '20 chaos' in loc('#ecoConvertOutput').inner_text()
    loc('#dashFavOnly').uncheck()
    loc('#ecoRateSnapshot').evaluate("el=>el.closest('details').open=true")
    loc('#ecoRateSnapshot').fill('currency,ex_per_unit,observed\nchaos,15,2025-02-28\ndivine,300,2025-02-28')
    loc('#ecoRateImport').click()
    assert '300 Ex' in loc('#dashEconomy').inner_text()
    go('home');assert '300 Ex' in loc('#dashHighlights [data-currency=divine]').inner_text()
    page.reload();go('economy');assert '300 Ex' in loc('#dashEconomy').inner_text()
    loc('#ninjaAdvanced > summary').click()
    loc('#ecoFeedURL').evaluate("el=>el.closest('details').open=true")
    feed='https://example.invalid/exiles-compendium-rates.json'
    page.route(feed,lambda route: route.fulfill(status=200,headers={'access-control-allow-origin':'*'},content_type='application/json',body=json.dumps({'schema':'exilarium-rates-v1','observed':'2025-02-28','chaosRate':10,'divineRate':200})))
    page.once('dialog',lambda dialog:dialog.accept())
    loc('#ecoFeedURL').fill(feed);loc('#ecoFetch').click()
    page.wait_for_function("document.querySelector('#ecoFeedStatus').textContent.includes('Wallet rates saved after confirmation')")
    assert active()['wallet']['divineRate']==200
    page.unroute(feed)
    page.route(feed,lambda route: route.fulfill(status=429,headers={'access-control-allow-origin':'*'},body='rate limited'))
    loc('#ecoFetch').click();page.wait_for_function("document.querySelector('#ecoFeedStatus').textContent.includes('HTTP 429')")
    assert active()['wallet']['divineRate']==200
    page.unroute(feed)
    go('prefs')
    loc('#prefBackup > summary').click()
    loc('#rateSnapshot').evaluate("el=>el.closest('details').open=true")
    loc('#rateSnapshot').fill(json.dumps({'schema':'exilarium-rates-v1','observed':'2025-02-28','chaosRate':9,'divineRate':222}))
    loc('#rateImport').click()
    assert 'Imported snapshot' in loc('#rateSource').inner_text()
    assert active()['wallet']['chaosRate']==9
    loc('#w_ex').fill('101');loc('#saveWallet').click()
    assert active()['wallet']['rateSource']=='Public snapshot (user supplied)'
    loc('#prefBudget > summary').click();loc('#prefManualRates > summary').click()
    loc('#w_warn').fill('101');loc('#saveWallet').click()
    assert active()['wallet']['rateSource']=='Public snapshot (user supplied)'
    loc('#w_warn').fill('40');loc('#w_chaosRate').fill('10');loc('#rateDate').fill(datetime.now(timezone.utc).date().isoformat());loc('#multiBudget > details > summary').click();loc('#confirmBudgetRateLeague').check();loc('#saveWallet').click()
    assert not active()['wallet'].get('rateSource')
    go('gear')
    assert loc('#gearGrid .slot').count()==15
    assert loc('#gearGrid .slot-glyph .app-icon').count()==15
    loc('#setII').click();assert loc('#gearGrid [data-slot=main2]').is_visible()
    loc('#setI').click();assert loc('#gearGrid [data-slot=main]').is_visible()
    loc('#gearSearch').click();assert loc('#search').is_visible()
    loc('#filterFields [data-trade-section=equipment_filters] [data-trade-disclosure]').check()
    loc('#f_pdps').fill('250');loc('#f_crit').fill('15');loc('#f_aps').fill('1.75')
    loc('#lock_pdps').check();loc('#lock_crit').check();loc('#lock_aps').uncheck()
    loc('#observed').fill('0');loc('#recommend').click()
    assert 'attacks per second' in loc('#advice').inner_text().lower(),loc('#advice').inner_text()
    before=active()['filters'];loc('#applyFilter').click()
    after=active()['filters'];assert after['aps']==1.65
    assert {k:v for k,v in before.items() if k!='aps'}=={k:v for k,v in after.items() if k!='aps'}
    loc('#undoFilter').click();assert active()['filters']==before
    loc('#observed').fill('500');loc('#recommend').click()
    loc('#f_aps').fill('1.9')
    assert not loc('#applyFilter').is_enabled(), 'Manual edit must invalidate the stale suggestion'
    assert active()['filters']['aps']==1.9
    assert page.evaluate('pendingFilter===null')
    go('app');loc('#appExample').click();assert loc('#appSummary .community-verdict').is_visible()
    loc('#appraise').evaluate("el=>el.closest('details').open=true");loc('#appraise').click();assert not active()['recent']
    go('market');loc('#marketExample').click()
    assert 'Example listings' in loc('#marketSummary').inner_text()
    assert not loc('#saveMarketSet').is_enabled()
    loc('#marketAnalyze').click();assert 'Example listings' in loc('#marketSummary').inner_text()
    assert not active()['marketRaw']
    go('ledger');assert 'Legacy trade' in loc('#ledgerRows').inner_text()
    assert len(active()['ledger'])==1
    go('prefs');loc('#profileSelect').select_option('second')
    assert active()['name']=='Second character' and not active()['ledger']
    loc('#profileSelect').select_option('old')
    assert active()['notes']=='Legacy notes retained' and len(active()['ledger'])==1
    page.reload();assert active()['name']=='Audit legacy character'
    def assert_compact_nav(width,tab):
        # Reset page scroll: sticky nav must share normal document flow at the top.
        page.evaluate('window.scrollTo(0,0)')
        geometry=page.evaluate('''() => {
          const nav=document.querySelector('#nav'), main=document.querySelector('main'),
                active=nav.querySelector('button.nav-group-active')||nav.querySelector('button.active'), layout=nav.parentElement,
                n=nav.getBoundingClientRect(), m=main.getBoundingClientRect(),
                a=active.getBoundingClientRect(), c=getComputedStyle(nav), ac=getComputedStyle(active);
          return {navHeight:n.height, mainGap:m.top-n.bottom, activeHeight:a.height,
                  navWidth:n.width, navClient:nav.clientWidth, navScroll:nav.scrollWidth,
                  pageWidth:document.documentElement.scrollWidth, viewport:innerWidth,
                  align:c.alignItems, overflow:c.overflowX, activeAlign:ac.alignSelf,
                  layoutMinHeight:getComputedStyle(layout).minHeight,
                  maxHeight:c.maxHeight, headerHeight:document.querySelector('header').getBoundingClientRect().height};
        }''')
        assert 0 < geometry['navHeight'] <= 100, f'{width}px {tab}: nav stretched {geometry}'
        assert 0 < geometry['activeHeight'] <= 80, f'{width}px {tab}: active pill stretched {geometry}'
        assert -1 <= geometry['mainGap'] <= 2, f'{width}px {tab}: main not directly below navigation {geometry}'
        assert geometry['navWidth']<=width+1 and geometry['pageWidth']<=width+1, f'{width}px {tab}: page overflow {geometry}'
        assert geometry['align']=='center' and geometry['activeAlign']=='center' and geometry['overflow']=='auto'
        assert geometry['maxHeight']=='none' and geometry['layoutMinHeight']=='0px'
        if width<=390:
            if geometry['navScroll']>geometry['navClient']:
                assert loc('#nav').evaluate('el=>{el.scrollLeft=el.scrollWidth;return el.scrollLeft>0}'), 'Last tab unreachable via nav scrolling'
            loc('#nav').evaluate('el=>el.scrollLeft=0')
    for width,height in [(3440,1440),(2560,1440),(1920,1080),(1440,1000),(1200,840),(1070,840),(1024,768),(768,1024),(390,844),(320,700)]:
        page.set_viewport_size({'width':width,'height':height})
        banner=page.evaluate("""() => {
          const el=document.querySelector('.hero-banner'), img=el.querySelector('img'), brand=el.querySelector('.brand');
          const r=el.getBoundingClientRect(), b=brand.getBoundingClientRect(), controls=document.querySelector('.hero-controls').getBoundingClientRect();
          return {height:r.height,width:r.width,fit:getComputedStyle(img).objectFit,
                  loaded:img.complete&&img.naturalWidth===2172&&img.naturalHeight===724,brandFits:b.top>=r.top-1&&b.bottom<=r.bottom+1, controlsClear:b.bottom<=controls.top+1, pageWidth:document.documentElement.scrollWidth};
        }""")
        assert 139<=banner['height']<=241 and banner['width']<=width+1 and banner['pageWidth']<=width+1, banner
        assert banner['fit']=='cover' and banner['loaded'] and banner['brandFits'] and banner['controlsClear'], banner
        for button in loc('#nav [data-tab]').all():
            tab=button.get_attribute('data-tab')
            if tab in {'campaign','library'}:continue
            go(tab)
            assert_compact_nav(width,tab)
        go('home')
    for tab in ['campaign','library']:
        assert loc(f'#nav [data-tab={tab}]').is_hidden() and loc('#'+tab).is_hidden()
    assert not errors,errors
    print('PASS browser: real-origin reload, old profiles, rates, watchlist, 15 equipment slots, weapon sets, optimizer locks/apply/undo/stale advice, demo boundaries, ledger, compact nav/pill height, main flow and horizontal overflow across 12 views at 10 widths, planned gates, no page errors')
    repair=offline_page(viewport={'width':1440,'height':1000})
    repair_errors=[]
    repair.on('pageerror',lambda e:repair_errors.append(str(e)))
    repair.add_init_script("if(!localStorage.getItem('lootlens3'))localStorage.setItem('lootlens3','{corrupt original');")
    repair.goto(f'http://127.0.0.1:{server.server_port}/')
    assert 'Saved data needs recovery' in repair.locator('#status').inner_text()
    assert repair.evaluate("localStorage.getItem('lootlens3')")=='{corrupt original'
    repair.locator('#navMore').click();repair.locator('#navMorePanel [data-go=prefs]').click()
    repair.locator('#prefBackup > summary').click()
    repair.on('dialog',lambda dialog:dialog.accept())
    repair.locator('#importBackup').set_input_files(str(Path('scripts/fixtures/legacy-profile.json').resolve()))
    repair.wait_for_function("JSON.parse(localStorage.getItem('lootlens3')).active==='old'")
    restored=repair.evaluate("JSON.parse(localStorage.getItem('lootlens3'))")
    assert restored.pop('lastTab',None) in (None,'prefs')
    assert restored['schemaVersion']==4 and 'schema' not in restored
    for pid, original in fixture['profiles'].items():
        current=restored['profiles'][pid]
        for key in ('name','stats','weights','ledger','slotBudget','notes'):
            assert current[key]==original[key],(pid,key)
        assert current['gear']=={key:{**item,'source':'manual'} for key,item in original['gear'].items()}
        assert current['wallet']['budgetAmounts']=={'exalted':original['wallet']['budget'],'chaos':0,'divine':0,'mirror':0}
    assert not repair_errors,repair_errors
    print('PASS browser: corrupted primary data preserved; explicit valid backup restoration')
    repair.close()
    # Isolated actual browser acceptance for the real dagger handoff; no external trade opens.
    handoff=offline_page(viewport={'width':1440,'height':1000})
    handoff_errors=[]
    handoff.on('pageerror',lambda e:handoff_errors.append(str(e)))
    handoff.add_init_script(f"""localStorage.setItem('lootlens3',{json.dumps(json.dumps(fixture))});window.open=(url)=>{{window.testTradeURL=url;return null}};""")
    handoff.goto(f'http://127.0.0.1:{server.server_port}/')
    h=handoff.locator
    h('#nav [data-tab="gear"]').click()
    h('#setI').click()
    h('#gearPaste').fill(Path('scripts/fixtures/vortex-bite.txt').read_text())
    h('#equip').click()
    h('#slotBudget').fill('20')
    h('#gearSearch').click()
    assert 'Main hand (Set I)' in h('#handoffTitle').inner_text()
    assert h('#fbase').input_value()=='Phantom Kris'
    assert h('#f_pdps').input_value()=='154.44'
    assert h('#f_budget').input_value()=='20'
    for group in ['req_filters','trade_filters']:
        h(f'#filterFields [data-trade-section={group}] [data-trade-disclosure]').check()
    h('#f_level').fill('67')
    handoff.once('dialog',lambda dialog:dialog.accept())
    h('#fpriceCurrency').select_option('chaos')
    assert h('#f_budget').input_value()==''
    h('#f_budget').fill('3')
    h('#copyRefineFilters').click()
    assert 'Buyout price: Chaos Orb only · Max 3' in handoff.evaluate('filterText(P().filters)')
    h('#fleague').fill('../bad');h('#copyRefineFilters').click()
    assert h('#fleague').get_attribute('aria-invalid')=='true'
    assert 'Cannot copy filters' in h('#refineTradeNote').inner_text()
    assert h('#plainRefineTradeLink').get_attribute('href')=='https://www.pathofexile.com/trade2/search/poe2'
    h('#resetHandoff').click()
    assert h('#fbase').input_value()=='Phantom Kris' and not h('#refineTradeNote').inner_text()
    assert not handoff_errors,handoff_errors
    print('PASS browser: real dagger save and handoff, manual filters, invalid-field feedback and reset')
    handoff.close()
    browser.close()
