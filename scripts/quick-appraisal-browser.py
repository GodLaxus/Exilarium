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
    ctx=browser.new_context(permissions=['clipboard-write'])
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
    q=page.locator
    def go(tab):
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
    q('#appExample').click()
    expect(q('#appSummary')).to_contain_text('Sample')
    go('home')
    page.evaluate('(s)=>navigator.clipboard.writeText(s)', corrupt_ring)
    page.keyboard.press('Shift+Insert')
    expect(q('#app')).to_be_visible()
    expect(q('#appSummary')).to_contain_text('Gale Loop')
    go('gear')
    q('#gearPaste').fill(dagger);q('#equip').click()
    expect(q('#status')).to_contain_text('Equipment saved')
    q('#gearSearch').click()
    expect(q('#search')).to_be_visible()
    page.evaluate("P().filters.league='Standard';persist();renderFilters()")
    baseline=page.evaluate('JSON.stringify(P().filters)')
    q('#fbase').fill('');q('#fbase').focus()
    paste('plain filter text')
    expect(q('#fbase')).to_have_value('plain filter text')
    assert q('#search').is_visible()
    q('#fbase').fill('Phantom Kris')
    baseline=page.evaluate('JSON.stringify(P().filters)')
    paste(bow)
    expect(q('#app')).to_be_visible()
    expect(q('#appSummary')).to_contain_text('Serrated Warden Bow')
    expect(q('#appSummary')).to_contain_text('28.75 physical DPS')
    expect(q('#rawApp')).to_have_value(bow.strip())
    expect(q('#rawApp')).to_be_hidden()
    expect(q('#appBuild')).to_contain_text('Character:')
    expect(q('#appSummary')).to_contain_text('Searching: Any Bow')
    assert not trade
    link=q('#appSearchTop')
    expect(link).to_be_visible()
    href=link.get_attribute('href')
    q0,league=query(href)
    assert league=='Standard'
    assert 'type' not in q0 and q0['filters']['type_filters']['filters']=={'category':{'option':'weapon.bow'},'rarity':{'option':'magic'}},q0
    assert 'pdps' in q0['filters']['equipment_filters']['filters'] and q0['stats'][0]['type']=='and'
    assert 'trade_filters' not in q0['filters'] and 'req_filters' not in q0['filters']
    q('input[name=quickBaseMatch][value=exact]').check()
    exact,_=query(link.get_attribute('href'))
    assert exact['type']=='Warden Bow' and exact['filters']['type_filters']==q0['filters']['type_filters']
    q('input[name=quickBaseMatch][value=broad]').check()
    assert link.get_attribute('href')==href
    with ctx.expect_page() as popup:
        link.click()
    tab=popup.value;tab.wait_for_load_state('domcontentloaded');assert tab.url==href
    assert trade==[href];tab.close();page.bring_to_front()
    assert page.evaluate('JSON.stringify(P().filters)')==baseline and q('#app').is_visible()
    q('#quickRawItem > summary').click()
    q('#rawApp').focus()
    paste(amulet)
    expect(q('#appSummary')).to_contain_text('Skull Scarab')
    expect(q('#rawApp')).to_have_value(amulet.strip())
    q1,_=query(q('#appSearch').get_attribute('href'))
    assert q1['filters']['type_filters']['filters']['category']['option']=='accessory.amulet'
    assert 'type' not in q1 and q1['stats'][0]['type']=='and'
    life='explicit.stat_3299347043'; mana='explicit.stat_789117908'; cold='explicit.stat_4220027924'
    ids=lambda v:{r['id'] for r in v['stats'][0]['filters']}
    assert ids(q1)=={life,mana},q1
    expect(q('#appSummary')).to_contain_text('Searching: Any Amulet')
    q('#quickAffixes > summary').click()
    expect(q('#quickAffixes .quick-manual-stat')).to_contain_text('No verified search filter')
    life_toggle=q(f'#quickAffixes input[data-quick-mod="{life}"]')
    q(f'#quickAffixes input[data-quick-mod="{cold}"]').check()
    life_toggle.uncheck()
    revised,_=query(q('#appSearchTop').get_attribute('href'))
    assert ids(revised)=={cold,mana},revised
    expect(q('#quickAffixes')).to_have_attribute('open','')
    expect(q('#appSummary')).to_contain_text('Cold resistance')
    q('input[name=quickBaseMatch][value=exact]').check()
    precise,_=query(q('#appSearch').get_attribute('href'))
    assert precise['type']=='Lapis Amulet' and ids(precise)=={cold,mana}
    assert page.evaluate('JSON.stringify(P().filters)')==baseline
    expect(q('#rawApp')).to_be_hidden()
    go('prefs')
    assert paste_event(corrupt_ring) is False
    expect(q('#appSummary')).to_contain_text('Gale Loop')
    q2,_=query(q('#appSearch').get_attribute('href'))
    assert 'type' not in q2
    assert q2['filters']['type_filters']['filters']['category']['option']=='accessory.ring'
    assert q2['filters']['misc_filters']['filters']['corrupted']['option']=='true'
    paste_event(unknown_bow)
    q3,_=query(q('#appSearchTop').get_attribute('href'))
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
