"""Real browser F5 acceptance regression; local HTTP only, no market requests."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import json, os
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
fixture=json.loads(Path('scripts/fixtures/legacy-profile.json').read_text())
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('CHROMIUM_PATH'))
    page=browser.new_page()
    page.route('**/*',lambda route: route.continue_() if route.request.url.startswith(f'http://127.0.0.1:{server.server_port}/') else route.abort())
    page.add_init_script(f'if(!localStorage.getItem("lootlens3"))localStorage.setItem("lootlens3",{json.dumps(json.dumps(fixture))});')
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.evaluate("""()=>{P().filters={...C.filters(P()),category:'Amulet',league:'Test',mode:'upgrade',base:'Crimson Amulet',priceCurrency:'exalted',priceRate:1,statRows:T.mods.filter(m=>['life','cold','manaRegen'].includes(m[0])).map(m=>({key:m[0],label:m[1],kind:'stat',id:'explicit.stat_'+m[2],min:65,original:65})),manual:[],max:{}};navigate('search')}""")
    loc=page.locator
    for group in ['type_filters','req_filters','trade_filters','stats']:
        loc(f'#filterFields [data-trade-section={group}] [data-trade-disclosure]').check()
    for key,value in [('life','140'),('cold','30'),('manaRegen','50')]:
        i=page.evaluate('(key)=>P().filters.statRows.findIndex(r=>r.key===key)',key)
        loc(f'#stat_{i}').fill(value)
        if key!='life':loc(f'#statlock_{i}').check()
    loc('#fbase').fill('');loc('#f_level').fill('70');loc('#f_budget').fill('5')
    loc('#observed').fill('3');loc('#recommend').click();loc('#applyFilter').click()
    loc('#observed').fill('12');loc('#recommend').click();loc('#undoFilter').click()
    expected=page.evaluate('JSON.stringify(P().filters)')
    loc('#nav [data-tab=gear]').click();loc('#nav [data-tab=search]').click()
    page.reload();assert loc('#search').is_visible();assert page.evaluate('JSON.stringify(P().filters)')==expected
    assert page.evaluate('P().observedSearches.map(o=>o.count)')==[3,12]
    assert loc('#fbase').input_value()=='' and loc('#f_budget').input_value()=='5'
    loc('#filterFields [data-trade-section=trade_filters] [data-trade-disclosure]').check()
    loc('#f_budget').fill('0');page.reload();assert loc('#f_budget').input_value()=='0'
    loc('#filterFields [data-trade-section=trade_filters] [data-trade-disclosure]').check()
    loc('#f_budget').fill('');page.reload();assert loc('#f_budget').input_value()==''
    browser.close()
print('PASS browser reload, navigation, observation and zero/unset regression')
