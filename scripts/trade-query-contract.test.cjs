'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {compile,stamp}=require('./trade-stats.cjs');
const html=fs.readFileSync(path.join(__dirname,'../browser-build/index.html'),'utf8');
const proof={or:{provenance:'official-trade-ui',reference:'SYNTHETIC fixture: OR wire'},count:{provenance:'official-trade-ui',reference:'SYNTHETIC fixture: Count range wire'}};
const fixture={schema:'compendium-trade-stat-review-v1',version:'0.0.1',patch:'0.0.0-test',realm:'poe2',locale:'en',reviewedAt:'2026-12-19',reviewedAliases:[],officialCatalog:[],reviewedGroupWire:proof};
function boot(checked=false){
 const c=vm.createContext({console,URL,TextEncoder,TextDecoder,atob,btoa,structuredClone});
 const source=checked?stamp(html,compile(fixture)):html;
 for(const m of [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].slice(0,-1))vm.runInContext(m[1],c);
 return code=>JSON.parse(vm.runInContext('JSON.stringify('+code+')',c));
}
const stock=boot(),reviewed=boot(true),life={kind:'stat',key:'life',id:'explicit.stat_3299347043',label:'Life',min:40},cold={kind:'stat',key:'cold',id:'explicit.stat_4220027924',label:'Cold',min:5},unknown={kind:'stat',key:'unknown',id:'explicit.stat_99',label:'Unverified stat',min:60};
const edit=(f={})=>JSON.stringify({league:'Test League',category:'Dagger',mode:'compare',...f});
const plan=(f={},run=stock)=>run('T.queryPlan('+edit(f)+')');

test('legacy AND plus named AND groups serialize only reviewed rows and count the actual outbound leaves',()=>{
 const f={statRows:[life,{...cold,group:'later'},{...unknown,group:'later'},{...life,group:'later',min:45}],statGroups:[{id:'later',type:'and'}]};
 const p=plan(f);
 assert.deepEqual(p.query.stats.map(g=>g.filters.map(r=>r.id)),[[life.id],[cold.id,life.id]]);
 assert.deepEqual(p.excluded,['Unverified stat']);
 assert.equal(p.count,5);
 assert.equal(p.groupIssues.length,0);
});
test('unreviewed OR and Count groups are disclosed, never serialized as guesses or as AND',()=>{
 const f={statRows:[life,{...cold,group:'choice'},{...cold,group:'counted'}],statGroups:[{id:'choice',type:'or'},{id:'counted',type:'count',max:1}]};
 const p=plan(f);
 assert.deepEqual(p.query.stats,[{type:'and',filters:[{id:life.id,value:{min:40}}]}]);
 assert.equal(p.count,3);
 assert.deepEqual(p.groupIssues.map(g=>[g.id,g.type]),[['choice','or'],['counted','count']]);
 assert.match(p.excluded.join(';'),/waiting for first-party/);
 assert.deepEqual(stock('T.statGroupKinds.map(g=>g.state)'),['available','manual_only','manual_only']);
});
test('synthetic reviewed proof exercises OR as Count min 1 and Count exact min/max; ignores disabled groups',()=>{
 const f={statRows:[{...life,group:'choice'},{...cold,group:'choice'},{...life,group:'top'},{...cold,group:'top'},{...life,group:'disabled'}],
 statGroups:[{id:'choice',type:'or'},{id:'top',type:'count',min:0,max:1},{id:'disabled',type:'and',disabled:true}]};
 const p=plan(f,reviewed);
 assert.deepEqual(p.query.stats.map(g=>[g.type,g.value,g.filters.length]),[['count',{min:1},2],['count',{min:0,max:1},2]]);
 assert.equal(p.count,6);
 assert.equal(p.excluded.length,0);
});
test('missing, unverified or blank OR/Count candidates fail closed rather than shrinking group or ignoring bounds',()=>{
 for(const rows of [[{...cold,group:'x'},{...unknown,group:'x'}],[{...life,min:null,group:'x'}],[]]){
  const p=plan({statRows:rows,statGroups:[{id:'x',type:'count',min:1}]},reviewed);
  assert.deepEqual(p.query.stats,[{type:'and',filters:[]}]);
  assert.equal(p.groupIssues.length,1);
 }
 const p=plan({statRows:[{...life,group:'x'}],statGroups:[{id:'x',type:'count',min:2}]},reviewed);
 assert.match(p.groupIssues[0].reason,/group size/);
});
test('rejects duplicate/invalid groups, same-group duplicate IDs, equipment groups, and invalid match bounds',()=>{
 assert.throws(()=>plan({statGroups:[{id:'x',type:'and'},{id:'x',type:'and'}]}),/duplicate stat group/i);
 assert.throws(()=>plan({statRows:[{...life,group:'nope'}]}),/Unknown stat group/);
 assert.throws(()=>plan({statRows:[life,life]}),/Duplicate modifier/);
 assert.throws(()=>plan({statRows:[{id:'edps',kind:'equipment',key:'edps',label:'EDPS',min:20,group:'x'}],statGroups:[{id:'x',type:'and'}]}),/incompatible equipment/i);
 assert.throws(()=>plan({statGroups:[{id:'x',type:'count',min:3,max:1}]}),/Count range/);
});
test('metadata advertises pending controls honestly; only allowlisted and compatible equipment ranges serialize',()=>{
 const fields=stock('T.tradeFields');
 for(const key of ['sellerStatus','sellerAccount','sellerGroup','listedTime','saleType','goldFee','mapTier','waystoneType','itemLevel'])assert.equal(fields.find(x=>x.key===key)?.state,'manual_only');
 const p=plan({extraBounds:{edps:{min:20,max:100},ev:{min:100},goldFee:{max:50}},statRows:[{id:'edps',kind:'equipment',key:'edps',label:'Elemental DPS',min:30}]});
 assert.deepEqual(p.query.filters.equipment_filters.filters,{edps:{min:30,max:100}});
 assert.deepEqual(p.excluded,['Evasion — not verified for this search','Gold fee — not verified for this search']);
 assert.equal(p.count,3);
 assert.throws(()=>plan({extraBounds:{edps:{max:10}},statRows:[{id:'edps',kind:'equipment',key:'edps',label:'EDPS',min:20}]}),/Minimum cannot exceed maximum/);
});
test('registry accepts only separately reviewed first-party proof to turn on groups',()=>{
 assert.throws(()=>compile({...fixture,reviewedGroupWire:{and:proof.or}}),/Invalid reviewed/);
 assert.throws(()=>compile({...fixture,reviewedGroupWire:{count:{...proof.count,provenance:'authorized-ggg-export'}}}),/first-party/);
 assert.throws(()=>compile({...fixture,reviewedGroupWire:{or:proof.or,count:proof.or}}),/separate/);
 assert.deepEqual(compile(fixture).reviewedGroupWire,proof);
});

test('confirmed unmapped rolls do not absorb omitted equipment, requirement, trade, or misc bounds',()=>{
 const result=plan({manual:['+7 to Maximum Darkness','Legacy note','+7 to Maximum Darkness'],unmappedManual:[0,2],
  extraBounds:{reqStr:{min:55},goldFee:{max:100},identified:{max:1}}, statRows:[life]});
 assert.deepEqual(result.unmappedRolls,['+7 to Maximum Darkness','+7 to Maximum Darkness']);
 assert.match(result.otherExcluded.join(';'),/Legacy note.*Strength requirement.*Gold fee.*Identified/);
 assert.equal(result.query.stats[0].filters.length,1);
 assert.equal(result.query.filters.req_filters,undefined);
 assert.equal(result.query.filters.trade_filters,undefined);
 assert.equal(result.query.filters.misc_filters,undefined);
 assert.throws(()=>plan({manual:['One note'],unmappedManual:[1]}),/Invalid unmapped roll/);
});
