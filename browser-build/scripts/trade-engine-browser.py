import base64
import gzip
import json
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width in [1360, 390]:
        ctx = browser.new_context(viewport={'width':width,'height':900}, offline=True)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(Path('index.html').resolve().as_uri())
        page.get_by_role('button', name='Trade', exact=True).click()
        for group in ['type_filters','equipment_filters','req_filters','endgame_filters','misc_filters','trade_filters','stats']:
            expect(page.locator(f'#trade-filter-panel-{group}')).to_be_hidden()
        def switch(group):
            return page.locator(f'#filterFields [data-trade-section={group}] [data-trade-disclosure]')
        switch('type_filters').focus()
        switch('type_filters').press('Space')
        expect(page.locator('#fcategory')).to_be_visible()
        page.locator('#fcategory').select_option('Dagger')
        switch('equipment_filters').check()
        switch('trade_filters').check()
        switch('stats').check()
        page.locator('#statSearch').fill('attack speed')
        page.locator('#statChoice').select_option('attackSpeed')
        expect(page.locator('#statExplanation')).to_contain_text('Not sent to Trade')
        expect(page.locator('#statAdd')).to_be_hidden()
        expect(page.locator('#statCopyManual')).to_be_visible()
        assert page.locator('#stat_0').count() == 0

        for key, search, minimum, maximum in [('life','maximum life','90','120'),('cold','cold res','25','')]:
            page.locator('#statSearch').fill(search)
            page.locator('#statChoice').select_option(key)
            page.locator('#statAdd').click()
            i = ['life','cold'].index(key)
            page.locator(f'#stat_{i}').fill(minimum)
            if maximum:
                page.locator(f'#statmax_{i}').fill(maximum)

        page.locator('#tradeAddStatGroup').click()
        expect(page.locator('#tradeStatGroupKind option[value=or]')).to_have_attribute('disabled','')
        page.locator('#statgroup_1').select_option('group1')
        page.locator('#f_aps').fill('1.8')
        page.locator('#max_aps').fill('2.5')
        switch('equipment_filters').uncheck()
        expect(page.locator('#f_aps')).to_be_hidden()
        expect(page.locator('#filterFields [data-trade-section=equipment_filters] .trade-filter-state')).to_have_text('1 active')
        if page.locator('#fpriceCurrency').input_value()!='exalted':
            page.once('dialog', lambda d: d.accept())
            page.locator('#fpriceCurrency').select_option('exalted')
        page.locator('#f_budget').fill('40')
        page.locator('#f_buyoutMin').fill('10')
        page.locator('#tradeExperimental').check()
        expected_text = page.locator('#openTrade').inner_text()
        assert re.match(r'Open experimental prefilled Trade \(\d+ filters\)', expected_text)
        page.evaluate("window.open=()=>null")
        page.locator('#openTrade').click()
        href = page.locator('#tradeLink').get_attribute('href')
        token = href.rsplit('/',1)[1]
        wire = json.loads(gzip.decompress(base64.urlsafe_b64decode(token+'='*(-len(token)%4))))
        expected_count = 1 + int('type' in wire) + int('name' in wire) + sum(len(g['filters']) for g in wire['filters'].values()) + sum(len(g['filters']) for g in wire['stats'])
        assert expected_text == f'Open experimental prefilled Trade ({expected_count} filters)'
        assert wire['filters']['trade_filters']['filters']['price'] == {'option':'exalted','min':10,'max':40}
        assert wire['filters']['equipment_filters']['filters']['aps'] == {'min':1.8,'max':2.5}
        assert wire['stats'][0]['filters'] == [
            {'id':'explicit.stat_3299347043','value':{'min':90,'max':120}}
        ], wire
        assert wire['stats'][1] == {'type':'and','filters':[{'id':'explicit.stat_4220027924','value':{'min':25}}]}, wire
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
        ctx.close()
    browser.close()
print('PASS Trade browser, desktop and 390px: unsupported modifier never added; final APS; two affixes, bounds and outbound count')
