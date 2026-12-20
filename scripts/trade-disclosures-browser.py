"""Check compact disclosures, text overflow, and read-only chip deduplication."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

stage=Path(sys.argv[1]).resolve()
fixture=Path(__file__).resolve().parents[1]/'browser-build/scripts/fixtures/tempest-sever.txt'
item=fixture.read_text()
altered=item.replace('67(65-84)% increased Physical Damage','68(65-84)% increased Physical Damage')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 ctx=browser.new_context(viewport={'width':390,'height':900})
 ctx.route('https://**/*',lambda r:r.abort())
 page=ctx.new_page();page.set_default_timeout(5000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto((stage/'index.html').as_uri())
 q=page.locator
 q('#twEntry').click()
 q('[data-tw-mode=appraise]').click()
 page.evaluate('txt=>CompendiumWorkspace.acceptItem(C.parseItem(txt))',item)
 original=page.evaluate('structuredClone(P().recent)')
 assert len(original)==1
 rows=page.evaluate("""({original,altered})=>{
   P().recent=[...original,original[0].replaceAll('\\n','  \\r\\n'),altered];
   updateRecent();
   return [...document.querySelectorAll('#recent button')].map(b=>b.dataset.recent);
 }""",{"original":original,"altered":altered})
 assert rows==['0','2']
 assert page.evaluate('P().recent.length')==3
 q('#recent button[data-recent="2"]').click()
 assert '68(65-84)% increased Physical Damage' in page.evaluate('current.x.raw')
 for summary in [
   q('#appraisalConfidence details > summary').filter(has_text='Pricing inputs:'),
   q('#appResult .app-secondary-disclosure > summary').filter(has_text='Equipped comparison'),
   q('#appResult .app-secondary-disclosure > summary').filter(has_text='Modifier intelligence'),
   q('#appResult details > summary').filter(has_text='Build-fit score'),
   q('#appResult details > summary').filter(has_text='Original copied text'),
   q('#lootQueue > summary'),
   q('#quickRawItem > summary'),
   q('.about-legal > summary'),
 ]:
  expect(summary).to_have_count(1)
  assert not summary.evaluate('s=>s.parentElement.open'),summary.inner_text()
  summary.click()
  assert summary.evaluate('s=>s.parentElement.open'),summary.inner_text()
  summary.click()
  assert not summary.evaluate('s=>s.parentElement.open'),summary.inner_text()
 q('#queueAdd').click()
 expect(q('#queueCount')).to_have_text('1 saved')
 page.evaluate("""() => {
  P().filters.manual.push('Long_'+'X'.repeat(180));
  syncTradeExclusions(P().filters);
 }""")
 assert not q('#tradeNotSent').evaluate('d=>d.open')
 q('#tradeExcludedSummary').click()
 expect(q('#tradeNotSent')).to_be_focused()
 assert q('#tradeNotSent').evaluate('d=>d.open')
 row=q('#tradeNotSent li').filter(has_text='Long_')
 expect(row.get_by_role('button',name='Copy stat')).to_be_visible()
 assert row.evaluate("li=>[li,...li.querySelectorAll('span,button')].every(x=>x.scrollWidth<=x.clientWidth+1)")
 page.reload()
 assert not errors,errors
 q('#twEntry').click()
 q('[data-tw-mode=appraise]').click()
 expect(q('#queueCount')).to_have_text('1 saved')
 assert not q('#lootQueue').evaluate('d=>d.open')
 q('#lootQueue > summary').click()
 expect(q('#queueRows')).to_contain_text('Hexed Blade')
 print('PASS: collapsed secondary panels, preserved drawer actions, distinct-roll recent indices, long omission/action layout, queue reload.')
 ctx.close();browser.close()

# Use real Appraise mode and confirm the decision card follows the affixes,
# independently of the height of Comparison settings.
charm="""Item Class: Charms
Rarity: Normal
Stone Charm
--------
Item Level: 68
--------
{ Implicit Modifier }
Used when you become Stunned"""
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 ctx=browser.new_context(viewport={'width':1440,'height':1000})
 ctx.route('https://**/*',lambda r:r.abort())
 page=ctx.new_page();page.set_default_timeout(5000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto((stage/'index.html').as_uri())
 q=page.locator
 q('#twEntry').click()
 def appraise(raw):
  page.evaluate('txt=>CompendiumWorkspace.acceptItem(C.parseItem(txt))',raw)
  expect(q('#appDecision')).to_be_visible()
  affixes=q('#quickAffixes').bounding_box()
  decision=q('#appDecision').bounding_box()
  compare=q('#appComparePanel').bounding_box()
  assert abs(affixes['y']-compare['y'])<=1
  assert abs(affixes['x']-decision['x'])<=1
  assert 0<=decision['y']-(affixes['y']+affixes['height'])<=12
  return decision,compare
 short,compare=appraise(charm)
 assert short['y']<compare['y']+compare['height']
 if os.environ.get('APPRAISAL_SCREENSHOT'):
  page.screenshot(path=os.environ['APPRAISAL_SCREENSHOT'],animations='disabled')
 long,_=appraise(item)
 assert long['y']>short['y']
 q('[data-tw-mode=trade]').click()
 expect(q('#appDecision')).to_be_hidden()
 q('[data-tw-mode=split]').click()
 expect(q('#appDecision')).to_be_visible()
 q('[data-tw-mode=appraise]').click()
 page.set_viewport_size({'width':390,'height':900})
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert q('#appDecision').bounding_box()['y']>q('#quickAffixes').bounding_box()['y']
 q('#appClear').click()
 expect(q('#appDecision')).to_be_empty()
 expect(q('#appDecision')).to_be_hidden()
 assert not errors,errors
 print('PASS: short and long affix lists reflow decisions independently; mode switching, mobile and clear.')
 ctx.close();browser.close()
