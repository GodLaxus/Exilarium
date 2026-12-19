"""One exact Economy item icon path; no copyrighted fixture artwork or network."""
import json
import os
import re
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

# Reuse only the deterministic test-data prefix, never the live provider.
exec(Path('scripts/economy-hourly-browser.py').read_text().split('def open_econ(',1)[0])
HTML=Path('index.html').read_text()
MOCK_BYTES=Path('assets/market-art/divine.webp').read_bytes()
MARKER='<script id="economyItemArt" type="application/json">'
ART='https://web.poecdn.com/gen/image/fictional-tests/'
fixture_manifest={'schema':'exiles-compendium-economy-art-v1','items':[
    {'id':'divine-orb','name':'Divine Orb','aliases':['divine'],'url':ART+'divine.webp','local':'assets/icons/poe2/divine-orb.webp'},
    {'id':'chaos-orb','name':'Chaos Orb','aliases':['chaos'],'url':ART+'chaos.webp'},
    {'id':'exalted-orb','name':'Exalted Orb','aliases':['exalted'],'url':ART+'exalted.webp'},
    {'id':'example-rune','name':'Example Rune','aliases':['Metadata/Items/Currency/ExampleRune'],'url':ART+'rune.webp'},
    {'id':'adaptive-catalyst','name':'Adaptive Catalyst','aliases':['Metadata/Items/Currency/CurrencyJewelleryQualityAttribute'],'url':ART+'catalyst.webp'},
    {'id':'bad-art','name':'Broken fixture','aliases':['Metadata/Items/Currency/BrokenFixture'],'url':ART+'broken.webp'},
    {'id':'bad-origin','name':'Bad origin','aliases':['Metadata/Items/Currency/BadOrigin'],'url':'https://web.poecdn.com.example.invalid/gen/image/bad.webp'},
]}
def legacy_row(id,name):
    return {'id':id,'name':name,'nameKnown':False,'quoteId':'exalted','quoteName':'Exalted Orb','quoteNameKnown':True,
            'price':3,'baseVolume':10,'quoteVolume':30,'low':2,'high':4,'observedAt':stamp(),'history':[]}
for row in payload['views'][0]['exchangeItems']:
    if row['id']=='Metadata/Items/Currency/ExampleRune':
        row.update(name='Rune Enhance',nameKnown=False)
payload['views'][0]['exchangeItems'] += [
    legacy_row('Metadata/Items/Currency/CurrencyJewelleryQualityAttribute','Currency Jewellery Quality Attribute'),
    legacy_row('Metadata/Items/Currency/UnmatchedRune','Example Rune'),
    legacy_row('Metadata/Items/Currency/BrokenFixture','Broken fixture'),
    legacy_row('Metadata/Items/Currency/BadOrigin','Bad origin'),
]
staged,total=re.subn(re.escape(MARKER)+r'[^<]*</script>',
    lambda _: MARKER+json.dumps(fixture_manifest,separators=(',',':'))+'</script>',HTML)
assert staged!=HTML and total==1, 'test must actually inject exactly one manifest'
source_marker='name="compendium-market-feed" content="disabled"'

def verify(ctx,url,mode,desktop=False):
    expected=ART+'divine.webp'
    requested=[]
    responses=[]
    feed=url+'market/ggg-currency-v1.json'
    static=url+'assets/icons/poe2/divine-orb.webp'
    def route(r):
        target=r.request.url
        if target==url:
            body=staged.replace(source_marker,source_marker.replace('disabled',mode))
            if mode=='local-preview':body=body.replace('name="compendium-economy-review" content="disabled"','name="compendium-economy-review" content="enabled"')
            return r.fulfill(body=body,content_type='text/html')
        if target==feed:return r.fulfill(json=payload)
        if target==static:requested.append(target);return r.fulfill(status=404,body='test fallback')
        if target.startswith(ART):
            requested.append(target)
            assert 'referer' not in r.request.headers
            if target.endswith('broken.webp'):return r.fulfill(status=404,body='missing fixture')
            return r.fulfill(body=MOCK_BYTES,content_type='image/webp')
        responses.append(target)
        return r.abort()
    ctx.route('**/*',route)
    page=ctx.new_page();err=[];warnings=[]
    page.on('pageerror',lambda error:err.append(str(error)))
    page.on('console',lambda event:warnings.append(event.text) if event.type=='warning' else None)
    page.goto(url);q=page.locator
    q('#nav [data-tab=economy]').click()
    expect(q('#hourlySource')).to_contain_text('Official GGG Currency Exchange')
    hero=q('#hourlyRateCards [data-hourly-rate="divine:exalted"]')
    expect(hero.locator('[data-item-art]')).to_have_count(2)
    expect(hero.locator('[data-item-art="divine-orb"] img')).to_have_attribute('src',expected)
    expect(hero.locator('[data-item-art="divine-orb"]')).to_have_class('item-art item-art-ready')
    assert (static in requested)==(mode=='local-preview') and expected in requested,requested

    expect(q('#hourlySeriesArt [data-item-art="divine-orb"]').first).to_be_visible()
    expect(q('#hourlyLegend [data-item-art="chaos-orb"]').first).to_be_visible()
    expect(q('#hourlyPoint [data-item-art="divine-orb"]').first).to_be_visible()
    q('#hourlyInspect').focus();page.keyboard.press('Home')
    expect(q('#hourlyPoint [data-item-art="exalted-orb"]').first).to_be_visible()

    # Chart, search result, From/To selection and table use identical asset URLs.
    q('#hourlyFindCurrency').fill('Example Rune')
    expect(q('#hourlySearchedArt [data-item-art="example-rune"] img')).to_have_attribute('src',ART+'rune.webp')
    q('#hourlySearchedArt [data-hourly-art-choice]').filter(has=q('[data-item-art="example-rune"]')).click()
    expect(q('#hourlyFromArt [data-item-art="example-rune"] img')).to_have_attribute('src',ART+'rune.webp')
    expect(q('#hourlyToArt [data-item-art="exalted-orb"]')).to_be_visible()
    matching=q('#hourlyTable tbody tr').filter(has=q('[data-item-art="example-rune"]'))
    expect(matching.locator('[data-item-art="example-rune"] img')).to_have_attribute('src',ART+'rune.webp')
    matching.locator('[data-hourly-chart]').click()
    expect(q('#hourlySeriesArt [data-item-art="example-rune"] img')).to_have_attribute('src',ART+'rune.webp')

    q('#hourlySearch').fill('Adaptive Catalyst')
    catalyst=q('#hourlyTable tbody tr')
    expect(catalyst).to_have_count(1)
    expect(catalyst.locator('[data-item-art="adaptive-catalyst"] img')).to_have_attribute('src',ART+'catalyst.webp')
    expect(catalyst.locator('td').first).to_have_text('Catalysts')
    expect(catalyst).not_to_contain_text('Currency Jewellery Quality Attribute')

    # Unmapped exact ID and deceptive hostname cannot fall through to another item;
    # broken approved request never leaves a visible <img> or generic item badge.
    for name in ('Metadata/Items/Currency/UnmatchedRune','Broken fixture','Bad origin'):
        q('#hourlySearch').fill(name)
        rows=q('#hourlyTable tbody tr');expect(rows).to_have_count(1)
        expect(rows.locator('img')).to_have_count(0)
        expect(rows.locator('svg.app-icon')).to_have_count(0)
        if mode=='local-preview':expect(rows.locator('.item-art-missing')).to_be_visible()
        else:expect(rows.locator('.item-art-missing')).to_have_count(0)
    assert not any('web.poecdn.com.example.invalid' in url for url in responses),responses
    assert not any('#economy' in u for u in responses),responses

    q('#dashCurrencySearch').fill('chaos');q('#dashEconomy summary').click()
    watch=q('#dashEconomy .dash-market-row [data-item-art="chaos-orb"] img')
    expect(watch).to_have_attribute('src',ART+'chaos.webp')
    q('#economySources > summary').click()
    expect(q('#ecoConvertFromArt [data-item-art="exalted-orb"] img')).to_have_attribute('src',ART+'exalted.webp')
    expect(q('#ecoRateDivineArt [data-item-art="divine-orb"] img')).to_have_attribute('src',expected)
    assert not err,err
    if mode=='local-preview':
        assert any('Broken fixture' in x for x in warnings) and sum('Broken fixture' in x for x in warnings)==1,warnings
    else:assert not any('Missing Economy artwork' in x for x in warnings),warnings
    if not desktop:assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
with sync_playwright() as P:
    b=P.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    for url,mode,width in [
        ('https://art-compendium.example.invalid/release/','enabled',1360),
        ('http://127.0.0.1:49418/','local-preview',390),
    ]:
        ctx=b.new_context(viewport={'width':width,'height':900})
        verify(ctx,url,mode,width>1000);ctx.close()
    b.close()
print('PASS Economy artwork: exact shared icon URLs across each surface, hostile/missing/broken sources fail closed, desktop/mobile, no player data or live market request.')
