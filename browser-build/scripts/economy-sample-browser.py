"""HOLD sample, scoped automatic/manual selection and Pages failure fallback."""
from pathlib import Path
from tempfile import TemporaryDirectory
from datetime import datetime, timedelta, timezone
import json, os
from playwright.sync_api import sync_playwright, expect

html=Path('index.html').read_text()
bundle=json.loads(Path('bundled-market-v1.json').read_text())
assert bundle['source']=='fictional' and not bundle['views']
assert 'name="compendium-market-feed" content="disabled"' in html
now=datetime.now(timezone.utc)
stamp=lambda minutes:(now+timedelta(minutes=minutes)).isoformat(timespec='milliseconds').replace('+00:00','Z')
league=bundle['league']
def currency(hours,name,stale=False):
 end=now.replace(minute=0,second=0,microsecond=0)+timedelta(hours=hours)
 start=end-timedelta(hours=1)
 iso=lambda d:d.isoformat(timespec='milliseconds').replace('+00:00','Z')
 return {'schema':'exilarium-poe-ninja-market-v1','provider':'ggg-currency-exchange',
  'league':league,'category':'Currency','kind':'exchange','primary':'exalted',
  'method':'paired-volume-weighted','observationStart':iso(start),'fetchedAt':iso(end),'refreshAfter':iso(end+timedelta(hours=3)),
  'stale':stale,
  'pairs':[{'base':'chaos','quote':'exalted','baseVolume':10,'quoteVolume':120,'rate':12},
           {'base':'divine','quote':'exalted','baseVolume':3,'quoteVolume':600,'rate':200},
           {'base':'divine','quote':'chaos','baseVolume':3,'quoteVolume':49,'rate':49/3}],
  'rows':[{'id':'chaos','name':name,'variant':'','price':12,'activity':120,'pair':'Exalted Orb',
           'observedAt':iso(end),'samples':[],'change':None,'history':[{'time':iso(end),'value':12}]}],
  'rates':{'schema':'exiles-compendium-ggg-rates-v1','league':league,'fetchedAt':iso(end),'chaosRate':12,'divineRate':200}}
manual={"schema":"exilarium-poe-ninja-market-v1","league":league,"category":"Currency","kind":"exchange","primary":"exalted","fetchedAt":stamp(-1),"refreshAfter":stamp(-1),"rows":[{"id":"manual","name":"Imported manual fixture","variant":"","price":50,"activity":30,"pair":"","samples":[],"change":None}]}
key='exilarium-ninja-market-preview-v1'
with TemporaryDirectory() as out, sync_playwright() as P:
    f=Path(out)/'Exile-preview.html';f.write_text(html)
    browser=P.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width in (1360,390):
        context=browser.new_context(viewport={'width':width,'height':950},offline=True)
        page=context.new_page();q=page.locator
        api=[]
        page.on('request',lambda req:api.append(req.url) if 'ggg-currency-v1.json' in req.url else None)
        page.goto(f.as_uri())
        q('#nav [data-tab=economy]').click()
        expect(q('#ninjaDemoBanner')).to_be_hidden()
        expect(q('#ninjaChart')).to_contain_text('History unavailable')
        expect(q('#ninjaTrySample')).to_be_visible()
        expect(q('#ninjaAdvanced')).to_have_js_property('open',False)
        expect(q('#ninjaApplyRates')).to_be_hidden()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        baseline=page.evaluate('JSON.stringify(localStorage)')
        q('#ninjaTrySample').click()
        expect(q('#ninjaDemoBanner')).to_contain_text('fictional prices')
        expect(q('#ninjaChart')).to_contain_text('Demo Chaos Orb')
        expect(q('#ninjaChartSvg svg')).to_be_visible()
        q('#ninjaDemoCategory').select_option('UniqueWeapons')
        expect(q('#ninjaChart')).to_contain_text('Demo Dagger')
        q('#ninjaDemoCategory').select_option('Runes')
        expect(q('#ninjaChart')).to_contain_text('Demo Rune')
        q('#ninjaTrySample').click()
        expect(q('#ninjaChart')).to_contain_text('History unavailable')
        assert page.evaluate('JSON.stringify(localStorage)')==baseline and not api
        context.close()
    for width in (1360,390):
        app='https://preview.example.invalid/exiles-compendium/'
        feed=app+'market/ggg-currency-v1.json'
        enabled=html.replace('name="compendium-market-feed" content="disabled"','name="compendium-market-feed" content="enabled"').replace('name="compendium-revision" content="local-unpublished"','name="compendium-revision" content="abcdef123456"')
        state={'view':currency(-1,'First automatic quote'),'error':False}
        ctx=browser.new_context(viewport={'width':width,'height':950})
        page=ctx.new_page();q=page.locator;errors=[];seen=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        def routes(route):
            if route.request.url==app:return route.fulfill(body=enabled,content_type='text/html')
            if route.request.url!=feed:return route.abort()
            seen.append(feed)
            if state['error']:return route.fulfill(status=503,body='unavailable')
            return route.fulfill(json={'schema':'exiles-compendium-ggg-currency-v1','provider':'ggg-currency-exchange','attribution':'GGG fixture','league':league,'views':[state['view']]})
        page.route('**/*',routes)
        page.goto(app);q('#nav [data-tab=economy]').click()
        expect(q('#ninjaChart')).to_contain_text('First automatic quote')
        expect(q('#ninjaMarketMeta')).to_contain_text('Last completed hour')
        expect(q('#ninjaChart')).to_contain_text('Partial history')
        expect(q('#ninjaSampleValue')).to_contain_text('One reported point')
        expect(q('#gggPairSummary')).to_contain_text('Chaos per Divine: 16.3333')
        expect(q('#compendiumRevision')).to_have_text('abcdef123456')
        profile_before=page.evaluate('JSON.stringify(P().wallet)')
        page.once('dialog',lambda d:d.dismiss())
        q('#ninjaApplyRates').click()
        assert page.evaluate('JSON.stringify(P().wallet)')==profile_before
        q('#ninjaAdvanced > summary').click()
        q('#ninjaMarketImportPanel > summary').click()
        q('#ninjaImportText').fill(json.dumps(manual))
        q('#ninjaImport').click()
        expect(q('#ninjaMarketRows')).to_contain_text('Imported manual fixture')
        expect(q('#ninjaSourceChoice')).to_have_value('manual')
        expect(q('#ninjaApplyRates')).to_be_hidden()
        q('#ninjaSourceChoice').select_option('automatic')
        expect(q('#ninjaChart')).to_contain_text('First automatic quote')
        state['view']=currency(-2,'Older automatic quote')
        page.reload()
        page.wait_for_function('ninjaPublicViews.size===1')
        page.evaluate('(v)=>{bundledMarket.views.push(v);ninjaRenderMarket()}',currency(0,'Dated bundle fixture'))
        expect(q('#ninjaChart')).to_contain_text('First automatic quote')
        page.evaluate('()=>{ninjaCache.views=ninjaCache.views.filter(v=>v.importedAt);ninjaPublicViews.clear();ninjaPersist();ninjaRenderMarket()}',key)
        expect(q('#ninjaChart')).to_contain_text('Dated bundle fixture')
        state['view']=currency(0,'Newest automatic quote')
        page.reload()
        expect(q('#ninjaChart')).to_contain_text('Newest automatic quote')
        page.once('dialog',lambda d:d.accept())
        q('#ninjaApplyRates').click()
        expect(q('#ninjaMarketStatus')).to_contain_text('applied to this profile')
        assert page.evaluate('P().wallet.chaosRate')==12
        expect(q('#headerWallet')).to_have_attribute('title',__import__('re').compile('Saved GGG Currency Exchange'))
        public_capture=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)).views.find(x=>!x.importedAt).fetchedAt',key)
        state['error']=True
        page.reload()
        expect(q('#ninjaMarketMeta')).to_contain_text('Stale saved snapshot')
        expect(q('#ninjaChart')).to_contain_text('Newest automatic quote')
        expect(q('#ninjaApplyRates')).to_be_disabled()
        assert public_capture==page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)).views.find(x=>!x.importedAt).fetchedAt',key)
        q('#ninjaAdvanced > summary').click()
        q('#ninjaSourceChoice').select_option('manual')
        expect(q('#ninjaChart')).to_contain_text('Imported manual fixture')
        page.evaluate("getFilters().league='Standard';ninjaRenderLeagues('Standard');ninjaRenderMarket()")
        expect(q('#ninjaMarketMeta')).to_contain_text('No cached snapshot')
        expect(q('#ninjaMarketRows')).not_to_contain_text('Newest automatic quote')
        assert len(seen)==4 and not errors,(seen,errors)
        # A direct Chaos/Divine pair remains visible without an Exalted conversion.
        state['error']=False
        third=currency(0,'No direct Exalted quote')
        third['rows']=[];third['pairs']=third['pairs'][-1:];del third['rates']
        state['view']=third
        page.reload()
        expect(q('#gggPairSummary')).to_contain_text('Chaos per Divine')
        expect(q('#ninjaMarketRows')).to_contain_text('No direct Exalted quote')
        expect(q('#ninjaApplyRates')).to_be_hidden()
        # A wrong-league/malformed publication cannot replace the cached scope.
        state['error']=False
        state['view']={**currency(0,'Wrong scope'),'league':'Standard'}
        page.reload()
        expect(q('#ninjaMarketMeta')).to_contain_text('Stale saved snapshot')
        expect(q('#ninjaMarketRows')).not_to_contain_text('Wrong scope')
        q('#ninjaAdvanced > summary').click()
        q('#ecoFeedURL').evaluate("el=>el.closest('details').open=true")
        blocked_direct=[]
        page.on('request',lambda req:blocked_direct.append(req.url) if req.url.startswith('https://web.poecdn.com/api/currency-exchange') else None)
        q('#ecoFeedURL').fill('https://web.poecdn.com/api/currency-exchange/poe2')
        q('#ecoFetch').click()
        expect(q('#ecoFeedStatus')).to_contain_text('The official GGG feed is collected by CI')
        assert not blocked_direct
        ctx.close()
    # Same HTTPS origin, different repository path. Keep the actual v3 key.
    ctx=browser.new_context(viewport={'width':390,'height':950})
    page=ctx.new_page()
    old='https://godlaxus.github.io/Exilarium/'
    new='https://godlaxus.github.io/exiles-compendium/'
    ctx.route('**/*',lambda route:route.fulfill(body=html,content_type='text/html') if route.request.url in {old,new} else route.abort())
    page.goto(old)
    fixture=json.loads(Path('scripts/fixtures/legacy-profile.json').read_text())
    page.evaluate('(profile)=>localStorage.setItem("lootlens3",JSON.stringify(profile))',fixture)
    page.goto(new)
    expect(page.locator('#profileSelect')).to_have_value(fixture['active'])
    assert page.evaluate("P().wallet.ex")==fixture['profiles'][fixture['active']]['wallet']['ex']
    assert page.evaluate("P().name")==fixture['profiles'][fixture['active']]['name']
    ctx.close()
    browser.close()
print('PASS HOLD market at 1360/390px: offline sample, no automatic request when gated, approved same-origin fixture, manual isolation, newest automatic, stale last-good, timestamps, scope, revision, and wallet consent.')
