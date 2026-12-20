/* Compact landing workspace. Reuse the existing profile, gear and Trade controllers. */
'use strict';
(() => {
  const gear=$('gear'),nav=$('nav'),grid=$('gearGrid'),info=$('gearInfo');
  const columns=grid.parentElement.parentElement, overview=grid.parentElement, inspector=info.parentElement;
  const oldRender=renderGear, oldNavigate=navigate, oldHeader=header;
  const root=document.documentElement;
  root.dataset.buildWorkspace='true';
  gear.classList.add('build-workspace');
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
  const buildNav=nav.querySelector('[data-tab=gear]'),economy=nav.querySelector('[data-tab=economy]');
  const trade=$('twEntry'); if(trade)trade.setAttribute('data-build-trade-nav','');
  const label=(node,text)=>{node.setAttribute('aria-label',text);node.title=text;const title=node.querySelector('.nav-title');if(title)title.textContent=text;else node.textContent=text};
  label(buildNav,'Home / My Build');label(economy,'Economy Tracker');
  if(trade){label(trade,'Trade Optimizer'); const enterTrade=trade.onclick; trade.onclick=()=>{if(!nav.querySelector('[data-tab=search]')?.hidden)enterTrade();navigate('search');};}
  const currency=make('button','buildCurrencyNav','Currency','build-nav-link');currency.type='button';
  currency.onclick=()=>{navigate('prefs');};
  buildNav.after(trade||nav.querySelector('[data-tab=search]'),currency,economy);
  const budget=make('form','buildBudgetForm','<label for="buildGlobalBudget">Global Budget:</label><input id="buildGlobalBudget" type="number" min="0" max="1000000000000" step="any" inputmode="decimal" required aria-describedby="buildBudgetUnit"><span id="buildBudgetUnit">Ex</span>','build-global-budget');
  const char=make('details','buildCharacterMenu',
    '<summary><strong></strong><small></small></summary><div class="build-character-actions">'+
    '<label>Active profile</label><button type="button" id="buildOpenSheet">Character sheet &amp; build checkup</button>'+
    '<button type="button" id="buildOpenJewelry">Appraisal &amp; jewelry tools</button>'+
    '<button type="button" data-go="craft">Crafting</button><button type="button" data-go="prefs">Preferences &amp; backup</button></div>',
    'build-character');
  nav.append(budget,char);
  char.querySelector('label').append($('profileSelect'));
  $('navMore').hidden=true;
  const input=budget.querySelector('input');
  function syncHeader(){
    const p=P();
    char.querySelector('strong').textContent=p.name;
    char.querySelector('small').textContent=p.archetype+' · Lvl '+(p.stats?.level??'—');
    if(document.activeElement!==input||input.dataset.profile!==state.active)input.value=p.wallet.budget;
    input.dataset.profile=state.active;
  }
  function storeBudget(){
    const p=P(),old=p.wallet.budget,value=input.valueAsNumber;
    if(value===old){input.removeAttribute('aria-invalid');return;}
    if(!input.validity.valid||!Number.isFinite(value)){
      input.setAttribute('aria-invalid','true');
      status('Enter a valid global budget of zero or more Ex.','error');
      return;
    }
    const pref=$('w_budget');
    if(tab==='prefs'&&Number(pref.value)!==old&&Number(pref.value)!==value){
      status('Save or discard the budget edit in Preferences first.','error');input.value=old;return;
    }
    p.wallet.budget=value;
    if(!persist()){p.wallet.budget=old;input.value=old;status('Could not save the global budget.','error');return;}
    if(tab==='prefs'){pref.value=value;walletPreview();}
    input.removeAttribute('aria-invalid');
    status('Global budget saved.','success');
  }
  budget.addEventListener('submit',e=>{e.preventDefault();storeBudget();});
  input.addEventListener('change',storeBudget);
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
    if(!entry?.url?.startsWith('https://web.poecdn.com/'))return '';
    return '<img src="'+E(entry.url)+'" alt="" width="24" height="24" referrerpolicy="no-referrer" loading="eager" data-currency-icon="'+key+'">';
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
        slotCap,requestedGearCap:slotCap??P().wallet.budget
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
  navigate=function(target){char.open=false;const out=oldNavigate(target==='home'?'gear':target);syncNavigation();return out;};
  navigate('gear');
})();
