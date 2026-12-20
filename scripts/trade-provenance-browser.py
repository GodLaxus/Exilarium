"""Test actual pasted item provenance and separate-tab rollback without visiting GGG."""
import os,sys,json
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright,expect

stage=Path(sys.argv[1]).resolve()
fixtures=Path(__file__).resolve().parents[1]/'browser-build/scripts/fixtures'
tempest=(fixtures/'tempest-sever.txt').read_text()
demon=(fixtures/'demon-slicer.txt').read_text()
app='https://preview.example.invalid/'

with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width in (1360,390):
  ctx=b.new_context(viewport={'width':width,'height':940},permissions=['clipboard-read','clipboard-write'])
  navigation=[]
  def route(r):
   url=r.request.url
   if url.startswith(app):
    file=stage/(url.removeprefix(app).split('?',1)[0] or 'index.html')
    if file.is_file():return r.fulfill(path=str(file))
   if url.startswith('https://www.pathofexile.com/trade2/') and r.request.is_navigation_request():
    navigation.append(url)
    return r.fulfill(body='Intercepted locally; not official Trade.')
   return r.abort()
  ctx.route('**/*',route);page=ctx.new_page();page.set_default_timeout(5500)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(app);q=page.locator
  page.evaluate("""(gear) => {
      P().gear.main=C.parseItem(gear);persist();refreshSlots();
      window.keys=Object.keys(localStorage).sort();
      window.gear=JSON.stringify(P().gear);
      window.ids=Object.fromEntries(['app','search','appSlot','filterFields','quickAffixes','refineSearch','observed'].map(k=>[k,document.getElementById(k)]));
  }""",tempest)
  q('#twEntry').click()
  q('[data-tw-mode=appraise]').click()
  expect(q('#nav [aria-current=page]')).to_have_count(1)
  expect(q('#twEntry')).to_have_attribute('aria-current','page')
  expect(q('#nav [data-tab=app]')).to_be_hidden()
  expect(q('#nav [data-tab=search]')).to_be_hidden()
  expect(q('#plainRefineTradeLink')).to_be_hidden()
  q('#twSourceChoice').select_option('equipped')
  expect(q('#twSource')).to_have_text('Fallback: Equipped · Tempest Sever')
  expect(q('#refineBaseExact')).to_have_text('Exact base (Hexed Blade)')
  expect(q('#tradeExcludedSummary')).to_have_text('5 unmapped · 2 manual-only')
  q('#twSourceChoice').select_option('pasted')
  expect(q('#plainRefineTradeLink')).to_be_hidden()
  q('#twSourceChoice').select_option('equipped')
  def paste(raw):
   page.evaluate('(t)=>navigator.clipboard.writeText(t)',raw)
   page.keyboard.press('Shift+Insert')
  paste(tempest)
  expect(q('#twSource')).to_have_text('Pasted item · Tempest Sever')
  q('#refineBaseExact').click()
  paste(demon)
  expect(q('#twSource')).to_have_text('Pasted item · Demon Slicer')
  expect(q('#refineBaseExact')).to_have_text('Exact base (Charged Dirk)')
  expect(q('#appSlot option[value=main]')).to_contain_text('Tempest Sever')
  q('#refineBaseExact').click()
  q('#tradeExcludedSummary').click()
  expect(q('#tradeNotSent')).to_be_focused()
  assert q('#tradeNotSent').evaluate('(el)=>el.open')
  expect(q('#tradeNotSent')).not_to_contain_text('damage with Shades')
  expect(q('#tradeNotSent')).to_contain_text('Accuracy Rating')
  for mode in ['split','appraise','trade','appraise']:
   q(f'[data-tw-mode="{mode}"]').click()
   expect(q('#twSource')).to_have_text('Pasted item · Demon Slicer')
   expect(q('#refineBaseExact')).to_have_text('Exact base (Charged Dirk)')
  dex=q('[data-quick-mod="explicit.stat_3261801346"]:visible').first
  dex.check()
  q('#copyRefineFilters').click()
  copied=page.evaluate('navigator.clipboard.readText()')
  assert 'Exact base: Charged Dirk' in copied and 'Dexterity' in copied and 'Hexed Blade' not in copied,copied
  dex.uncheck()
  q('#copyRefineFilters').click()
  assert 'Dexterity' not in page.evaluate('navigator.clipboard.readText()')
  href=q('#plainRefineTradeLink').get_attribute('href')
  assert href=='https://www.pathofexile.com/trade2/search/poe2',href
  expect(q('[data-action=toggle-prefill]:visible')).to_have_count(0)
  with ctx.expect_page() as pop:q('#plainRefineTradeLink').click()
  pop.value.wait_for_load_state('domcontentloaded');pop.value.close()
  assert navigation==[href]
  assert page.evaluate("P().filters.referenceBase==='Charged Dirk'")
  assert page.evaluate("JSON.stringify(P().gear)===gear")
  assert page.evaluate("Object.entries(ids).every(([k,v])=>v===document.getElementById(k))")
  assert page.evaluate("JSON.stringify(keys)===JSON.stringify(Object.keys(localStorage).sort())")
  q('.tw-options > summary').click();q('#twExit').click()
  expect(q('#nav [data-tab=app]')).to_be_visible()
  expect(q('#nav [data-tab=search]')).to_be_visible()
  q('#twEntry').click()
  q('[data-tw-mode=appraise]').click()
  expect(q('#twSource')).to_have_text('Pasted item · Demon Slicer')
  expect(q('#refineBaseExact')).to_have_text('Exact base (Charged Dirk)')
  expect(q('#nav [aria-current=page]')).to_have_count(1)
  q('#appExample').click()
  expect(q('#twSource')).to_contain_text('Sample only')
  expect(q('#plainRefineTradeLink')).to_be_hidden()
  assert page.evaluate("P().filters.referenceBase==='Charged Dirk'")
  assert not errors,errors
  print(f'PASS {width}px: equipped/off toggle, Tempest→Demon paste, provenance/edit/copy/plain Trade, DOM/nav, rollback, sample isolation.')
  ctx.close()
 b.close()
