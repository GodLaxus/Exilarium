"""Preferences refresh acceptance. No live calls: the same-origin relay is mocked."""
import json, os
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

fixture=json.loads(Path('scripts/fixtures/legacy-profile.json').read_text())
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
snap={'schema':'exilarium-poe-ninja-v1','league':'Conquerors of Wraeclast','chaosRate':15,'divineRate':300,'fetchedAt':datetime.now(timezone.utc).isoformat()}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page()
    page.context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    state={'mode':'success','calls':[]}
    def quote(route):
        state['calls'].append(route.request.url)
        if state['mode']=='limit':return route.fulfill(status=429,headers={'Retry-After':'90'})
        if state['mode']=='network':return route.abort()
        payload=snap if state['mode']=='success' else {**snap,'divineRate':0}
        return route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))
    page.route('**/api/poe-ninja/currency?*',quote)
    page.add_init_script(f"if(!localStorage.getItem('lootlens3'))localStorage.setItem('lootlens3',{json.dumps(json.dumps(fixture))});")
    page.goto(origin)
    q=page.locator
    q('#navMore').click();q('#navMorePanel [data-go=prefs]').click()
    expect(q('#prefRelayTools')).not_to_have_attribute('open','')
    q('#prefRelayTools > summary').click()
    expect(q('#prefNinjaOffline')).to_be_hidden()
    assert state['calls']==[]
    q('#w_ex').fill('123')
    expect(q('#prefWalletDirty')).to_have_text('Unsaved changes')
    q('#prefNinjaRefresh').click()
    expect(q('#prefNinjaStatus')).to_contain_text('PoE Ninja rates saved')
    expect(q('#prefNinjaSource')).to_contain_text('Last updated (fetched):')
    expect(q('#prefNinjaSource')).to_contain_text('Source: PoE Ninja')
    assert len(state['calls'])==1 and 'league=Conquerors+of+Wraeclast' in state['calls'][0]
    wallet=lambda: page.evaluate('JSON.parse(localStorage.getItem("lootlens3")).profiles.old.wallet')
    saved=wallet()
    assert saved['ex']==100 and saved['chaosRate']==15 and saved['divineRate']==300
    expect(q('#w_ex')).to_have_value('123')
    expect(q('#prefWalletDirty')).to_have_text('Unsaved changes')
    q('#convertFrom').select_option('divine');q('#convertTo').select_option('exalted');q('#convertRun').click()
    expect(q('#convertOutput')).to_contain_text('300 exalted')
    expect(q('#walletSummary')).to_contain_text('873')
    for mode, expected in [('limit','Rate-limited'),('network','browser policy blocked'),('invalid','positive finite')]:
        state['mode']=mode
        q('#prefNinjaRefresh').click()
        expect(q('#prefNinjaStatus')).to_contain_text(expected)
        expect(q('#prefNinjaStatus')).to_contain_text('Manual rate override')
        assert wallet()==saved
        expect(q('#w_ex')).to_have_value('123')
    page.reload()
    expect(q('#prefNinjaSource')).to_contain_text('Source: PoE Ninja')
    expect(q('#prefWalletDirty')).to_have_text('No unsaved changes')
    q('#prefManualRates > summary').click()
    q('#w_chaosRate').fill('0');q('#w_divineRate').fill('0')
    q('#saveWallet').click()
    assert wallet()['chaosRate']==wallet()['divineRate']==0
    expect(q('#prefNinjaSource')).to_contain_text('No saved exchange rates')
    assert page.evaluate("""()=>{
     const cap={mode:'upgrade',budget:3,budgetUnit:'native',priceRate:null};
     return ['exalted','chaos','divine'].every(c=>T.priceFilter({...cap,priceCurrency:c}).max===3)
    }""")
    assert not errors,errors
    print('PASS browser: no startup fetch, opt-in conversion/summary, source and timestamp, saved fallback on 429/network/invalid, dirty state, manual zero and native budget independence')
    browser.close()
server.shutdown()
