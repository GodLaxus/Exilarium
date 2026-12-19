"""Confirm real snapshot URL priority and fallback without bundling game bytes."""
from pathlib import Path
import json, os, re
from datetime import datetime, timezone, timedelta
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect

base='https://assets.poe.ninja/poe2/items/stackablecurrency/'
ref={'divine':base+'currencymodvalues.webp','chaos':base+'currencyrerollrare.webp','exalted':base+'currencyaddmodtorare.webp'}
titles={'divine':'Divine Orb','chaos':'Chaos Orb','exalted':'Exalted Orb'}
rows=[{'id':k,'name':titles[k],'image':url} for k,url in ref.items()]
unique='https://web.poecdn.com/gen/image/test/UniqueWand.webp'
override=base+'testing-manual-alias.webp'
mock_img=Path('assets/market-art/divine.webp').read_bytes()
cache_key='exiles-compendium-art-references-v1'
marker='<script id="economyItemArt" type="application/json">'
fixture={'schema':'exiles-compendium-economy-art-v1','items':[{'id':k+'-orb','name':titles[k],'aliases':[k],'url':u} for k,u in ref.items()]}
html=re.sub(marker+r'.*?</script>',lambda _:marker+json.dumps(fixture)+'</script>',Path('index.html').read_text(),count=1,flags=re.S)

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
now=datetime.now(timezone.utc)
iso=lambda t:t.isoformat(timespec='milliseconds').replace('+00:00','Z')
meta={'fetchedAt':iso(now),'refreshAfter':iso(now+timedelta(hours=1)),'stale':False,'warning':''}

with sync_playwright() as W:
 b=W.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 p=c.new_page();q=p.locator
 requested=[]
 feeds=[]
 escaped=[]
 errors=[]
 block=False
 p.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
    u=r.request.url
    if u.startswith(origin):
      if u==origin:return r.fulfill(body=html,content_type='text/html')
      if '/api/' in u:feeds.append(u)
      return r.continue_()
    if u in list(ref.values())+[unique,override]:
      requested.append(u)
      assert 'referer' not in r.request.headers
      if block:return r.abort('failed')
      return r.fulfill(body=mock_img,content_type='image/webp')
    escaped.append(u);return r.abort()
 p.route('**/*',route)
 def go(tab):
    q(f'#nav [data-tab={tab}]').click();expect(q('#'+tab)).to_be_visible()
 def home_art(primary,override_divine=None):
    go('home')
    # Exercise the retained artwork widgets in isolation, not the simplified Home UI.
    q('#upgradeHomeLegacy').evaluate('(el)=>el.hidden=false')
    q('#dashHighlights').scroll_into_view_if_needed()
    for k in ref:
      card=q(f'#dashHighlights [data-currency={k}]')
      expect(card.locator('svg.app-icon')).to_be_visible()
      im=card.locator('img')
      expect(im).to_have_class('art-ready')
      want=(override_divine if k=='divine' and override_divine else ref[k]) if primary else None
      assert im.get_attribute('data-art-primary')==want
      assert im.evaluate('im=>im.complete&&im.naturalWidth>0&&!im.hidden')
    expect(q('#dashHighlights [data-currency=scrap]')).to_have_count(0)
 p.goto(origin)
 before=p.evaluate('JSON.stringify(P().wallet)')
 assert p.evaluate('P().wallet.chaosRate') in (None,0)
 assert p.evaluate('P().wallet.divineRate') in (None,0)
 # Primary source URLs are present on the first DOM, before a manual import.
 for k,u in ref.items():
    expect(q(f'#dashHighlights [data-currency={k}] img')).to_have_attribute('src',u)
 home_art(True)
 assert set(requested)==set(ref.values()) and not feeds,(requested,feeds)
 assert p.evaluate('(k)=>localStorage.getItem(k)',cache_key) is None
 assert p.evaluate('JSON.stringify(P().wallet)')==before

 go('economy')
 q('#economySources > summary').click()
 area=q('#ecoRateSnapshot')
 area.evaluate("el=>el.closest('details').open=true")
 invalid='https://assets.poe.ninja.evil.test/poe2/items/trap.webp'
 artOnly={'schema':'exiles-compendium-art-v1','icons':[{'id':'divine','name':'Divine Orb','image':override},{'name':'Trap','image':invalid}]}
 before=p.evaluate('JSON.stringify(P().wallet)')
 area.fill(json.dumps(artOnly));q('#ecoRateImport').click()
 expect(q('#economyRateStatus')).to_contain_text('1 artwork reference imported')
 assert p.evaluate('JSON.stringify(P().wallet)')==before
 assert invalid not in p.evaluate('(k)=>localStorage.getItem(k)',cache_key)
 home_art(True,override)
 assert override in requested
 go('economy');q('#dashCurrencySearch').fill('chaos')
 q('#dashEconomy summary').click()
 expect(q('#dashEconomy .dash-market-row [data-item-art=chaos-orb] img')).to_have_attribute('src',ref['chaos'])
 # The same origin cache supports appraisals without making a pricing request.
 p.evaluate("""()=>{const s='Item Class: Stackable Currency\\nRarity: Currency\\nDivine Orb\\n--------\\nStack Size: 1/10';const dt=new DataTransfer();dt.setData('text/plain',s);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""")
 expect(q('#appSummary')).to_contain_text('Divine Orb')
 expect(q('#appSummary img[data-art-primary]')).to_have_attribute('src',override)
 if q('#ninjaMarket').count():
    catalog={**meta,'schema':'exilarium-poe-ninja-leagues-v1','leagues':[{'id':'Standard','name':'Standard'}]}
    market={**meta,'schema':'exilarium-poe-ninja-market-v1','league':'Standard','category':'UniqueWeapons','kind':'stash','primary':'divine',
     'rows':[{'id':'1','name':'Example Unique','base':'Example Wand','variant':'Example Wand','icon':unique,'price':2,'activity':3,'pair':'','samples':[0,3],'change':3}]}
    p.route('**/api/poe-ninja/leagues',lambda r:r.fulfill(json=catalog))
    p.route('**/api/poe-ninja/market?*',lambda r:r.fulfill(json=market))
    go('economy');p.evaluate("getFilters().league='Standard';ninjaRenderLeagues('Standard')");q('#ninjaCategory').select_option('UniqueWeapons');q('#ninjaAdvanced').evaluate('el=>el.open=true');q('#ninjaRefresh').click()
    row=q('#ninjaMarketRows').get_by_text('Example Unique')
    row.scroll_into_view_if_needed()
    expect(q('#ninjaMarketRows .item-art-missing')).to_be_visible()
    expect(q('#ninjaMarketRows img')).to_have_count(0)
    assert unique not in requested,'an unrecognized row cannot borrow item artwork'
 # Reload retains the metadata; block CDN only to exercise fallback for all three.
 block=True
 p.reload()
 home_art(False)
 p.wait_for_function("""()=>Array.from(document.querySelectorAll('#dashHighlights img')).every(i=>i.complete&&i.naturalWidth===64&&!i.hidden&&!i.hasAttribute('data-art-primary'))""")
 assert not escaped and not errors,(escaped,errors)
 # Actual Chromium offline mode with file:// HTML (no server/load from cache).
 offline=b.new_context(offline=True,viewport={'width':1280,'height':850})
 po=offline.new_page();off_requests=[]
 po.on('request',lambda req:off_requests.append(req.url) if req.url.startswith(('https://','http://')) else None)
 po.goto(Path('index.html').resolve().as_uri())
 assert po.evaluate('navigator.onLine===false')
 expect(po.locator('#dashHighlights img[data-icon-art]')).to_have_count(3)
 po.wait_for_function("Array.from(document.querySelectorAll('#dashHighlights img')).every(i=>i.naturalWidth===64&&!i.hasAttribute('data-art-primary'))")
 assert not off_requests,off_requests
 assert po.evaluate('P().wallet.chaosRate') in (None,0)
 offline.close()
 print('PASS first-visit artwork: three primary URLs, no feed requests or price/cache writes, manual override, blocked-CDN fallback, and real offline file mode.')
 c.close();b.close()
server.shutdown()
