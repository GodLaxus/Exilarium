'use strict';
// Exercise actual UI handlers with minimal form-control doubles. This is not a browser/DOM render.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]),ui=scripts.at(-1);
const ctx=vm.createContext({console,TextEncoder,TextDecoder,Blob,DecompressionStream,atob,btoa,structuredClone,URL});
for(const code of scripts.slice(0,-1))vm.runInContext(code,ctx);
const block=(start,end)=>{let a=ui.indexOf(start),b=ui.indexOf(end,a);assert.ok(a>=0&&b>a,start);return ui.slice(a,b)};
const fixture=JSON.parse(fs.readFileSync('scripts/fixtures/legacy-profile.json','utf8'));
ctx.fixture=fixture;
vm.runInContext(`
let state=structuredClone(fixture),pendingFilter=null,notice='',saved=null;
const P=()=>state.profiles[state.active],R=C.round,F=x=>String(x??'—'),E=x=>String(x??''),S=F;
const elements={};const $=id=>elements[id]||(elements[id]={value:'',checked:false,disabled:false,textContent:'',innerHTML:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]},focus(){}});
const val=id=>$(id).value===''?null:Number($(id).value),readNonnegative=id=>{let n=val(id);if(n!==null&&(!Number.isFinite(n)||n<0))throw Error('Enter a nonnegative number.');return n};
const status=m=>notice=m,save=m=>{notice=m;saved=structuredClone(state)},persist=()=>{saved=structuredClone(state);return true};const localStorage={data:{},getItem(k){return this.data[k]??null},setItem(k,v){this.data[k]=String(v)}};
const renderFilters=()=>{let f=getFilters();for(let id of ['category','league','rarity','corrupt','base','priceCurrency'])$('f'+id).value=f[id]||'';for(let k of visibleFilterKeys(f)){$('f_'+k).value=f[k]??'';$('lock_'+k).checked=!!f.locks[k];$('max_'+k).value=f.max?.[k]??''}for(let [i,r] of (f.statRows||[]).entries()){$('stat_'+i).value=r.min??'';$('statmax_'+i).value=r.max??'';$('statlock_'+i).checked=!!r.lock}$('strategy').value=f.strategy;$('targetLow').value=f.low;$('targetHigh').value=f.high;clearTradePreflight();renderHandoff(f);};
${block('const filterLabels=','function renderFilters()')}
${block('function readFilters(','function filterText(')}
let selectedSlot="main",navigated="";const navigate=tab=>{navigated=tab;if(tab==="search")renderFilters()},renderGear=()=>{},refreshSlots=()=>{};
${block("$('equip').onclick","$('unequip').onclick")}
${block("$('gearSearch').onclick","$('saveSheet').onclick")}
const experimentalTrade=true,requireExperimentalTrade=()=>{};let allowRestricted=false,opened=[],prompts=[],blockPopup=false,copied=null;const confirm=msg=>{prompts.push(msg);return allowRestricted},window={open:(...args)=>{if(blockPopup)throw Error('Popup blocked');opened.push(args);return null}},copy=url=>{copied=url};
${block('function tradeLaunchError(e)',"$('backToApp').onclick")}
${block("$('copyTradeLink').onclick","$('learnMod').onclick")}

${block('function searchLabel(','$(\'filtersSave\').onclick')}
${block("$('recommend').onclick","$('saveSearch').onclick")}
${block("$('filterImport').onclick","function gearFindUpgrades(")}
${block("function gearFindUpgrades(","// Link creation")}
${block("function communityRateStatus()","const originalPrefs=")}
${block("function rateProvenance(","function currencyRate(")}
const renderPrefs=()=>communityRateStatus(),wLabels=Object.fromEntries(['ex','chaos','divine','gold','chaosRate','divineRate','budget','reserve','warn'].map(k=>[k,k]));
${block('function walletDraft()','function walletPreview()')}
const walletPreview=()=>{};
${block("$('walletFields').oninput","$('weights').oninput")}
const economyItemLabel=()=>'',economyCurrencyItem=id=>({id}),currentArtworkLeague=()=>''; // DOM artwork is covered by browser regressions.
${block("// Economy source preview —","$('supportCompendium').onclick")}
`,ctx);
const run=s=>vm.runInContext(s,ctx),plain=s=>JSON.parse(JSON.stringify(run(s)));
let total=0;const test=(name,cb)=>{cb();total++;console.log('PASS '+name)};
run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:250,crit:15,aps:1.75,budget:40,level:67,statRows:[],manual:[],max:{},locks:{pdps:true,crit:true,level:true,budget:true}};renderFilters()");
test('Actual UI apply changes precisely one field and undo restores it',()=>{
 run("$('observed').value='0';$('recommend').onclick()");
 assert.equal(run('pendingFilter.key'),'aps');let before=plain('P().filters');
 run("$('applyFilter').onclick()");const after=plain('P().filters');assert.equal(after.aps,1.65);assert.deepEqual({...after,aps:before.aps},before);
 run("$('undoFilter').onclick()");assert.deepEqual(plain('P().filters'),before)
});
test('Suggestion rejected after manual edit; no stale apply',()=>{
 run("$('observed').value='500';$('recommend').onclick();$('f_aps').value='1.9';$('applyFilter').onclick()");
 assert.match(run('notice'),/Criteria changed/);assert.equal(run('P().history.length'),0);assert.equal(run('P().filters.aps'),1.9)
});
test('Count attributed only when applied criteria are identical',()=>{
 run("$('observed').value='500';$('recommend').onclick();$('applyFilter').onclick();$('observed').value='100';$('recommend').onclick()");
 assert.equal(run('P().history.at(-1).next'),100);
 run("$('observed').value='500';$('recommend').onclick();$('applyFilter').onclick();$('f_aps').value='3';$('observed').value='100';$('recommend').onclick()");
 assert.match(run('P().history.at(-1).note'),/not attributable/);
 run("$('undoFilter').onclick()");assert.match(run('notice'),/overwrite edits/);assert.equal(run('P().filters.aps'),3)
});
test('Filter paste respects direction, locked fields and unsupported modifiers',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:250,crit:15,aps:1.75,budget:40,level:67,statRows:[],manual:[],max:{},locks:{pdps:true,level:true,budget:true}};renderFilters()");
 ctx.importText='Physical DPS min 100\nCritical Chance min 20\nAttacks per Second max 3\nLevel min 10\nExalted Orb Equivalent max 100\n# to Maximum Darkness 7';
 run("$('filterPaste').value=importText;$('filterImport').onclick()");
 assert.equal(run('P().filters.pdps'),250);assert.equal(run('P().filters.crit'),20);assert.equal(run('P().filters.aps'),1.75);assert.equal(run('P().filters.level'),67);assert.equal(run('P().filters.budget'),40);assert.match(run("$('filterImportNote').textContent"),/Skipped/);
});
test('Valid rate snapshot source/date, invalid date rejection and provenance retention',()=>{
 const importRate=(observed,divineRate)=>{ctx.input=JSON.stringify({schema:'exilarium-rates-v1',observed,chaosRate:9,divineRate});run("$('rateSnapshot').value=input;$('rateImport').onclick()")};
 importRate('2025-02-28',222);assert.equal(run('P().wallet.divineRate'),222);assert.match(run("$('rateSource').textContent"),/Imported snapshot/);
 let old=plain('P().wallet');importRate('2025-02-30',333);assert.deepEqual(plain('P().wallet'),old);
 run("for(let k in wLabels)$('w_'+k).value=P().wallet[k]??'';$('rateDate').value=P().wallet.rateDate;$('w_ex').value='101';$('saveWallet').onclick()");
 assert.equal(run('P().wallet.rateSource'),'Public snapshot (user supplied)');
 run("$('w_warn').value='101';$('saveWallet').onclick()");assert.match(run('notice'),/Warning percentage/);assert.equal(run('P().wallet.rateSource'),'Public snapshot (user supplied)');
 run("$('w_warn').value='40';$('w_chaosRate').value='10';$('saveWallet').onclick()");assert.equal(run('P().wallet.rateSource'),undefined);assert.equal(run('P().wallet.chaosRate'),10);
});
test('Economy manual import, versioned cache, converter and profile isolation',()=>{
 run("$('ecoChaosRate').value='10';$('ecoDivineRate').value='240';$('ecoScrapRate').value='0.5';$('ecoRateDate').value='2025-02-28';$('ecoManualSave').onclick()");
 assert.equal(run('P().wallet.divineRate'),240);assert.equal(run('savedRateSnapshot().scrapRate'),0.5);
 assert.ok(run("localStorage.getItem('exilarium:0.4.1-alpha:rates')"));
 run("$('ecoConvertAmount').value='1';$('ecoConvertFrom').value='divine';$('ecoConvertTo').value='chaos';$('ecoConvertRun').onclick()");assert.match(run("$('ecoConvertOutput').textContent"),/24 chaos/);
 run("state.active='second'");assert.equal(run('savedRateSnapshot()'),null);run("state.active='old'");
 const before=plain('P().wallet');ctx.input='currency,ex_per_unit,observed\nchaos,15,2025-02-28\ndivine,300,2025-02-28';
 run("$('ecoRateSnapshot').value=input;$('ecoRateImport').onclick()");assert.equal(run('P().wallet.divineRate'),300);assert.equal(run('savedRateSnapshot().scrapRate'),null);
 assert.equal(run('P().wallet.ex'),before.ex);
});
test('Existing synthetic profile schema, notes, gear, ledger and second profile intact',()=>{
 assert.equal(run('state.schema'),3);assert.equal(run('P().notes'),'Legacy notes retained');assert.equal(run('P().gear.main.name'),'Example Dagger');assert.equal(run('P().ledger[0].costEx'),24);assert.deepEqual(plain('state.profiles.second'),fixture.profiles.second)
});
test('Native buyout selection requires confirmation and ignores missing rates',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:250,crit:15,aps:1.75,budget:40,level:67,statRows:[],manual:[],max:{}};renderFilters();P().filters=T.switchBudget(P().filters,'chaos',true);renderFilters();$('f_budget').value='3';P().wallet.chaosRate=0");
 assert.equal(run("T.query(readFilters()).filters.trade_filters.filters.price.option"),'chaos');assert.equal(run("T.query(readFilters()).filters.trade_filters.filters.price.max"),3);run("P().wallet.chaosRate=15");
});
test('Direct protected minimum edits and stale suggestions cannot bypass protections',()=>{
 run("P().protectedStats=['pdps'];P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:250,crit:15,aps:1.75,budget:40,statRows:[],manual:[],max:{}};renderFilters();$('f_pdps').value='200'");
 assert.throws(()=>run('readFilters()'),/Protected/);assert.equal(run('P().filters.pdps'),250);
 run("P().protectedStats=[];renderFilters();$('observed').value='0';$('recommend').onclick();P().protectedStats=['pdps'];$('applyFilter').onclick()");
 assert.match(run('notice'),/Protection or recommendation changed/);assert.equal(run('P().filters.pdps'),250);run("P().protectedStats=[]");
});
test('Malformed/duplicate pasted bounds never partially match',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:250,crit:15,aps:1.75,budget:40,statRows:[],manual:[],max:{}};renderFilters()");
 ctx.importText='Physical DPS min 100 max 200\nCritical Chance min 20\nCritical Chance min 22\nAttacks per Second min -2';
 run("$('filterPaste').value=importText;$('filterImport').onclick()");
 assert.equal(run('P().filters.pdps'),250);assert.equal(run('P().filters.crit'),15);assert.equal(run('P().filters.aps'),1.75);
 assert.match(run("$('filterImportNote').textContent"),/Skipped/);
});
test('Comparison paste accepts explicit lower/upper or upper-only bounds and rejects inverted ranges',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',mode:'compare',league:'Test',pdps:250,crit:null,aps:1.75,budget:null,level:null,statRows:[],max:{pdps:300},manual:[],locks:{}};renderFilters()");
 ctx.importText='Physical DPS min 225 max 275\nCritical Chance max 20';run("$('filterPaste').value=importText;$('filterImport').onclick()");
 assert.equal(run('P().filters.pdps'),225);assert.equal(run('P().filters.max.pdps'),275);assert.equal(run('P().filters.max.crit'),20);
 ctx.importText='Physical DPS min 300 max 100';run("$('filterPaste').value=importText;$('filterImport').onclick()");
 assert.match(run('notice'),/Minimum cannot exceed maximum/);assert.equal(run('P().filters.pdps'),225);assert.equal(run('P().filters.max.pdps'),275);
});
test('Zero results with setup blockers do not relax item filters',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:154.44,crit:16.8,aps:1.98,budget:0,level:1,statRows:[],manual:[],max:{},locks:{level:true,budget:true}};renderFilters();$('observed').value='0';$('recommend').onclick()");
 assert.equal(run('pendingFilter.key'),undefined);assert.match(run('pendingFilter.message'),/setup limits/);assert.equal(run("$('applyFilter').disabled"),true);
 assert.equal(run('P().filters.pdps'),154.44);
 run("$('f_level').value='67';$('f_budget').value='20';$('recommend').onclick()");
 assert.equal(run('pendingFilter.key'),'pdps');
});
test('Explicit restrictive caps require a direct fallback click and remain exact',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:154.44,crit:16.8,aps:1.98,budget:0,level:1,statRows:[],manual:[],max:{},locks:{level:true,budget:true}};renderFilters();$('openTrade').onclick()");
 assert.equal(run('opened.length'),0);assert.equal(run('prompts.length'),0);
 assert.equal(run("$('tradeLink').hidden"),false);assert.match(run("$('tradeLaunchNote').textContent"),/If intentional/);
 assert.equal(run('P().filters.level'),1);assert.equal(run('P().filters.budget'),0);assert.equal(run("$('tradeLink').href"),run('T.url(P().filters)'));
 run("$('f_level').value='67';$('f_budget').value='20';$('openTrade').onclick()");
 assert.equal(run('opened.length'),1);
});
test('Omitted caps launch on click without native confirm and preserve the real fallback URL',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',pdps:154.44,crit:16.8,aps:1.98,budget:null,level:null,statRows:[],manual:[],max:{}};renderFilters();$('openTrade').onclick()");
 assert.equal(run('opened.length'),2);assert.equal(run('prompts.length'),0);
 assert.equal(run('T.query(P().filters).filters.req_filters'),undefined);assert.equal(run('T.query(P().filters).filters.trade_filters'),undefined);
 assert.equal(run("$('tradeLink').hidden"),false);assert.equal(run("$('tradeLink').href"),run('T.url(P().filters)'));
 assert.match(run("$('tradeLaunchNote').textContent"),/No price cap/);
 run("$('observed').value='0';$('recommend').onclick()");assert.equal(run('pendingFilter.key'),'pdps');
});
test('Blocked popup leaves a usable URL and copy path; invalid input reports adjacent error',()=>{
 run("blockPopup=true;$('openTrade').onclick()");assert.equal(run('opened.length'),2);
 assert.equal(run("$('tradeLink').hidden"),false);assert.match(run("$('tradeLaunchNote').textContent"),/Browser blocked/);
 run("$('copyTradeLink').onclick()");assert.equal(run('copied'),run('T.url(P().filters)'));
 run("$('f_level').value='67.5';$('openTrade').onclick()");assert.equal(run("$('tradeLink').hidden"),true);
 assert.match(run("$('tradeLaunchNote').textContent"),/whole number/);
});
test('Manual trade count accepts matched total, not the displayed page size',()=>{
 for(const [raw,n] of [['4912',4912],['4,912',4912],['Showing 100 results (4912 matched)',4912],['Showing 100 results (4,912 matched)\nRage BarbHexed Blade\nDagger',4912],['No results found',0]]){ctx.raw=raw;assert.equal(run('parseObservedCount(raw)'),n)}
 for(const raw of ['Showing 100 results','Showing 100 results (90 matched)','49,12','4.2','-1','abc','9007199254740992']){ctx.raw=raw;assert.throws(()=>run('parseObservedCount(raw)'))}
});
test('Observed 4912-match Vortex Bite search narrows physical DPS only and guides next action',()=>{
 run("blockPopup=false;P().protectedStats=[];P().filters={...C.filters(P()),category:'Dagger',league:'Conquerors of Wraeclast',mode:'upgrade',pdps:154.44,crit:16.8,aps:1.98,budget:null,level:null,statRows:[],manual:['+7 to Maximum Darkness'],max:{},locks:{level:true,budget:true}};renderFilters();$('observed').value='Showing 100 results (4912 matched)';$('recommend').onclick()");
 assert.equal(run('pendingFilter.count'),4912);assert.equal(run('pendingFilter.key'),'pdps');assert.equal(run('pendingFilter.after'),200);assert.match(run("$('observedStatus').textContent"),/4912 matched/);
 let before=plain('P().filters');run("$('applyFilter').onclick()");assert.deepEqual(plain('P().filters'),{...before,pdps:200});assert.equal(run("$('reopenRefinedTrade').hidden"),false);assert.match(run("$('advice').textContent"),/Reopen trade/);
 const count=run('opened.length');run("$('reopenRefinedTrade').onclick()");assert.equal(run('opened.length'),count+1);
 run("$('observed').value='100';$('recommend').onclick()");assert.equal(run("$('compareRefinedResults').hidden"),false);assert.equal(run('P().history.at(-1).next'),100);
});
test('Extreme count respects locked/protected pDPS; stale pasted count cannot apply',()=>{
 run("P().filters={...C.filters(P()),category:'Dagger',league:'Test',mode:'upgrade',pdps:154.44,crit:16.8,aps:1.98,budget:20,level:67,statRows:[],manual:[],max:{},locks:{pdps:true,level:true,budget:true}};renderFilters();$('observed').value='4912';$('recommend').onclick()");
 assert.notEqual(run('pendingFilter.key'),'pdps');
 run("$('observed').value='100';$('applyFilter').onclick()");assert.match(run('notice'),/Result count changed/);assert.equal(run('P().filters.pdps'),154.44);
});
ctx.vortexText=fs.readFileSync('scripts/fixtures/vortex-bite.txt','utf8');
test('Real dagger save → Find upgrades → exact URL and source strip',()=>{
 run("state=structuredClone(fixture);P().stats.level=67;P().wallet.ex=100;P().wallet.reserve=0;P().wallet.chaosRate=10;P().wallet.budget=40;P().archetype='Physical crit';P().protectedStats=['pdps','dark'];P().slotBudget.main=20;P().filters={...C.filters(P()),league:'Conquerors of Wraeclast',priceCurrency:'chaos'};selectedSlot='main';$('gearPaste').value=vortexText;$('equip').onclick();$('slotBudget').value='20';$('gearSearch').onclick()");
 assert.equal(run('navigated'),'search');assert.equal(run("P().gear.main.name"),'Vortex Bite');assert.equal(run("P().filters.base"),'Phantom Kris');assert.equal(run("P().filters.category"),'Dagger');assert.equal(run("P().filters.rarity"),'Rare');assert.equal(run("P().filters.level"),67);assert.equal(run("P().filters.budget"),20);assert.equal(run("P().filters.priceCurrency"),'exalted');assert.equal(run("P().filters.priceRate"),null);assert.equal(run("P().filters.locks.pdps"),true);
 assert.match(run("$('handoffTitle').textContent"),/Main hand \(Set I\)/);assert.match(run("$('handoffDetails').textContent"),/Physical crit/);assert.ok(run("P().filters.manual.some(s=>s.includes('Protected: Maximum Darkness'))"));
 run("blockPopup=false;opened=[];$('openTrade').onclick()");assert.equal(run('opened.length'),1);let q=JSON.parse(require('node:zlib').gunzipSync(Buffer.from(new URL(run('opened[0][0]')).pathname.split('/').at(-1),'base64url')));
 assert.equal(q.type,'Phantom Kris');assert.deepEqual(q.filters.equipment_filters.filters,{pdps:{min:154.44},crit:{min:16.8},aps:{min:1.98}});assert.equal(q.filters.req_filters.filters.lvl.max,67);assert.deepEqual(q.filters.trade_filters.filters.price,{option:'exalted',max:20});
});
test('Handoff reset restores original criteria without changing gear or saved budget',()=>{
 let before=plain('slotHandoff.initial'),gear=plain('P().gear'),budget=plain('P().slotBudget');
 run("$('fbase').value='';$('f_crit').value='20';$('copyTradeLink').onclick()");assert.equal(run('P().filters.base'),'');
 run("$('resetHandoff').onclick()");assert.deepEqual(plain('P().filters'),before);assert.deepEqual(plain('P().gear'),gear);assert.deepEqual(plain('P().slotBudget'),budget);
});
test('Preflight flags exact field, keeps previous state and offers unfiltered manual fallback',()=>{
 let before=plain('P().filters');run("opened=[];$('fleague').value='../invalid';$('openTrade').onclick()");
 assert.equal(run('opened.length'),0);assert.equal(run("$('fleague').getAttribute('aria-invalid')"),'true');assert.equal(run("$('tradePreflightFallback').hidden"),false);assert.equal(run("$('manualTradeLink').href"),'https://www.pathofexile.com/trade2');assert.deepEqual(plain('P().filters'),before);
 run("$('copyDraftCriteria').onclick()");assert.match(run('copied'),/UNVALIDATED DRAFT/);assert.match(run('copied'),/league: \.\.\/invalid/);
 run("$('fleague').value='Conquerors of Wraeclast';$('f_pdps').value='100';$('openTrade').onclick()");assert.equal(run("$('f_pdps').getAttribute('aria-invalid')"),'true');assert.equal(run("$('fleague').getAttribute('aria-invalid')"),undefined);assert.deepEqual(plain('P().filters'),before);
 run("$('f_pdps').value='154.44';$('f_crit').value='-1';$('copyTradeLink').onclick()");assert.equal(run("$('f_crit').getAttribute('aria-invalid')"),'true');
 run("$('f_crit').value='16.8';P().wallet.chaosRate=0;$('openTrade').onclick()");assert.equal(run('opened.length'),1);
 run("P().wallet.chaosRate=10;$('openTrade').onclick()");assert.equal(run("$('tradePreflightFallback').hidden"),true);assert.equal(run('opened.length'),2);
});
test('Unsaved zero slot cap is explicit, requires deliberate link and does not mutate slot budget',()=>{
 run("$('slotBudget').value='0';$('gearSearch').onclick();opened=[];$('openTrade').onclick()");
 assert.equal(run('P().slotBudget.main'),20);assert.equal(run('P().filters.budget'),0);assert.equal(run('opened.length'),0);assert.equal(run("T.query(P().filters).filters.trade_filters.filters.price.max"),0);assert.equal(run("$('tradeLink').hidden"),false);
 run("$('copyDraftCriteria').onclick()");assert.match(run('copied'),/Maximum price: 0/);
});
test('Set II source label and unsupported equipment properties survive handoff as manual review',()=>{
 run("selectedSlot='main2';P().gear.main2={...P().gear.main,blockChance:15,ev:100};$('slotBudget').value='';$('gearSearch').onclick()");
 assert.match(run("$('handoffTitle').textContent"),/Main hand \(Set II\)/);assert.ok(run("P().filters.manual.some(s=>s.includes('Block chance'))"));assert.ok(run("P().filters.manual.some(s=>s.includes('Evasion'))"));assert.equal(run("T.query(P().filters).filters.equipment_filters.filters.block"),undefined);
});
test('Amulet protected optimization, exact undo and deduplicated observations',()=>{
 run("P().protectedStats=[];P().history=[];P().observedSearches=[];P().filters={...C.filters(P()),category:'Amulet',league:'Test',budget:30,level:67,statRows:[],manual:[],max:{},locks:{level:true,budget:true}};for(let [key,min,lock] of [['life',140,false],['cold',30,true],['manaRegen',50,true]]){StatCatalog.add(P().filters,StatCatalog.entries.find(e=>e.key===key),'auto',P());Object.assign(P().filters.statRows.at(-1),{min,max:key==='life'?180:null,lock})}renderFilters();readFilters();$('observed').value='274';$('recommend').onclick();$('recommend').onclick()");
 const before=plain('P().filters');assert.equal(run('pendingFilter.key'),'row_0');assert.equal(run('pendingFilter.after'),161);assert.equal(run('P().observedSearches.length'),1);run("$('applyFilter').onclick()");const expected=structuredClone(before);expected.statRows[0].min=161;assert.deepEqual(plain('P().filters'),expected);run("$('observed').value='80';$('recommend').onclick();$('recommend').onclick()");assert.equal(run('P().observedSearches.length'),2);assert.equal(run('P().history.at(-1).next'),80);run("$('undoFilter').onclick()");assert.deepEqual(plain('P().filters'),before);assert.equal(run('P().observedSearches.length'),2);
});
console.log(`PASS ${total} handler regression groups (form-control doubles, not rendered UI)`);

test('EXI-019 draft upper bounds do not duplicate Maximum',()=>{
 run("P().filters={...C.filters(P()),...T.currencyDraft(P(),'chaos'),category:'Amulet',league:'Test',statRows:[{key:'life',label:'Maximum life (explicit)',kind:'stat',id:'explicit.stat_3299347043',min:140,max:180,lock:true}],manual:[],max:{}};renderFilters();$('copyDraftCriteria').onclick()");assert.doesNotMatch(run('copied'),/Maximum Maximum/);assert.match(run('copied'),/Maximum life \(explicit\) — upper bound: 180/);assert.match(run('copied'),/140 \(locked\)/);
});
