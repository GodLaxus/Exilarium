"""A same-origin upgrade retains distinct saved items for both weapon sets."""
import ast
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

before,after = map(lambda arg: Path(arg).resolve(),sys.argv[1:3])
output = Path(sys.argv[3]).resolve() if len(sys.argv)>3 else None
work = Path(__file__).resolve().parent
tree = ast.parse((work/'gear-upgrade-workspace-browser.py').read_text())
helmet = next(z.value.value for z in tree.body if isinstance(z,ast.Assign) and z.targets[0].id=='helmet')
tempest = (work.parent/'browser-build/scripts/fixtures/tempest-sever.txt').read_text()
demon = (work.parent/'browser-build/scripts/fixtures/demon-slicer.txt').read_text()
origin = 'https://example.github.io/Exiles-Compendium/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width,height in [(1920,1080),(390,844)]:
        stage=before
        ctx=b.new_context(viewport={'width':width,'height':height},device_scale_factor=1.65)
        def route(r):
            if r.request.url.startswith(origin):
                path=stage/(r.request.url.removeprefix(origin).split('?')[0] or 'index.html')
                if path.is_file():return r.fulfill(path=str(path),headers={'cache-control':'no-store'})
            return r.abort()
        ctx.route('**/*',route)
        page=ctx.new_page()
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(origin)
        q=page.locator
        def save(slot, raw):
            q(f'#gearGrid [data-slot={slot}]').click()
            if not q('#buildPasteDrawer').evaluate('(d)=>d.open'):q('#buildPasteDrawer > summary').click()
            q('#gearPaste').fill(raw)
            q('#gearPaste').press('Enter')
            expect(q(f'#gearGrid [data-slot={slot}]')).to_have_attribute('data-equipped','yes')
        def state():
            return page.evaluate("()=>{const s=JSON.parse(localStorage.getItem('lootlens3'));return JSON.stringify(s.profiles[s.active].gear)}")
        save('main',tempest);save('helmet',helmet)
        expect(q('#buildReadiness')).to_contain_text('2/15')
        q('#setII').click();expect(q('#buildReadiness')).to_contain_text('1/15')
        save('main2',demon);expect(q('#buildReadiness')).to_contain_text('2/15')
        baseline=state()
        stage=after
        page.reload()
        for set_id,slot,name in [('I','main','Tempest Sever'),('II','main2','Demon Slicer')]:
            q('#set'+set_id).click()
            expect(q('#set'+set_id)).to_have_attribute('aria-pressed','true')
            expect(q(f'#gearGrid [data-slot={slot}]')).to_contain_text(name)
            expect(q('#gearGrid [data-slot=helmet]')).to_contain_text('Pandemonium Corona')
            expect(q('#buildReadiness')).to_contain_text('2/15')
            expect(q('#gearGrid .slot-art-frame[data-slot-art-state=image]')).to_have_count(15)
            assert state()==baseline
            rows=q('#gearGrid [data-slot]').evaluate_all('(tiles)=>tiles.map(x=>x.getBoundingClientRect().height)')
            assert max(rows)-min(rows)<1,rows
            if output and width==1920:
                q('#gearGrid [data-slot=helmet]').click()
                expect(q('#gearGrid .slot-art-frame[data-slot-art-state=image]')).to_have_count(15)
                q('.build-overview').screenshot(path=str(output/f'Exiles-Compendium-Equipment-Set-{set_id}.png'))
        page.reload()
        assert state()==baseline and not errors,errors
        print(f'PASS {width}px: same-origin pre-art → post-art update and reload preserved both saved weapons and helmet byte-for-byte; both sets show 2/15 and equal tile heights.')
        ctx.close()
