"""Current Economy UI with controlled responses; no upstream network calls."""
import json, os
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)
now=datetime.now(timezone.utc)
stamp=lambda t:t.isoformat(timespec='milliseconds').replace('+00:00','Z')
date=stamp(now)
later=stamp(now+timedelta(hours=1))
catalog={'schema':'exilarium-poe-ninja-leagues-v1','fetchedAt':date,'refreshAfter':later,'leagues':[{'id':'Standard','name':'Standard'},{'id':'Hardcore','name':'Hardcore'}]}
calls=[]
fail=False
old=stamp(now-timedelta(hours=25))
ratekey='exilarium-ninja-market-preview-v1'

with sync_playwright() as sync:
 b=sync.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':1280,'height':920})
 p=c.new_page()
 errors=[]
 p.on('pageerror',lambda ex:errors.append(str(ex)))
 def route(r):
  u=urlsplit(r.request.url)
  if u.scheme=='file':return r.continue_()
  if not r.request.url.startswith(origin+'/'):return r.abort()
  if not u.path.startswith('/api/poe-ninja/'):return r.continue_()
  if u.path.endswith('/leagues'):
   calls.append('catalog')
   return r.fulfill(json=catalog)
  q=parse_qs(u.query);league=q['league'][0];cat=q['category'][0]
  calls.append((league,cat))
  if fail:return r.fulfill(status=503,body='Unavailable')
  stash=cat=='UniqueWeapons'
  data={'schema':'exilarium-poe-ninja-market-v1','league':league,'category':cat,'kind':'stash' if stash else 'exchange',
     'primary':'divine','fetchedAt':date,'refreshAfter':later,'stale':False,'warning':'',
     'rows':[{'id':'1','name':'Crown Test' if stash else 'Chaos Orb','variant':'Test Base' if stash else '',
      'price':3,'activity':12,'pair':'' if stash else 'Divine Orb','samples':[0,None,-1,5],'change':5},
      {'id':'2','name':'<b>Not Markup</b>','variant':'','price':2,'activity':None,'pair':'',
      'samples':[],'change':None}]}
  if cat=='Currency':data['rates']={'schema':'exilarium-poe-ninja-v1','league':league,'fetchedAt':date,'chaosRate':15,'divineRate':300}
  return r.fulfill(json=data)
 p.route('**/*',route)
 p.goto(origin+'/')
 assert not calls
 p.evaluate('''(args)=>{const [key,t7,t1]=args;getFilters().league='Standard';P().wallet.chaos=2;P().wallet.divine=1;P().wallet.ex=10;P().wallet.reserve=5;persist();
 localStorage.setItem(key,JSON.stringify({catalog:null,views:[],history:[{league:'Standard',t:t7,chaos:10,divine:200},{league:'Standard',t:t1,chaos:12,divine:250}]}));}''',
 [ratekey,stamp(now-timedelta(days=7)),stamp(now-timedelta(days=1))])
 p.reload()
 q=p.locator
 def go(tab):q(f'#nav [data-tab={tab}]').click();expect(q('#'+tab)).to_be_visible()
 go('economy');assert not calls
 expect(q('#ninjaMarketMeta')).to_contain_text('No cached')
 q('#ninjaAdvanced').evaluate('el=>el.open=true');q('#ninjaRefresh').click()
 expect(q('#ninjaMarketRows')).to_contain_text('Chaos Orb')
 expect(q('#ninjaMarketRows')).to_contain_text('Traded volume (divine)')
 expect(q('#ninjaMarketMeta')).to_contain_text('Last updated')
 expect(q('#ninjaRateSummary')).to_contain_text('+25%')
 expect(q('#ninjaRateSummary')).to_contain_text('+50%')
 assert calls==['catalog',('Standard','Currency')],calls
 assert q('#ninjaMarketRows tbody th b').count()==0
 q('#ninjaAdvanced').evaluate('el=>el.open=true');q('#ninjaRefresh').click()
 expect(q('#ninjaMarketStatus')).to_contain_text('Using the cached snapshot')
 assert len(calls)==2
 q('#ninjaMarketRows button[data-ninja-row="0"]').click()
 expect(q('#ninjaChart')).to_be_visible()
 expect(q('#ninjaChart')).to_contain_text('Highest-volume pair: Divine Orb')
 q('#ninjaSample').focus();p.keyboard.press('ArrowLeft')
 expect(q('#ninjaSampleValue')).to_contain_text('-1%')
 assert p.evaluate('P().wallet.chaosRate') in (0,None)
 p.once('dialog',lambda d:d.accept())
 q('#ninjaApplyRates').click()
 expect(q('#ninjaMarketStatus')).to_contain_text('applied to this profile')
 expect(q('#headerWallet')).to_contain_text('340 Ex known')
 expect(q('#headerWallet')).to_contain_text('335 Ex after reserve')
 expect(q('#headerWallet')).to_have_attribute('title',__import__('re').compile('Saved PoE Ninja ratios'))
 assert p.evaluate('P().wallet.chaosRate')==15
 assert p.evaluate('P().wallet.divineRate')==300
 expect(q('#ecoConvertOutput')).to_contain_text('0.0667 chaos')
 q('#ninjaCategory').select_option('UniqueWeapons')
 expect(q('#ninjaMarketMeta')).to_contain_text('No cached')
 assert len(calls)==2
 q('#ninjaAdvanced').evaluate('el=>el.open=true');q('#ninjaRefresh').click()
 expect(q('#ninjaMarketRows')).to_contain_text('Crown Test')
 expect(q('#ninjaMarketRows')).to_contain_text('Current listings')
 expect(q('#ninjaMarketRows')).to_contain_text('not completed trade volume')
 p.set_viewport_size({'width':360,'height':800})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
 expect(q('#ninjaMarketRows .ninja-scroll')).to_be_visible()
 p.set_viewport_size({'width':1280,'height':920})
 q('#ninjaSearch').fill('Crown')
 assert q('#ninjaMarketRows tbody tr').count()==1
 q('#ninjaSearch').clear()
 q('#ninjaSort').select_option('name')
 expect(q('#ninjaMarketRows tbody tr').first).to_contain_text('<b>Not Markup</b>')
 p.evaluate('''([key,t])=>{const d=JSON.parse(localStorage.getItem(key));const v=d.views.find(x=>x.category==='UniqueWeapons');
 v.fetchedAt=t;v.refreshAfter=t;localStorage.setItem(key,JSON.stringify(d));}''',[ratekey,old])
 p.reload()
 expect(q('#ninjaRateSummary')).to_contain_text('300')
 q('#ninjaCategory').select_option('UniqueWeapons')
 expect(q('#ninjaMarketMeta')).to_contain_text('Stale saved snapshot')
 fail=True
 q('#ninjaAdvanced').evaluate('el=>el.open=true');q('#ninjaRefresh').click()
 expect(q('#ninjaMarketStatus')).to_contain_text('Showing the last saved snapshot')
 expect(q('#ninjaMarketRows')).to_contain_text('Crown Test')
 assert p.evaluate('P().wallet.divineRate')==300
 q('#ninjaLeague').select_option('Hardcore')
 expect(q('#ninjaMarketMeta')).to_contain_text('No cached')
 expect(q('#ninjaApplyRates')).to_be_disabled()
 assert not errors,errors
 p.goto(Path('index.html').resolve().as_uri())
 expect(q('body')).to_be_visible()
 go('economy')
 expect(q('#hourlyBadge')).to_have_text('Fictional preview')
 expect(q('#hourlySource')).to_contain_text('Not real prices')
 expect(q('#ninjaRefresh')).to_be_disabled()
 print('PASS live Economy UI: opt-in, cache, league isolation, 24h/7d history, filters and chart, wallet confirmation and totals, stale fallback, no standalone request')
 b.close()
server.shutdown()
