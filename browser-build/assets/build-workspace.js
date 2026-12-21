/* Compact landing workspace. Reuse the existing profile, gear and Trade controllers. */
'use strict';
(() => {
  const gear=$('gear'),nav=$('nav'),grid=$('gearGrid'),info=$('gearInfo');
  const columns=grid.parentElement.parentElement, overview=grid.parentElement, inspector=info.parentElement;
  const oldRender=renderGear, oldNavigate=navigate, oldHeader=header;
  const root=document.documentElement;
  root.dataset.buildWorkspace='true';
  // Keep the sticky Trade actions below the visible navigation, even when the banner wraps.
  const syncNavClearance=()=>root.style.setProperty('--build-nav-clearance',Math.ceil(nav.getBoundingClientRect().height)+'px');
  syncNavClearance();
  if(typeof ResizeObserver==='function')new ResizeObserver(syncNavClearance).observe(nav);
  gear.classList.add('build-workspace');
  columns.after($('pobReview'));
  const footer=document.querySelector('footer.community-identity'),legal=footer?.querySelector('details.about-legal');
  if(legal){
    legal.open=false;
    const oldBrand=legal.querySelector('.legal-brand');
    const description=oldBrand?.querySelector('.identity-description');
    const [privacy,supportLine]=footer.querySelectorAll(':scope > p');
    const heading=document.createElement('div');
    heading.className='build-footer-head';
    heading.innerHTML='<div class="build-footer-brand"><img src="./assets/exiles-compendium-logo.png" width="32" height="32" decoding="async" alt=""><div><strong>Exiles Compendium</strong><p>Know your gear. Master your build.</p></div></div>';
    if(supportLine)heading.append(supportLine);
    footer.prepend(heading);
    if(description)legal.querySelector('summary').after(description);
    if(privacy)legal.querySelector('summary').after(privacy);
    oldBrand?.remove();
    // Keep GGG's non-affiliation disclosure visible without opening the legal panel.
    const notice=$('tradeDisclosure');if(notice)legal.after(notice);
    footer.classList.add('build-collapsed-footer');
  }
  columns.className='build-columns';
  overview.classList.add('build-overview');
  const overviewTitle=overview.querySelector('h2');if(overviewTitle)overviewTitle.textContent='Your equipped gear';
  inspector.classList.add('build-inspector');

  const make=(tag,id,html,cls='')=>{
    const node=document.createElement(tag);
    if(id)node.id=id;
    if(cls)node.className=cls;
    node.innerHTML=html;
    return node;
  };
  const brand=make('div','','<img src="./assets/exiles-compendium-logo.png" width="48" height="48" alt="" decoding="async"><span><strong>Exiles Compendium</strong><small>Appraise gear, compare upgrades, or check the market.</small></span>','build-brand');
  nav.prepend(brand);
  document.querySelector('body > header .hero-banner')?.remove();
  const buildNav=nav.querySelector('[data-tab=gear]'),economy=nav.querySelector('[data-tab=economy]');
  const trade=$('twEntry'); if(trade)trade.setAttribute('data-build-trade-nav','');
  const label=(node,text)=>{node.setAttribute('aria-label',text);node.title=text;const title=node.querySelector('.nav-title');if(title)title.textContent=text;else node.textContent=text};
  label(buildNav,'Home / My Build');label(economy,'Economy Tracker');
  if(trade){label(trade,'Trade Optimizer'); const enterTrade=trade.onclick; trade.onclick=()=>{if(!nav.querySelector('[data-tab=search]')?.hidden)enterTrade();navigate('search');};}
  const currency=make('button','buildCurrencyNav','Currency','build-nav-link');currency.type='button';
  currency.onclick=()=>{navigate('prefs');};
  buildNav.after(trade||nav.querySelector('[data-tab=search]'),currency,economy);
  const budgetNames={exalted:'Exalted Orbs',chaos:'Chaos Orbs',divine:'Divine Orbs',mirror:'Mirrors'};
  const budgetFieldId=k=>k==='exalted'?'buildGlobalBudget':'buildBudget_'+k;
  const budget=make('details','buildBudgetMenu',
    '<summary><span>Global Budget</span><strong id="buildBudgetTotal"></strong><span aria-hidden="true" class="build-budget-caret">▾</span></summary>'+
    '<form id="buildBudgetForm" class="build-budget-popover"><div class="build-budget-fields">'+
    BudgetEngine.keys.map(k=>'<label for="'+budgetFieldId(k)+'">'+budgetNames[k]+'<input id="'+budgetFieldId(k)+'" type="number" min="0" max="1000000000000" step="any" inputmode="decimal" required></label>').join('')+
    '</div><p id="buildBudgetEstimate" aria-live="polite"></p><p id="buildBudgetNote"></p>'+
    '<p id="buildBudgetError" role="alert" hidden></p><div class="build-budget-actions">'+
    '<button type="submit" class="primary">Save budget</button><button type="button" id="buildBudgetCancel">Cancel</button>'+
    '</div><button type="button" id="buildBudgetSettings">Currency settings</button></form>','build-global-budget');
  const char=make('details','buildCharacterMenu',
    '<summary><strong></strong><small class="build-manual-level"></small><small class="build-pob-label" hidden></small></summary><div class="build-character-actions">'+
    '<label>Active profile</label><button type="button" id="buildOpenSheet">Character sheet &amp; build checkup</button>'+
    '<button type="button" id="buildOpenJewelry">Appraisal &amp; jewelry tools</button>'+
    '<button type="button" data-go="craft">Crafting</button><button type="button" data-go="prefs">Preferences &amp; backup</button></div>',
    'build-character');
  nav.append(budget,char);
  char.querySelector('label').append($('profileSelect'));
  $('navMore').hidden=true;
  const budgetSummary=budget.querySelector('summary'),budgetInputs=Object.fromEntries(BudgetEngine.keys.map(k=>[k,$(budgetFieldId(k))]));
  const budgetAmount=p=>BudgetEngine.summary(p);
  const displayTotal=b=>F(b.total??b.known)+(b.total==null?' Ex known':' Ex eq.');
  const budgetError=text=>{const n=$('buildBudgetError');n.textContent=text;n.hidden=!text;};
  let budgetProfile=null,budgetOpeningAmounts=null;
  function resetBudgetForm(){
    const p=P();budgetProfile=state.active;budgetOpeningAmounts={...p.wallet.budgetAmounts};
    for(const k of BudgetEngine.keys){budgetInputs[k].value=budgetOpeningAmounts[k];budgetInputs[k].removeAttribute('aria-invalid');}
    budgetError('');showBudgetDraft();
  }
  function readBudgetDraft(){
    const amounts={};
    for(const k of BudgetEngine.keys){
      const field=budgetInputs[k],value=field.valueAsNumber;
      if(!field.validity.valid||!BudgetEngine.valid(value))return null;
      amounts[k]=value;
    }
    return amounts;
  }
  function showBudgetDraft(){
    const amounts=readBudgetDraft(), p=P(),line=$('buildBudgetEstimate'),note=$('buildBudgetNote');
    if(!amounts){line.textContent='Enter a nonnegative amount in each field.';note.textContent='';return;}
    const result=budgetAmount({...p,wallet:{...p.wallet,budgetAmounts:amounts}});
    line.textContent=(result.total==null?'Known subtotal: ':'Total budget: ')+F(result.total??result.known)+' Exalted equivalent';
    const missing=result.unknown.map(k=>budgetNames[k]);
    const dated=result.warnings.some(w=>w.includes('no recent observation'));
    note.textContent=missing.length?'Missing a saved rate for '+missing.join(', ')+' in '+result.league+'. Those amounts are not included.':
      'Uses saved '+result.league+' rates.'+(dated?' Some rates are dated estimates.':'');
  }
  function syncHeader(){
    const p=P();
    char.querySelector('strong').textContent=p.name;
    char.querySelector('.build-manual-level').textContent=(p.pob?'Your build: ':'')+p.archetype+' · Lvl '+(p.stats?.level??'—');
    const reference=p.pob?.character, badge=char.querySelector('.build-pob-label');
    badge.hidden=!reference;
    badge.textContent=reference?'PoB ref: '+(reference.level?'Lvl '+reference.level:'Level not recorded'):'';
    badge.title=reference?[reference.className,reference.ascendancy,reference.level?'Level '+reference.level:'','Reference only; does not update your character sheet'].filter(Boolean).join(' · '):'';
    const b=budgetAmount(p);$('buildBudgetTotal').textContent=displayTotal(b);
    budgetSummary.title=b.total==null?'Some budget currencies are missing a saved exchange rate.':'Combined budget in Exalted equivalents. Not your available wallet balance.';
    if(budget.open&&budgetProfile!==state.active)budget.open=false;
  }
  function storeBudget(){
    const p=P(),old=p.wallet.budgetAmounts,amounts=readBudgetDraft(),keys=BudgetEngine.keys;
    if(!amounts){budgetError('Enter valid budget amounts.');return;}
    if(budgetProfile!==state.active||keys.some(k=>old[k]!==budgetOpeningAmounts[k])){
      resetBudgetForm();budgetError('The saved budget changed. Review the updated amounts before saving.');return;
    }
    if(tab==='prefs'&&keys.some(k=>Number($('budget_'+k).value)!==old[k]&&Number($('budget_'+k).value)!==amounts[k])){
      budgetError('Save or discard your pending budget edits in Currency first.');return;
    }
    if(keys.some(k=>old[k]!==amounts[k])){
      p.wallet.budgetAmounts=amounts;
      if(!persist()){p.wallet.budgetAmounts=old;budgetError('The budget could not be saved. Your previous amounts are unchanged.');return;}
      if(tab==='prefs'){
        const saved=prefSaved.wallet===null?null:JSON.parse(prefSaved.wallet),start=Object.keys(wLabels).length+1;
        for(const [i,k] of keys.entries()){$('budget_'+k).value=amounts[k];if(saved)saved[start+i]=String(amounts[k]);}
        if(saved)prefSaved.wallet=JSON.stringify(saved);
        walletPreview();prefDirty('wallet');
      }
    }
    budget.open=false;syncHeader();budgetSummary.focus();status('Global budget saved.','success');
  }
  budget.addEventListener('toggle',()=>{if(budget.open){char.open=false;resetBudgetForm();}});
  $('buildBudgetForm').addEventListener('submit',e=>{e.preventDefault();storeBudget();});
  $('buildBudgetForm').addEventListener('input',()=>{budgetError('');showBudgetDraft();});
  $('buildBudgetCancel').onclick=()=>{budget.open=false;budgetSummary.focus();};
  $('buildBudgetSettings').onclick=()=>{budget.open=false;navigate('prefs');};
  budget.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();budget.open=false;budgetSummary.focus();}});
  document.addEventListener('click',e=>{if(budget.open&&!budget.contains(e.target))budget.open=false;});
  header=function(){oldHeader();syncHeader();};

  const ready=make('div','buildReadiness','<span></span><progress max="15" value="0" aria-label="Recorded equipment slots"></progress>','build-readiness');
  grid.after(ready);
  const top=make('div','','<div class="build-item-identity"><h2 id="buildItemTitle"></h2><div id="buildItemMeta"></div></div><div class="build-inspector-tools"><label>Equipped slot<select id="buildSlotPicker"></select></label></div>','build-inspector-head');
  inspector.prepend(top);
  const tools=top.querySelector('.build-inspector-tools');
  const slotBudget=$('slotBudget'), capLabel=slotBudget.parentElement;
  for(const child of Array.from(capLabel.childNodes)) if(child!==slotBudget)child.remove();
  const capField=make('span','','<span aria-hidden="true">Ex</span>','build-cap-field');
  capLabel.prepend('Slot cap');
  capLabel.append(capField);capField.prepend(slotBudget);
  slotBudget.setAttribute('aria-label','Slot cap (Ex)');
  slotBudget.title='Blank uses the global budget';
  const find=$('gearSearch'), saveBudget=$('saveSlotBudget');
  tools.append(capLabel,find,saveBudget);
  find.textContent='Find upgrades';
  const paste=make('details','buildPasteDrawer','<summary>Paste Equipped Item <small>(Ctrl+Alt+C to copy, Ctrl+V to paste)</small></summary>','build-drawer');
  const pasteLabel=inspector.querySelector('label[for="gearPaste"]');
  if(pasteLabel)pasteLabel.remove();
  $('gearPasteHelp').remove();
  const gearPaste=$('gearPaste');
  gearPaste.removeAttribute('aria-describedby');
  gearPaste.setAttribute('aria-label','Paste equipped item');
  gearPaste.title='Also supports Shift+Insert; Enter saves, Shift+Enter adds a line.';
  gearPaste.rows=2;
  paste.append(gearPaste);
  const saveRow=$('equip').parentElement;
  saveRow.classList.add('build-save-row');
  paste.append(saveRow);
  const art=$('artFile').closest('details');
  art.classList.add('build-drawer');
  inspector.append(paste,art);
  const select=top.querySelector('#buildSlotPicker');
  select.addEventListener('change',()=>grid.querySelector('[data-slot="'+select.value+'"]')?.click());
  const groups=make('aside','buildMarketSidebar','<section class="panel build-market"><h2>Market Highlights</h2><div id="buildMarketOrbs"></div><div class="build-market-actions"><button type="button" id="buildMarketRefresh" hidden>Refresh snapshot</button><details id="buildMarketManage"><summary>Choose pairs</summary><label for="buildMarketPairBase">Base</label><select id="buildMarketPairBase"></select><label for="buildMarketPairQuote">Quote</label><select id="buildMarketPairQuote"></select><button type="button" id="buildMarketAdd">Pin pair</button><p id="buildMarketPairNote" role="status"></p></details></div></section><section class="panel build-movers"><h2>Top Movers</h2></section><section class="panel build-quick" aria-label="Quick actions"><button type="button" data-go="app" id="buildAppraiseQuick"><b>Appraise Item</b><small>Paste an item and find comparables.</small></button><button type="button" data-go="search" id="buildTradeQuick"><b>Trade Search</b><small>Compare upgrades or check the market.</small></button></section>','build-sidebar');
  groups.querySelector('.build-movers').append($('dashMovers'));
  columns.append(groups);

  // Reuse the exact official PoE 2 URLs already verified in the app's artwork registry.
  // The repo's market-art WebPs are original fallback medallions, not copies of the official art.
  const orbKeys=['divine','chaos','exalted'];
  function buildOrb(key){
    const item=economyCurrencyItem(key),entry=itemArtResolve(item);
    const fallback='./assets/market-art/'+key+'.webp';
    const primary=entry?.url?.startsWith('https://web.poecdn.com/')&&!failedPrimaryArt.has(entry.url)?entry.url:'';
    return '<img src="'+E(primary||fallback)+'" alt="" width="24" height="24" referrerpolicy="no-referrer" loading="eager" data-currency-icon="'+key+'" data-icon-art="'+key+'" data-art-fallback="'+E(fallback)+'"'+(primary?' data-art-primary="'+E(primary)+'"':'')+'>';
  }
  const defaultPairs=['divine:exalted','chaos:exalted','exalted:exalted'];
  let selectionModel={currencies:[],rates:[]};
  const dashboardPins=p=>[...new Set([...defaultPairs,...(p.marketDashboard?.pins||[])])].slice(0,12);
  const displayRate=n=>Number.isFinite(n)&&n>0?n.toLocaleString(undefined,{maximumSignificantDigits:8}):null;
  const pairKey=(base,quote)=>base+':'+quote;
  const fallbackMark='<span class="build-market-art-fallback" aria-hidden="true">◈</span>';
  function iconForPair(base,name){
    if(orbKeys.includes(base))return buildOrb(base);
    const trusted=itemArtResolve({id:base,name,nameKnown:true});
    return trusted?ItemIcon({id:base,name,nameKnown:true},{size:24,league:ninjaProfileLeague()}):fallbackMark;
  }
  function pairNames(pins,registry){
    const names=new Map(registry.currencies.map(c=>[c.id,c.name]));
    for(const id of orbKeys)if(!names.has(id))names.set(id,economyCurrencyItem(id).name);
    for(const key of pins)for(const id of key.split(':'))if(!names.has(id))names.set(id,marketCurrencyName(id));
    return names;
  }
  function updatePairControls(names,pins,available){
    const baseBox=$('buildMarketPairBase'),quoteBox=$('buildMarketPairQuote'),add=$('buildMarketAdd');
    const before=[baseBox.value,quoteBox.value],bases=[...new Set(available.map(r=>r.base))];
    const sort=(a,b)=>(names.get(a)||a).localeCompare(names.get(b)||b)||a.localeCompare(b);
    function set(box,options,current){
      const sorted=options.sort(sort);
      const signature=JSON.stringify(sorted.map(id=>[id,names.get(id)]));
      if(box.dataset.options!==signature){box.replaceChildren(...sorted.map(id=>new Option(names.get(id),id)));box.dataset.options=signature;}
      if(sorted.includes(current))box.value=current;
    }
    set(baseBox,bases,before[0]);
    set(quoteBox,[...new Set(available.filter(r=>r.base===baseBox.value).map(r=>r.quote))],before[1]||'exalted');
    const key=pairKey(baseBox.value,quoteBox.value),already=pins.includes(key);
    baseBox.disabled=!bases.length;quoteBox.disabled=!quoteBox.options.length;
    add.disabled=!baseBox.value||!quoteBox.value||already||pins.length>=12;
    $('buildMarketPairNote').textContent=pins.length>=12?'Remove a pair to pin another (12 max).':
      !available.length?'No published pairs available.':already?'This pair is already pinned.':'Pin a published rate pair.';
  }
  function drawOrbs(){
    const p=P(),pins=dashboardPins(p),snapshot=dashboardPublishedCurrency(),isStale=dashboardSnapshotStale(snapshot);
    const marketSettings=p.marketDashboard??{},refresh=$('buildMarketRefresh');
    selectionModel=dashboardMarketRegistry(snapshot);
    const names=pairNames(pins,selectionModel),map=new Map(selectionModel.rates.map(r=>[pairKey(r.base,r.quote),r]));
    updatePairControls(names,pins,selectionModel.rates);
    refresh.hidden=!ninjaGggFeedMode();
    refresh.disabled=ninjaPublicPending;
    refresh.textContent=ninjaPublicPending?'Refreshing…':'Refresh snapshot';
    const orbs=$('buildMarketOrbs'),focused=document.activeElement?.closest('form[data-market-rate-form]');
    const edits=new Map([...orbs.querySelectorAll('details[open] form[data-market-rate-form]')].map(f=>[f.dataset.marketRateForm,f.querySelector('input').value]));
    orbs.innerHTML=pins.map(key=>{
      const [base,quote]=key.split(':'),label=names.get(base),quoteName=names.get(quote),pairLabel=label+' / '+quoteName;
      const reference=base===quote,market=map.get(key),manual=Object.hasOwn(marketSettings.overrides||{},key);
      const n=manual?marketSettings.overrides[key]:market?.rate;
      const rate=reference?'1 '+quoteName+' · reference unit':displayRate(n)?displayRate(n)+' '+quoteName+' per '+label:'Rate unavailable';
      const feed=manual?'Manual override'+(isStale?' · GGG snapshot stale':!snapshot?' · GGG snapshot offline':''):snapshot?'GGG snapshot · '+dashboardSnapshotWindow(snapshot)+(market?.reported===false?' · Inverse rate':'')+(isStale?' · Stale':''):
        ninjaPublicPending?'Loading GGG snapshot…':'GGG snapshot unavailable';
      const data=' data-market-rate-form="'+E(key)+'"';
      const controls=reference?'':'<small class="build-market-badge'+(isStale||manual&&!snapshot?' is-stale':'')+'">'+E(feed)+'</small>'+
        '<details class="build-rate-override"'+(edits.has(key)?' open':'')+'><summary>'+E(manual?'Edit override':'Override rate')+'</summary><form'+data+'>'+
        '<label>'+E(quoteName+' per '+label)+' <input type="number" min="0" max="1000000000000" step="any" name="rate" required value="'+E(edits.get(key)??(manual?n:''))+'"></label>'+
        '<button type="submit">Save override</button></form></details>'+
        (manual?'<button type="button" data-market-reset="'+E(key)+'">Reset to snapshot</button>':'');
      return '<div class="build-orb-row" data-highlight-pair="'+E(key)+'">'+iconForPair(base,label)+'<div><b title="'+E(pairLabel)+'">'+E(label)+'</b><small>'+E(rate)+'</small>'+controls+
        (defaultPairs.includes(key)?'':'<button type="button" class="build-market-remove" data-market-remove="'+E(key)+'" aria-label="'+E('Unpin '+pairLabel)+'">Unpin</button>')+'</div></div>';
    }).join('');
    if(focused&&edits.has(focused.dataset.marketRateForm)){
      [...orbs.querySelectorAll('form[data-market-rate-form]')].find(f=>f.dataset.marketRateForm===focused.dataset.marketRateForm)?.querySelector('input')?.focus();
    }
  }
  function saveDashboard(next){
    const p=P(),before=p.marketDashboard;p.marketDashboard=next;
    if(!persist()){
      if(before===undefined)delete p.marketDashboard;else p.marketDashboard=before;
      return false;
    }
    return true;
  }
  $('buildMarketPairBase').onchange=$('buildMarketPairQuote').onchange=()=>{
    const pins=dashboardPins(P());updatePairControls(pairNames(pins,selectionModel),pins,selectionModel.rates);
  };
  $('buildMarketAdd').onclick=()=>{
    const p=P(),pins=dashboardPins(p),base=$('buildMarketPairBase').value,quote=$('buildMarketPairQuote').value;
    const key=pairKey(base,quote);
    if(!base||!quote||pins.includes(key)||pins.length>=12||!selectionModel.rates.some(r=>r.base===base&&r.quote===quote))return;
    if(saveDashboard({...p.marketDashboard,pins:[...pins,key]}))drawOrbs();
  };
  $('buildMarketOrbs').onsubmit=e=>{
    const key=e.target.dataset.marketRateForm,n=e.target.elements.rate?.valueAsNumber;
    if(!key)return;
    e.preventDefault();
    const p=P();
    if(!dashboardPins(p).includes(key))return;
    if(!Number.isFinite(n)||n<=0||n>1e12){e.target.elements.rate.setCustomValidity('Enter a positive rate no greater than one trillion.');e.target.elements.rate.reportValidity();return;}
    if(saveDashboard({...p.marketDashboard,overrides:{...p.marketDashboard?.overrides,[key]:n}})){
      e.target.closest('details').open=false;
      drawOrbs();
      [...$('buildMarketOrbs').querySelectorAll('[data-market-reset]')].find(b=>b.dataset.marketReset===key)?.focus();
    }
  };
  $('buildMarketOrbs').oninput=e=>{if(e.target.name==='rate')e.target.setCustomValidity('');};
  $('buildMarketOrbs').onclick=e=>{
    const b=e.target.closest('[data-market-reset],[data-market-remove]');if(!b)return;
    const key=b.dataset.marketReset||b.dataset.marketRemove,p=P(),pins=dashboardPins(p);
    if(!pins.includes(key)||b.dataset.marketRemove&&defaultPairs.includes(key))return;
    const overrides={...p.marketDashboard?.overrides};delete overrides[key];
    const next={...p.marketDashboard,overrides};
    if(b.dataset.marketRemove)next.pins=pins.filter(k=>k!==key);
    if(saveDashboard(next)){
      b.closest('.build-orb-row')?.querySelector('details')?.removeAttribute('open');
      drawOrbs();
      if(b.dataset.marketRemove)$('buildMarketPairBase').focus();
      else [...$('buildMarketOrbs').querySelectorAll('[data-highlight-pair]')].find(r=>r.dataset.highlightPair===key)?.querySelector('summary')?.focus();
    }
  };
  $('buildMarketRefresh').onclick=()=>{
    ninjaLoadPublished('manual');
    dashboardRender();
  };
  const onVisibleMarket=()=>{
    if(document.visibilityState!=='visible')return;
    ninjaLoadPublished('foreground');
    dashboardRender();
  };
  document.addEventListener('visibilitychange',onVisibleMarket);
  window.addEventListener('focus',onVisibleMarket);
  const drawOld=dashboardRender;
  dashboardRender=function(){drawOld();drawOrbs();};
  for(const [key,id] of [['exalted','w_ex'],['chaos','w_chaos'],['divine','w_divine']]){
    const label=$(id).parentElement;
    label.classList.add('build-wallet-orb');
    label.insertAdjacentHTML('afterbegin',buildOrb(key));
  }

  function toolDialog(id,opener,title,children){
    const box=make('dialog',id,'<div class="build-dialog-head"><h2>'+title+'</h2><form method="dialog"><button type="submit">Close</button></form></div>','build-tool-dialog');
    box.setAttribute('aria-label',title);
    box.append(...children);gear.after(box);
    $(opener).onclick=()=>{char.open=false;box.showModal();};
    box.addEventListener('click',e=>{if(e.target.closest('[data-go],[data-up-action]'))box.close();});
    return box;
  }
  const sheet=$('sheet').closest('.panel'),check=gear.querySelector('.nav-context');
  toolDialog('buildCharacterSheet','buildOpenSheet','Character sheet &amp; build checkup',[check,sheet]);
  toolDialog('buildJewelryActions','buildOpenJewelry','Appraisal &amp; jewelry tools',[$('upgradeHome')]);
  document.addEventListener('click',e=>{if(char.open&&!char.contains(e.target))char.open=false;});
  char.addEventListener('keydown',e=>{if(e.key==='Escape'){char.open=false;char.querySelector('summary').focus();}});

  const short={'Maximum life (recorded sum)':'Life','Evasion rating':'Eva', 'Fire resistance':'Fire','Cold resistance':'Cold','Lightning resistance':'Light','Chaos resistance':'Chaos','Accuracy':'Acc','Intelligence':'Int','Dexterity':'Dex','Strength':'Str','Physical DPS':'Phys DPS','Elemental DPS':'Elem DPS','Weapon critical chance':'Crit','Attacks/sec':'Att/sec','Shade damage':'Shade Dmg','Physical mana leech':'Phys Mana Leech','Maximum mana':'Mana','Mana regeneration rate (recorded sum)':'Mana Regen'};
  let last=null,lastItem=null;
  renderGear=function(){
    oldRender();
    const p=P(),x=p.gear[selectedSlot],cards=Array.from(grid.querySelectorAll('[data-slot]'));
    select.replaceChildren(...cards.map(el=>{
      const k=el.dataset.slot,item=p.gear[k],label=el.querySelector('.slot-label');
      const shortWeaponLabel={main2:'Main hand · Set II',off2:'Off hand · Set II'}[k];
      if(shortWeaponLabel)label.textContent=shortWeaponLabel;
      const name=label.textContent.replace(/\s+/g,' ').trim();
      window.CompendiumSlotArtwork?.render(el);
      el.setAttribute('aria-label',name+' · '+(item?.name||'Not entered'));
      return new Option(name+(item?' · '+item.name:''),k);
    }));
    select.value=selectedSlot;
    const count=cards.filter(el=>el.dataset.equipped==='yes').length;
    ready.querySelector('span').textContent='Build readiness: '+count+'/15 slots';
    ready.querySelector('progress').value=count;
    top.querySelector('#buildItemTitle').textContent='Selected Equipment: '+(x?.name||C.slots[selectedSlot]);
    top.querySelector('#buildItemMeta').textContent=x?[x.base,x.cls,x.rar,x.level?'Item level '+x.level:''].filter(Boolean).join(' · '):'Not entered. Paste the equipped item below.';
    find.disabled=!x;
    $('unequip').disabled=!x;
    if(last!==selectedSlot||lastItem!==x){paste.open=false;last=selectedSlot;lastItem=x;}
    info.querySelector(':scope > h2')?.remove();
    info.querySelector(':scope > p.sub')?.remove();
    if(x){
      const summary=info.querySelector('.equipment-stat-summary');
      if(summary){
        const note=summary.querySelector('.item-stat-note');note.textContent='Recorded item stats · not character totals';
        const condensed=make('div','','','build-stat-grid');
        summary.querySelectorAll('.equipment-stat').forEach(tile=>{
          const label=tile.querySelector('small'),full=label.textContent; label.textContent=short[full]||full;tile.title=full;condensed.append(tile);
        });
        summary.replaceChildren(note,condensed);
      }
      const details=make('div','','','build-detail-row');
      info.querySelectorAll(':scope > details').forEach(el=>details.append(el));
      if(details.childElementCount)info.append(details);
    }
    syncHeader();
  };
  find.onclick=()=>{
    try {
      const slotCap=readFilterBound('slotBudget');
      slotBudget.removeAttribute('aria-invalid');
      // A search ceiling is not an affordability claim or a wallet transaction.
      prepareSearch(selectedSlot,P().gear[selectedSlot],false,'upgrade',{
        slotCap
      });
    } catch(e) {
      slotBudget.setAttribute('aria-invalid','true');status(e.message,'error');
    }
  };
  function syncNavigation(){
    const route=tab==='prefs'?currency:tab==='gear'?buildNav:tab==='economy'?economy:null;
    currency.classList.toggle('is-active',route===currency);
    if(route===currency)currency.setAttribute('aria-current','page');else currency.removeAttribute('aria-current');
  }
  navigate=function(target){char.open=false;budget.open=false;const out=oldNavigate(target==='home'?'gear':target);syncNavigation();return out;};
  navigate('gear');
  ninjaLoadPublished();
  if(ninjaPublicPending)dashboardRender();
})();
