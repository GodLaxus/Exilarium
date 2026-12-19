'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const {compile,audit,currentMappings,stamp}=require('./trade-stats.cjs');
const numeric={id:'explicit.stat_1',source:'explicit',label:'+# to Fixture Amount',kind:'numeric',options:[],provenance:'official-trade-ui',reference:'synthetic catalog evidence #1'};
const option={id:'explicit.stat_2',source:'explicit',label:'Fixture option',kind:'option',options:[{id:'a',label:'A'},{id:0,label:'Zero'}],provenance:'authorized-ggg-export',reference:'synthetic review #2'};
const alias={id:'explicit.stat_1',source:'explicit',category:'weapon.dagger',template:'+# to Fixture Amount',label:'Fixture Amount',semantics:'local',reference:'synthetic distinct dagger review #3'};
const base={schema:'compendium-trade-stat-review-v1',version:'1.2.3',patch:'0.4.0c',realm:'poe2',locale:'en',reviewedAt:'2026-12-19',reviewedAliases:[],officialCatalog:[]};
const candidate=()=>({...base,reviewedAliases:[structuredClone(alias)],officialCatalog:[structuredClone(numeric),structuredClone(option)]});
test('preserves patch, exact signed/category scope, options, and deterministic order; no automatic mappings',()=>{
  const input=candidate();
  input.officialCatalog.reverse();
  const r=compile(input);
  assert.equal(r.patch,'0.4.0c');
  assert.equal(r.reviewedAliases[0].category,'weapon.dagger');
  assert.equal(r.reviewedAliases[0].template,'+# to fixture amount');
  assert.equal(r.reviewedAliases[0].semantics,'local');
  assert.equal(r.officialCatalog[1].options[0].id,0);
  assert.deepEqual(compile(candidate()),r);
  assert.deepEqual(compile({...candidate(),reviewedAliases:[]}).reviewedAliases,[]);
});
test('fails closed on ambiguous aliases rather than guessing local/global or selecting by display text',()=>{
  assert.throws(()=>compile({...candidate(),reviewedAliases:[alias,{...alias,semantics:'global',template:'+# to  fixture amount',reference:'different proof'}]}),/ambiguous/);
  assert.equal(compile({...candidate(),reviewedAliases:[alias,{...alias,category:'accessory.amulet',semantics:'global'}]}).reviewedAliases.length,2);
  for(const a of [{...alias,source:'implicit'},{...alias,category:'*'},{...alias,template:'Adds # to # fixture damage'},{...alias,template:'+# fixture 10'},{...alias,semantics:undefined}]) {
    assert.throws(()=>compile({...candidate(),reviewedAliases:[a]}),/Invalid reviewed alias/);
  }
  assert.throws(()=>compile({...candidate(),reviewedAliases:[{...alias,reference:numeric.reference}]}),/separate/);
  assert.throws(()=>compile({...candidate(),reviewedAliases:[{...alias,id:option.id}]}),/numeric/);
});
test('rejects duplicate IDs, unsupported catalog raw blob, selector duplicates and malformed provenance',()=>{
  assert.throws(()=>compile({...candidate(),officialCatalog:[numeric,numeric]}),/Duplicate/);
  assert.throws(()=>compile({...candidate(),officialCatalog:[{...option,options:[{id:0,label:'A'},{id:'0',label:'B'}]}]}),/Duplicate/);
  assert.throws(()=>compile({...candidate(),officialCatalog:[{...numeric,provenance:'scrape'}]}),/Invalid catalog/);
  assert.throws(()=>compile({result:[]}),/review file/);
  assert.throws(()=>compile({...candidate(),reviewedAt:'2026-02-30'}),/review file/);
});
const html=`<script>
const mods=[
 ['life','Fixture Life','1',/^\\+(\\d+) to Fixture Amount$/i],
 ['spirit','Fixture Spirit','2',/^\\+(\\d+) to Fixture Option$/i],
 ['old','Other ID','99',/^\\+(\\d+) to Other Amount$/i],
];
const officialRegistry = /* TRADE_REGISTRY_BEGIN */null/* TRADE_REGISTRY_END */;
</script>`;
test('audit calls ID presence only and surfaces absent/conflicting catalog without inferring source scope',()=>{
  const r=audit(candidate(),html);
  assert.deepEqual(r.mappings.map(m=>m.status),['catalog-id-present','catalog-kind-mismatch','not-in-input']);
  assert.deepEqual(r.mappings[0].reviewedCategories,['weapon.dagger']);
  assert.match(r.note,/does not verify/);
  assert.throws(()=>currentMappings(html.replace("'life'","'life-id'")),/Unexpected/);
});
test('stamping only one exact marker pair produces a JS-safe asset and leaves surrounding source intact',()=>{
  const r=compile(candidate());
  const result=stamp(html,r);
  const js=result.match(/<script>([^]*)<\/script>/)[1];
  const fromJs=vm.runInNewContext(js+'\nJSON.stringify(officialRegistry)');
  assert.deepEqual(JSON.parse(fromJs),r);
  assert.equal(stamp(result,r),result);
  assert.throws(()=>stamp(html+html,r),/one registry/);
  assert.throws(()=>stamp(html,{...r,extra:1}),/review file/);
});
test('CLI build, check, audit and stamp run offline and never overwrite inputs',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'compendium-trade-stats-'));
  try {
    const cli=path.join(__dirname,'trade-stats.cjs');
    const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',cwd:temp});
    fs.writeFileSync(path.join(temp,'review.json'),JSON.stringify(candidate()));
    fs.writeFileSync(path.join(temp,'base.html'),html);
    assert.equal(run('build','review.json','compiled.json').status,0);
    assert.equal(run('check','review.json','compiled.json').status,0);
    assert.equal(run('audit','review.json','base.html').status,0);
    assert.equal(run('stamp','compiled.json','base.html','candidate.html').status,0);
    assert.match(fs.readFileSync(path.join(temp,'candidate.html'),'utf8'),/compendium-trade-stat-registry-v1/);
    assert.equal(run('stamp','compiled.json','base.html','base.html').status,1);
    assert.equal(run('build','review.json','compiled.json').status,1);
    assert.equal(fs.readFileSync(path.join(temp,'base.html'),'utf8'),html);
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
