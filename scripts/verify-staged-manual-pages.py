"""Serve staged files via intercepted HTTPS; no external requests or deployment."""
import json
import mimetypes
import os
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import expect, sync_playwright

root = Path(sys.argv[1]).resolve()
feed_path = 'market/ggg-currency-v1.json'
payload = json.loads((root / feed_path).read_text())
view = payload['views'][0]
start = datetime.fromisoformat(view['observationStart'])
end = datetime.fromisoformat(view['fetchedAt'])
assert payload['provider'] == 'ggg-currency-exchange' and payload['league'] == view['league']
assert end - start == timedelta(hours=1)
origin = 'https://compendium.example.invalid/Exiles-Compendium/'
failed = False
requests = []
blocked = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    ctx = browser.new_context(timezone_id='America/Los_Angeles', viewport={'width':1360,'height':950})
    page = ctx.new_page()
    # Reproduce a refresh failure before TTL expiry independently of the age of the real published file.
    page.clock.set_fixed_time(end + timedelta(minutes=5))
    def route(r):
        url = r.request.url
        if not url.startswith(origin):
            blocked.append(url)
            return r.abort()
        path = unquote(url.removeprefix(origin).split('?', 1)[0]) or 'index.html'
        requests.append(path)
        if failed and path == feed_path:
            return r.fulfill(status=503, body='Test refresh failure')
        file = root / path
        if not file.is_file():
            return r.fulfill(status=404)
        return r.fulfill(path=str(file), content_type=mimetypes.guess_type(file)[0])
    ctx.route('**/*', route)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    q = page.locator
    page.goto(origin)
    q('#nav [data-tab=economy]').click()
    expect(q('#hourlySource')).to_contain_text('Official GGG Currency Exchange')
    expect(q('#hourlyScope')).to_contain_text(payload['league'])
    expect(q('#hourlyScope')).to_contain_text('updated 5m ago')
    expect(q('#hourlyScope')).to_contain_text(page.evaluate("(t)=>new Date(t).toLocaleString()",view['fetchedAt']))
    expect(q('#hourlyPoint')).to_contain_text(end.strftime('%H:%M')+' UTC')
    exact = page.evaluate("ninjaSyncText(hourlyState.data)")
    expect(q('#hourlySource')).to_contain_text(start.strftime('%Y-%m-%d %H:%M')+' to '+end.strftime('%Y-%m-%d %H:%M')+' UTC')
    assert start.strftime('%Y-%m-%d %H:%M') in exact and end.strftime('%Y-%m-%d %H:%M')+' UTC' in exact
    expect(q('#economyDisclaimer')).to_have_text("This product isn't affiliated with or endorsed by Grinding Gear Games in any way.")
    expect(q('#economyDisclaimer')).to_be_visible()
    assert page.evaluate('prefOnRelay() === false')
    assert page.evaluate("ninjaFetchLocal('leagues').then(()=>false, e=>e.message.includes('Developer relay is unavailable'))")
    expect(q('#ninjaRefresh')).to_be_hidden()
    assert requests.count(feed_path)==1
    scope = q('#hourlyScope').inner_text()
    failed = True
    page.reload()
    if not q('#economy').is_visible():
        q('#nav [data-tab=economy]').click()
    expect(q('#hourlyStaleBanner')).to_be_visible()
    expect(q('#hourlyStaleBanner')).to_contain_text('Refresh was unavailable')
    expect(q('#hourlyBadge')).to_have_text('Last good · Stale')
    assert q('#hourlyScope').inner_text() == scope
    assert requests.count(feed_path)==2 and not errors, (requests,errors)
    assert not any('/api/poe-ninja/' in x or 'web.poecdn.com/api/currency-exchange' in x for x in blocked+requests)
    print(scope)
    print(exact)
    print('PASS: forced 503 preserved last verified timestamp and displayed the stale banner.')
    browser.close()

for file in root.rglob('*'):
    if file.suffix not in {'.html','.js','.json','.webmanifest','.mjs','.cjs'}:
        continue
    s = file.read_text()
    assert not re.search(r'(?i)(?:client[_-]?(?:id|secret)|access[_-]?token|refresh[_-]?token|api[_-]?key)\s*["\x27]?\s*[:=]|(?:github_pat_|gh[pousr]_|sk-proj-)[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----', s), file
print('PASS: no hardcoded OAuth credential fields or known secret formats in the staged text files.')
