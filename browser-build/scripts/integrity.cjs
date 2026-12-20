'use strict';
// Direct tests of production query / storage modules, no live trade API calls.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]),ui=scripts.at(-1);
const ctx=vm.createContext({console,TextEncoder,TextDecoder,Blob,DecompressionStream,atob,btoa,structuredClone,URL});
for(const code of scripts.slice(0,-1))vm.runInContext(code,ctx);
const fixture=JSON.parse(fs.readFileSync('scripts/fixtures/legacy-profile.json','utf8'));ctx.fixture=fixture;
const run=s=>vm.runInContext(s,ctx),plain=x=>JSON.parse(JSON.stringify(x));let n=0;
const test=(name,cb)=>{cb();n++;console.log('PASS '+name)};
const I=run('StateIntegrity'),T=run('T'),R=run('RatePreview'),C=run('C');
const f={...plain(C.filters(I.validate(fixture).profiles.old)),category:'Dagger',league:'Test league',mode:'upgrade',statRows:[],max:{},pdps:250,crit:15,aps:1.75};
const base=()=>structuredClone(fixture);
const row={key:'life',label:'Life',kind:'stat',id:'explicit.stat_3299347043',min:100,original:100};
test('Reject invalid finite bounds and unsafe numeric levels without silently dropping',()=>{
 for(let value of [NaN,Infinity,-1,'250',[],{},1e13])assert.throws(()=>T.query({...f,pdps:value}),/finite/);
 assert.throws(()=>T.query({...f,level:67.5}),/whole/);
 assert.throws(()=>T.query({...f,category:'Ring'}),/Weapon-only/);
 assert.deepEqual(plain(T.query({...f,max:{pdps:300}})).filters.equipment_filters.filters.pdps,{min:250,max:300});
 assert.deepEqual(plain(T.query({...f,reqMin:40,level:67})).filters.req_filters.filters.lvl,{min:40,max:67});
 assert.throws(()=>T.query({...f,rarity:'Unknown'}),/rarity/);
 let q=plain(T.query({...f,pdps:null,crit:0,aps:null,level:null,budget:null}));
 assert.deepEqual(q.filters.equipment_filters.filters,{crit:{min:0}});assert.equal(q.filters.req_filters,undefined);assert.equal(q.filters.trade_filters,undefined);
});
test('Duplicate, pseudo and malformed stat rows fail closed; min/max comparison retained',()=>{
 assert.throws(()=>T.query({...f,statRows:[row,row]}),/Duplicate/);
 assert.throws(()=>T.query({...f,statRows:[{...row,id:'pseudo.pseudo_total_elemental_resistance'}]}),/pseudo/);
 assert.throws(()=>T.query({...f,statRows:[{...row,min:-1}]}),/finite/);
 assert.throws(()=>T.query({...f,mode:'compare',statRows:[{...row,max:99}]}),/Minimum/);
 assert.deepEqual(plain(T.query({...f,mode:'compare',statRows:[{...row,min:null,max:120}]})).stats[0].filters[0].value,{max:120});
});
test('Native currency caps are explicit, conservative, and require known rate',()=>{
 for(let [cur,rate,cap] of [['exalted',null,40],['chaos',12,3.333333],['divine',250,.16]]){
  let q=plain(T.query({...f,priceCurrency:cur,priceRate:rate,budget:40}));assert.deepEqual(q.filters.trade_filters.filters.price,{option:cur,max:cap});
  assert.ok(q.filters.trade_filters.filters.price.max*(rate||1)<=40);
 }
 assert.deepEqual(plain(T.query({...f,priceCurrency:'equivalent'})).filters.trade_filters.filters.price,{max:f.budget});
 assert.throws(()=>T.query({...f,priceCurrency:'chaos',priceRate:0}),/exchange rate/);
 assert.throws(()=>T.query({...f,priceCurrency:'gold'}),/Unsupported/);
 assert.equal(T.query({...f,mode:'compare',priceCurrency:'divine'}).filters.trade_filters,undefined);
 for(let league of ['..','.','Test/league','Test\\league'])assert.throws(()=>T.leaguePath(league),/league/);
});
test('Unknown modifier sources and unverified implicit IDs remain manual; legacy learned mapping waits for review',()=>{
 const p=I.validate(base()).profiles.old;p.protectedStats=['life','dark'];
 const raw='Item Class: Helmets\nRarity: Rare\nAudit Helm\nIron Hat\n--------\n+100 to maximum Life (implicit)\n+7 to Maximum Darkness';
 const item=C.parseItem(raw);let q=T.make(p,'helmet',item);
 assert.equal(q.statRows.length,0);assert.ok(q.manual.some(v=>v.includes('Protected: Maximum life')));assert.ok(q.manual.some(v=>v.includes('Protected: Maximum Darkness')));
 p.tradeStatMappings=[{label:'+100 to maximum Life',template:T.template('+100 to maximum Life'),id:'implicit.stat_123'}];q=T.make(p,'helmet',item);
 assert.equal(q.statRows.length,0);assert.ok(q.manual.some(v=>v.includes('maximum Life')));
 const advanced=C.parseItem('Item Class: Helmets\nRarity: Rare\nAudit Helm\nIron Hat\n--------\n{ Prefix Modifier "Test" (Tier: 1) }\n+100 to maximum Life');
 assert.equal(T.make(p,'helmet',advanced).statRows[0].id,row.id);
 assert.ok(T.make(p,'helmet',null).manual.some(x=>x.includes('baseline unknown')));
 const shield=T.make(p,'off',C.parseItem('Item Class: Shields\nRarity: Rare\nShield\nIron Shield\n--------\nBlock Chance: 25%'));
 assert.ok(shield.statRows.some(x=>x.id==='block'&&x.min===25));
});
test('Schema 3 legacy fixture roundtrip lossless; generated new and parsed equipment profiles accepted',()=>{
 const migrated=plain(I.validate(base())), old=fixture.profiles.old, next=migrated.profiles.old;
 assert.equal(migrated.schemaVersion,4);assert.equal(migrated.schema,undefined);assert.equal(next.schemaVersion,4);
 assert.deepEqual(next.wallet.budgetAmounts,{exalted:old.wallet.budget,chaos:0,divine:0,mirror:0});
 assert.equal(next.wallet.budget,undefined);assert.equal(next.wallet.rateLeague,'');
 for(const key of ['name','stats','weights','ledger','slotBudget','notes'])assert.deepEqual(next[key],old[key]);
 for(const [key,item] of Object.entries(old.gear))assert.deepEqual(next.gear[key],{...item,source:'manual'});
 assert.deepEqual(plain(I.validate(migrated)),migrated);
 let s=base();s.profiles.old.gear.main=C.parseItem('Item Class: Daggers\nRarity: Rare\nNew Dagger\nPhantom Kris\n--------\nPhysical Damage: 80-100\nAttacks per Second: 2\n{ Prefix Modifier "Test" (Tier: 1) }\n+100 to maximum Life');
 s.profiles.old.filters=T.make(I.validate(s).profiles.old,'main',s.profiles.old.gear.main);
 assert.ok(I.validate(s).profiles.old.gear.main.raw);let fresh=C.profile('New character',false);assert.equal(I.validate({schema:3,active:'new',profiles:{new:fresh}}).profiles.new.name,'New character');
 let missing=base();delete missing.profiles.old.recent;assert.deepEqual(plain(I.validate(missing).profiles.old.recent),[]);
});
test('Invalid profile roots, key injection, nested records and wallet/reserve reject atomically',()=>{
 for(const mutate of [s=>s.schema=2,s=>s.active='missing',s=>s.profiles=[],s=>s.profiles.old.stats.level='67',s=>s.profiles.old.stats.fire=null,s=>s.profiles.old.wallet.reserve=-1,s=>s.profiles.old.wallet.chaosRate='12',s=>s.profiles.old.wallet.warn=101,s=>s.profiles.old.wallet.rateDate='2025-02-30',s=>s.profiles.old.wallet.rateSource='Verified live',s=>s.profiles.old.gear.main.req={dex:-2},s=>s.profiles.old.gear.main.art='javascript:alert(1)',s=>s.profiles.old.slotBudget.main=-1,s=>s.profiles.old.notes={},s=>s.profiles.old.recent=[null],s=>s.profiles.old.protectedStats=['fake'],s=>s.profiles.old.marketSets=[null],s=>s.profiles.old.filters={...f,locks:{pdps:'false'}}]){
  let s=base();mutate(s);assert.throws(()=>I.validate(s));
 }
 assert.throws(()=>I.parse('{"__proto__":{"polluted":true}}'),/reserved/);assert.throws(()=>I.parse('{"n":1e999}'),/nonfinite/);assert.throws(()=>I.parse('{broken'),/Malformed/);
 let s=base();s.profiles.old.stats.fire=-50;assert.equal(I.validate(s).profiles.old.stats.fire,-50);
});
test('Ledger rejects bad or duplicate rows rather than dropping or coercing them',()=>{
 const rows=base().profiles.old.ledger;assert.deepEqual(plain(I.ledger(rows)),rows);
 for(let r of [{...rows[0],cost:{amount:-1,currency:'chaos'}},{...rows[0],cost:{amount:1,currency:'gold'}},{...rows[0],saleEx:'5'}])assert.throws(()=>I.ledger([r]));
 assert.throws(()=>I.ledger([...rows,...rows]),/duplicate/);
});
const store=raw=>({raw,writes:0,getItem(){return this.raw},setItem(k,v){this.raw=v;this.writes++}});
const fallback=()=>({schema:3,active:'safe',profiles:{safe:C.profile('Safe temporary',false)}});
test('Corrupt primary storage is preserved, session default cannot overwrite, confirmed valid restore succeeds',()=>{
 for(let raw of ['{broken','null',JSON.stringify({...base(),schema:99})]){
  let st=store(raw),session=I.session(st,'lootlens3',fallback);assert.equal(session.state.active,'safe');assert.ok(session.blocked);
  assert.throws(()=>session.commit(session.state),/protected/);assert.equal(st.raw,raw);assert.equal(st.writes,0);
  assert.throws(()=>session.commit({...base(),schema:99},{replace:true}));assert.equal(st.raw,raw);
  assert.equal(session.commit(base(),{replace:true}),true);assert.equal(st.writes,1);assert.equal(session.blocked,'');
 }
});
test('Concurrent writes, unavailable storage, quota failures and invalid mutations cannot overwrite data',()=>{
 const raw=JSON.stringify(base()),st=store(raw),session=I.session(st,'lootlens3',fallback);
 assert.deepEqual(plain(session.state),plain(I.validate(fixture)));let bad=base();bad.profiles.old.wallet.ex=-1;assert.throws(()=>session.commit(bad));assert.equal(st.raw,raw);
 st.raw='newer';assert.throws(()=>session.commit(base()),/another tab/);assert.equal(st.raw,'newer');
 let denied=I.session({getItem(){throw Error('denied')},setItem(){throw Error('should not write')}},'lootlens3',fallback);assert.ok(denied.blocked);assert.throws(()=>denied.commit(base()));
 let full=store(raw);full.setItem=()=>{throw Error('quota')};let ss=I.session(full,'lootlens3',fallback);assert.throws(()=>ss.commit(base()),/quota/);assert.equal(full.raw,raw);
 let empty=store(null);let fresh=I.session(empty,'lootlens3',fallback);assert.equal(fresh.blocked,'');fresh.commit(fresh.state);assert.equal(empty.writes,1);
});
test('Watchlist rejects invalid indices, duplicates, malformed roots and reserved keys',()=>{
 let watch={old:{favs:[0,1,2,3],tasks:[]}};assert.deepEqual(plain(I.watchlist(watch)),watch);
 for(let bad of [[],null,{old:[]},{old:{favs:[4]}},{old:{favs:['0']}},{old:{favs:[0,0]}},JSON.parse('{"__proto__":{"favs":[1]}}')])assert.throws(()=>I.watchlist(bad));
});
test('Invalid rate cache is never overwritten; mismatches ignored; extra snapshot keys rejected',()=>{
 let st={v:'{broken',getItem(){return this.v},setItem(k,v){this.v=v}};
 const snap={schema:'exilarium-rates-v1',observed:'2025-02-28',chaosRate:12,divineRate:240,scrapRate:.5,source:'Manual rates',importedAt:null};
 let w={chaosRate:12,divineRate:240,rateDate:'2025-02-28'};
 assert.equal(R.readCache(st,'old',w),null);assert.throws(()=>R.writeCache(st,'old',snap));assert.equal(st.v,'{broken');
 st.v=null;R.writeCache(st,'old',snap);assert.equal(R.readCache(st,'old',w).scrapRate,.5);assert.equal(R.readCache(st,'old',{...w,divineRate:250}),null);
 assert.throws(()=>R.writeCache(st,'__proto__',snap));assert.throws(()=>R.parse(JSON.stringify({...snap,base:'divine'})));
});
console.log('PASS '+n+' optimizer and storage integrity groups');
