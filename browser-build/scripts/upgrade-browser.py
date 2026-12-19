"""Offline browser regression for the real Appraisal + Trade entry points."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, gzip, base64, json
from urllib.parse import urlsplit

server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
def jewel(name, life, regen, cold, cls='Rings', base='Ruby Ring'):
 return f'''Item Class: {cls}
Rarity: Rare
{name}
{base}
--------
Requires: Level 54
--------
Item Level: 80
--------
{{ Prefix Modifier "Virile" (Tier: 1) }}
+{life} to maximum Life
{{ Suffix Modifier "of Euphoria" (Tier: 2) }}
{regen}% increased Mana Regeneration Rate
{{ Suffix Modifier "of the Ice" (Tier: 3) }}
+{cold}% to Cold Resistance
'''
def paste(page,text):
 page.evaluate("""(text)=>{const data=new DataTransfer();data.setData('text/plain',text);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))}""",text)
def decode(url):
 token=urlsplit(url).path.split('/')[-1]
 return json.loads(gzip.decompress(base64.urlsafe_b64decode(token+'='*((-len(token))%4))))
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width in (1360,390):
  ctx=browser.new_context(viewport={'width':width,'height':960},permissions=['clipboard-read','clipboard-write'])
  ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
  page=ctx.new_page();page.set_default_timeout(8000);errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(origin); q=page.locator
  # The manual path must not touch the experimental encoder or decoder.
  page.evaluate("""() => {
    const encode=T.url,decode=T.decodeLink;
    window.tradeWireCalls={encode:0,decode:0};
    T.url=(...x)=>{tradeWireCalls.encode++;return encode(...x)};
    T.decodeLink=(...x)=>{tradeWireCalls.decode++;return decode(...x)};
  }""")
  clipboard=lambda:page.evaluate('navigator.clipboard.readText()')
  plain='https://www.pathofexile.com/trade2/search/poe2'
  cfg=lambda key:q('[data-up-config="'+key+'"]')
  click=lambda action:q('[data-up-action="'+action+'"]:visible').first.click()
  trial=lambda:page.evaluate("JSON.parse(localStorage.getItem('lootlens3'))")
  old=trial()
  expect(q('#upgradeHome')).to_be_visible()
  click('sample')
  expect(q('#upgradeApp')).to_contain_text('Sample')
  assert trial()['profiles']==old['profiles']
  click('end');click('begin')
  cfg('slot').select_option('ring2')
  paste(page,jewel('Original Ring',133,42,34))
  expect(q('#upgradeApp')).to_contain_text('Original Ring')
  cfg('priceMax').fill('40');cfg('priceMax').press('Tab')
  expect(q('[data-up-experimental]')).not_to_be_checked()
  expect(q('#upgradeApp a[href="'+plain+'"]')).to_be_visible()
  click('copyFilters');assert 'Max 40' in clipboard()
  click('editTrade')
  expect(q('#plainTradeLink')).to_have_attribute('href',plain)
  expect(q('#openTrade')).to_be_hidden()
  expect(q('#copyTradeLink')).to_be_hidden()
  expect(q('#tradeLinkLearner')).to_be_hidden()
  q('#learnMod').evaluate('(el)=>el.click()')
  expect(q('#f_budget')).to_have_value('40')
  expect(q('#f_buyoutMin')).to_have_value('')
  q('#f_budget').fill('37');q('#f_budget').press('Tab')
  q('#tradeAddStatGroup').click()
  q('#tradeStatTarget').select_option('group1')
  q('#tradeRingExample').click()
  q('#stat_0').fill('132'); q('#stat_0').press('Tab')
  q('#statmax_0').fill('180'); q('#statmax_0').press('Tab')
  q('#copyFilters').click()
  assert 'Min 132 · Max 180' in clipboard()
  q('[data-trade-group-enabled=group1]').uncheck()
  q('#copyFilters').click()
  assert 'Min 132 · Max 180' not in clipboard() and 'Max 37' in clipboard()
  assert page.evaluate('tradeWireCalls')=={'encode':0,'decode':0}
  q('#upgradeBackTrade').click()
  paste(page,jewel('Manual Candidate',144,36,25))
  click('saveCandidate')
  local_save=trial()['profiles'][old['active']]['upgradeShortlist'][-1]
  assert local_save['url'] is None and local_save['draft']['listingCap']['max']==37
  q('[data-up-experimental]').check()
  click('editTrade');expect(q('#tradeExperimental')).to_be_checked()
  q('[data-trade-group-enabled=group1]').check()
  q('#copyTradeLink').click()
  with_group=decode(q('#tradeLink').get_attribute('href'))
  assert with_group['stats'][0]['filters'][0]['value']=={'min':132,'max':180}
  q('[data-trade-group-enabled=group1]').uncheck()

  q('#copyTradeLink').click()
  url=q('#tradeLink').get_attribute('href')
  assert decode(url)['filters']['trade_filters']['filters']['price']=={'option':'exalted','max':37}
  assert not decode(url)['stats'][0]['filters']
  q('#upgradeBackTrade').click()
  expect(cfg('priceMax')).to_have_value('37')
  click('editTrade')
  expect(q('[data-trade-group-enabled=group1]')).not_to_be_checked()
  expect(q('#stat_0')).to_have_value('132')
  expect(q('#statmax_0')).to_have_value('180')
  q('#upgradeBackTrade').click()
  paste(page,jewel('Candidate Ring',145,35,24))
  expect(q('#upgradeApp')).to_contain_text('Candidate Ring')
  expect(q('#upgradeApp')).to_contain_text('Original Ring')
  assert 'ring2' not in trial()['profiles'][old['active']]['gear']
  click('saveCandidate')
  saved=trial()['profiles'][old['active']]['upgradeShortlist'][-1]
  assert saved['slot']=='ring2' and saved['url']==url and saved['query']==decode(url)
  click('end');click('begin');cfg('slot').select_option('amulet')
  paste(page,jewel('Original Amulet',90,54,39,'Amulets','Solar Amulet'))
  cfg('baseMatch').select_option('exact')
  click('editTrade')
  expect(q('#fbase')).to_have_value('Solar Amulet')
  q('#copyTradeLink').click()
  amulet_exact=decode(q('#tradeLink').get_attribute('href'))
  assert amulet_exact['type']=='Solar Amulet'
  assert amulet_exact['filters']['type_filters']['filters']['category']['option']=='accessory.amulet'
  q('#upgradeBackTrade').click();cfg('baseMatch').select_option('broad')
  click('editTrade');q('#copyTradeLink').click()
  assert 'type' not in decode(q('#tradeLink').get_attribute('href'))
  q('#upgradeBackTrade').click()
  page.reload()
  click('begin');cfg('slot').select_option('ring2')
  q('#upgradeApp summary').filter(has_text='Shortlist').click()
  expect(q('#upgradeApp a[href="'+url+'"]')).to_have_count(0)
  q('#upgradeApp [data-up-action=copySavedFilters]').first.click()
  assert 'Max 37' in clipboard()
  if width<=640:
   cfg('shortlistView').select_option(saved['id'])
  q('[data-up-experimental]').check()
  expect(q('#upgradeApp a[href="'+url+'"]')).to_be_visible()
  q('[data-up-experimental]').uncheck()
  expect(q('#upgradeApp a[href="'+url+'"]')).to_have_count(0)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors,errors
  screenshot_dir=os.environ.get('UPGRADE_SCREENSHOTS')
  if screenshot_dir:
   click('end');q('#nav [data-tab=home]').click();click('sample')
   q('#upgradeApp').screenshot(path=str(Path(screenshot_dir)/f'Upgrade-preview-{width}.png'),animations='disabled')
  # Profile backup round-trip: import old snapshot, then restore the shortlist.
  new=trial()
  page.on('dialog',lambda d:d.accept())
  q('#navMore').click();q('#navMorePanel [data-go=prefs]').click()
  for value in [old,new]:
   q('#importBackup').set_input_files({'name':'upgrade-backup.json','mimeType':'application/json','buffer':json.dumps(value).encode()})
   present='upgradeShortlist' in value['profiles'][value['active']]
   page.wait_for_function("(want)=>{let x=JSON.parse(localStorage.getItem('lootlens3'));return ('upgradeShortlist' in x.profiles[x.active])===want}",arg=present)
  assert trial()['profiles'][old['active']]['upgradeShortlist'][-1]['url']==url
  # Prove demo isolation after a fresh reload of a non-empty real profile.
  page.reload()
  q('#nav [data-tab=home]').click()
  before_sample=trial()['profiles']
  assert before_sample[old['active']]['upgradeShortlist'][-1]['url']==url
  click('sample')
  expect(q('#upgradeApp [data-up-action=saveCandidate]')).to_be_disabled()
  expect(q('#upgradeApp [data-up-action=equip]')).to_be_disabled()
  paste(page,jewel('Attempted in demo',155,50,40))
  page.reload()
  assert trial()['profiles']==before_sample, 'Demo changed persisted profile or shortlist.'

  ctx.close()
 browser.close()
print('PASS: 1360px and 390px Upgrade flow, 40→37 Exalted MAX sync, candidate isolation, exact URL, backup round-trip')
