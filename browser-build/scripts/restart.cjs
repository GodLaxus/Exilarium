'use strict';
// Fresh VM, production storage session, navigation and filter handlers; DOM controls are doubles.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const scripts=[...fs.readFileSync('index.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]),ui=scripts.at(-1);
const block=(a,b)=>{let i=ui.indexOf(a),j=ui.indexOf(b,i);assert(i>=0&&j>i);return ui.slice(i,j)};
const fixture=JSON.parse(fs.readFileSync('scripts/fixtures/legacy-profile.json','utf8'));
let raw=JSON.stringify(fixture);const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v}};
function boot(){const ctx=vm.createContext({console,TextEncoder,TextDecoder,Blob,DecompressionStream,atob,btoa,structuredClone,URL,storage});for(const code of scripts.slice(0,-1))vm.runInContext(code,ctx);vm.runInContext(`
const storageSession=StateIntegrity.session(storage,'lootlens3',()=>({schema:3,active:'new',profiles:{new:C.profile('Recovery',false)}}));let state=storageSession.state,tab='home',pendingFilter=null;const updateTradePrefill=()=>false;
const P=()=>state.profiles[state.active],F=x=>String(x),E=F,R=C.round,S=F;
const elements={},$=id=>elements[id]||(elements[id]={value:'',checked:false,disabled:false,hidden:false,textContent:'',classList:{toggle(){},add(){},remove(){}},querySelectorAll(){return []},querySelector(){return null},setAttribute(){},removeAttribute(){}});
const document={querySelectorAll:()=>['home','search','gear'].map(t=>Object.assign($(t+'button'),{dataset:{tab:t}}))},window={scrollTo(){}};
const status=()=>{},persist=()=>{try{return storageSession.commit(state)}catch(e){return false}},save=()=>persist();
const val=id=>$(id).value===''?null:Number($(id).value),readNonnegative=id=>{let n=val(id);if(n!==null&&(!Number.isFinite(n)||n<0))throw Error('Invalid number');return n};
const renderGear=()=>{},renderEconomyRateInputs=()=>{},renderProgress=()=>{},renderPlanner=()=>{},renderPrefs=()=>{},renderConverter=()=>{},renderCraft=()=>{},renderLedger=()=>{},renderFarms=()=>{},renderMarket=()=>{},renderApp=()=>{},renderQueue=()=>{},current=null;
${block('function navigate(t)',"$('nav').onclick")}
${block('const filterLabels=','function renderFilters()')}
${block('function readFilters(','const pasteLabels=')}
${block('function recordObservation(','function clearSuggestion()')}
${block('function clearSuggestion()',"$('filtersSave').onclick").split('\n')[0]}
function renderFilters(){let f=getFilters();for(let k of ['category','league','rarity','corrupt','base','priceCurrency'])$('f'+k).value=f[k]??'';for(let k of visibleFilterKeys(f)){$('f_'+k).value=f[k]??'';$('lock_'+k).checked=!!f.locks[k];$('max_'+k).value=f.max?.[k]??''}for(let [i,r] of (f.statRows||[]).entries()){$('stat_'+i).value=r.min??'';$('statmax_'+i).value=r.max??'';$('statlock_'+i).checked=!!r.lock}$('targetLow').value=f.low;$('targetHigh').value=f.high;$('strategy').value=f.strategy;}
navigate(state.lastTab||'home');`,ctx);return s=>vm.runInContext(s,ctx)}
let run=boot();run(`P().filters={...C.filters(P()),category:'Amulet',league:'Test',mode:'upgrade',base:'Crimson Amulet',priceCurrency:'exalted',priceRate:1,statRows:T.mods.filter(m=>['life','cold','manaRegen'].includes(m[0])).map(m=>({key:m[0],label:m[1],kind:'stat',id:'explicit.stat_'+m[2],min:65,original:65})),manual:[],max:{}};navigate('search')`);
// Use catalog keys from the actual bundle; ensure all three rows are present.
assert.equal(run('P().filters.statRows.length'),3);
run(`for(let [i,r] of P().filters.statRows.entries()){$('stat_'+i).value=r.key==='life'?'140':r.key==='cold'?'30':'50';$('statlock_'+i).checked=r.key!=='life'}$('fbase').value='';$('f_level').value='70';$('f_budget').value='5';if(!persistFilterEdit())throw Error('save failed');recordObservation(P(),P().filters,3);persist();$('stat_'+P().filters.statRows.findIndex(r=>r.key==='life')).value='119';if(!persistFilterEdit())throw Error('relax save failed');recordObservation(P(),P().filters,12);persist();$('stat_'+P().filters.statRows.findIndex(r=>r.key==='life')).value='140';if(!persistFilterEdit())throw Error('restore save failed');navigate('gear');navigate('search')`);
let expected=JSON.parse(raw);run=boot();assert.equal(run('tab'),'search');assert.deepEqual(JSON.parse(JSON.stringify(run('state'))),expected);assert.equal(run("$('fbase').value"),'');assert.equal(run("$('f_level').value"),70);assert.equal(run("$('f_budget').value"),5);assert.deepEqual(JSON.parse(JSON.stringify(run('Object.fromEntries(P().filters.statRows.map(r=>[r.key,[r.min,r.lock]]))'))),{life:[140,false],cold:[30,true],manaRegen:[50,true]});assert.deepEqual(JSON.parse(JSON.stringify(run('P().observedSearches.map(o=>o.count)'))),[3,12]);console.log('PASS fresh VM restart restores edited filters, locks, base, history and active tab');
run("$('f_budget').value='0';if(!persistFilterEdit())throw Error('zero save failed')");run=boot();assert.equal(run('P().filters.budget'),0);run("$('f_budget').value='';if(!persistFilterEdit())throw Error('blank save failed')");run=boot();assert.equal(run('P().filters.budget'),null);console.log('PASS fresh restart distinguishes zero and unset');
const goodRaw=raw;const corrupt='{bad';raw=corrupt;run=boot();assert.equal(raw,corrupt);assert.ok(run('storageSession.blocked'));run("navigate('search')");assert.equal(raw,corrupt);console.log('PASS corrupt original remains untouched through restart and navigation');

raw=goodRaw;run=boot();run(`P().filters={...T.switchBudget(P().filters,'chaos',true),budget:3};P().wallet.chaosRate=0;persist();navigate('search')`);run=boot();assert.equal(run('P().filters.priceCurrency'),'chaos');assert.equal(run('P().filters.budget'),3);assert.equal(run('T.query(P().filters).filters.trade_filters.filters.price.max'),3);console.log('PASS EXI-020 native cap survives fresh restart without rate');
