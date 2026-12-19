"""Paste-first Quick Appraisal and the single-click official trade link."""
import base64, gzip, json, os, re
from pathlib import Path
from urllib.parse import urlsplit, unquote
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect

server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
dagger=Path('scripts/fixtures/vortex-bite.txt').read_text()
amulet='''Item Class: Amulets
Rarity: Rare
Skull Scarab
Lapis Amulet
--------
Item Level: 70
--------
{ Prefix Modifier "Vigorous" (Tier: 3) — Life }
+140 to maximum Life
{ Suffix Modifier "of the Mage" (Tier: 2) — Mana }
45% increased Mana Regeneration Rate
{ Suffix Modifier "of the Cold" (Tier: 3) — Cold, Resistance }
+28% to Cold Resistance
{ Suffix Modifier "of the Slayer" (Tier: 3) — Critical }
24% increased Critical Hit Chance
'''
bow='''Item Class: Bows
Rarity: Magic
Serrated Warden Bow
--------
Physical Damage: 19-31 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.15
--------
Requires: Level 11, 23 Dex
--------
Item Level: 16
--------
{ Prefix Modifier "Serrated" (Tier: 7) — Physical, Attack }
55% increased Physical Damage
'''
unknown_bow=bow.replace('Serrated Warden Bow','Serrated Uncatalogued Bow of Testing')
corrupt_ring='''Item Class: Rings
Rarity: Rare
Gale Loop
Gold Ring
--------
Item Level: 70
--------
{ Prefix Modifier "Vigorous" (Tier: 3) — Life }
+75 to maximum Life
--------
Corrupted
'''
def query(href):
    path=urlsplit(href).path
    token=path.rsplit('/',1)[-1];token+='='*((-len(token))%4)
    return json.loads(gzip.decompress(base64.urlsafe_b64decode(token))),unquote(path.split('/')[-2])

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':int(os.getenv('EXILES_COMPENDIUM_WIDTH') or os.getenv('COMPENDIUM_WIDTH','1360')),'height':950},permissions=['clipboard-write'])
    trade=[]
    def route(r):
        if r.request.url.startswith(origin+'/') or r.request.url.startswith('file:'):
            return r.continue_()
        if r.request.url.startswith('https://www.pathofexile.com/trade2/search/poe2/'):
            trade.append(r.request.url)
            return r.fulfill(status=200,body='Official trade results placeholder (no live request)')
        return r.abort()
    ctx.route('**/*',route)
    page=ctx.new_page()
    page.add_init_script("""Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
       writeText:navigator.clipboard?.writeText?.bind(navigator.clipboard),
       readText:()=>{window.readAttempts=(window.readAttempts||0)+1;throw Error('Clipboard reads must never be used');}
    }});""")
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(origin+'/')
    page.evaluate("document.getElementById('tradeExperimental').click()")
    q=page.locator
    def go(tab):
        if tab=='prefs':
            q('#navMore').click()
            q('#navMorePanel [data-go=prefs]').click()
        else:
            q(f'#nav [data-tab={tab}]').click()
        expect(q('#'+tab)).to_be_visible()
    def paste(raw):
        page.evaluate('(s)=>navigator.clipboard.writeText(s)',raw)
        page.keyboard.press('Control+V')
    def paste_event(raw,selector='body'):
        # Platforms map Shift+Insert to the same paste event; no keyboard shortcut listener.
        return page.evaluate("""([s,t])=>{const d=new DataTransfer();d.setData('text/plain',s);
          return document.querySelector(t).dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true,composed:true}));
        }""",[raw,selector])
    expect(q('header #quickHeader')).to_have_count(0)
    expect(q('#profileSelect')).to_be_visible()
    expect(q('#headerWallet')).to_be_visible()
    go('app')
    expect(q('#rawApp')).to_be_hidden()
    expect(q('#quickAffixes')).to_be_hidden()
    q('#appExample').click()
    expect(q('#appSummary')).to_contain_text('Sample')
    go('home')
    page.evaluate('(s)=>navigator.clipboard.writeText(s)', corrupt_ring)
    page.keyboard.press('Shift+Insert')
    expect(q('#app')).to_be_visible()
    expect(q('#appSummary')).to_contain_text('Gale Loop')
    # The owner's real pasted rare: build the search without displaying an empty value.
    foe=Path('scripts/fixtures/foe-slicer.txt').read_text()
    paste(foe)
    expect(q('#appSummary')).to_contain_text('Foe Slicer')
    expect(q('#appSummary')).to_contain_text('204.75 physical DPS')
    expect(q('#appSearchTop')).to_be_visible()
    expect(q('#appEstimate')).to_have_count(0)
    expect(q('#app')).not_to_contain_text('Not enough price data')
    expect(q('#app')).not_to_contain_text('Needs comparable prices')
    expect(q('#app')).not_to_contain_text('Median observed ask')
    fixture=foe.splitlines()[4:]
    listings=['Listing '+str(n)+' Cinquedea\nDagger\n'+'\n'.join(fixture)+'\n~b/o '+str(8+n*2)+' exalted\n' for n in range(1,4)]
    # Keep asking prices out of the summary with fewer than three suitable listings.
    q('#toggleComps').click()
    q('#compsInput').fill('\n'.join(listings[:2]))
    q('#analyzeComps').click()
    expect(q('#appEstimate')).to_have_count(0)
    expect(q('#app')).not_to_contain_text('Median observed ask')
    expect(q('#compsInput')).to_be_visible()
    q('#compsInput').fill('\n'.join(listings))
    q('#analyzeComps').click()
    expect(q('#appEstimate')).to_contain_text('Median asking price · 3 comparable listings')
    expect(q('#appEstimate')).to_contain_text('12 Ex')
    expect(q('#appEstimate')).to_contain_text('not confirmed sales')
    assert q('#appSearchTop').evaluate("(link)=>!!(link.compareDocumentPosition(document.querySelector('#appEstimate'))&Node.DOCUMENT_POSITION_FOLLOWING)")
    go('gear')
    q('#gearPaste').fill(dagger);q('#equip').click()
    expect(q('#status')).to_contain_text('Equipment saved')
    q('#gearSearch').click()
    expect(q('#search')).to_be_visible()
    page.evaluate("P().filters.league='Standard';persist();renderFilters()")
    baseline=page.evaluate('JSON.stringify(P().filters)')
    q('#filterFields [data-trade-section=type_filters] [data-trade-disclosure]').check()
    q('#fbase').fill('');q('#fbase').focus()
    paste('plain filter text')
    expect(q('#fbase')).to_have_value('plain filter text')
    assert q('#search').is_visible()
    q('#fbase').fill('Phantom Kris')
    baseline=page.evaluate('JSON.stringify(P().filters)')
    paste(bow)
    expect(q('#search')).to_be_visible()
    expect(q('#fcategory')).to_have_value('Bow')
    expect(q('#f_level')).to_be_visible()
    expect(q('#f_budget')).to_be_visible()
    baseline=page.evaluate('JSON.stringify(P().filters)')
    go('app')
    paste(bow)
    expect(q('#app')).to_be_visible()
    expect(q('#appSummary')).to_contain_text('Serrated Warden Bow')
    expect(q('#appSummary')).to_contain_text('28.75 physical DPS')
    expect(q('#rawApp')).to_have_value(bow.strip())
    expect(q('#rawApp')).to_be_hidden()
    expect(q('#appBuild')).to_contain_text('Character:')
    expect(q('#appSummary')).to_contain_text('Criteria: Any Bow')
    assert not trade
    link=q('#appSearchTop')
    expect(link).to_be_visible()
    expect(q('#app a').filter(has_text='Open official PoE 2 Trade')).to_have_count(1)
    href=page.evaluate('T.url(current.compare.filter)')
    q0,league=query(href)
    assert league=='Standard'
    assert 'type' not in q0 and q0['filters']['type_filters']['filters']=={'category':{'option':'weapon.bow'},'rarity':{'option':'magic'}},q0
    assert 'pdps' in q0['filters']['equipment_filters']['filters'] and q0['stats'][0]['type']=='and'
    assert 'trade_filters' not in q0['filters'] and 'req_filters' not in q0['filters']
    q('input[name=quickBaseMatch][value=exact]').check()
    exact,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert exact['type']=='Warden Bow' and exact['filters']['type_filters']==q0['filters']['type_filters']
    q('input[name=quickBaseMatch][value=broad]').check()
    assert page.evaluate('T.url(current.compare.filter)')==href
    with ctx.expect_page() as popup:
        q('[data-quick-prefilled]').click()
    tab=popup.value;tab.wait_for_load_state('domcontentloaded');assert tab.url==href
    assert trade==[href];tab.close();page.bring_to_front()
    assert page.evaluate('JSON.stringify(P().filters)')==baseline and q('#app').is_visible()
    q('#quickRawItem > summary').click()
    q('#rawApp').focus()
    paste(amulet)
    expect(q('#appSummary')).to_contain_text('Skull Scarab')
    expect(q('#rawApp')).to_have_value(amulet.strip())
    q1,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert q1['filters']['type_filters']['filters']['category']['option']=='accessory.amulet'
    assert 'type' not in q1 and q1['stats'][0]['type']=='and'
    life='explicit.stat_3299347043'; mana='explicit.stat_789117908'; cold='explicit.stat_4220027924'
    ids=lambda v:{r['id'] for r in v['stats'][0]['filters']}
    assert ids(q1)=={life,mana},q1
    expect(q('#appSummary')).to_contain_text('Criteria: Any Amulet')
    expect(q('#quickAffixes')).to_be_visible()
    expect(q('#quickAffixes > summary')).to_have_count(0)
    expect(q('#quickAffixes .quick-manual-stat')).to_contain_text('No verified search filter')
    life_toggle=q(f'#quickAffixes input[data-quick-mod="{life}"]')
    q(f'#quickAffixes input[data-quick-mod="{cold}"]').check()
    life_toggle.uncheck()
    revised,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert ids(revised)=={cold,mana},revised
    expect(q('#quickAffixes')).to_be_visible()
    expect(q('#appSummary')).to_contain_text('Cold resistance')
    q('input[name=quickBaseMatch][value=exact]').check()
    precise,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert precise['type']=='Lapis Amulet' and ids(precise)=={cold,mana}
    # The user’s Rapture Choker: all three groups visible, next to the result
    # without a click, and its supported affixes individually affect the URL.
    paste(Path('scripts/fixtures/rapture-choker.txt').read_text())
    pane=q('#quickAffixes')
    expect(pane).to_be_visible()
    expect(pane.locator('[data-affix-group=prefix] .craft-affix')).to_have_count(3)
    expect(pane.locator('[data-affix-group=suffix] .craft-affix')).to_have_count(3)
    expect(pane.locator('[data-affix-group=implicit] .craft-affix')).to_have_count(1)
    expect(pane.locator('[data-affix-group=prefix]')).to_contain_text('T5')
    expect(pane.locator('[data-affix-group=suffix]')).to_contain_text('T2')
    expect(pane.locator('[data-affix-group=implicit]')).to_contain_text('maximum Life')
    spell='explicit.stat_2974417149'; intelligence='explicit.stat_328541901'
    expect(pane.locator('.quick-verified-stat')).to_have_count(4)
    expect(pane.locator('.quick-manual-stat')).to_have_count(3)
    result,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert ids(result)=={spell,intelligence},result
    expected={spell:{'min':8.25,'max':13.75},intelligence:{'min':21.75,'max':36.25}}
    assert {r['id']:r['value'] for r in result['stats'][0]['filters']}==expected
    expect(q('#appSummary')).to_contain_text('Exact base locks only the item base')
    assert 'trade_filters' not in result['filters']
    wallet_before_cap=page.evaluate('JSON.stringify(P().wallet)')
    q('#quickPriceCurrency').select_option('exalted')
    q('#quickPriceMax').fill('40')
    capped,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert capped['filters']['trade_filters']['filters']['price']=={'option':'exalted','max':40}
    assert capped['stats']==result['stats']
    expect(q('#appSummary')).to_contain_text('Up to 40 Exalted Orb only')
    q('input[name=quickBaseMatch][value=exact]').check()
    capped_exact,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert capped_exact['type']=='Bloodstone Amulet'
    assert capped_exact['filters']['trade_filters']==capped['filters']['trade_filters']
    q('input[name=quickBaseMatch][value=broad]').check()
    q('#quickPriceCurrency').select_option('chaos')
    capped,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert capped['filters']['trade_filters']['filters']['price']=={'option':'chaos','max':40}
    q('#quickPriceCurrency').select_option('equivalent')
    q('#quickPriceMin').fill('15')
    equivalent,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert equivalent['filters']['trade_filters']['filters']['price']=={'min':15,'max':40}
    q('#quickPriceMin').fill('41')
    expect(q('#appSearchTop')).to_be_disabled()
    expect(q('#appSummary')).to_contain_text('Minimum price cannot exceed maximum price')
    q('#quickPriceMin').fill('')
    q('#quickPriceMax').fill('-1')
    expect(q('#appSearchTop')).to_be_disabled()
    expect(q('#quickPriceMax')).to_have_attribute('aria-invalid','true')
    q('#quickPriceMax').fill('')
    uncapped,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert 'trade_filters' not in uncapped['filters']
    assert page.evaluate('JSON.stringify(P().wallet)')==wallet_before_cap
    q('input[name=quickBaseMatch][value=exact]').check()
    exact,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert exact['type']=='Bloodstone Amulet' and exact['stats']==result['stats']
    pane.locator(f'input[data-quick-mod="{spell}"]').uncheck()
    changed,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert ids(changed)=={intelligence},changed
    expect(q('#rawApp')).to_be_hidden()
    abox=pane.bounding_box(); cbox=q('#appComparePanel').bounding_box()
    ibox=q('#appInspectPanel').bounding_box()
    if page.viewport_size['width']>850:
        assert abox['x']+abox['width']<cbox['x'] and abs(abox['x']-ibox['x'])<1
        assert 0<abox['y']-(ibox['y']+ibox['height'])<24,(abox,ibox,cbox)
    else:
        assert abs(abox['x']-cbox['x'])<1 and abox['y']>=cbox['y']+cbox['height']
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    q('#appClear').click()
    expect(pane).to_be_hidden()
    assert page.evaluate('JSON.stringify(P().filters)')==baseline
    expect(q('#rawApp')).to_be_hidden()
    go('prefs')
    assert paste_event(corrupt_ring) is False
    expect(q('#appSummary')).to_contain_text('Gale Loop')
    q2,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert 'type' not in q2
    assert q2['filters']['type_filters']['filters']['category']['option']=='accessory.ring'
    assert q2['filters']['misc_filters']['filters']['corrupted']['option']=='true'
    paste_event(unknown_bow)
    q3,_=query(page.evaluate('T.url(current.compare.filter)'))
    assert 'type' not in q3 and q3['filters']['type_filters']['filters']['category']['option']=='weapon.bow'
    expect(q('input[name=quickBaseMatch][value=exact]')).to_be_disabled()
    expect(q('#appSummary')).to_contain_text('The copied text doesn’t confirm a base')
    raw=q('#rawApp').input_value()
    assert paste_event('Item Class: Bows\nNot a rarity') is True
    assert paste_event(dagger+'\n'+amulet) is True
    assert q('#rawApp').input_value()==raw
    go('gear');q('#gearPaste').focus();paste(dagger)
    expect(q('#gear')).to_be_visible()
    expect(q('#gearPaste')).to_have_value(re.compile('Vortex Bite'))
    go('home')
    page.keyboard.press('F9')
    expect(q('#home')).to_be_visible()
    assert page.evaluate('window.readAttempts||0')==0 and not errors,errors
    # The production file build uses only paste event data, even without Clipboard API support.
    page.goto(Path('index.html').resolve().as_uri())
    page.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})")
    assert paste_event(corrupt_ring) is False
    expect(q('#appSummary')).to_contain_text('Gale Loop')
    print('PASS browser-only Quick Appraisal: no header shortcut, tab and sample, native Ctrl+V/Shift+Insert, filter text, repeat paste, item class, exact/unknown Magic bases, verified stats, one-click URL, dedicated fields and standalone without clipboard permission')
    browser.close()
server.shutdown()
