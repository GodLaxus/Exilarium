"""Release review: each active weapon set drives its own persisted Trade criteria."""
import ast
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

stage=Path(sys.argv[1]).resolve()
orb_dir=Path(sys.argv[2]).resolve()
screenshot=Path(sys.argv[3]).resolve() if len(sys.argv)>3 else None
repo=Path(__file__).resolve().parents[1]
origin='https://example.github.io/Exiles-Compendium/'
tree=ast.parse((repo/'scripts/gear-upgrade-workspace-browser.py').read_text())
helmet=next(z.value.value for z in tree.body if isinstance(z,ast.Assign) and z.targets[0].id=='helmet')
fixtures=repo/'browser-build/scripts/fixtures'
tempest=(fixtures/'tempest-sever.txt').read_text().replace('Quality: +2%','Quality: +20%').replace('Physical Damage: 89-151','Physical Damage: 104-178')
demon=(fixtures/'demon-slicer.txt').read_text()
art=json.loads((repo/'browser-build/economy-item-icons.json').read_text())['items']
orbs={next(row['url'] for row in art if row['id']==k+'-orb'):orb_dir/(k+'.png') for k in ('divine','chaos','exalted')}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1920,'height':1080},permissions=['clipboard-read','clipboard-write'])
    def route(r):
        url=r.request.url
        if url in orbs:return r.fulfill(path=str(orbs[url]),content_type='image/png')
        if url.startswith(origin):
            path=(stage/(url.removeprefix(origin).split('?')[0] or 'index.html')).resolve()
            if path.is_relative_to(stage) and path.is_file():return r.fulfill(path=str(path),headers={'cache-control':'no-store'})
        if r.request.resource_type=='image' and url.startswith(('https://web.poecdn.com/gen/image/','https://assets.poe.ninja/poe2/items/')):
            return r.continue_()
        return r.abort()
    ctx.route('**/*',route)
    page=ctx.new_page();errors=[];warnings=[];not_found=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:(errors if m.type=='error' else warnings).append(m.text) if m.type in ('error','warning') else None)
    page.on('response',lambda r:not_found.append(r.url) if r.status==404 else None)
    page.on('requestfailed',lambda r:print('request failed:',r.resource_type,r.url,r.failure))
    q=page.locator
    page.goto(origin)
    def equip(slot,raw):
        q('#buildSlotPicker').select_option(slot)
        drawer=q('#buildPasteDrawer')
        if not drawer.evaluate('(d)=>d.open'):drawer.locator(':scope > summary').click()
        q('#gearPaste').fill(raw);q('#gearPaste').press('Enter')
        expect(q(f'#gearGrid [data-slot={slot}]')).to_have_attribute('data-equipped','yes')
    equip('main',tempest);equip('helmet',helmet)
    q('#setII').click();equip('main2',demon)
    q('#slotBudget').fill('18');q('#saveSlotBudget').click()
    q('#buildGlobalBudget').fill('25');q('#buildGlobalBudget').press('Tab')
    page.evaluate("P().name='Laxus';persist();header()")
    saved=lambda:page.evaluate("()=>{const a=JSON.parse(localStorage.getItem('lootlens3'));return JSON.stringify(a.profiles[a.active].gear)}")
    snapshot=saved()
    page.reload()
    assert saved()==snapshot and all(x in snapshot for x in ('Tempest Sever','Demon Slicer','Pandemonium Corona'))
    expect(q('#buildGlobalBudget')).to_have_value('25')
    expect(q('#buildSlotPicker option')).to_have_count(15)
    assert not q('#buildPasteDrawer').evaluate('(d)=>d.open')
    assert not q('#artFile').evaluate('(el)=>el.closest("details").open')
    assert not q('footer .about-legal').evaluate('(d)=>d.open')
    expect(q('#tradeDisclosure')).to_be_visible()
    print('PASS: paste, artwork and legal drawers default closed; non-affiliation remains visible.')
    for set_name,slot,off,name,base,other,budget in (
        ('I','main','off','Tempest Sever','Hexed Blade','Charged Dirk','25'),
        ('II','main2','off2','Demon Slicer','Charged Dirk','Hexed Blade','18')
    ):
        q('#set'+set_name).click()
        for key,label in [(slot,'Main hand'),(off,'Off hand')]:
            expected=label+' · Set '+set_name
            expect(q(f'#gearGrid [data-slot={key}] .slot-label')).to_have_text(expected)
            assert q(f'#buildSlotPicker option[value={key}]').text_content().startswith(expected)
        q('#buildSlotPicker').select_option(slot)
        expect(q('#buildItemTitle')).to_contain_text(name)
        expect(q('#buildReadiness')).to_contain_text('2/15')
        q('#gearSearch').click()
        expect(q('#twSource')).to_have_text('Equipped upgrade search · '+name)
        expect(q('#fbase')).to_have_value(base)
        expect(q('#f_budget')).to_have_value(budget)
        q('#copyRefineFilters').click()
        copied=page.evaluate('navigator.clipboard.readText()')
        assert 'Exact base: '+base in copied and other not in copied,copied
        q('#nav [data-tab=gear]').click()
        assert saved()==snapshot
        print(f'PASS Set {set_name}: {name}, {base}, {budget} Ex and correct copied filters.')
    q('#setII').click()
    expect(q('#slotBudget')).to_have_value('18')
    q('#gearGrid [data-slot=helmet]').click()
    expect(q('#buildSlotPicker')).to_have_value('helmet')
    expect(q('#gearInfo')).to_contain_text('421')
    q('#buildSlotPicker').select_option('main2')
    expect(q('#gearGrid [data-slot=main2]')).to_have_attribute('aria-pressed','true')
    expect(q('#gearInfo')).to_contain_text('250.6')
    q('#slotBudget').fill('')
    q('#gearSearch').click()
    expect(q('#twSource')).to_have_text('Equipped upgrade search · Demon Slicer')
    expect(q('#f_budget')).to_have_value('25')
    q('#nav [data-tab=gear]').click();q('#setII').click()
    expect(q('#slotBudget')).to_have_value('18')
    expect(q('#gearGrid [data-slot=helmet]')).to_contain_text('Pandemonium Corona')
    expect(q('#gearGrid .slot-art-frame[data-slot-art-state=image]')).to_have_count(15)
    page.wait_for_function("document.querySelectorAll('#buildMarketOrbs img').length===3 && [...document.querySelectorAll('#buildMarketOrbs img')].every(i=>i.complete && i.naturalWidth>0)")
    assert q('#gearSearch').bounding_box()['y']<1080
    assert max(q(t).bounding_box()['y']+q(t).bounding_box()['height'] for t in ('.build-overview','.build-inspector','#buildMarketSidebar'))<1080
    # Decode lazy images in hidden panels too, so this checks the same full DOM as DevTools.
    audit=page.evaluate('''async () => {
      const images=[...document.querySelectorAll('img')];
      for(const im of images)im.loading='eager';
      await Promise.allSettled(images.map(im=>im.decode()));
      return {count:images.length,bad:images.filter(im=>!im.complete||im.naturalWidth===0).map(im=>({alt:im.alt,src:(im.currentSrc||im.src).slice(0,130)}))};
    }''')
    assert not errors and not warnings and not not_found and not audit['bad'],(errors,warnings,not_found,audit)
    print(f"PASS: {audit['count']} DOM images decoded, 0 broken; 0 HTTP 404s, console errors or warnings.")
    if screenshot:
        q('#status').evaluate("e=>{e.textContent='';e.className='status';}")
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=str(screenshot),full_page=True)
    print('PASS: full desktop layout, slot readiness, saved gear, 15 slot rasters and 3 official orb images.')
