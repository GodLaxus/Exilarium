from pathlib import Path
from playwright.sync_api import expect, sync_playwright
import os
raw="""Item Class: Amulets
Rarity: Rare
Provenance Amulet
Lapis Amulet
--------
Item Level: 75
--------
{ Prefix Modifier "Living" (Tier: 3) }
+140 to maximum Life
{ Suffix Modifier "Other" (Tier: 4) }
24% increased Critical Hit Chance
"""
with sync_playwright() as lib:
    b=lib.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width in (1360,390):
        ctx=b.new_context(viewport=dict(width=width,height=940),offline=True)
        p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(Path('index.html').resolve().as_uri())
        p.evaluate("()=>{P().wallet={...P().wallet,divine:0,chaos:0,chaosRate:0,divineRate:0}; navigate('economy')}")
        q=p.locator
        expect(q('#unpricedEmptyCurrencies')).to_have_count(1)
        expect(q('#unpricedEmptyCurrencies')).not_to_have_attribute('open','')
        expect(q('#unpricedEmptyCurrencies summary').first).to_have_text('Show unpriced currencies with no balance (2)')
        expect(q('#dashEconomy')).to_contain_text('Saved profile rates')
        expect(q('#dashEconomy [data-currency=exalted]')).not_to_contain_text('No market snapshot')
        p.evaluate("()=>{navigate('prefs');walletPreview()}")
        expect(q('#walletSummary')).not_to_contain_text('Held currency not included')
        p.evaluate("()=>{document.querySelector('#w_chaos').value='2';walletPreview()}")
        expect(q('#walletSummary')).to_contain_text('Held currency not included')
        p.evaluate("(raw)=>{navigate('app'); document.querySelector('#rawApp').value=raw; appraise()}",raw)
        expect(q('#appraisalConfidence')).to_contain_text('No estimate')
        expect(q('#appraisalConfidence summary')).to_contain_text('1 supported')
        q('#appraisalConfidence summary').click()
        expect(q('#appraisalConfidence li').first).to_have_text('+140 to maximum Life')
        expect(q('#appraisalConfidence li').last).to_have_text('24% increased Critical Hit Chance')
        assert not errors,errors
        ctx.close()
    b.close()
print('PASS Appraisal contribution provenance and Economy wallet grouping at 1360 and 390')
