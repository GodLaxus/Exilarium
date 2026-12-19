'use strict';
// Real manually copied user items, no server access or invented listing data.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const html=fs.readFileSync('index.html','utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=vm.createContext({console,TextEncoder,TextDecoder,Blob,DecompressionStream,atob,btoa,structuredClone,URL});
for(const script of scripts.slice(0,-1))vm.runInContext(script,ctx);
const C=vm.runInContext('C',ctx),T=vm.runInContext('T',ctx),B=vm.runInContext('B',ctx),plain=v=>JSON.parse(JSON.stringify(v));
let n=0;const test=(name,fn)=>{fn();n++;console.log('PASS '+name)};
const vortex=C.parseItem(fs.readFileSync('scripts/fixtures/vortex-bite.txt','utf8')),foe=C.parseItem(fs.readFileSync('scripts/fixtures/foe-slicer.txt','utf8'));
const profile=()=>{let p=C.profile('Synthetic test character',false);p.stats.level=67;p.wallet={...p.wallet,ex:60,budget:40,reserve:20,chaosRate:12,divineRate:240};p.protectedStats=['pdps','dark','manaKill'];return p};
test('Real Vortex Bite advanced copy: physical DPS, requirements, affixes and protected Darkness',()=>{
 assert.deepEqual(plain([vortex.name,vortex.base,vortex.pdps,vortex.edps,vortex.crit,vortex.aps,vortex.qual,vortex.level,vortex.req,vortex.sockets,vortex.dark,vortex.acc,vortex.pre,vortex.suf]),['Vortex Bite','Phantom Kris',154.44,0,16.8,1.98,20,49,{level:49,str:null,dex:57,int:40},1,7,87,3,3]);
 const f=T.make(profile(),'main',vortex),q=T.query(f);assert.equal(f.locks.pdps,true);assert.equal(q.filters.req_filters.filters.lvl.max,67);assert.deepEqual(plain(q.filters.equipment_filters.filters),{pdps:{min:154.44},crit:{min:16.8},aps:{min:1.98}});assert.ok(f.manual.includes('+7 to Maximum Darkness'));assert.ok(f.manual.some(t=>t.includes('Protected: Maximum Darkness')));
});
test('Real Foe Slicer advanced copy: physical/elemental DPS, augmented attribute requirements and qualitative implicit',()=>{
 assert.deepEqual(plain([foe.name,foe.base,foe.pdps,foe.edps,foe.crit,foe.aps,foe.qual,foe.level,foe.req,foe.sockets,foe.hasImpale,foe.acc,foe.manaKill,foe.pre,foe.suf]),['Foe Slicer','Cinquedea',204.75,61.25,15,1.75,6,82,{level:61,str:null,dex:44,int:31},1,true,172,27,3,3]);
 for(const mode of ['upgrade','compare']){const f=T.make(profile(),'off',foe,mode);assert.ok(f.manual.some(t=>/Extracts an additional Impale/.test(t)));assert.ok(f.manual.some(t=>/Gain 27 Mana per enemy killed/.test(t)));assert.ok(T.query(f).filters.equipment_filters.filters.edps);}
});
test('Real daggers: URL roundtrip with synthetic currency caps and protected swap losses',()=>{
 for(const x of [vortex,foe])for(const [cur,rate,expected] of [['exalted',null,40],['chaos',12,40],['divine',240,40]]){const f={...T.make(profile(),'main',x),priceCurrency:cur,priceRate:rate},url=new URL(T.url(f)),q=JSON.parse(zlib.gunzipSync(Buffer.from(url.pathname.split('/').at(-1),'base64url')));assert.deepEqual(q,plain(T.query(f)));assert.deepEqual(q.filters.trade_filters.filters.price,{option:cur,max:expected});}
 let p=profile();p.gear.main=vortex;assert.ok(B.swap(foe,p,'main').risks.some(r=>r.severity==='block'&&r.title.includes('Maximum Darkness')));
 p.gear.main=foe;assert.ok(B.swap(vortex,p,'main').risks.some(r=>r.severity==='block'&&r.title.includes('Mana on kill')));assert.ok(B.swap(vortex,p,'main').risks.some(r=>r.title.includes('Impale')));
});
test('Unconfigured auto-drafts omit level and price caps and explain the item requirement',()=>{
 const p=C.profile('New character',false);p.gear.main=vortex;
 const f=T.make(p,'main',vortex),q=T.query(f);
 assert.equal(f.level,null);assert.equal(f.budget,null);assert.equal(f.locks.level,true);assert.equal(f.locks.budget,true);
 assert.equal(q.filters.req_filters,undefined);assert.equal(q.filters.trade_filters,undefined);
 assert.deepEqual(plain(q.filters.equipment_filters.filters),{pdps:{min:154.44},crit:{min:16.8},aps:{min:1.98}});
 const warnings=T.setupWarnings(f,p);assert.equal(warnings.length,2);assert.match(warnings[0],/49/);assert.match(warnings[1],/No price cap/);
 assert.equal(T.setupWarnings(f,p,{restrictiveOnly:true}).length,0);
 assert.equal(T.setupWarnings({...f,level:67,budget:20},p).length,0);
 assert.equal(T.setupWarnings(T.make(p,'main',vortex,'compare'),p).length,0);
});
test('Required level 67 versus item level 80: stale character level omitted, valid actual cap retained',()=>{
 const item=C.parseItem(fs.readFileSync('scripts/fixtures/foe-slicer.txt','utf8').replace('Level 61','Level 67').replace('Item Level: 82','Item Level: 80'));
 const p=profile();p.gear.off=item;p.stats.level=60;
 let f=T.make(p,'off',item),q=T.query(f);assert.equal(item.req.level,67);assert.equal(item.level,80);assert.equal(f.level,null);assert.equal(q.filters.req_filters,undefined);
 assert.match(T.setupWarnings(f,p)[0],/requires level 67/);
 p.stats.level=67;f=T.make(p,'off',item);assert.deepEqual(plain(T.query(f).filters.req_filters.filters.lvl),{max:67});assert.equal(f.budget,40);
 p.stats.level=75;f=T.make(p,'off',item);assert.equal(f.level,75);
 p.wallet.reserve=100;f=T.make(p,'off',item);assert.equal(f.budget,null);assert.equal(T.query(f).filters.trade_filters,undefined);
 assert.equal(T.query({...f,budget:0,level:1}).filters.trade_filters.filters.price.max,0);
 assert.equal(T.query({...f,budget:0,level:1}).filters.req_filters.filters.lvl.max,1);
});
test('Real 4912-matched excerpt: imports three displayed offers, retains level and Darkness risks',()=>{
 const r=C.parseMarket(fs.readFileSync('scripts/fixtures/trade-4912-sample.txt','utf8'));
 assert.equal(r.total,4912);assert.equal(r.shown,100);assert.equal(r.items.length,3);
 const [rage,empyrean,eagle]=r.items;assert.equal(rage.name,'Rage Barb');assert.equal(rage.pdps,132.66);assert.equal(rage.listed,159.39);assert.match(rage.dpsNote,/20% quality normalization/);assert.equal(rage.price.currency,'exalted');assert.equal(empyrean.req.level,76);assert.equal(empyrean.dark,6);assert.equal(eagle.price.currency,'chaos');
 const p=profile();p.gear.main=vortex;
 assert.ok(B.swap(empyrean,p,'main').risks.some(r=>/level/i.test(r.title)));assert.ok(B.swap(empyrean,p,'main').risks.some(r=>/Maximum Darkness/.test(r.title)));
});
test('Handoff preserves exact base, rarity and valid level while listing unsupported rune and requirements',()=>{
 const p=profile();p.filters={...C.filters(p),priceCurrency:'divine',league:'Conquerors of Wraeclast'};
 const f=T.make(p,'main',vortex),q=T.query(f);
 assert.equal(f.base,'Phantom Kris');assert.equal(q.type,'Phantom Kris');assert.equal(f.rarity,'Rare');assert.equal(f.priceCurrency,'exalted');assert.equal(f.priceRate,null);assert.equal(f.level,67);assert.ok(f.manual.some(t=>t.includes('(rune)')));assert.ok(f.manual.some(t=>t.includes('57 DEX')));
 assert.equal(T.query({...f,base:''}).type,undefined);
});
test('Incompatible weapon/armour properties stay manual; unsupported pseudo row is never sent',()=>{
 const p=profile(),f=T.make(p,'main',{...vortex,blockChance:15,es:100});
 assert.ok(f.manual.some(t=>t.includes('Block chance')));assert.ok(f.manual.some(t=>t.includes('Energy shield')));assert.equal(T.query(f).filters.equipment_filters.filters.block,undefined);
 const off=T.make(p,'ring1',vortex);assert.equal(off.category,'Ring');assert.ok(off.manual.some(t=>t.includes('incompatible')));assert.equal(T.query(off).filters.equipment_filters,undefined);
 const invalid={...f,statRows:[{key:'dark',label:'Darkness',kind:'stat',id:'pseudo.stat_1',min:7,original:7}]};const planned=T.queryPlan(invalid);assert.equal(planned.query.stats[0].filters.length,0);assert.ok(planned.excluded.includes('Darkness'));
});
test('Preflight validates path/category/rarity and preserves zero independently of blank',()=>{
 const p=profile();p.slotBudget.main=0;p.filters={...C.filters(p),priceCurrency:'exalted'};let f=T.make(p,'main',vortex);
 assert.equal(f.budget,0);assert.equal(f.priceRate,null);assert.equal(T.query(f).filters.trade_filters.filters.price.max,0);
 assert.equal(T.query({...f,budget:null}).filters.trade_filters,undefined);
 assert.equal(T.query({...f,level:0}).filters.req_filters.filters.lvl.max,0);
 for(const league of ['','../bad','a/b','%2e%2e','..'])assert.throws(()=>T.url({...f,league}),e=>e.field==='fleague');
 assert.throws(()=>T.query({...f,category:'invalid'}),e=>e.field==='fcategory');
 assert.throws(()=>T.query({...f,rarity:'invalid'}),e=>e.field==='frarity');
});
console.log('PASS '+n+' actual copied-item fixture groups (local parser/query/swap tests; not live trade acceptance)');
