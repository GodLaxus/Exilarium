'use strict';
(() => {
  if (globalThis.CompendiumWorkspace) return;
  const app=$('app'),search=$('search'),handoff=search.querySelector('.refine-handoff');
  const criteria=$('filterFields').closest('.panel'),refine=$('refineSearch'),saved=$('savedLinks').closest('.panel');
  const originalNavigate=navigate,originalRefresh=refreshQuickTrade,originalCount=showTradeCount,originalRenderFilters=renderFilters;
  let active=false,busy=false,mode='appraise',linked=null,tipDismissed=false,formerSection=null;
  let separateTabs=false,allowEquipped=false,equippedBackup=null,blockedReason='';
  let restore=[];
  const shell=document.createElement('section');
  shell.id='tradeWorkspace';
  shell.className='tw-shell';
  shell.hidden=true;
  shell.innerHTML='<div class="tw-top"><div class="tw-control-row"><h1>Trade &amp; Appraisal</h1>'+
    '<div role="group" aria-label="Workspace view"><button type="button" data-tw-mode="appraise">Appraise</button> '+
    '<button type="button" data-tw-mode="trade">Trade Filters</button> <button type="button" data-tw-mode="split">Split</button></div>'+
    '<label>League <select id="twLeague"></select></label>'+
    '<details class="tw-options"><summary>Workspace options</summary><button type="button" id="twExit">Use separate tabs</button></details>'+
    '</div><p id="twStatus" role="status"></p></div>'+
    '<aside id="twTip" class="tw-tip" aria-label="Item copy and paste shortcuts">'+
    '<div class="tw-tip-steps"><span class="tw-tip-step tw-tip-copy"><b>Copy</b> Hover an item in PoE 2 and press <kbd>Ctrl+Alt+C</kbd>.</span>'+
    '<span class="tw-tip-step tw-tip-paste"><b>Paste</b> Back here, press <kbd>Ctrl+V</kbd> or <kbd>Shift+Insert</kbd>.</span></div>'+
    '<button type="button" id="twDismissTip">Dismiss tip</button></aside><div class="tw-layout"></div>';
  app.before(shell);
  const layout=shell.querySelector('.tw-layout');
  const entry=document.createElement('button');
  entry.id='twEntry';entry.type='button';entry.textContent='Trade & Appraisal';
  const slot=$('nav').querySelector('[data-tab=app]');
  if(slot)slot.after(entry);else $('nav').append(entry);
  entry.classList.add('tw-entry');
  const legacyEntries=[$('nav').querySelector('[data-tab=app]'),$('nav').querySelector('[data-tab=search]')].filter(Boolean);
  function updateNav(){
    for(const old of legacyEntries){
      old.hidden=!separateTabs;
      old.toggleAttribute('data-tw-retired',!separateTabs);
      if(active){
        old.classList.remove('active','is-active','nav-group-active');
        old.removeAttribute('aria-current');
      }
    }
    entry.classList.toggle('active',active);entry.classList.toggle('is-active',active);
    if(active){
      for(const old of $('nav').querySelectorAll('[aria-current="page"]'))if(old!==entry){
        old.removeAttribute('aria-current');old.classList.remove('active','is-active','nav-group-active');
      }
      entry.setAttribute('aria-current','page');
    }else entry.removeAttribute('aria-current');
  }
  const tuner=document.createElement('details');
  tuner.className='panel tw-tuner';
  tuner.innerHTML='<summary>Result tuner &amp; observed search history</summary>';
  const prices=document.createElement('fieldset');
  prices.className='tw-buyout';
  prices.innerHTML='<legend>Buyout price</legend><label>Currency<select id="twCurrency"></select></label>'+
    '<label>Min<input id="twMin" type="number" min="0" step="any" placeholder="Min"></label>'+
    '<label>Max<input id="twMax" type="number" min="0" step="any" placeholder="Max"></label>';
  const provenance=document.createElement('div');
  provenance.className='tw-provenance';
  provenance.innerHTML='<span id="twSource" role="status"></span><label for="twSourceChoice">Criteria source <select id="twSourceChoice"><option value="pasted">Use pasted only</option><option value="equipped">Allow equipped fallback</option></select></label>';
  const equippedHelp=document.createElement('p');
  equippedHelp.className='field-hint';equippedHelp.id='twEquippedHelp';equippedHelp.hidden=true;
  equippedHelp.textContent='Review the suggested filters below. Copy filters, then open official PoE 2 Trade and enter them there. No listings are searched in this app.';
  const fallbackNote=document.createElement('p');
  fallbackNote.className='field-hint';fallbackNote.hidden=true;
  fallbackNote.setAttribute('role','status');
  const say=text=>{$('twStatus').textContent=text};
  const serialized=x=>JSON.stringify(x);
  const validPaste=record=>!!record&&!record.demo&&!record.match?.error&&!!record.compare?.filter;
  const sameDraft=(f,source)=>Boolean(source&&source.profile===P()&&f?.category===source.category&&f?.context===source.context);
  const owns=f=>sameDraft(f,linked)&&linked.kind==='pasted'&&validPaste(current)&&current.x.raw===linked.raw;
  const equippedMatch=f=>sameDraft(f,linked)&&linked.kind==='equipped'&&allowEquipped;
  const explicitUpgrade=f=>!!slotHandoff&&slotHandoff.profile===P()&&f?.mode==='upgrade'&&f.context===slotHandoff.initial?.context;
  function showSource(draft){
    const upgrade=mode==='trade'&&explicitUpgrade(draft);
    const upgradeActive=!upgrade&&window.UpgradeSession?.isActive?.(),linkedUpgrade=window.UpgradeSession?.hasTradeDraft?.();
    const pasted=!upgradeActive&&owns(draft),fallback=!upgradeActive&&equippedMatch(draft);
    const savedFallback=typeof draft?.context==='string'&&draft.context.startsWith('Equipped fallback · ');
    const modeManual=mode==='trade'&&!blockedReason&&!savedFallback;
    const ready=upgradeActive?mode==='trade'&&linkedUpgrade:pasted||fallback||upgrade||modeManual;
    const source=pasted?'Pasted item · '+current.x.name:fallback?'Fallback: Equipped · '+linked.name:
      upgrade?'Equipped upgrade search · '+slotHandoff.name:modeManual?'Manual Trade draft · not linked to a pasted item':
      blockedReason||(savedFallback?'Saved equipped fallback is paused. Paste an item or allow equipped fallback.':'Paste an item to start a Trade handoff.');
    const label=upgradeActive?(ready?'Upgrade comparison · linked Trade filters':'Upgrade comparison · use the controls in the card'):source;
    if($('twSource').textContent!==label)$('twSource').textContent=label;
    equippedHelp.hidden=!upgrade;
    handoff.dataset.twSourceReady=String(ready);
    criteria.toggleAttribute('inert',!ready);
    if(!ready)criteria.dataset.twDormant='true';else delete criteria.dataset.twDormant;
  }
  function move(node,parent,first=false){
    const marker=document.createComment('workspace restore');
    node.before(marker);
    if(first)parent.prepend(node);else parent.append(node);
    restore.push(()=>marker.replaceWith(node));
  }
  const permanentTradeLeagues=['Standard','Hardcore'];
  const bundledChallengeLeagues=['Conquerors of Wraeclast','HC Conquerors of Wraeclast'];
  let leagueOptionsKey='';
  function renderLeagueOptions(select,currentLeague){
    const observed=gggObservedTradeLeagues.filter(name=>!permanentTradeLeagues.some(p=>p.toLowerCase()===name.toLowerCase())&&!/^early access$/i.test(name));
    const challenge=observed.length?observed:bundledChallengeLeagues;
    const key=JSON.stringify([challenge,currentLeague]);
    if(key===leagueOptionsKey)return;
    leagueOptionsKey=key;
    const group=(label,values)=>{
      const result=document.createElement('optgroup');result.label=label;
      for(const name of values)result.append(new Option(name,name));
      return result;
    };
    select.replaceChildren(group('Challenge league',challenge),group('Permanent leagues',permanentTradeLeagues));
    if(![...challenge,...permanentTradeLeagues].includes(currentLeague)){
      const existing=new Option('Saved league · '+(currentLeague||'not set'),currentLeague);
      existing.disabled=true;select.prepend(existing);
    }
    select.value=currentLeague;
  }
  function mirror(){
    if(!active)return;
    const draft=P().filters;
    showSource(draft);
    const fallback=mode==='trade'&&owns(draft)?weaponFallbackText(current.match,draft):'';
    if(fallbackNote.textContent!==fallback)fallbackNote.textContent=fallback;
    fallbackNote.hidden=!fallback;
    for(const [proxy,original] of [['twLeague','fleague'],['twCurrency','fpriceCurrency'],['twMin','f_buyoutMin'],['twMax','f_budget']]){
      const to=$(proxy),from=$(original);
      if(!to||!from)continue;
      if(proxy==='twLeague')renderLeagueOptions(to,from.value);
      else if(to.tagName==='SELECT'&&to.innerHTML!==from.innerHTML)to.innerHTML=from.innerHTML;
      if(to.value!==from.value)to.value=from.value;
      to.disabled=from.disabled;
    }
  }
  function setMode(next){
    if(!['appraise','trade','split'].includes(next))return;
    mode=next;layout.dataset.mode=next;
    for(const b of shell.querySelectorAll('[data-tw-mode]'))b.setAttribute('aria-pressed',String(b.dataset.twMode===mode));
    if(mode!=='appraise'){
      for(const group of $('filterFields').querySelectorAll('[data-trade-section]')){
        const control=group.querySelector('[data-trade-disclosure]');
        const count=group.querySelector('.trade-filter-state')?.textContent||'';
        if(control&&!control.checked&&/^\s*[1-9]/.test(count)){
          control.checked=true;tradeSectionSync(control);
        }
      }
    }
    window.UpgradeSession?.render();
    mirror();
  }
  function enter(initialMode='appraise'){
    if(active){goMode(initialMode);return;}
    formerSection=$(tab);
    if(formerSection)formerSection.hidden=true;
    active=true;separateTabs=false;
    mode='appraise';
    updateNav();
    shell.hidden=false;
    move(app,layout);move(search,layout);
    app.hidden=false;search.hidden=false;
    criteria.classList.add('tw-criteria');saved.classList.add('tw-saved');
    refine.before(tuner);
    move(refine,tuner);
    move(handoff,search,true);
    handoff.prepend(provenance,prices);
    handoff.append(equippedHelp,fallbackNote);
    renderFilters();
    renderQueue();
    setMode(initialMode);
    if(!window.UpgradeSession?.isActive?.()&&(initialMode!=='trade'||!explicitUpgrade(P().filters)))selectSource(current,initialMode);
    shell.scrollIntoView({block:'start',behavior:'instant'});
    $('twTip').hidden=tipDismissed;
    ninjaLoadPublished();
  }
  function exit(){
    if(!active)return;
    active=false;
    for(const putBack of restore.splice(0).reverse())putBack();
    provenance.remove();prices.remove();equippedHelp.remove();fallbackNote.remove();tuner.remove();
    criteria.classList.remove('tw-criteria');saved.classList.remove('tw-saved');
    criteria.removeAttribute('inert');delete criteria.dataset.twDormant;delete handoff.dataset.twSourceReady;
    shell.hidden=true;
    app.hidden=formerSection!==app;search.hidden=formerSection!==search;
    if(formerSection)formerSection.hidden=false;
    formerSection=null;
    updateNav();
  }
  entry.onclick=()=>enter();
  $('twExit').onclick=()=>{
    const target=mode==='trade'?'search':'app';
    restoreEquippedDraft();
    separateTabs=true;exit();originalNavigate(target);updateNav();
  };
  $('twDismissTip').onclick=()=>{
    $('twTip').hidden=true;
    tipDismissed=true;
  };
  function goMode(next){
    // An explicit equipped upgrade can be tuned in Trade Filters. Returning
    // to Appraise/Split never pairs that unrelated draft with the pasted item.
    if(!window.UpgradeSession?.isActive?.()&&next!=='trade'&&validPaste(current)&&!owns(P().filters)&&explicitUpgrade(P().filters))selectSource(current,next);
    else setMode(next);
  }
  shell.addEventListener('click',e=>{
    const b=e.target.closest('[data-tw-mode]');
    if(b)goMode(b.dataset.twMode);
  });
  navigate=function(t){
    if((t==='app'||t==='search')&&!separateTabs){
      const next=t==='app'?'appraise':'trade';
      if(active){renderFilters();goMode(next);}else enter(next);
      return;
    }
    if(active)exit();
    const out=originalNavigate(t);
    updateNav();
    return out;
  };
  function proxy(id,original,event){
    const control=$(id)||prices.querySelector('#'+id);
    control.addEventListener(event,()=>{
      const source=$(original);
      if(!source)return;
      source.value=control.value;
      source.dispatchEvent(new Event(event,{bubbles:true}));
      if(event==='change')mirror();
    });
  }
  $('twLeague').addEventListener('change',()=>{
    const source=$('fleague');
    if(!source)return;
    source.value=$('twLeague').value;
    source.dispatchEvent(new Event('input',{bubbles:true}));
    mirror();
  });
  window.addEventListener('compendium-trade-leagues',mirror);
  window.addEventListener('focus',()=>{if(active)ninjaLoadPublished()});
  proxy('twCurrency','fpriceCurrency','change');
  proxy('twMin','f_buyoutMin','input');
  proxy('twMax','f_budget','input');
  provenance.querySelector('#twSourceChoice').addEventListener('change',()=>{
    allowEquipped=$('twSourceChoice').value==='equipped';
    if(!allowEquipped)restoreEquippedDraft();
    selectSource(current,mode);
  });
  $('appClear').addEventListener('click',()=>{
    if(active){restoreEquippedDraft();selectSource(null,'appraise');}
  });
  $('appSlot').addEventListener('change',()=>{
    if(active&&allowEquipped&&!validPaste(current)){restoreEquippedDraft();selectSource(current,mode);}
  });
  function pull(f){
    mirror();
    if(busy||!owns(f))return;
    const model=current.match,selection=model?.selection;
    if(!selection)return;
    const cap=f.listingCap;
    const values={priceCurrency:cap?.currency??'equivalent',priceMin:cap?.min??null,priceMax:cap?.max??null,
      reqMin:f.reqMin??null,reqMax:f.level??null,corrupt:f.corrupt,mode:f.base?'exact':'broad'};
    const desired=new Set(model.candidates.filter(c=>c.kind==='weapon'
      ?f[c.key]!=null||f.max?.[c.key]!=null:(f.statRows||[]).some(r=>r.id===c.id)).map(c=>c.id));
    const changed=model.f.league!==f.league||(f.base&&model.base!==f.base)
      ||Object.entries(values).some(([k,v])=>(selection[k]??null)!==(v??null))
      ||[...selection.picked].some(k=>!desired.has(k))||[...desired].some(k=>!selection.picked.has(k));
    if(!changed)return;
    model.f.league=f.league;
    if(f.base)model.base=f.base;
    Object.assign(selection,values,{picked:desired});
    for(const el of app.querySelectorAll('[data-quick-mod]'))el.checked=desired.has(el.dataset.quickMod);
    for(const el of app.querySelectorAll('[name=quickBaseMatch]'))el.checked=el.value===values.mode;
    for(const [id,value] of [['quickPriceCurrency',values.priceCurrency],['quickPriceMin',values.priceMin],['quickPriceMax',values.priceMax],['quickReqMin',values.reqMin],['quickReqMax',values.reqMax],['quickCorrupted',values.corrupt]]){
      const el=$(id);if(el)el.value=value??'';
    }
    originalRefresh();
  }
  renderFilters=function(){
    originalRenderFilters();
    if(active)mirror();
  };
  showTradeCount=function(f){
    originalCount(f);
    if(active)pull(f);
  };
  function push(before,after){
    if(busy||!owns(P().filters)||!before?.filter||!after?.filter)return;
    const old=before.filter,next=after.filter,draft=P().filters;
    const f=structuredClone(draft),protectedKeys=new Set(P().protectedStats||[]);
    const blocked=[];
    for(const key of ['pdps','crit','aps']){
      const ob=old[key]??null,nb=next[key]??null,oh=old.max?.[key]??null,nh=next.max?.[key]??null;
      if(ob===nb&&oh===nh)continue;
      if(f.locks?.[key]||protectedKeys.has(key)){blocked.push(key.toUpperCase());continue}
      f[key]=nb;f.max??={};
      if(nh==null)delete f.max[key];else f.max[key]=nh;
    }
    const oldRows=new Map(old.statRows.filter(r=>r.kind==='stat').map(r=>[r.id,r]));
    const newRows=new Map(next.statRows.filter(r=>r.kind==='stat').map(r=>[r.id,r]));
    for(const [id,oldRow] of oldRows)if(!newRows.has(id)){
      const rows=f.statRows.filter(r=>r.id===id);
      if(rows.some(r=>r.group||r.lock||protectedKeys.has(r.key))){blocked.push(oldRow.label);continue}
      f.statRows=f.statRows.filter(r=>r.id!==id);
    }
    for(const [id,row] of newRows)if(!oldRows.has(id)&&!f.statRows.some(r=>r.id===id))f.statRows.push(structuredClone(row));
    if(serialized(draft)!==serialized(f)){
      try{
        T.validate(f,{draft:true});
        P().filters=f;
        if(!persist()){P().filters=draft;return}
        clearSuggestion();
        renderFilters();
      }catch(err){P().filters=draft;say(err.message);return}
    }
    pull(P().filters);
    if(blocked.length)say('Protected or grouped filters kept: '+blocked.join(', ')+'. Edit them in Trade Filters.');
    else if(serialized(draft)!==serialized(f))say('Trade filters updated from the item selection.');
  }
  refreshQuickTrade=function(){
    const before=current?.compare;
    originalRefresh();
    if(active)push(before,current?.compare);
  };
  function restoreEquippedDraft(){
    const saved=equippedBackup;equippedBackup=null;
    if(!saved||!sameDraft(P().filters,linked)||linked.kind!=='equipped'||saved.profile!==P())return;
    const previous=P().filters;
    P().filters=saved.filters;
    if(!persist()){P().filters=previous;equippedBackup=saved;return;}
    linked=saved.linked;
    clearSuggestion();
    renderFilters();
  }
  function selectSource(record,nextMode){
    const pasted=validPaste(record),slotId=$('appSlot').value||selectedSlot,gear=P().gear[slotId];
    blockedReason=record?.demo?'Sample only · no live Trade filters.':record?.match?.error?'No usable pasted-item filters · '+record.match.error:'';
    if(pasted&&owns(P().filters)){
      setMode(nextMode);say(record.x.name+' · existing Trade filters kept.');return;
    }
    if(!pasted&&allowEquipped&&gear&&equippedMatch(P().filters)&&linked.raw===gear.raw&&linked.slot===slotId){
      setMode(nextMode);return;
    }
    const equipped=!pasted&&allowEquipped&&gear&&!gear.unknown&&!record?.demo;
    if(!pasted&&!equipped){
      if(blockedReason)say(blockedReason+' Your saved Trade draft is unchanged.');
      else say('Paste an item here, or use Trade Filters to edit a manual draft.');
      setMode(nextMode);return;
    }
    busy=true;
    try{
      if(pasted)restoreEquippedDraft();
      const item=pasted?record.x:gear;
      const model=pasted?record.match:buildComparableCriteriaModel(item,P());
      const prior={profile:P(),filters:P().filters,linked};
      const f=handoffItemToTrade(item,{model,workspace:true,equippedFallback:!pasted});
      linked={kind:pasted?'pasted':'equipped',name:item.name,raw:item.raw,slot:slotId,profile:P(),category:f.category,context:f.context};
      if(!pasted)equippedBackup=prior;
      blockedReason='';
      say(pasted?item.name+' · Appraisal and Trade filters are linked.':'No usable pasted item. Using the equipped item in the selected slot.');
    }catch(err){blockedReason='Trade handoff unavailable · '+err.message;say(blockedReason)}
    finally{busy=false;setMode(nextMode);if(owns(P().filters))pull(P().filters);}
  }
  function appraised(record){
    if(!active)return false;
    if(record.demo||record.match?.error)restoreEquippedDraft();
    selectSource(record,'appraise');
    return true;
  }
  globalThis.CompendiumWorkspace=Object.freeze({
    appraised,
    isAppraising(){return active&&mode!=='trade';},
    openItemFilters(){
      if(!active)return false;
      selectSource(current,'trade');
      return true;
    },
    acceptItem(item){
      if(!active){
        if(separateTabs||!['home','app','search'].includes(tab))return false;
        enter();
      }
      $('rawApp').value=item.raw;
      appraise(false,item);
      return true;
    }
  });
  if(tab==='app'||tab==='search')enter(tab==='app'?'appraise':'trade');else updateNav();
})();
