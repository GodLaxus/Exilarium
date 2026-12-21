"""Exercise the actual staged front end against isolated same-origin GGG responses."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

stage=Path(sys.argv[1]).resolve()
origin='https://example.github.io/Exiles-Compendium/'
feed=origin+'market/ggg-currency-v1.json'
league='Conquerors of Wraeclast'
end=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)
def stamp(hours=0):
    return (end+timedelta(hours=hours)).isoformat(timespec='milliseconds').replace('+00:00','Z')
def payload(prior_hour=-1, stale=False, corrupt=False):
    pairs=[]; rows=[]
    for id,name,prior,price in [('chaos','Chaos Orb',10,12),('divine','Divine Orb',200,180)]:
        values=[(prior_hour,prior),(0,price)] if prior_hour is not None else [(0,price)]
        points=[dict(time=stamp(h),value=v,baseVolume=100,quoteVolume=100*v) for h,v in values]
        change=100*(price-prior)/prior if prior_hour==-1 else None
        if corrupt and id=='chaos':change=99
        pairs.append(dict(base=id,quote='exalted',rate=price,baseVolume=100,quoteVolume=100*price,history=points))
        rows.append(dict(id=id,name=name,variant='',price=price,activity=100*price,pair='Exalted Orb',
            samples=[],change=change,observedAt=stamp(),history=[dict(time=i['time'],value=i['value']) for i in points]))
    unknown='Metadata/Items/Currency/Abyss/AbyssPinnacleKey'
    exchange=[]
    for quote,prior,price in [('exalted',4,6),('divine',3,2)]:
        history=[dict(time=stamp(h),value=v,baseVolume=100,quoteVolume=v*100) for h,v in ([(prior_hour,prior),(0,price)] if prior_hour is not None else [(0,price)])]
        item=dict(id=unknown,name='',nameKnown=False,quoteId=quote,quoteName=quote.title()+' Orb',quoteNameKnown=True,
                  price=price,baseVolume=100,quoteVolume=100*price,observedAt=stamp(),history=history,
                  change=100*(price-prior)/prior if prior_hour==-1 else None)
        if prior_hour==-1:item['previousRate']=prior
        exchange.append(item)
    view=dict(schema='exilarium-poe-ninja-market-v1',league=league,category='Currency',kind='exchange',primary='exalted',
        method='paired-volume-weighted',observationStart=stamp(-1),fetchedAt=stamp(),refreshAfter=stamp(2),
        stale=stale,warning='',pairs=pairs,rows=rows,exchangeItems=exchange,
        rates=dict(schema='exiles-compendium-ggg-rates-v1',league=league,fetchedAt=stamp(),chaosRate=12,divineRate=180))
    return dict(schema='exiles-compendium-ggg-currency-v1',provider='ggg-currency-exchange',league=league,
        attribution='GGG (test replay)',views=[view])

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width in (1440,390):
        context=browser.new_context(viewport={'width':width,'height':1000})
        calls=[];missing=[];errors=[]; direct=[]; result=payload()
        def serve(r):
            if r.request.url==feed:
                calls.append(r.request.url);return r.fulfill(json=result)
            if r.request.url.startswith(origin):
                name=urlsplit(r.request.url).path.removeprefix('/Exiles-Compendium/') or 'index.html'
                path=(stage/name).resolve()
                if path.is_relative_to(stage) and path.is_file():
                    if name=='index.html':
                        body=path.read_text().replace('name="compendium-market-feed" content="disabled"','name="compendium-market-feed" content="enabled"')
                        return r.fulfill(body=body,content_type='text/html')
                    return r.fulfill(path=path)
                missing.append(name);return r.fulfill(status=404,body='Unexpected missing bundled asset')
            if '/api/currency-exchange' in r.request.url:direct.append(r.request.url)
            return r.abort()
        context.route('**/*',serve)
        page=context.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.clock.install(time=end+timedelta(minutes=5))
        page.goto(origin)
        q=page.locator
        chaos=q('[data-highlight-pair="chaos:exalted"]')
        divine=q('[data-highlight-pair="divine:exalted"]')
        expect(chaos).to_contain_text('12 Exalted Orb per Chaos Orb')
        expect(divine).to_contain_text('180 Exalted Orb per Divine Orb')
        expect(chaos).to_contain_text('GGG snapshot ·')
        expect(q('#dashMovers')).to_contain_text('Abyss Pinnacle Key / Exalted Orb · +50%')
        expect(q('#dashMovers')).to_contain_text('Chaos Orb / Exalted Orb · +20%')
        q('#dashMovers details summary').click()
        expect(q('#dashMovers')).to_contain_text('Divine Orb / Exalted Orb · -10%')
        assert len(calls)==1
        assert page.evaluate('P().filters==null && P().wallet.chaosRate===0 && P().wallet.divineRate===0')
        assert page.evaluate("(()=>{const raw=localStorage.getItem('lootlens3');return !raw||Object.values(JSON.parse(raw).profiles).every(p=>!p.filters&&p.wallet.chaosRate===0&&p.wallet.divineRate===0)})()")

        # Foreground events share a cooldown and dedupe in-flight with startup/render.
        page.evaluate("window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))")
        page.clock.fast_forward(65_000)
        assert len(calls)==1, calls
        with page.expect_response(feed):
            page.evaluate("window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))")
        expect(q('#buildMarketRefresh')).to_have_text('Refresh snapshot')
        assert len(calls)==2, calls
        # Explicit refresh works in the same hour and a missing exact prior hour is explicit.
        result=payload(-3)
        with page.expect_response(feed):q('#buildMarketRefresh').click()
        expect(q('#dashMovers')).to_have_text('Awaiting prior hourly baseline')
        expect(divine).to_contain_text('180 Exalted Orb per Divine Orb')

        # One custom override must not touch saved wallet entries or other directions.
        saved=page.evaluate('JSON.stringify(P().wallet)')
        def override(card, amount):
            card.locator('summary').click()
            card.locator('input[name=rate]').fill(amount)
            card.get_by_role('button',name='Save override',exact=True).click()
            expect(card).to_contain_text('Manual override')
        override(chaos,'19')
        expect(chaos).to_contain_text('19 Exalted Orb per Chaos Orb')
        expect(divine).to_contain_text('180 Exalted Orb per Divine Orb')
        expect(divine).not_to_contain_text('Manual override')
        q('#buildMarketManage summary').click()
        q('#buildMarketPairBase').select_option('exalted')
        q('#buildMarketPairQuote').select_option('divine')
        q('#buildMarketAdd').click()
        reverse=q('[data-highlight-pair="exalted:divine"]')
        expect(reverse).to_contain_text('Inverse rate')
        override(reverse,'0.025')
        expect(reverse).to_contain_text('0.025 Divine Orb per Exalted Orb')
        expect(divine).to_contain_text('180 Exalted Orb per Divine Orb')
        expect(divine).not_to_contain_text('Manual override')
        q('#buildMarketPairBase').select_option('Metadata/Items/Currency/Abyss/AbyssPinnacleKey')
        q('#buildMarketPairQuote').select_option('exalted')
        q('#buildMarketAdd').click()
        unknown=q('[data-highlight-pair="Metadata/Items/Currency/Abyss/AbyssPinnacleKey:exalted"]')
        expect(unknown).to_contain_text('6 Exalted Orb per Abyss Pinnacle Key')
        expect(unknown.locator('.build-market-art-fallback')).to_be_visible()
        page.reload()
        expect(chaos).to_contain_text('Manual override')
        expect(reverse).to_contain_text('Manual override')
        expect(unknown).to_be_visible()
        chaos.get_by_role('button',name='Reset to snapshot',exact=True).click()
        expect(chaos).to_contain_text('12 Exalted Orb per Chaos Orb')
        expect(chaos).to_contain_text('GGG snapshot ·')
        expect(reverse).to_contain_text('Manual override')
        reverse.get_by_role('button',name='Reset to snapshot',exact=True).click()
        expect(reverse).to_contain_text('Inverse rate')
        unknown.get_by_role('button',name='Unpin Abyss Pinnacle Key / Exalted Orb').click()
        expect(unknown).to_have_count(0)
        assert page.evaluate('JSON.stringify(P().wallet)')==saved
        assert page.evaluate('P().filters==null')

        override(chaos,'21')
        result=payload(stale=True)
        with page.expect_response(feed):q('#buildMarketRefresh').click()
        badge=divine.locator('.build-market-badge')
        start,finish=end-timedelta(hours=1),end
        expected_window=start.strftime('%Y-%m-%d %H:%M')+'–'+finish.strftime(
            '%H:%M' if start.date()==finish.date() else '%Y-%m-%d %H:%M')+' UTC'
        expect(badge).to_have_text('GGG snapshot · '+expected_window+' · Stale')
        expect(chaos).to_contain_text('21 Exalted Orb per Chaos Orb')
        expect(chaos).to_contain_text('Manual override · GGG snapshot stale')
        chaos.get_by_role('button',name='Reset to snapshot',exact=True).click()
        expect(q('#dashMovers')).to_have_text('Hourly movers unavailable · GGG snapshot is stale.')
        result=payload(corrupt=True)
        with page.expect_response(feed):q('#buildMarketRefresh').click()
        expect(chaos).to_contain_text('12 Exalted Orb per Chaos Orb')
        expect(chaos).to_contain_text('Stale')
        expect(q('#dashMovers')).not_to_contain_text('99%')
        assert page.evaluate('P().filters==null && document.documentElement.scrollWidth<=innerWidth')
        assert not errors and not missing and not direct,(errors,missing,direct)
        context.close()
        print(f'PASS {width}px fresh snapshot, contiguous/gap/stale/invalid delta, per-card override/reset, wallet integrity, foreground dedupe, no polling or Trade drafts',flush=True)
    browser.close()
