'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../browser-build/index.html'),'utf8');
const c=vm.createContext({console,URL,TextEncoder,TextDecoder,atob,btoa,structuredClone});
for(const m of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].slice(0,-1))vm.runInContext(m[1],c);
const run=s=>JSON.parse(vm.runInContext('JSON.stringify('+s+')',c));
const compare="{mode:'compare',category:'Amulet',league:'Test League'}";
test('fresh appraisal ignores profile budget/level and parsed item level / pasted price',()=>{
 const advanced='Item Class: Amulets\nRarity: Rare\nFixture Beads\nJade Amulet\n--------\nRequires: Level 35\n--------\nItem Level: 60\n--------\n~b/o 2 chaos';
 const code=`(()=>{const p=C.profile('Test',false);p.wallet={...p.wallet,budget:100,ex:250};p.stats.level=65;p.filters={mode:'compare',reqMin:55,level:79,listingCap:{currency:'divine',max:99}};const x=C.parseItem(${JSON.stringify(advanced)}),f=T.make(p,'amulet',x,'compare');return {f,q:T.query(f),required:x.req.level,itemLevel:x.level,price:x.price}})()`;
 const {f,q,required,itemLevel,price}=run(code);
 assert.equal(required,35); assert.equal(itemLevel,60); assert.deepEqual(price,{amount:2,currency:'chaos'});
 assert.deepEqual([f.reqMin,f.level,f.buyoutMin,f.budget,f.listingCap],[null,null,null,null,null]);
 assert.equal(q.filters.req_filters,undefined); assert.equal(q.filters.trade_filters,undefined);
});
test('explicit comparison required-level minimum/maximum and selected native buyout bounds survive gzip URL',()=>{
 const f=`{...${compare},reqMin:40,level:70,budget:200,buyoutMin:1,listingCap:{currency:'chaos',min:0,max:5}}`;
 const plan=run(`T.queryPlan(${f})`),url=run(`T.url(${f})`);
 assert.deepEqual(plan.query.filters.req_filters.filters.lvl,{min:40,max:70});
 assert.deepEqual(plan.query.filters.trade_filters.filters.price,{option:'chaos',min:0,max:5});
 assert.equal(plan.count,4);
 assert.deepEqual(JSON.parse(zlib.gunzipSync(Buffer.from(url.split('/').at(-1),'base64url'))),plan.query);
});
test('omit unset bounds, retain explicit zero, and keep stock wallet fields out of compare',()=>{
 assert.deepEqual(run(`T.query({...(${compare}),level:0,listingCap:{currency:'equivalent',min:0}}).filters`),{
  type_filters:{filters:{category:{option:'accessory.amulet'}}},
  req_filters:{filters:{lvl:{max:0}}},trade_filters:{filters:{price:{min:0}}}
 });
 assert.equal(run(`T.query({...(${compare}),budget:400,buyoutMin:5,listingCap:{currency:'divine',min:null,max:null}}).filters.trade_filters??null`),null);
 assert.deepEqual(run(`T.query({...(${compare}),reqMin:30}).filters.req_filters.filters.lvl`),{min:30});
});
test('comparison currency changes require approval and clear old nested bounds without introducing a cap',()=>{
 const f=`{...${compare},listingCap:{currency:'chaos',min:2,max:5}}`;
 assert.deepEqual(run(`T.switchBudget(${f},'divine',false).listingCap`),{currency:'chaos',min:2,max:5});
 assert.deepEqual(run(`T.switchBudget(${f},'chaos',true).listingCap`),{currency:'chaos',min:2,max:5});
 assert.deepEqual(run(`T.switchBudget(${f},'divine',true).listingCap`),{currency:'divine',min:null,max:null});
 assert.equal(run(`T.query(T.switchBudget(${f},'divine',true)).filters.trade_filters??null`),null);
});
test('invalid comparison ranges and invalid native currency names fail closed with actionable fields',()=>{
 for(const [extra,field] of [
  ['reqMin:1.5','f_reqMin'],['reqMin:10,level:9','f_reqMin'],['level:2.5','f_level'],
  ["listingCap:{currency:'gold',max:5}",'fpriceCurrency'],
  ["listingCap:{currency:'exalted',max:-1}",'f_budget'],
  ["listingCap:{currency:'divine',min:3,max:1}",'f_buyoutMin']
 ])assert.throws(()=>run(`T.query({...(${compare}),${extra}})`),error=>error.field===field);
});
