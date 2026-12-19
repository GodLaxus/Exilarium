"""Import/provider data isolation and honest chart states in both local variants."""
from pathlib import Path
import json, os, re
from datetime import datetime, timezone, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
key='exilarium-ninja-market-preview-v1'
asof=datetime.now(timezone.utc)-timedelta(minutes=5)
stamp=lambda d:d.isoformat(timespec='milliseconds').replace('+00:00','Z')
t=stamp(asof)
recent=stamp(asof-timedelta(hours=24))
long=stamp(asof-timedelta(days=7))
raw={'league':'Standard','category':'UniqueWeapons','fetchedAt':t,
 'core':{'primary':'divine','rates':{'chaos':20,'exalted':240}},
 'lines':[
 {'id':10,'name':'Timed Staff','baseType':'Wand','primaryValue':0.25,'listingCount':10,'updatedAt':t,'history':{'unit':'divine','points':[{'timestamp':long,'price':0.125},{'timestamp':'not a date','price':1000000},{'timestamp':recent,'price':0.20},{'timestamp':t,'price':0.25}]}},
 {'id':11,'name':'Quiet Item','primaryValue':1,'listingCount':5},
 {'id':12,'name':'Relative item','primaryValue':0.4,'listingCount':2,'sparkLine':{'data':[0,None,15],'totalChange':15}}
 ]}
metadata=json.loads(Path('currency-art-references.json').read_text())

with sync_playwright() as P:
 b=P.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1360,'height':900});q=p.locator
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
 p.goto(origin)
 q('#nav [data-tab=economy]').click()
 p.evaluate("getFilters().league='Standard';ninjaRenderLeagues('Standard');ninjaRenderMarket()")
 expect(q('#ninjaChart')).to_contain_text('History unavailable')
 before=p.evaluate("JSON.stringify(P().wallet)")
 q('#ninjaCategory').select_option('UniqueWeapons')
 q('#ninjaAdvanced > summary').click()
 q('#ninjaMarketImportPanel > summary').click()
 q('#ninjaImportLeague').fill('Standard')
 q('#ninjaImportText').fill(json.dumps(raw));q('#ninjaImport').click()
 expect(q('#ninjaMarketStatus')).to_contain_text('Market snapshot imported')
 expect(q('#ninjaMarketMeta')).to_contain_text('Snapshot fetched')
 expect(q('#ninjaMarketRows')).to_contain_text('Timed Staff')
 expect(q('#ninjaChart')).to_contain_text('Timed Staff')
 expect(q('#ninjaChart')).to_contain_text('Partial history')
 expect(q('#ninjaChart')).to_contain_text('60')
 expect(q('#ninjaChart')).to_contain_text('+25%')
 expect(q('#ninjaChart')).to_contain_text('+100%')
 expect(q('#ninjaChart')).to_contain_text('Current listings')
 expect(q('#ninjaChartSvg svg')).to_be_visible()
 expect(q('#ninjaChartSvg [data-sample]')).to_have_count(3)
 assert 'L' not in q('#ninjaChartSvg path').get_attribute('d')
 assert p.evaluate("JSON.stringify(P().wallet)")==before
 q('#ninjaSample').focus(); p.keyboard.press('Home')
 expect(q('#ninjaSampleValue')).to_contain_text('.125 divine')
 expect(q('#ninjaSampleValue')).to_contain_text(long)
 q('#ninjaSample').focus(); p.keyboard.press('End')
 expect(q('#ninjaSampleValue')).to_contain_text('0.25 divine')
 q('#ninjaChartSvg svg').hover(position={'x':14,'y':20})
 expect(q('#ninjaSampleValue')).to_contain_text(long)
 q('#ninjaMarketRows button[aria-label^="Inspect Quiet Item"]').click()
 expect(q('#ninjaChart')).to_contain_text('History unavailable for this item')
 expect(q('#ninjaChart')).to_contain_text('240')
 assert q('#ninjaChart svg').count()==0
 assert q('#ninjaChart').get_by_text('—',exact=True).count()>=2
 q('#ninjaMarketRows button[aria-label^="Inspect Relative item"]').click()
 expect(q('#ninjaChart')).to_contain_text('Partial history')
 expect(q('#ninjaSampleValue')).to_contain_text('Date and absolute sample price not supplied')
 q('#ninjaSample').focus();p.keyboard.press('ArrowLeft')
 expect(q('#ninjaSampleValue')).to_contain_text('Sample 2 of 3: unavailable')
 assert q('#ninjaChartSvg [data-sample]').count()==2
 saved=p.evaluate('(k)=>localStorage.getItem(k)',key)
 q('#economySources > summary').click()
 q('#ecoChaosRate').fill('123')
 area=q('#ecoRateSnapshot');area.evaluate("e=>e.closest('details').open=true")
 area.fill(json.dumps(metadata));q('#ecoRateImport').click()
 expect(q('#economyRateStatus')).to_contain_text('3 artwork references imported')
 expect(q('#ecoChaosRate')).to_have_value('123')
 assert p.evaluate('(k)=>localStorage.getItem(k)',key)==saved
 assert p.evaluate("JSON.stringify(P().wallet)")==before
 # Currency feed and headline/watchlist statistics use the exact same cache.
 q('#ninjaCategory').select_option('Currency')
 currency={'league':'Standard','category':'Currency','fetchedAt':t,
  'core':{'primary':'divine','rates':{'exalted':240,'chaos':20},'items':[{'id':'chaos','name':'Chaos Orb'},{'id':'exalted','name':'Exalted Orb'},{'id':'divine','name':'Divine Orb'}]},
  'lines':[{'id':'chaos','primaryValue':0.05,'volumePrimaryValue':22,'maxVolumeCurrency':'divine','maxVolumeRate':20,'sparkline':[0,1,2]}]}
 q('#ninjaImportText').fill(json.dumps(currency));q('#ninjaImport').click()
 expect(q('#ninjaMarketRows')).to_contain_text('Chaos Orb')
 expect(q('#ninjaChart')).to_contain_text('Exchange volume')
 expect(q('#ninjaChart')).to_contain_text('Pair rate')
 q('#nav [data-tab=home]').click()
 highlights=q('#dashHighlights [data-currency=chaos]')
 expect(highlights).to_contain_text('Volume 22')
 expect(highlights).to_contain_text('Ex 12')
 expect(highlights).to_contain_text('Snapshot fetched')
 q('#nav [data-tab=economy]').click()
 q('#dashCurrencySearch').fill('chaos')
 q('#dashEconomy summary').click()
 expect(q('#dashEconomy')).to_contain_text('Volume 22')
 # No-price optional field, date-only CSV, and missing ratios remain explicitly blank.
 q('#ninjaMarketImportPanel').evaluate('d=>d.open=true')
 q('#ninjaCategory').select_option('Runes')
 csv='name,price,primary,observed,activity\nExample Rune,2,exalted,'+recent[:10]+',\nExample Rune,3,exalted,'+t[:10]+','
 q('#ninjaImportText').fill(csv);q('#ninjaImport').click()
 expect(q('#ninjaMarketMeta')).to_contain_text('Provider sync time unavailable')
 expect(q('#ninjaChart')).to_contain_text('Example Rune')
 expect(q('#ninjaChart')).to_contain_text('3 exalted')
 expect(q('#ninjaChartSvg svg')).to_be_visible()
 assert 'L' in q('#ninjaChartSvg path').get_attribute('d')
 assert q('#ninjaChart').get_by_text('—',exact=True).count()>=4
 assert p.evaluate("ninjaRowChanges({price:2,observedAt:'2026-12-17',history:[{time:'2026-12-16T00:00:00Z',value:1}]}).day") is None
 p.set_viewport_size({'width':390,'height':850})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
 expect(q('#ninjaChartSvg svg')).to_be_visible()
 p.reload()
 q('#ninjaCategory').select_option('UniqueWeapons')
 expect(q('#ninjaMarketMeta')).to_contain_text('No cached snapshot')
 q('#ninjaAdvanced > summary').click()
 q('#ninjaSourceChoice').select_option('manual')
 expect(q('#ninjaMarketRows')).to_contain_text('Timed Staff')
 expect(q('#ninjaChartSvg svg')).to_be_visible()
 assert not errors,errors
 print('PASS Economy: 1360/390px, default chart and stats, verified timed/relative/partial/missing series, unchanged artwork-only market/cache/rates/draft, CSV/JSON, filters, reload, highlights/watchlist and hover/keyboard readouts.')
 b.close()
server.shutdown()
