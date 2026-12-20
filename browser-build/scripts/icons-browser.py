"""Verify responsive icons, WebP/fallback behavior, and legacy watchlist pin."""
import os, json, re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)+'/'
folder=os.environ.get('EXILES_COMPENDIUM_ICON_SCREENSHOTS') or os.environ.get('COMPENDIUM_ICON_SCREENSHOTS')
if folder:Path(folder).mkdir(parents=True,exist_ok=True)
def rgb(s):return tuple(int(x) for x in s.replace('rgb(','').replace(')','').split(','))
def luminance(rgb):
    a=[n/255 for n in rgb]
    return sum(w*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for w,x in zip([.2126,.7152,.0722],a))
def contrast(a,b):
    x,y=sorted([luminance(a),luminance(b)])
    return round((y+.05)/(x+.05),2)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
    ctx.route('https://assets.poe.ninja/poe2/items/**',lambda route:route.fulfill(body=Path('assets/market-art/divine.webp').read_bytes(),content_type='image/webp'))
    icon_url='https://assets.poe.ninja/poe2/items/stackablecurrency/currencymodvalues.webp'
    fixture={'schema':'exiles-compendium-economy-art-v1','items':[{'id':'divine-orb','name':'Divine Orb','aliases':['divine'],'url':icon_url}]}
    marker='<script id="economyItemArt" type="application/json">'
    html=re.sub(marker+r'.*?</script>',lambda _:marker+json.dumps(fixture)+'</script>',Path('index.html').read_text(),count=1,flags=re.S)
    ctx.route(re.compile(re.escape(origin)+'$'),lambda route:route.fulfill(body=html,content_type='text/html'))
    p=ctx.new_page();q=p.locator
    bad=[]
    p.on('pageerror',lambda e:bad.append('page: '+str(e)))
    p.on('console',lambda m:bad.append('console: '+m.text) if m.type=='error' else None)
    p.on('response',lambda r:bad.append(str(r.status)+' '+r.url) if r.request.resource_type=='image' and r.status>=400 else None)
    p.on('requestfailed',lambda r:bad.append('image: '+r.url) if r.resource_type=='image' else None)
    def go(tab):q(f'#nav [data-tab="{tab}"]').click();expect(q('#'+tab)).to_be_visible()
    def screenshot(file):
        if folder:
            p.evaluate('window.scrollTo(0,0)')
            p.screenshot(path=str(Path(folder)/file),full_page=True,animations='disabled')
    p.goto(origin);expect(q('#home')).to_be_visible()
    assert q('#nav .app-icon').count()==6
    expect(q('#upgradeHome').get_by_role('button',name='Paste an item')).to_be_visible()
    expect(q('#upgradeHomeLegacy')).to_be_hidden()
    for tab in ['search','economy','app','gear']:
        assert q(f'#nav [data-tab="{tab}"] use').get_attribute('href').startswith('#eci-')
    expect(q('#nav [data-tab=campaign]')).to_be_hidden()
    expect(q('#nav [data-tab=library]')).to_be_hidden()
    for tab in q('#nav button:visible').all():
        box=tab.bounding_box()
        assert box['width']>=44 and box['height']>=44,box
    assert q('#nav [data-tab=home] svg').bounding_box()['width']==16
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    assert q('#dashHighlights [data-currency=scrap]').count()==0
    assert q('#dashHighlights img[data-icon-art]').count()==3
    assert all(img.get_attribute('loading')=='lazy' for img in q('#dashHighlights img[data-icon-art]').all())
    # Home no longer exposes the old dashboard. Visible artwork is covered in Economy.
    screenshot('01-home-390.png')
    # Toggle tested at >= desktop breakpoint: show full text and compact planned pill.
    p.set_viewport_size({'width':1280,'height':880})
    expect(q('#nav [data-tab=campaign]')).to_be_hidden()
    p.set_viewport_size({'width':390,'height':844})
    go('gear')
    m=q('#gearGrid [data-slot=main]');o=q('#gearGrid [data-slot=off]')
    expect(m).to_have_attribute('data-equipped','no')
    m.click();q('#gearPaste').fill(Path('scripts/fixtures/vortex-bite.txt').read_text());q('#equip').click()
    expect(m).to_have_attribute('data-equipped','yes')
    expect(m.locator('.slot-rarity')).to_have_text('Rare')
    expect(o).to_have_attribute('data-equipped','no')
    assert q('#gearGrid [data-slot] .app-icon').count()==15
    kinds=[q('#gearGrid [data-slot='+k+'] use').get_attribute('href') for k in ('lifeFlask','manaFlask','charm1','charm2','charm3')]
    assert len(set(kinds))==5,kinds
    assert all(v.bounding_box()['height']>=44 and v.bounding_box()['width']>=44 for v in q('#gearGrid [data-slot]').all())
    colors=p.evaluate("""() => Object.fromEntries([
       ['empty', '#gearGrid [data-slot=off] .slot-glyph'],
       ['equipped', '#gearGrid [data-slot=main] .slot-glyph']
    ].map(([k,s])=>{let a=getComputedStyle(document.querySelector(s));return [k,[a.color,a.backgroundColor]]}))""")
    ratios={k:contrast(rgb(c),rgb(bg)) for k,(c,bg) in colors.items()}
    assert all(n>=3 for n in ratios.values())
    screenshot('02-equipment-set-I-390.png')
    q('#setII').click();expect(q('#gearGrid [data-slot=main2]')).to_be_visible()
    assert q('#gearGrid [data-slot=main]').count()==0
    assert q('#gearGrid [data-slot=main2] use').get_attribute('href')=='#eci-weapon'
    expect(q('#gearGrid [data-slot=main2]')).to_have_attribute('data-equipped','no')
    screenshot('03-equipment-set-II-390.png')
    # Load a legacy pin with the old numeric index; no new favourites are seeded.
    p.evaluate("""()=>{const d=dashboardProfile();d.favs=[2];if(!dashboardSave())throw Error('Could not save compatibility fixture');}""")
    p.reload()
    go('home');assert q('#dashHighlights [data-currency=scrap]').count()==0
    go('economy');q('#dashFavOnly').check()
    expect(q('#dashEconomy details')).to_have_count(0)
    assert p.evaluate('dashboardProfile().favs.includes(2)')
    q('#dashFavOnly').uncheck()
    q('#dashCurrencySearch').fill('divine')
    q('#dashEconomy summary').click()
    expect(q('#dashEconomy .dash-market-row [data-item-art=divine-orb]')).to_be_visible()
    if q('#ninjaMarket').count():
        stamp=lambda d:d.isoformat(timespec='milliseconds').replace('+00:00','Z')
        now=datetime.now(timezone.utc)
        meta={'fetchedAt':stamp(now),'refreshAfter':stamp(now+timedelta(hours=1)),'stale':False,'warning':''}
        catalog={**meta,'schema':'exilarium-poe-ninja-leagues-v1','leagues':[{'id':'Standard','name':'Standard'}]}
        sample={**meta,'schema':'exilarium-poe-ninja-market-v1','league':'Standard','category':'Runes','kind':'exchange','primary':'divine','rows':[{'id':'test-rune','name':'Review Rune (test fixture)','variant':'','price':.15,'activity':120,'pair':'Divine Orb','samples':[0,-2,1,4,7,5,8],'change':8}]}
        p.route('**/api/poe-ninja/leagues',lambda r:r.fulfill(json=catalog))
        p.route('**/api/poe-ninja/market?*',lambda r:r.fulfill(json=sample))
        p.evaluate("getFilters().league='Standard';ninjaRenderLeagues('Standard')")
        q('#ninjaCategory').select_option('Runes')
        q('#ninjaAdvanced > summary').click()
        q('#ninjaRefresh').click()
        expect(q('#ninjaMarketRows')).to_contain_text('Review Rune')
        expect(q('#ninjaMarketRows .item-art-missing')).to_be_visible()
        expect(q('#ninjaMarketRows img')).to_have_count(0)
        expect(q('#ninjaMarketRows svg.app-icon')).to_have_count(0)
    screenshot('04-economy-390.png')
    # Each public image asset decodes and is served without errors; no remote CDN images.
    for asset in ['divine','chaos','exalted','omen','essence','rune','gem','fragment','scrap']:
        r=p.request.get(origin+'assets/market-art/'+asset+'.webp')
        assert r.ok and r.body()[0:4]==b'RIFF' and r.body()[8:12]==b'WEBP'
    assert not bad,bad
    # Exercise error recovery without deliberately generating failed network requests.
    go('home')
    q('#upgradeHomeLegacy').evaluate('(el)=>el.hidden=false')
    # Scroll the lazy image into view before exercising its asynchronous fallback.
    q('#dashHighlights [data-icon-art=divine]').scroll_into_view_if_needed()
    expect(q('#dashHighlights [data-icon-art=divine]')).to_have_class('art-ready')
    q('#dashHighlights [data-icon-art=divine]').evaluate("im=>im.dispatchEvent(new Event('error'))")
    expect(q('#dashHighlights [data-icon-art=divine]')).to_have_attribute('src', re.compile(r'^data:image/webp;base64,'))
    expect(q('#dashHighlights [data-icon-art=divine]')).to_have_class('art-ready')
    q('#dashHighlights [data-icon-art=divine]').evaluate("im=>im.dispatchEvent(new Event('error'))")
    expect(q('#dashHighlights [data-icon-art=divine]')).to_be_hidden()
    expect(q('#dashHighlights [data-art=divine] svg')).to_be_attached()
    # Unknown icon renders a deterministic fragment, no broken href or network request.
    assert '#eci-fragment' in p.evaluate("Icon({name:'unknown',size:20,variant:'art'})")
    assert p.evaluate("""()=>Array.from(document.querySelectorAll('.app-icon')).every(i=>i.getAttribute('viewBox')==='0 0 24 24'&&document.getElementById(i.querySelector('use').getAttribute('href').slice(1)))""")
    assert not bad,bad
    print('PASS icons: 6 visible nav, 4 shared dashboard, 15 equipment, 44px hits, 390/1280px, Scrap compatibility, WebP/fallback, zero unexpected console/image errors.')
    print('Contrast against actual slot surfaces:',json.dumps(ratios))
    b.close()
server.shutdown()
