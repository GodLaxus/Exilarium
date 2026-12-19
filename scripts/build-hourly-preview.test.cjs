'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {fixture,build}=require('./build-hourly-preview.cjs');
const {stageStatic}=require('./stage-static.cjs');

test('fictional chart fixture has explicit provenance and durations',()=>{
 const f=fixture(Date.UTC(2026,10,15,18,22));
 assert.match(f.attribution,/Fictional/);
 const v=f.views[0];
 assert.equal(v.rates,undefined);
 assert.equal(v.fetchedAt,'2026-11-15T18:00:00.000Z');
 assert.equal(v.observationStart,'2026-11-15T17:00:00.000Z');
 assert.equal(v.pairs.length,3);
 assert.ok(v.exchangeItems.every(r=>r.price===r.quoteVolume/r.baseVolume&&r.low<r.price&&r.high>r.price&&
  r.history.some(p=>Date.parse(p.time)===Date.parse(v.fetchedAt)-24*3_600_000)));
});

test('populated standalone review HTML is never publishable',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'compendium-review-'));
 try{
  const source=path.join(temp,'source');fs.mkdirSync(source);
  const target=path.join(source,'index.html');
  const input=path.join(temp,'input.html');
  const html='<meta name="compendium-economy-review" content="disabled">\n'+
   '<meta name="compendium-revision" content="local-unpublished">\n'+
   '<meta name="compendium-market-feed" content="disabled">\n'+
   '<script type="application/json" id="compendiumEconomyReview">{}</script>\n'+
   'const bundledMarket=Object.freeze({"schema":"exiles-compendium-bundled-market-v1","league":"Conquerors of Wraeclast","source":"fictional","views":[]});';
  fs.writeFileSync(input,html);
  fs.writeFileSync(path.join(source,'bundled-market-v1.json'),
   '{"schema":"exiles-compendium-bundled-market-v1","league":"Conquerors of Wraeclast","source":"fictional","views":[]}');
  build(input,target);
  const full=fs.readFileSync(target,'utf8');
  assert.match(full,/compendium-economy-review" content="enabled"/);
  assert.match(full,/compendium-market-feed" content="disabled"/);
  assert.match(full,/Fictional prices for design review/);
  assert.throws(()=>stageStatic({src:source,destination:path.join(temp,'public'),revision:'local-unpublished'}),/review fixture/);
  // Disabling only the marker cannot allow a fixture's payload to leak.
  fs.writeFileSync(target,full.replace('compendium-economy-review" content="enabled"','compendium-economy-review" content="disabled"'));
  assert.throws(()=>stageStatic({src:source,destination:path.join(temp,'public'),revision:'local-unpublished'}),/review fixture/);
  assert.throws(()=>build(input,target),/EEXIST/);
  assert.ok(!fs.existsSync(path.join(temp,'public')));
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
