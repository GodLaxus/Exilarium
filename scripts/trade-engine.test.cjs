'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), zlib=require('node:zlib');
const {compile,stamp}=require('./trade-stats.cjs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../browser-build/index.html'),'utf8');
// Synthetic IDs only. The fixture is injected into a VM; it is never shipped or sent to GGG.
const data={schema:'compendium-trade-stat-review-v1',version:'1.1.0',patch:'0.0.0-test',realm:'poe2',locale:'en',reviewedAt:'2026-12-18',
 officialCatalog:[
  ['explicit.stat_101','Weapon-local attack speed','numeric',[]],
  ['explicit.stat_102','Global attack speed','numeric',[]],
  ['implicit.stat_103','Cold resistance (implicit)','numeric',[]],
  ['enchant.stat_104','Socketed property (choose one)','option',[{id:2,label:'Fire'}]],
  ['explicit.stat_105','Increased penalty','numeric',[]],
  ['pseudo.stat_106','Mechanic with unknown query meaning','unknown',[]],
 ].map(([id,label,kind,options])=>({id,source:id.split('.')[0],label,kind,options,provenance:'official-trade-ui',reference:'fixture ID evidence'})),
 reviewedAliases:[
  ['explicit.stat_101','weapon.dagger','#% increased attack speed','local'],
  ['explicit.stat_102','accessory.amulet','#% increased attack speed','global'],
  ['implicit.stat_103','armour.shield','+#% to cold resistance','not-applicable'],
  ['explicit.stat_105','armour.chest','-#% to maximum resistance','not-applicable'],
 ].map(([id,category,template,semantics])=>({id,source:id.split('.')[0],category,template,semantics,label:id,reference:'fixture semantic evidence'}))};
const boot=withFixture=>{
 const c=vm.createContext({console,URL,TextEncoder,TextDecoder,atob,btoa,structuredClone});
 const source=withFixture?stamp(html,compile(data)):html;
 for(const m of [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].slice(0,-1))vm.runInContext(m[1],c);
 return code=>JSON.parse(vm.runInContext('JSON.stringify('+code+')',c));
};
const run=boot(true), stock=boot(false);
const trade=(category,rows,rest='')=>`({...C.filters(C.profile('Test',false)),league:'Test League',category:'${category}',statRows:${rows},manual:[],mode:'compare'${rest}})`;
test('same affix text resolves to distinct local and global ids only in reviewed category',()=>{
 for(const [category,id] of [['Dagger','101'],['Amulet','102'],['Crossbow',null],['Shield',null]]){
  const r=run(`T.recognizeRoll('18(17-19)% increased Attack Speed','explicit','${category}')`);
  assert.equal(r.id??null,id&&'explicit.stat_'+id);
  assert.equal(r.state,id?'verified_id':'unmapped');
 }
 assert.equal(stock("T.recognizeRoll('18% increased Attack Speed','explicit','Dagger')").state,'unmapped');
 assert.equal(run("T.recognizeRoll('18% increased Attack Speed (rune)','explicit','Dagger')").state,'manual_only');
 assert.equal(run("T.recognizeRoll('18% increased Attack Speed (while active)','explicit','Dagger')").state,'unmapped');
});
test('armor, legacy jewelry and implicit offhand stay source-aware',()=>{
 assert.equal(run("T.recognizeRoll('−8(5-9)% to maximum Resistance','explicit','Body Armour')").original,-8);
 assert.equal(run("T.recognizeRoll('+12% to Cold Resistance','implicit','Shield')").id,'implicit.stat_103');
 assert.equal(run("T.recognizeRoll('+12% to Cold Resistance','implicit','Ring')").state,'unmapped');
 assert.equal(run("T.recognizeRoll('+12% to Cold Resistance','explicit','Ring')").id,'explicit.stat_4220027924');
 assert.equal(run("T.recognizeRoll('+2 to Shade Limit','explicit','Dagger')").state,'unmapped');
});
test('combined numeric, signed and option bounds round-trip; removed and ambiguous mappings excluded',()=>{
 const f=trade('Body Armour',JSON.stringify([
  {id:'explicit.stat_105',key:'explicit.stat_105',min:-10,max:-5,label:'Penalty',kind:'stat'},
  {id:'explicit.stat_3299347043',key:'life',min:95,label:'Life',kind:'stat'},
  {id:'enchant.stat_104',key:'enchant.stat_104',option:'2',label:'Socket option',kind:'stat'},
  {id:'implicit.stat_990',key:'learned',min:15,label:'Old mapping',kind:'stat'},
  {id:'pseudo.stat_106',key:'pseudo.stat_106',min:1,label:'Unknown mechanic',kind:'stat'},
  {id:'explicit.stat_102',key:'explicit.stat_102',label:'No bounds yet',kind:'stat'},
 ]),",base:'Ritual Robe',rarity:'Rare',corrupt:'No'");
 const plan=run(`T.queryPlan(${f})`), url=run(`T.url(${f})`), q=plan.query;
 assert.deepEqual(q.stats[0].filters,[
  {id:'explicit.stat_105',value:{min:-10,max:-5}},
  {id:'explicit.stat_3299347043',value:{min:95}},
  {id:'enchant.stat_104',value:{option:2}},
 ]);
 assert.deepEqual(plan.excluded,['Old mapping','Unknown mechanic']);assert.deepEqual(plan.omitted,['No bounds yet']);
 assert.equal(plan.count,8);assert.match(url,/Test%20League/);
 assert.deepEqual(JSON.parse(zlib.gunzipSync(Buffer.from(url.split('/').at(-1),'base64url'))),q);
});
test('final weapon crit and APS are not substitutions for unsupported affixes',()=>{
 const f=trade('Bow','[]',",crit:16,aps:1.75,manual:['20% increased Attack Speed','27% increased Critical Hit Chance','Shade Limit']");
 const {query,excluded}=stock(`T.queryPlan(${f})`);
 assert.deepEqual(query.stats[0].filters,[]);
 assert.deepEqual(query.filters.equipment_filters.filters,{crit:{min:16},aps:{min:1.75}});
 assert.equal(excluded.length,3);
});
test('explicit Quick Appraisal cap adds a native listing filter only in comparison mode',()=>{
 const f=trade('Amulet','[]',',budget:200,level:71');
 assert.equal(stock(`T.query(${f}).filters.trade_filters??null`),null);
 for(const currency of ['exalted','chaos','divine']){
  const plan=stock(`T.queryPlan({...(${f}),listingCap:{currency:'${currency}',max:40}})`);
  assert.deepEqual(plan.query.filters.trade_filters.filters.price,{option:currency,max:40});
  assert.deepEqual(plan.query.filters.req_filters.filters.lvl,{max:71});
 }
 assert.throws(()=>stock(`T.query({...(${f}),listingCap:{currency:'exalted',max:-1}})`),/Listing price maximum/);
 assert.deepEqual(stock(`T.query({...(${f}),listingCap:{currency:'equivalent',min:5,max:40}}).filters.trade_filters.filters.price`),{min:5,max:40});
});

test('Trade price fields share native rules and discard old bounds when changing currency',()=>{
 const f=trade('Ring','[]',",priceCurrency:'exalted',budgetUnit:'native',budget:40,buyoutMin:8");
 const expr=`{...(${f}),mode:'upgrade'}`;
 assert.deepEqual(stock(`T.priceFilter(${expr})`),{option:'exalted',min:8,max:40});
 assert.deepEqual(stock(`T.priceFilter({...(${expr}),budget:null})`),{option:'exalted',min:8});
 assert.equal(stock(`T.switchBudget(${expr},'chaos',true).buyoutMin`),null);
 assert.throws(()=>stock(`T.query({...(${expr}),buyoutMin:42})`),/Minimum cannot exceed maximum/);
});
