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
  const groups=make('aside','buildMarketSidebar','<section class="panel build-market"><h2>Market Highlights</h2><div id="buildMarketOrbs"></div></section><section class="panel build-movers"><h2>Top Movers</h2></section><section class="panel build-quick" aria-label="Quick actions"><button type="button" data-go="app" id="buildAppraiseQuick"><b>Appraise Item</b><small>Paste an item and find comparables.</small></button><button type="button" data-go="search" id="buildTradeQuick"><b>Trade Search</b><small>Compare upgrades or check the market.</small></button></section>','build-sidebar');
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
  function drawOrbs(){
    const wallet=P().wallet,snapshot=savedRateSnapshot();
    $('buildMarketOrbs').innerHTML=orbKeys.map(id=>{
      const name=economyCurrencyItem(id).name,r=dashboardCurrency.find(x=>x.id===id);
      return '<div class="build-orb-row">'+buildOrb(id)+'<span><b>'+E(name)+'</b><small>'+E(currencyRateText(r,wallet,snapshot))+'</small></span></div>';
    }).join('');
  }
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
})();
