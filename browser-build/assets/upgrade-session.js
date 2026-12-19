// Appraisal upgrade controller. Trade filters remain owned by the existing editor.
(()=>{
'use strict';
const core=window.UpgradeCore, ui=window.UpgradeUI, mount=document.getElementById('upgradeApp'), home=document.getElementById('upgradeHome');
if(!core||!ui||!home||!mount)return;
const labels={ring1:'Ring 1',ring2:'Ring 2',amulet:'Amulet'};
const slots=Object.keys(labels), res=['fire','cold','lightning'], attr=['str','dex','int'];
const fixedPrice=['exalted','equivalent','chaos','divine'];
const demoRaw=(name,life,regen,all,cold)=>`Item Class: Rings
Rarity: Rare
${name}
Ruby Ring
--------
Requires: Level 54
--------
Item Level: 78
--------
{ Implicit Modifier }
+25% to Fire Resistance
{ Prefix Modifier "Virile" (Tier: 1) — Life }
+${life} to maximum Life
{ Suffix Modifier "of the Rainbow" (Tier: 1) }
+${all}% to all Elemental Resistances
{ Suffix Modifier "of Euphoria" (Tier: 2) }
${regen}% increased Mana Regeneration Rate
{ Suffix Modifier "of the Ice" (Tier: 3) }
+${cold}% to Cold Resistance`;
const initial=()=>({active:false,sample:false,slot:'ring1',pasteTarget:null,current:null,baseline:null,notice:'',statDraft:null,tradeLinked:false,lastSearch:null,
  options:{priceMax:null,priceCurrency:'exalted',protectRes:false,protectAttributes:false,protectMana:false,manaFloor:null,baseMatch:'broad'},
  character:{resistances:{},attributes:{},attributeRequirements:{}}});
let state=initial(), controller;
const appraisal=document.getElementById('app'),workspace=appraisal.querySelector('.appraisal-workspace'),comparePanel=document.getElementById('appComparePanel');
function arrange(){
 if(state.active){if(mount.parentElement!==appraisal)appraisal.insertBefore(mount,workspace);appraisal.dataset.upgradeMode='true';}
 else{if(mount.parentElement!==comparePanel)comparePanel.append(mount);delete appraisal.dataset.upgradeMode;}
}
function render(){arrange();controller?.render();}
const real=()=>!state.sample;
const equipped=()=>state.baseline||(real()?P().gear[state.slot]:null)||null;
const activeDraft=()=>state.tradeLinked&&state.statDraft?getFilters():state.statDraft;
const shortlist=()=>P().upgradeShortlist??[];
const codeKey=k=>({'all-resistance':'allres','mana-regeneration':'manaRegen','mana-regen':'manaRegen','buyout':'price','priceMax':'price','budget':'price'})[k]||k;
const minValue=s=>s.min??s.value??s.floor??s.amount??null;
const entityNumber=(v,low=-1000,high=1e12)=>{if(v===''||v==null)return null;const n=Number(v);if(!Number.isFinite(n)||n<low||n>high)throw Error('Enter a number between '+low+' and '+high+'.');return n};
const cutPrice=(draft,max,currency)=>{draft.listingCap=makeDraftListingCap(currency,draft.listingCap?.min??null,max)};
function calc(candidate,baseline=equipped(),character=state.character){
 const cap=activeDraft()?.listingCap;
 const opts=cap?{...state.options,priceMax:cap.max,priceCurrency:cap.currency}:state.options;
 const char={...character,resistanceMode:'uncapped',confirmed:true};
 return core.compare({equipped:baseline,candidate,character:char,options:{
   resistanceFloors:opts.protectRes?{fire:75,cold:75,lightning:75}:{fire:null,cold:null,lightning:null},
   manaRegenFloor:opts.protectMana?opts.manaFloor??(Number.isFinite(baseline?.manaRegen)?baseline.manaRegen:null):undefined,
   protectAttributes:opts.protectAttributes,
   maxPrice:opts.priceMax==null?undefined:{amount:opts.priceMax,currency:opts.priceCurrency}
 }});
}
function decideSuggestions(comparison,f){
 const all=[...(comparison?.suggestions??[])];
 const normalize=s=>({...s,key:codeKey(s.key),min:minValue(s)});
 return all.map(normalize).map(s=>{
  if(s.key==='price')return {...s,min:null,max:f?.listingCap?.max??state.options.priceMax, checkedOnly:false};
  const active=f?.statRows?.find(r=>r.key===s.key&&T.wireRecord(r,f.category)&&!f.statGroups?.find(g=>g.id===r.group)?.disabled);
  return {...s,min:active?.min??s.min,max:active?.max??null,checkedOnly:!!f&&!active,applied:!!active};
 });
}
function stripBaseless(f){f.uniqueName=null;f.base='';return f;}
function defaultDraft(){
 const item=equipped(), opts=state.options;
 if(!item)throw Error('Paste an equipped ring or amulet first.');
 const f=stripBaseless(T.make(P(),state.slot,item,'compare'));
 f.context='Find My Next Upgrade · '+labels[state.slot]+' · '+item.name;
 f.statRows=[];
 f.statGroups=[];f.reqMin=null;f.level=null;f.budget=null;f.buyoutMin=null;
 f.locks={...f.locks,budget:false,level:false};
 cutPrice(f,opts.priceMax,opts.priceCurrency);
 if(opts.baseMatch==='exact'){
   if(item.rar==='Magic'&&item.base===item.name)throw Error('This item has an ambiguous base. Choose Broad or enter a verified base in Trade.');
   if(!item.base?.trim())throw Error('This item has no verified base. Choose Broad.');
   f.base=item.base;
 }
 for(const suggestion of (calc(null).suggestions??[])){
   const key=codeKey(suggestion.key);
   if(key!=='price'&&minValue(suggestion)!=null)resolveSuggestion(f,key,minValue(suggestion));
 }
 return f;
}
function resolveSuggestion(f,key,value){
 const entry=StatCatalog.entries.find(e=>e.key===key);
 const known=entry&&StatCatalog.resolve(entry,P(),f.category,'explicit')?.row;
 if(!known){if(entry)f.manual=[...new Set([...(f.manual||[]),entry.label+' — check on candidate; verified filter unavailable'])];return false}
 let existing=f.statRows.find(r=>r.id===known.id&&!r.group);
 if(existing)existing.min=value;
 else if(value!=null)f.statRows.push({key,label:entry.label+' (explicit)',kind:known.kind,id:known.id,min:value,max:null,original:null,lock:false});
 return true;
}
function updateDraft(fn){
 if(!state.statDraft)return;
 const previous=activeDraft(),draft=structuredClone(previous);fn(draft);T.validate(draft,{draft:true});
 if(state.tradeLinked&&real()){P().filters=draft;if(!persist()){P().filters=previous;throw Error('Filters could not be saved. Existing filters are unchanged.');}}
 state.statDraft=draft;
}
function activeView(){
 const draft=activeDraft(), options={...state.options};
 if(draft?.listingCap){options.priceMax=draft.listingCap.max??null;options.priceCurrency=draft.listingCap.currency;options.baseMatch=draft.base?'exact':'broad'}
 const compare=state.current?calc(state.current):null;
 const entries=real()?shortlist().filter(o=>o.slot===state.slot):[];
 const savedBase=entries.find(e=>e.baselineRaw);
 const commonBaseline=savedBase?C.parseItem(savedBase.baselineRaw):equipped();
 const useCharacter=commonBaseline?.raw&&commonBaseline.raw===equipped()?.raw?state.character:initial().character;
 const shortlistModel=entries.map(o=>{const candidate=C.parseItem(o.raw);return {...o,candidate,comparison:calc(candidate,commonBaseline,useCharacter)}});
 let plan=null;try{if(draft)plan=T.queryPlan(draft)}catch{}
 return {active:state.active,sample:state.sample,slot:state.slot,slots:slots.map(id=>({id,label:labels[id],item:real()?P().gear[id]:null})),
  equipped:equipped(),candidate:state.current,options,character:state.character,checkedOnly:state.checkedOnly,suggestions:decideSuggestions(compare??calc(null),draft),
  comparison:compare,shortlistView:entries.some(e=>e.id===state.shortlistView)?state.shortlistView:null,shortlistBaseline:commonBaseline?.name||null,shortlist:shortlistModel,experimentalTrade,plainTradeHref,shortlistTotal:real()?shortlist().length:0,notice:state.notice,pasteTarget:state.pasteTarget,
  priceOptions:fixedPrice.map(id=>({id,label:T.priceLabels[id]})),tradeCount:plan?.count,exclusions:plan?.excluded??[],
  canSave:real()&&!!state.current&&!!equipped()&&shortlist().length<3,canEquip:real()&&!!state.current};
}
function show(text,tone=''){state.notice={text,tone};render()}
function readyPaste(target){
 state.pasteTarget=target;show(target==='equipped'?'Paste the equipped '+labels[state.slot].toLowerCase()+' here (Ctrl+V).':'Paste a candidate here (Ctrl+V).');
 document.querySelector('#upgradeApp [tabindex="-1"]')?.focus();
}
function reset(){state=initial();render()}
function begin(){
 if(!state.active||state.sample){reset();state.active=true;const first=slots.find(k=>P().gear[k]?.raw);if(first)state.slot=first;}
 navigate('app');if(!equipped()){readyPaste('equipped');return;}state.pasteTarget='candidate';render();
}
function routePaste(item){
 if(!state.active)return false;
 if(!C.compatible(item,'ring1')&&!C.compatible(item,'amulet')){reset();return false;}
 try{
   if(state.sample)throw Error('This is a practice example. Start a real comparison before pasting your own item.');
   if(item.unknown)throw Error('Identify the item before comparing it.');
   if(!C.compatible(item,state.slot))throw Error('This item does not match '+labels[state.slot]+'. Choose a ring or amulet slot that matches it.');
   if(state.pasteTarget==='equipped'||!equipped()){
     state.baseline=item;state.current=null;state.pasteTarget='candidate';state.lastSearch=null;
     state.character=initial().character;show('Equipped baseline set for this comparison only. Paste a candidate when ready.','good');
   }else{
     state.current=item;state.pasteTarget='candidate';show('Candidate ready. Your equipped item is unchanged.','good');
   }
 }catch(e){show(e.message,'error')}
 return true;
}
function configure(key,value){
 if(key==='shortlistView'){state.shortlistView=value;return;}
 if(key==='checkedOnly'){state.checkedOnly=!!value;return;}
 if(key==='slot'){
   if(!real())return;
   if(!slots.includes(value)||value===state.slot)return;
   state.slot=value;state.current=null;state.baseline=null;state.lastSearch=null;
   if(activeDraft())show('Slot changed. Your existing Trade edits were kept; review category and base in Trade.');
   state.pasteTarget=equipped()?'candidate':'equipped';return;
 }
 if(!Object.hasOwn(state.options,key))return;
 if(key==='priceMax'||key==='manaFloor')value=entityNumber(value,0);
 if(key==='priceCurrency'&&!fixedPrice.includes(value)||key==='baseMatch'&&!['broad','exact'].includes(value))return;
 if(key==='priceMax')updateDraft(f=>cutPrice(f,value,f.listingCap?.currency??state.options.priceCurrency));
 if(key==='priceCurrency')updateDraft(f=>{f.listingCap=makeDraftListingCap(value,null,null);state.options.priceMax=null});
 if(key==='baseMatch')updateDraft(f=>{
   if(value==='exact'){
     const item=equipped();if(!item?.base||item.rar==='Magic'&&item.base===item.name||!C.compatible(item,state.slot)||T.category(item,state.slot)!==f.category)throw Error('The selected base is not verified for this Trade category.');
     f.base=item.base;
   }else f.base='';
 });
 state.options[key]=value;
}
function saveCandidate(){
 if(!real()||!equipped()||!state.current)throw Error('Paste a real candidate first.');
 const saved=state.lastSearch??searchSnapshot(activeDraft()||defaultDraft(),null);
 const rows=shortlist();
 if(rows.length>=3)throw Error('Your shortlist is full. Remove one item first.');
 const raw=state.current.raw,entry={id:uid(),raw,baselineRaw:rows.find(o=>o.slot===state.slot&&o.baselineRaw)?.baselineRaw||equipped().raw||null,slot:state.slot,price:state.current.price??null,...structuredClone(saved)};
 if(rows.some(x=>x.slot===entry.slot&&x.raw===raw&&x.url===entry.url&&JSON.stringify(x.draft)===JSON.stringify(entry.draft)))throw Error('This candidate is already saved for this slot and search.');
 P().upgradeShortlist=[...rows,entry];
 if(!persist()){P().upgradeShortlist=rows;throw Error('Could not save the shortlist.');}
 show(entry.url?'Candidate and experimental Trade link saved.':'Candidate and manual Trade filters saved.','good');
}
function rememberSearch(f,url){
 if(!state.active||!real()||!state.tradeLinked||state.statDraft==null)return;
 state.lastSearch=searchSnapshot(f,url);
}
function searchSnapshot(f,url){
 const q=T.queryPlan(f);
 return {query:structuredClone(q.query),draft:structuredClone(f),url,league:f.league,date:new Date().toISOString()};
}
function action(type,data={}){
 try{
  switch(type){
   case 'begin':begin();return;
   case 'end':reset();return;
   case 'sample': {
     reset();state.sample=true;state.active=true;
     state.baseline=C.parseItem(demoRaw('Mind Spiral (Demo)',133,42,14,17));
     state.current=C.parseItem(demoRaw('Rune Loop (Demo)',145,35,14,28));
     state.options={...state.options,priceMax:40,protectRes:true,protectMana:true,manaFloor:42};
     state.character.resistances={fire:86,cold:92,lightning:82};navigate('app');show('Practice example. No profile or shortlist changes.');return;
   }
   case 'focusPaste':if(state.active&&tab==='app'){readyPaste(state.pasteTarget||'candidate');return;}reset();navigate('app');$('app').querySelector('h1')?.setAttribute('tabindex','-1');$('app').querySelector('h1')?.focus();status('Copy an item in game, then press Ctrl+V here.');return;
   case 'setEquipped':readyPaste('equipped');return;
   case 'setCandidate':readyPaste('candidate');return;
   case 'configure':configure(data.key,data.value);break;
   case 'baseline':{
     const allowed=data.kind==='resistances'?res:attr;
     if(!['resistances','attributes','attributeRequirements'].includes(data.kind)||!allowed.includes(data.key))return;
     state.character[data.kind][data.key]=entityNumber(data.value,data.kind==='resistances'?-1000:0,10000);break;
   }
   case 'applySuggestion':
   case 'suggestionBound':{
     if(!equipped())throw Error('Set an equipped baseline first.');
     if(!state.statDraft)state.statDraft=defaultDraft();
     const s=activeView().suggestions.find(x=>x.key===data.key);if(!s)return;
     if(s.key==='price'){if(type==='suggestionBound')configure('priceMax',data.value);break;}
     updateDraft(f=>{if(!resolveSuggestion(f,s.key,type==='suggestionBound'?entityNumber(data.value,0):s.min))throw Error('This stat is checked on the candidate only.');});
     break;
   }
   case 'editTrade':{
     if(!real())throw Error('Start a real comparison to edit Trade filters.');
     if(!state.statDraft)state.statDraft=defaultDraft();
     if(!state.tradeLinked){const previous=P().filters;P().filters=structuredClone(state.statDraft);if(!persist()){P().filters=previous;throw Error('Could not save the Trade draft.');}state.tradeLinked=true;}
     tradeRevealOnRender=new Set(['type_filters','trade_filters','req_filters','stats']);
     clearSuggestion();navigate('search');return;
   }
   case 'toggleExperimental':if(!state.sample)setExperimentalTrade(data.value);return;
   case 'copyFilters':{
     if(!real())return;
     const f=activeDraft()||defaultDraft(),text=filterText(f);
     state.lastSearch=searchSnapshot(f,null);
     copy(text);return;
   }
   case 'openExperimental':{
     if(!real())return;
     requireExperimentalTrade();
     const f=activeDraft()||defaultDraft(),url=T.url(f);
     state.lastSearch=searchSnapshot(f,url);
     window.open(url,'_blank','noopener,noreferrer');return;
   }
   case 'copySavedFilters':{
     const row=shortlist().find(r=>r.id===data.id);
     if(row)copy(filterText(row.draft));
     return;
   }
   case 'backToUpgrade':navigate('app');return;
   case 'saveCandidate':saveCandidate();return;
   case 'removeCandidate':{
     const previous=shortlist();P().upgradeShortlist=previous.filter(x=>x.id!==data.id);
     if(!persist()){P().upgradeShortlist=previous;throw Error('Could not change the shortlist.');}
     break;
   }
   case 'editSaved':{
     const row=shortlist().find(x=>x.id===data.id);if(!row)throw Error('Saved search not found.');
     if(state.tradeLinked&&!confirm('Open a copy of this saved search in Trade? It replaces the current editor draft, not the saved shortlist entry.'))return;
     const previous=P().filters,next=structuredClone(row.draft);T.validate(next,{draft:true});
     P().filters=next;
     if(!persist()){P().filters=previous;throw Error('Could not restore a copy of this search.');}
     state.statDraft=next;state.tradeLinked=true;state.lastSearch=null;
     tradeRevealOnRender=new Set(['type_filters','trade_filters','req_filters','stats']);navigate('search');return;
   }
   case 'equip':{
     const x=state.current;
     if(!real()||!x||!C.compatible(x,state.slot))throw Error('Paste a matching real candidate first.');
     if(!confirm('Equip '+x.name+' in '+labels[state.slot]+' in this profile? This does not change your in-game equipment.'))return;
     const gear=P().gear,old=gear[state.slot];gear[state.slot]=x;
     if(!persist()){if(old)gear[state.slot]=old;else delete gear[state.slot];throw Error('Could not save the equipment change.');}
     state.baseline=null;state.current=null;state.character=initial().character;state.lastSearch=null;
     header();refreshSlots();paintAppCharacter();show('Equipped in this browser profile. Re-enter current character totals for the next comparison.','good');return;
   }
   default:return;
  }
  render();
 }catch(e){show(e.message,'error')}
}
controller=ui.mount({home,app:mount},{get:activeView,action});
const back=document.getElementById('upgradeBackTrade');
if(back)back.onclick=()=>action('backToUpgrade');
window.UpgradeSession={routePaste,rememberSearch,reset,render:()=>{if(back)back.hidden=!(state.active&&state.tradeLinked);render()},onDirectTradePaste:reset};
document.getElementById('upgradeHomeLegacy').hidden=true;
window.UpgradeSession.render();
})();
