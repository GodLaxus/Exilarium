"""Verify offline defaults and rotation via a simulated same-origin Pages snapshot."""
import json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

stage=Path(sys.argv[1]).resolve()
payload=json.loads(Path(sys.argv[2]).read_text())
payload['tradeLeagues']=['Standard','Hardcore','New Season Fixture','HC New Season Fixture','SSF New Season Fixture','HCSSF New Season Fixture']
payload['tradeLeaguesObservedAt']=payload['views'][0]['fetchedAt']
html=(stage/'index.html').read_text().replace('name="compendium-market-feed" content="disabled"','name="compendium-market-feed" content="enabled"')
origin='https://preview.example.invalid/'
using=['Conquerors of Wraeclast','HC Conquerors of Wraeclast','Standard','Hardcore']
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width in (1360,390):
  c=b.new_context(viewport={'width':width,'height':920})
  calls=[]
  def route(r):
   url=r.request.url
   if url==origin:return r.fulfill(content_type='text/html',body=html)
   if url==origin+'market/ggg-currency-v1.json':
    calls.append(url)
    if len(calls)==1:return r.fulfill(status=503,body='offline snapshot')
    return r.fulfill(content_type="application/json",body=json.dumps(payload, separators=(",",":"),ensure_ascii=False))
   if url.startswith(origin):
    file=stage/url.removeprefix(origin).split('?',1)[0]
    if file.is_file():return r.fulfill(path=str(file))
   return r.abort()
  c.route('**/*',route)
  page=c.new_page()
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(origin);q=page.locator
  q('#twEntry').click()
  q('[data-tw-mode=appraise]').click()
  expect(q('#twLeague option')).to_have_count(4)
  assert q('#twLeague option').all_text_contents()==using
  q('#twLeague').select_option('Hardcore')
  assert page.evaluate("P().filters.league")=='Hardcore'
  q('#twLeague').select_option('Conquerors of Wraeclast')
  assert page.evaluate("P().filters.league")=='Conquerors of Wraeclast'
  page.evaluate("ninjaPublicHour=-1;window.dispatchEvent(new Event('focus'))")
  expect(q('#twLeague option',has_text='HC New Season Fixture')).to_have_count(1)
  available=q('#twLeague option:enabled').all_text_contents()
  assert available==['New Season Fixture','HC New Season Fixture','Standard','Hardcore'],available
  expect(q('#twLeague')).to_have_value('Conquerors of Wraeclast')
  q('#twLeague').select_option('HC New Season Fixture')
  assert page.evaluate("P().filters.league")=='HC New Season Fixture'
  q('[data-tw-mode=trade]').click(); q('[data-trade-section=type_filters] [data-trade-disclosure]').check(); q('#fcategory').select_option('Dagger')
  assert 'League: HC New Season Fixture' in page.evaluate('filterText(P().filters)')
  assert len(calls)==2,calls
  assert not errors,errors
  print(f'PASS {width}px: offline default, published rotation, no SSF, preserved old draft, single saved league, manual copy.')
  c.close()
 b.close()
