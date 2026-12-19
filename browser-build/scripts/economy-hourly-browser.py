"""Read-only Economy UI/adapter regression with deterministic fictional fixtures."""
import json
from copy import deepcopy
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

HTML=Path('index.html').read_text()
LEAGUE='Conquerors of Wraeclast'
END=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)
def stamp(h=0):
    return (END+timedelta(hours=h)).isoformat(timespec='milliseconds').replace('+00:00','Z')
def hour(h,value,base):
    return {'time':stamp(h),'value':value,'low':value-1,'high':value+1,'baseVolume':base,'quoteVolume':base*value}
def pair(base,quote,a,b,amount):
    history=[hour(-24,a,amount),hour(0,b,amount)]
    return {'base':base,'quote':quote,'rate':b,'baseVolume':amount,'quoteVolume':b*amount,'low':b-1,'high':b+1,'history':history}
def item(id,name,quote,price,amount,history):
    return {'id':id,'name':name,'nameKnown':True,'quoteId':quote,'quoteName':quote.title()+' Orb','quoteNameKnown':True,
            'price':price,'baseVolume':amount,'quoteVolume':price*amount,'low':price-1,'high':price+1,'observedAt':stamp(),'history':history}
def old(p):
    return {'id':p['base'],'name':p['base'].title()+' Orb','variant':'','price':p['rate'],'activity':p['quoteVolume'],
            'pair':'Exalted Orb','samples':[],'change':None,'observedAt':stamp(),'history':p['history']}
p1,p2,p3=pair('chaos','exalted',11,12,83),pair('divine','exalted',210,240,133),pair('divine','chaos',15,20,129)
items=[
    item('chaos','Chaos Orb','exalted',12,83,p1['history']),
    item('divine','Divine Orb','exalted',240,133,p2['history']),
    item('divine','Divine Orb','chaos',20,129,p3['history']),
    item('Metadata/Items/Currency/ExampleRune','Example Rune','exalted',6,4,[hour(-h,5 if h==24 else 6,4) for h in reversed(range(25))]),
    item('Metadata/Items/Currency/ChaosOnly','Chaos Only Essence','chaos',30,10,[hour(0,30,10)]),
]
view={'schema':'exilarium-poe-ninja-market-v1','league':LEAGUE,'category':'Currency','kind':'exchange','primary':'exalted','method':'paired-volume-weighted',
      'observationStart':stamp(-1),'fetchedAt':stamp(),'refreshAfter':stamp(2),'stale':False,'warning':'','pairs':[p1,p2,p3],
      'rows':[old(p1),old(p2)],'exchangeItems':items,
      'rates':{'schema':'exiles-compendium-ggg-rates-v1','league':LEAGUE,'fetchedAt':stamp(),'chaosRate':12,'divineRate':240}}
payload={'schema':'exiles-compendium-ggg-currency-v1','provider':'ggg-currency-exchange','league':LEAGUE,'attribution':'GGG fixture','views':[view]}

def open_econ(ctx,url):
    page=ctx.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(url);q=page.locator
    q('#nav [data-tab=economy]').click()
    expect(q('#hourlyEconomy')).to_be_visible()
    expect(q('#economyDisclaimer')).to_be_visible()
    expect(q('#economyDisclaimer')).to_have_text("This product isn't affiliated with or endorsed by Grinding Gear Games in any way.")
    return page,q,errors

with TemporaryDirectory() as out, sync_playwright() as P:
    f=Path(out)/'Exile-preview.html';f.write_text(HTML)
    b=P.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width in (1360,390):
        ctx=b.new_context(viewport={'width':width,'height':920},offline=True)
        page,q,errors=open_econ(ctx,f.as_uri())
        expect(q('#hourlyBadge')).to_have_text('Fictional preview')
        expect(q('#hourlyPlot svg')).to_be_visible()
        expect(q('#hourlyRateCards article')).to_have_count(3)
        expect(q('#hourlyTable tbody tr').first).to_be_visible()
        expect(q('#ninjaApplyRates')).to_be_hidden()
        assert not page.evaluate("localStorage.getItem('exilarium-ninja-market-preview-v1')") and not errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if width==390:
            assert page.evaluate("((x)=>x.scrollWidth>x.clientWidth)(document.querySelector('#hourlyTable'))")
        ctx.close()

        app='https://compendium.example.invalid/project/';feed=app+'market/ggg-currency-v1.json'
        marker='name="compendium-market-feed" content="disabled"'
        ctx=b.new_context(viewport={'width':width,'height':920})
        seen=[]
        def routes(r):
            if r.request.url==app:return r.fulfill(body=HTML.replace(marker,marker.replace('disabled','enabled')),content_type='text/html')
            if r.request.url==feed:seen.append(feed);return r.fulfill(json=payload)
            return r.abort()
        ctx.route('**/*',routes)
        page,q,errors=open_econ(ctx,app)
        expect(q('#hourlySource')).to_contain_text('Official GGG Currency Exchange')
        expect(q('#hourlySource')).to_contain_text('not live open offers')
        expect(q('#hourlyScope')).to_contain_text(LEAGUE)
        expect(q('#hourlyRateCards [data-hourly-rate="divine:chaos"]')).to_contain_text('+33.33%')
        expect(q('#hourlyPlot svg')).to_have_attribute('aria-label',__import__('re').compile('logarithmic'))
        expect(q('#hourlyPoint')).to_contain_text('UTC')
        expect(q('#hourlyPoint')).to_contain_text('low–high 239–241')
        q('#hourlyInspect').focus();page.keyboard.press('Home')
        expect(q('#hourlyPoint')).to_contain_text('209–211')
        q('#hourlySearch').fill('Example Rune')
        expect(q('#hourlyTable tbody tr')).to_have_count(1)
        expect(q('#hourlyTable tbody tr')).to_contain_text('576')
        expect(q('#hourlyTable tbody tr')).to_contain_text('+20%')
        q('#hourlyTable [data-hourly-chart]').click()
        expect(q('#hourlySeries')).to_have_value('item')
        expect(q('#hourlyPoint')).to_contain_text('Example Rune')
        expect(q('#hourlyScope')).to_contain_text('updated')
        expect(q('#hourlyTable tbody tr')).to_contain_text('Thin market')
        q('#hourlyTable [data-hourly-convert]').click()
        expect(q('#hourlyConversion')).to_contain_text('6 Exalted Orb')
        q('#hourlyPin').click()
        q('#hourlySwap').click()
        expect(q('#hourlyConversion')).to_contain_text('0.166667 Example Rune')
        q('#hourlyUsePin').click()
        expect(q('#hourlyConversion')).to_contain_text('6 Exalted Orb')
        q('#hourlyUnits [data-hourly-unit=chaos]').click()
        q('#hourlySearch').fill('Chaos Only')
        expect(q('#hourlyTable tbody tr')).to_contain_text('Chaos Only Essence')
        q('#hourlyUnits [data-hourly-unit=exalted]').click()
        expect(q('#hourlyTable tbody tr')).to_have_count(0)
        expect(q('#hourlyTable')).to_contain_text('No matching direct observations')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth') and len(seen)==1 and not errors,(seen,errors)
        ctx.close()

    app='http://127.0.0.1:49321/';feed=app+'market/ggg-currency-v1.json'
    ctx=b.new_context();seen=[]
    one_hour=deepcopy(payload)
    for row in (one_hour['views'][0]['pairs']+one_hour['views'][0]['rows']+one_hour['views'][0]['exchangeItems']):
        row['history']=row['history'][-1:]
    def local(r):
        if r.request.url==app:return r.fulfill(body=HTML.replace(marker,marker.replace('disabled','local-preview')),content_type='text/html')
        if r.request.url==feed:seen.append(feed);return r.fulfill(json=one_hour)
        return r.abort()
    ctx.route('**/*',local)
    page,q,errors=open_econ(ctx,app)
    expect(q('#hourlySource')).to_contain_text('Local preview')
    expect(q('#hourlyPlot')).to_contain_text('History builds hourly')
    expect(q('#hourlyPlot .hourly-spread-track')).to_have_count(2)
    expect(q('#hourlyPlot svg')).to_have_count(0)
    expect(q('#hourlySource')).to_contain_text('Official GGG Currency Exchange')
    expect(q('#ninjaApplyRates')).to_be_hidden()
    assert not page.evaluate("localStorage.getItem('exilarium-ninja-market-preview-v1')") and len(seen)==1 and not errors
    ctx.close();b.close()

print('PASS Hourly Economy 1360/390px: zero-click fictional/official, core direct cards, exact delta, sparse history, tooltips, mobile table, volume, direct-only basis selection, pin/swap, loopback isolation.')
