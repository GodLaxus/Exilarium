/* Upgrade mode presentation. The host owns parsing, drafts, trade links, and writes. */
(function(global){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(v):'Not checked';
 const signed=v=>typeof v==='number'&&Number.isFinite(v)?(v>0?'+':'')+number(v):'';
 const field=(key,label,value,attrs='')=>'<label>'+esc(label)+'<input type="number" min="0" step="any" '+attrs+' data-up-config="'+key+'" value="'+esc(value)+'"></label>';
 const checked=v=>v?' checked':'';
 const protect=(key,label,value)=>'<label class="up-checkbox"><input type="checkbox" data-up-config="'+key+'"'+checked(value)+'>'+esc(label)+'</label>';
 const select=(key,label,options,value)=>'<label>'+esc(label)+'<select data-up-config="'+key+'">'+options.map(([k,t])=>'<option value="'+esc(k)+'"'+(k===value?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
 const btn=(key,label,{primary=false,disabled=false,id=null}={})=>'<button type="button" data-up-action="'+esc(key)+'"'+(id!==null?' data-up-id="'+esc(id)+'"':'')+(disabled?' disabled':'')+(primary?' class="primary"':'')+'>'+esc(label)+'</button>';
 const title=item=>item?.name||item?.base||'No item pasted';
 const prepast='Hover the item in PoE 2 and press Ctrl+Alt+C. Switch here and press Ctrl+V or Shift+Insert.';
 function errors(items){
   const rows=(Array.isArray(items)?items:[]).map(x=>typeof x==='string'?x:x?.message||x?.detail||x?.label).filter(Boolean);
   return rows.length?'<ul>'+rows.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
 }
 function summaryTable(rows,{before="Equipped",after="Candidate"}={}){
   if(!Array.isArray(rows)||!rows.length)return '';
   return '<div class="up-table-scroll"><table><thead><tr><th scope="col">Stat</th><th scope="col">'+esc(before)+'</th><th scope="col">'+esc(after)+'</th><th scope="col">Change</th></tr></thead><tbody>'+
    rows.map(r=>'<tr><th scope="row">'+esc(r.label||r.key)+'</th><td>'+esc(number(r.before))+'</td><td>'+esc(number(r.after))+'</td><td>'+esc(signed(r.delta)||'—')+'</td></tr>').join('')+
    '</tbody></table></div>';
 }
 function notice(s){
   const v=typeof s.notice==='string'?{text:s.notice}:s.notice;
   const text=v?.text||v?.message||'';
   return '<p class="up-notice'+(['error','bad'].includes(v?.tone)?' is-break':'')+'" role="status"'+(!text?' hidden':'')+'>'+esc(text)+'</p>';
 }
 function home(s){
   return '<article class="panel up-panel"><p class="up-kicker">Upgrade mode</p><h2>Find a gear upgrade</h2>'+
     '<p>Appraise an item or compare a replacement against the gear you’re wearing.</p>'+
     '<p class="field-hint">'+prepast+'</p><div class="up-actions">'+btn('focusPaste','Paste an item',{primary:true})+btn('sample','Try sample')+btn('begin','Compare an upgrade →')+'</div></article>';
 }
 function baseline(s){
   const c=s.character||{},o=s.options||{};
   const names=[['str','Strength'],['dex','Dexterity'],['int','Intelligence']];
   const rows=(keys,values,kind)=>keys.map(([k,t])=>'<label>'+esc(t)+'<input type="number" '+(kind==='resistances'?'':'min="0" ')+'step="any" data-up-baseline="'+kind+'" data-up-key="'+k+'" value="'+esc(values?.[k])+'" placeholder="Not checked"></label>').join('');
   return '<div class="up-fields up-protections">'+protect('protectRes','Keep elemental resistances capped',o.protectRes)+protect('protectAttributes','Keep attribute requirements met',o.protectAttributes)+protect('protectMana','Preserve mana sustain',o.protectMana)+'</div>'+
    (o.protectRes?'<p class="field-hint">Enter uncapped totals from your equipped setup. A capped-only display cannot confirm overcap.</p><div class="up-fields">'+rows([['fire','Fire resistance (%)'],['cold','Cold resistance (%)'],['lightning','Lightning resistance (%)']],c.resistances,'resistances')+'</div>':'')+
    (o.protectAttributes?'<p class="field-hint">Enter your current totals and the highest requirement of your other equipped gear or skills. Use 0 only if there is no requirement.</p><div class="up-fields">'+rows(names,c.attributes,'attributes')+'</div><div class="up-fields">'+rows(names.map(([k,t])=>[k,'Keep at least '+t]),c.attributeRequirements,'attributeRequirements')+'</div>':'')+
    (o.protectMana?'<div class="up-fields">'+field('manaFloor','Minimum item mana regeneration (%)',o.manaFloor,'placeholder="Use equipped roll if known"')+'</div><p class="field-hint">This protects an item stat, not character mana sustain.</p>':'');
 }
 function comparison(s){
   const c=s.comparison;
   if(!s.equipped||!s.candidate||!c)return '';
   const broken=c.state==='breaks'||!!c.breaks?.length;
   const noChecks=!s.options?.protectRes&&!s.options?.protectAttributes&&!s.options?.protectMana&&s.options?.priceMax==null;
   const uncertain=!broken&&(noChecks||c.state!=='meets'||!!c.unknowns?.length);
   const tone=broken?'break':uncertain?'unknown':'meet';
   return '<section class="up-comparison"><h3>Equipped → Candidate</h3><p class="up-outcome is-'+tone+'" role="status">'+
    (broken?'Breaks a constraint':uncertain?'Not enough information':'Meets checked constraints')+'</p>'+
    protect('checkedOnly','Show checked constraints only',s.checkedOnly)+errors(c.breaks)+(noChecks?'<p class="field-hint">No protections selected. Item changes are still shown below.</p>':'')+(s.checkedOnly?'':errors(c.unknowns))+
    (c.projection?.length?'<details data-up-details="projection"><summary>Projected character totals</summary>'+summaryTable(c.projection,{before:'Before',after:'After swap'})+'</details>':'')+
    '<details data-up-details="changes" open><summary>Item gains and losses</summary>'+(summaryTable((c.itemChanges||[]).filter(r=>r.delta!==null&&r.delta!==0))||'<p class="field-hint">No measurable item changes.</p>')+'</details>'+
    '<div class="up-actions">'+btn('saveCandidate','Save candidate',{disabled:!!s.sample||s.canSave===false})+
    btn('equip','Equip in profile',{primary:true,disabled:!!s.sample||broken||s.canEquip===false})+'</div></section>';
 }
 function shortlist(s){
   const items=Array.isArray(s.shortlist)?s.shortlist:[];
   if(!items.length)return '<p class="field-hint">No saved candidates for this slot. Paste and save a candidate to keep it with your filters. The three spaces are shared across slots.</p>';
   const delta=(r,k)=>{const x=r.comparison?.itemChanges?.find(o=>o.key===k);return x?.delta==null?'Not checked':signed(x.delta);};
   const group=(r,keys)=>keys.map(k=>delta(r,k)).join(' / ');
   const matrix='<div class="up-table-scroll up-shortlist-matrix"><table><caption>Saved candidate comparison</caption><thead><tr><th scope="col">Check</th>'+items.map(r=>'<th scope="col">'+esc(r.name||r.candidate?.name||r.item?.name||'Candidate')+'</th>').join('')+'</tr></thead><tbody>'+
    [['Constraint check',r=>r.comparison?.outcome||r.outcome||'Not checked'],['Asking price',r=>r.price?.amount!=null?number(r.price.amount)+' '+r.price.currency:'Not checked'],['Life Δ',r=>delta(r,'life')],['Fire / Cold / Lightning Δ',r=>group(r,['fire','cold','lightning'])],['Str / Dex / Int Δ',r=>group(r,['str','dex','int'])],['Mana / Regen Δ',r=>group(r,['mana','manaRegen'])],['League',r=>r.league||'Not recorded'],['Saved date',r=>r.date||r.savedAt||'Not recorded']].map(([label,get])=>'<tr><th scope="row">'+label+'</th>'+items.map(r=>'<td>'+esc(get(r))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   return '<p class="field-hint">Compared with '+esc(s.shortlistBaseline||'the same equipped slot')+'. Saved filters can be copied for manual entry.</p>'+matrix+
    (items.length>1?'<div class="up-shortlist-picker">'+select('shortlistView','Saved candidate',items.map(r=>[r.id,r.candidate?.name||'Candidate']),s.shortlistView||items[0].id)+'</div>':'')+'<ul class="up-shortlist up-saved-cards">'+items.map(r=>{
    const id=r.id,name=r.name||r.item?.name||r.candidate?.name||'Saved candidate',url=s.experimentalTrade&&r.url&&validSavedPrefilled(r.url,r.league)?r.url:null;
    const amt=r.price?.amount??r.askingPrice?.amount,unit=r.price?.currency??r.askingPrice?.currency;
    const savedDate=String(r.date||r.savedAt||'');
    const statusText=r.outcome||r.status||r.comparison?.outcome;
    return '<li class="'+(id===(s.shortlistView||items[0].id)?'up-saved-selected':'')+'"><div><strong>'+esc(name)+'</strong>'+
     (amt!=null?'<small>Asking price: '+esc(number(amt))+' '+esc(unit)+'</small>':'')+
     (r.league?'<small>League: '+esc(r.league)+'</small>':'')+(savedDate?'<small>Saved: <time datetime="'+esc(savedDate)+'">'+esc(savedDate)+'</time></small>':'')+
     (typeof statusText==='string'?'<small>'+esc(statusText)+'</small>':'')+'<small>Life Δ '+esc(delta(r,'life'))+' · Mana regen Δ '+esc(delta(r,'manaRegen'))+'</small>'+'</div><div class="up-actions">'+
     btn('copySavedFilters','Copy saved filters',{id})+
     (url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Reopen experimental Trade link <span class="up-sr">(opens in new tab)</span></a>':'')+
     btn('editSaved','Edit a copy',{id})+btn('removeCandidate','Remove',{id})+'</div></li>';
   }).join('')+'</ul>';
 }
 function suggestions(s){
   const list=Array.isArray(s.suggestions)?s.suggestions:s.comparison?.suggestions;
   if(!list?.length)return '';
   return '<details data-up-details="suggestions"><summary>Suggested Trade filters</summary><ul class="up-shortlist">'+list.map(x=>
    '<li><div><strong>'+esc(x.label||x.key)+'</strong><small>'+esc(x.reason)+'</small>'+(x.checkedOnly?'<small>Checked on candidate only</small>':'')+'</div>'+
    (x.key&&['allres','manaRegen','price'].includes(x.key)?'<label class="up-suggestion-bound">'+(x.key==='price'?'Maximum':'Minimum')+
    '<input type="number" min="0" step="any" data-up-suggestion="'+esc(x.key)+'" value="'+esc(x.min??x.max)+'" placeholder="Not set"></label>'+
    btn('applySuggestion',x.applied?'Applied':x.checkedOnly?'Apply to Trade':'Apply suggestion',{id:x.key,disabled:x.applied}):'')+'</li>').join('')+'</ul></details>';
 }
 function app(s){
   if(!s.active)return '<article class="panel up-panel"><div class="up-actions"><p class="field-hint">Shopping for an upgrade rather than pricing a find?</p>'+btn('begin','Use Upgrade mode')+'</div></article>';
   const o=s.options||{},slots=Array.isArray(s.slots)?s.slots:[],price=o.priceCurrency||'exalted';
   const pasteLabel=s.pasteTarget==='candidate'||s.equipped?'Paste candidate item':'Paste equipped item';
   return '<article class="panel up-panel" tabindex="-1"><div class="up-title"><div><p class="up-kicker">Upgrade mode</p><h2>Compare an upgrade</h2></div>'+
    '<div class="up-actions">'+(s.sample?'<span class="up-outcome is-unknown">Sample · cannot be saved</span>':'')+btn('end','Close Upgrade mode')+'</div></div>'+notice(s)+
    '<div class="up-compare-grid"><div class="up-items"><div><h3>Equipped</h3><p>'+esc(title(s.equipped))+'</p>'+btn('setEquipped',s.equipped?'Replace equipped baseline':'Paste equipped item')+
    '</div><div><h3>Candidate</h3><p>'+esc(title(s.candidate))+'</p>'+btn('setCandidate',s.candidate?'Replace candidate':'Paste candidate item')+'</div></div>'+
    '<div class="up-fields">'+select('slot','Equipped slot',slots.map(x=>[x.id,(x.label||x.id)+(x.item?.name?' · '+x.item.name:'')]),s.slot)+
    field('priceMax','Max buyout (optional)',o.priceMax,'placeholder="No cap"')+
    select('priceCurrency','Buyout currency',[['exalted','Exalted Orb'],['chaos','Chaos Orb'],['divine','Divine Orb'],['equivalent','Exalted equivalent']],price)+
    select('baseMatch','Search scope',[['broad','Any matching item class'],['exact','Exact base']],o.baseMatch||'broad')+'</div></div>'+
    '<p class="field-hint">'+prepast+'</p>'+btn('focusPaste',pasteLabel)+baseline(s)+suggestions(s)+
    '<div class="up-actions">'+btn('copyFilters','Copy filters',{primary:true,disabled:!s.equipped||!!s.sample})+
    '<a href="'+esc(s.plainTradeHref)+'" target="_blank" rel="noopener noreferrer">Open official PoE 2 Trade</a>'+
    btn('editTrade','Edit all filters',{disabled:!s.equipped||!!s.sample})+'</div>'+
    '<p class="field-hint">Enter copied filters on official Trade. The plain link does not apply them.</p>'+
    (!s.sample?'<label class="up-checkbox"><input type="checkbox" data-up-experimental'+checked(s.experimentalTrade)+'>Enable experimental prefilled Trade links (unofficial, this page session only)</label>':'')+
    (!s.sample&&s.experimentalTrade?btn('openExperimental','Open experimental prefilled Trade',{disabled:!s.equipped}):'')+
    (Number.isSafeInteger(s.tradeCount)?'<p class="field-hint">'+s.tradeCount+' filters in the outgoing Trade query.</p>':'')+
    (s.exclusions?.length?'<details data-up-details="exclusions"><summary>Not sent to Trade ('+s.exclusions.length+')</summary>'+errors(s.exclusions)+'</details>':'')+
    comparison(s)+'<details data-up-details="shortlist"><summary>Shortlist · '+(s.shortlistTotal??s.shortlist?.length??0)+' of 3</summary>'+shortlist(s)+'</details></article>';
 }
 function mount({home:homeNode,app:appNode},{get,action}){
   if(typeof get!=='function'||typeof action!=='function')throw TypeError('UpgradeUI requires state and action functions');
   const roots=[[homeNode,home],[appNode,app]].filter(([el])=>el);
   const selector='[data-up-action],[data-up-config],[data-up-baseline],[data-up-suggestion],[data-up-experimental]';
   function render(){
     const s=get()||{};
     for(const [el,draw] of roots){
       const active=el.contains(document.activeElement)?document.activeElement:null;
       const restore=active?.matches(selector)?[...active.attributes].filter(a=>a.name.startsWith('data-up-')).map(a=>'['+a.name+'="'+CSS.escape(a.value)+'"]').join(''):'';
       const oldDetails=new Map(Array.from(el.querySelectorAll('[data-up-details]'),d=>[d.dataset.upDetails,d.open]));
       el.innerHTML=draw(s);
       for(const d of el.querySelectorAll('[data-up-details]'))if(oldDetails.has(d.dataset.upDetails))d.open=oldDetails.get(d.dataset.upDetails);
       if(restore)el.querySelector(restore)?.focus({preventScroll:true});
     }
   }
   for(const [el] of roots){
     el.addEventListener('click',e=>{
       const b=e.target.closest?.('[data-up-action]');
       if(!b||!el.contains(b)||b.disabled)return;
       action(b.dataset.upAction,b.dataset.upId?(b.dataset.upAction==='applySuggestion'?{key:b.dataset.upId}:{id:b.dataset.upId}):{});
     });
     el.addEventListener('change',e=>{
       const i=e.target;
       if(i.matches?.("[data-up-experimental]")){action("toggleExperimental",{value:i.checked});return;}
       if(!i.matches?.('[data-up-config],[data-up-baseline],[data-up-suggestion]')||i.validity?.badInput)return;
       const value=i.type==='checkbox'?i.checked:i.type==='number'?(i.value===''?null:i.valueAsNumber):i.value;
       if(typeof value==='number'&&!Number.isFinite(value))return;
       if(i.dataset.upConfig)action('configure',{key:i.dataset.upConfig,value});
       else if(i.dataset.upSuggestion)action('suggestionBound',{key:i.dataset.upSuggestion,value});
       else action('baseline',{kind:i.dataset.upBaseline,key:i.dataset.upKey,value});
     });
   }
   render();return {render};
 }
 global.UpgradeUI=Object.freeze({mount});
})(window);
