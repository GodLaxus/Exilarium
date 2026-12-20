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
                budget:null, level:null, statRows:[], manual:['+7 to Maximum Darkness','Item requirements not verified'], unmappedManual:[0],
                max:{}, locks:{level:true,budget:true}};
            renderFilters();
            if ('url' in T || 'decodeLink' in T) throw Error('Unexpected unofficial operation');
        }""")
        q = page.locator
        expect(q('#tradeExperimental')).to_have_count(0)
        expect(q('#plainRefineTradeLink')).to_have_attribute('href', TRADE)
        expect(q('#tradeExcludedSummary')).to_have_text('1 unmapped · 1 manual-only')
        expect(q('#refineOtherExcluded')).to_be_hidden()
        expect(q('#tradeNotSent')).to_contain_text('Item requirements not verified')
        assert q('#plainRefineTradeLink').evaluate("(a) => a === a.parentElement.firstElementChild")
        expect(q('#filterPaste')).to_be_hidden()
        expect(q('#tradeDisclosure')).to_be_hidden()
        q('.about-legal summary').click()
        expect(q('#tradeDisclosure')).to_be_visible()
        q('.about-legal summary').click()
        if width <= 700:
            q('.refine-handoff-jump').click()
            assert q('#refineSearch').bounding_box()['y'] >= 0
        q('#copyRefineFilters').click()
        first = page.evaluate('navigator.clipboard.readText()')
        assert '154.44' in first and 'Maximum Darkness' not in first

        q('#observed').fill('4912')
        q('#recommend').click()
        expect(q('#advice')).to_contain_text('Apply suggestion')
        q('#copyRefineFilters').click()
        assert page.evaluate('navigator.clipboard.readText()') == first

        q('#applyFilter').click()
        expect(q('#refineTradeNote')).to_have_text('Updated — reopen Trade to re-check.')
        q('#copyRefineFilters').click()
        updated = page.evaluate('navigator.clipboard.readText()')
        assert '200' in updated and '154.44' not in updated and 'Maximum Darkness' not in updated
        q('#undoFilter').click()
        q('#copyRefineFilters').click()
        assert page.evaluate('navigator.clipboard.readText()') == first
        q('#tradeExcludedSummary').click()
        expect(q('#tradeNotSent')).to_be_focused()
        omission = q('#tradeNotSent li').filter(has_text='Maximum Darkness')
        omission.get_by_role('button',name='Copy stat').click()
        assert page.evaluate('navigator.clipboard.readText()') == '+7 to Maximum Darkness'
        omission.get_by_role('button',name='Remove note').click()
        expect(q('#tradeExcludedSummary')).to_have_text('1 manual-only')
        expect(q('#tradeNotSent')).not_to_contain_text('Maximum Darkness')

        with ctx.expect_page() as pop:
            q('#plainRefineTradeLink').click()
        remote=pop.value
        try:
            remote.wait_for_load_state('domcontentloaded',timeout=3000)
        except Exception:
            pass  # Route intentionally blocks the external network.
        remote.close()
        assert not errors, errors
        ctx.close()
        print(f'PASS {width}px: early actions, proposal, apply, copy updated filters, undo')
    browser.close()
server.shutdown()
