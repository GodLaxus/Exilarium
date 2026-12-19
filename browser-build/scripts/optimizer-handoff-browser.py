"""Check the optimizer's manual handoff without visiting official Trade."""
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright

TRADE = 'https://www.pathofexile.com/trade2/search/poe2'
server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width in (1360, 390):
        ctx = browser.new_context(viewport={'width': width, 'height': 900},
                                  permissions=['clipboard-read', 'clipboard-write'])
        ctx.route('**/*', lambda route: route.continue_()
                  if route.request.url.startswith(origin + '/') else route.abort())
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(origin + '/')
        page.evaluate("""() => {
            navigate('search');
            P().protectedStats = [];
            P().filters = {...C.filters(P()), mode:'upgrade', category:'Dagger',
                league:'Conquerors of Wraeclast', pdps:154.44, crit:16.8, aps:1.98,
                budget:null, level:null, statRows:[], manual:['+7 to Maximum Darkness'],
                max:{}, locks:{level:true,budget:true}};
            renderFilters();
            T.url = T.decodeLink = () => { throw new Error('Unexpected unofficial operation'); };
        }""")
        q = page.locator
        expect(q('#tradeExperimental')).not_to_be_checked()
        for selector in ('#plainTradeLink', '#plainRefineTradeLink'):
            expect(q(selector)).to_be_visible()
            expect(q(selector)).to_have_attribute('href', TRADE)
        assert q('#plainTradeLink').bounding_box()['y'] < q('#filterFields').bounding_box()['y']

        q('#copyFilters').click()
        first = page.evaluate('navigator.clipboard.readText()')
        assert '154.44' in first and 'Maximum Darkness' not in first

        q('#observed').fill('4912')
        q('#recommend').click()
        expect(q('#advice')).to_contain_text('Apply suggestion')
        q('#copyRefineFilters').click()
        assert page.evaluate('navigator.clipboard.readText()') == first

        q('#applyFilter').click()
        expect(q('#advice')).to_contain_text('One filter updated')
        expect(q('#reopenRefinedTrade')).to_be_hidden()
        q('#copyRefineFilters').click()
        updated = page.evaluate('navigator.clipboard.readText()')
        assert '200' in updated and '154.44' not in updated and 'Maximum Darkness' not in updated
        q('#copyFilters').click()
        assert page.evaluate('navigator.clipboard.readText()') == updated
        q('#undoFilter').click()
        q('#copyRefineFilters').click()
        assert page.evaluate('navigator.clipboard.readText()') == first
        assert not errors, errors
        ctx.close()
        print(f'PASS {width}px: early actions, proposal, apply, copy updated filters, undo')
    browser.close()
server.shutdown()
