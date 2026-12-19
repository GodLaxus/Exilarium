"""Standalone file:// acceptance. Opens only the app; all network is blocked."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os
from playwright.sync_api import sync_playwright, expect

proj = Path(__file__).resolve().parents[1]
app = (proj / "index.html").as_uri()
fixture = proj / "scripts/fixtures/legacy-profile.json"
legacy = proj / "scripts/fixtures/legacy-native-budget-test.json"

def local_only(ctx):
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("file:", "data:", "blob:")) else r.abort())

def go(page, tab):
    if tab=='prefs':
        page.locator('#navMore').click()
        page.locator('#navMorePanel [data-go=prefs]').click()
    else:
        page.locator(f'#nav [data-tab="{tab}"]').click()
    expect(page.locator('#'+tab)).to_be_visible()

def import_backup(page, path):
    go(page, 'prefs')
    page.locator('#prefBackup').evaluate('el=>el.open=true')
    page.once('dialog', lambda d: d.accept())
    page.locator('#importBackup').set_input_files(str(path))
    expect(page.locator('#status')).to_contain_text('Backup restored.')

def profile(page):
    return page.evaluate("()=>{const s=JSON.parse(localStorage.getItem('lootlens3'));return s.profiles[s.active]}")

with sync_playwright() as playwright, TemporaryDirectory() as tmp:
    args = {'executable_path': os.environ.get('CHROMIUM_PATH'), 'args': ['--no-sandbox'], 'viewport':{'width':1440,'height':1000}}
    ctx = playwright.chromium.launch_persistent_context(tmp, **args)
    local_only(ctx)
    page = ctx.pages[0]
    err = []
    page.on('pageerror', lambda e: err.append(str(e)))
    page.goto(app)
    import_backup(page, fixture)
    q = page.locator
    q('#prefBackup > summary').click()
    for id_ in ('prefBudget','prefManualRates','prefBuild','prefBackup','prefLocal','prefPriorities','prefProtection'):
        expect(q('#'+id_)).not_to_have_attribute('open','')
    for id_ in ('w_budget','w_reserve','w_warn','rateDate','w_chaosRate','exportBackup','shareSnapshot'):
        expect(q('#'+id_)).to_be_hidden()
    for id_ in ('prefsProfileSelect','w_ex','w_chaos','w_divine','w_gold','convertAmount'):
        expect(q('#'+id_)).to_be_visible()
    wallet_before_offline=profile(page)['wallet']
    expect(q('#prefRelayTools')).to_be_hidden()
    expect(q('#prefNinjaRefresh')).to_be_hidden()
    assert profile(page)['wallet']==wallet_before_offline
    q('#prefBuild > summary').click()
    expect(q('#prefProtection')).not_to_have_attribute('open', '')
    expect(q('#prefPriorityCount')).to_contain_text('active / non-ignored')
    expect(q('#prefPriorityHighlights')).to_contain_text('/5')
    expect(q('#prefWalletDirty')).to_have_text('No unsaved changes')
    expect(q('#prefBuildDirty')).to_have_text('No unsaved changes')
    baseline = profile(page)
    q('#prefPriorities > summary').click()
    expect(q('#prefHideIgnored')).to_be_checked()
    active_count = q('#weights .prefs-row:visible').count()
    assert 0 < active_count < 31, active_count
    q('#prefShowWeights').click()
    expect(q('#weights .prefs-row:visible')).to_have_count(31)
    expect(q('#prefHideIgnored')).not_to_be_checked()
    color_samples = page.evaluate("""()=>{
      const rows = Array.from(document.querySelectorAll('#weights .weightrow'));
      const color = (el,pseudo)=>getComputedStyle(el,pseudo).color;
      return {tiers:rows.map(row=>[color(row.querySelector('output')),getComputedStyle(row).backgroundColor]),
              rail:getComputedStyle(rows[0].querySelector('input'),'::-webkit-slider-runnable-track').backgroundColor};
    }""")
    def luminance(value):
        import re
        rgb = [int(x)/255 for x in re.findall(r'\d+',value)[:3]]
        return sum(((x/12.92) if x<=.04045 else ((x+.055)/1.055)**2.4)*w for x,w in zip(rgb,(.2126,.7152,.0722)))
    def ratio(a,b):
        hi,lo=sorted([luminance(a),luminance(b)],reverse=True)
        return (hi+.05)/(lo+.05)
    assert min(ratio(t,b) for t,b in color_samples['tiers']) >= 4.5, color_samples
    assert ratio('rgb(111,108,97)','rgb(30,27,24)') >= 3
    assert page.evaluate("document.querySelector('#weights').scrollHeight > document.querySelector('#weights').clientHeight")
    q('#prefMechanics').check()
    assert q('#weights .prefs-row:visible span').all_text_contents() == ['Maximum Darkness','Shade limit','Shade damage %']
    q('#prefWeightSearch').fill('shade damage')
    expect(q('#weights .prefs-row:visible')).to_have_count(1)
    assert profile(page) == baseline, 'filter controls must not write preferences'
    q('#prefShowWeights').click()
    q('#prefWeightSearch').fill('maximum darkness')
    slider = q('#weight_dark')
    slider.focus()
    slider.press('End')
    expect(slider).to_have_attribute('aria-valuetext', '5 of 5, Essential')
    expect(q('#weightout_dark')).to_have_text('5 · Essential')
    expect(q('#prefBuildDirty')).to_have_text('Unsaved changes')
    q('#prefProtection > summary').click()
    expect(q('#prefProtectedOnly')).to_be_checked()
    assert q('#protectStats .prefs-row:visible').count() == len(baseline['protectedStats'])
    q('#prefProtectedOnly').uncheck()
    assert q('#protectStats .prefs-row:visible').count() > 30
    protect = q('#protect_cold')
    protect.set_checked(not protect.is_checked())
    protect_expected = protect.is_checked()
    q('#w_gold').fill('0')
    expect(q('#prefWalletDirty')).to_have_text('Unsaved changes')
    q('#saveBuild').click()
    expect(q('#prefBuildDirty')).to_have_text('No unsaved changes')
    expect(q('#prefWalletDirty')).to_have_text('Unsaved changes')
    assert profile(page)['weights']['dark'] == 5
    assert ('cold' in profile(page)['protectedStats']) == protect_expected
    for k,v in baseline['weights'].items():
        if k != 'dark':
            assert profile(page)['weights'][k] == v, k
    q('#evidence').fill('Testing independent dirty states')
    q('#saveWallet').click()
    expect(q('#prefWalletDirty')).to_have_text('No unsaved changes')
    expect(q('#prefBuildDirty')).to_have_text('Unsaved changes')
    expect(q('#evidence')).to_have_value('Testing independent dirty states')
    assert profile(page)['wallet']['gold'] == 0
    q('#w_gold').fill('')
    q('#saveWallet').click()
    assert profile(page)['wallet']['gold'] is None
    q('#evidence').fill(baseline['evidence'])
    expect(q('#prefBuildDirty')).to_have_text('No unsaved changes')
    q('#arch').select_option('Physical crit')
    q('#prefBuildTools > summary').click()
    q('#preset').click()
    expect(q('#prefBuildDirty')).to_have_text('Unsaved changes')
    q('#evidence').fill('Physical critical strike, Brutality, Darkness and Shades')
    q('#detect').click()
    q('#applyArch').click()
    expect(q('#prefBuildDirty')).to_have_text('Unsaved changes')
    q('#saveBuild').click()
    expect(q('#prefBuildDirty')).to_have_text('No unsaved changes')
    assert profile(page)['weights']['dark'] == 4
    current = profile(page)
    q('#profileSelect').select_option('second')
    assert profile(page)['name'] == 'Second character'
    expect(q('#prefBuildDirty')).to_have_text('No unsaved changes')
    q('#profileSelect').select_option('old')
    assert profile(page) == current
    q('#convertAmount').fill('1')
    q('#convertRun').click()
    assert q('#convertOutput').inner_text().strip()
    for width in (1440,1024,850,768,390,320):
        page.set_viewport_size({'width':width,'height':950})
        sizes=page.evaluate("""()=>{
         const layout=document.querySelector('.prefs-wallet-layout');
         const boxes=[...layout.children].map(el=>el.getBoundingClientRect());
         return {page:document.documentElement.scrollWidth, x:innerWidth, first:boxes[0].x, second:boxes[1].x};
        }""")
        assert sizes['page']<=sizes['x']+1,sizes
        assert (sizes['second']>sizes['first'])==(width>730),sizes
    snap=os.environ.get('EXILES_COMPENDIUM_PREF_SCREENSHOTS') or os.environ.get('EXILARIUM_PREF_SCREENSHOTS')
    if snap:
        page.set_viewport_size({'width':1440,'height':1000})
        q('#prefPriorities > summary').evaluate("el=>el.parentElement.open=false")
        q('#prefProtection > summary').evaluate("el=>el.parentElement.open=false")
        q('#prefs').screenshot(path=str(Path(snap)/'preferences-desktop.png'))
        q('#prefPriorities > summary').click()
        q('#prefs').screenshot(path=str(Path(snap)/'preferences-weights.png'))
    # Save failure must not leave a draft in the saved in-memory profile or clear its dirtiness.
    page.evaluate("""()=>{window.savedSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error('Test quota');};}""")
    q('#evidence').fill('Quota-failure draft')
    q('#saveBuild').click()
    expect(q('#prefBuildDirty')).to_have_text('Unsaved changes')
    assert page.evaluate("P().evidence") == current['evidence'] and profile(page) == current
    page.evaluate("()=>{Storage.prototype.setItem=window.savedSetItem;}")
    assert not err,err
    print('PASS Preferences: real file browser, defaults, filters, keyboard tiers, independent dirtiness and saves, presets, converter, profile isolation, 320–1440px')
    ctx.close()

    ctx = playwright.chromium.launch_persistent_context(tmp, **args)
    local_only(ctx)
    page = ctx.pages[0]
    page.goto(app)
    assert profile(page) == current, 'profile changed after fully reopening test browser'
    print('PASS Preferences: exact saved profile after complete browser restart (file URL)')
    go(page, 'prefs')
    q=page.locator
    expect(q('#prefsProfileSelect')).to_have_value('old')
    expect(q('#prefsProfileSelect option')).to_have_count(2)
    q('#prefsProfileSelect').select_option('second')
    expect(q('#profileSelect')).to_have_value('second')
    q('#profileSelect').select_option('old')
    expect(q('#prefsProfileSelect')).to_have_value('old')
    q('#prefProfileEditor > summary').click()
    snapshot=page.evaluate("JSON.parse(localStorage.getItem('lootlens3')).profiles")
    q('#profileName').fill('   ')
    q('#saveProfile').click()
    expect(q('#profileFeedback')).to_have_text('Enter a character name.')
    assert page.evaluate("JSON.parse(localStorage.getItem('lootlens3')).profiles")==snapshot
    q('#profileName').fill('Laxus')
    q('#profileName').press('Enter')
    expect(q('#profileFeedback')).to_have_text('Saved new profile: Laxus.')
    expect(q('#prefsProfileSelect option')).to_have_count(3)
    new_id=q('#prefsProfileSelect').input_value()
    assert new_id not in snapshot and q('#profileSelect').input_value()==new_id
    assert profile(page)['name']=='Laxus' and profile(page)['ledger']==[]
    assert page.evaluate("JSON.parse(localStorage.getItem('lootlens3')).profiles.old")==snapshot['old']
    q('#prefsProfileSelect').select_option('old')
    q('#profileSaveMode').select_option('rename')
    expect(q('#profileName')).to_have_value(snapshot['old']['name'])
    page.evaluate("()=>{window.savedSetItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('Test quota');};}")
    q('#profileName').fill('Renamed Audit')
    q('#saveProfile').click()
    expect(q('#profileFeedback')).to_contain_text('name could not be saved')
    assert profile(page)==snapshot['old']
    assert page.evaluate('P().name')==snapshot['old']['name']
    page.evaluate("()=>{Storage.prototype.setItem=window.savedSetItem;}")
    q('#saveProfile').click()
    expect(q('#profileFeedback')).to_have_text('Renamed profile to Renamed Audit.')
    assert profile(page)=={**snapshot['old'],'name':'Renamed Audit'}
    page.reload()
    expect(q('#prefsProfileSelect')).to_have_value('old')
    expect(q('#profileSelect option[value=old]')).to_have_text('Renamed Audit')
    expect(q('#prefsProfileSelect option[value=old]')).to_have_text('Renamed Audit')
    q('#prefsProfileSelect').select_option(new_id)
    q('#prefProfileEditor > summary').click()
    page.once('dialog',lambda d:d.dismiss())
    q('#deleteProfile').click()
    expect(q('#prefsProfileSelect option')).to_have_count(3)
    page.once('dialog',lambda d:d.accept())
    q('#deleteProfile').click()
    expect(q('#profileFeedback')).to_have_text('Profile deleted.')
    expect(q('#prefsProfileSelect option')).to_have_count(2)
    expect(q('#profileSelect')).to_have_value(q('#prefsProfileSelect').input_value())
    print('PASS Profile form: selection sync, Enter/click Save, isolated create, rename and quota rollback, reload, delete confirm/cancel')
    import_backup(page, legacy)
    assert profile(page)['name'] == 'Migration Test Only'
    go(page,'search')
    q=page.locator
    expect(q('#fpriceCurrency')).to_have_value('equivalent')
    expect(q('#f_budget')).to_have_value('24')
    expect(q('#f_level')).to_have_value('70')
    expect(q('#stat_0')).to_have_value('140')
    for selector in ('#lock_level','#lock_budget','#statlock_0'):
        expect(q(selector)).to_be_checked()
    expect(q('#searchHistory')).to_contain_text('Observed: 4 matches')
    expect(q('#search')).to_contain_text('24% increased Critical Hit Chance')
    q('#filterFields [data-trade-section=trade_filters] [data-trade-disclosure]').check()
    expect(page.get_by_role('button',name='Confirm retained Equivalent budget')).to_be_visible()
    q('#tradeExperimental').check()
    q('#copyTradeLink').click()
    expect(q('#tradeLaunchNote')).to_contain_text('Review the legacy Ex-denominated budget')
    page.once('dialog',lambda d:d.accept())
    q('#fpriceCurrency').select_option('chaos')
    expect(q('#f_budget')).to_have_value('')
    assert profile(page)['filters']['legacyBudget']=={'amount':24,'currency':'chaos','rate':12}
    print('PASS legacy v3: isolated file browser backup import, retained locks/stats/history, guard and explicit new native cap')
    ctx.close()
