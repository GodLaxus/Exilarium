'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {compare,suggest,normalize}=require('../browser-build/assets/upgrade-core.js');
const withRolls=(items,other={})=>({cls:'Rings',raw:'Item Class: Rings\nRarity: Rare\nFixture\nJade Ring\n--------\n'+items.join('\n'),...other});
const equipped=withRolls(['{ Prefix Modifier "Fixture Life" (Tier: 1) }','+133(130-144) to maximum Life','{ Suffix Modifier "Fixtures" (Tier: 1) }','42% increased Mana Regeneration Rate','+30% to Lightning Resistance']);
const candidate=withRolls(['{ Prefix Modifier "Fixture Life" (Tier: 1) }','+145 to maximum Life','35% increased Mana Regeneration Rate','+20% to Lightning Resistance']);
const character={confirmed:true,resistanceMode:'uncapped',resistances:{fire:90,cold:86,lightning:82},attributes:{str:55,dex:44,int:91}};
const lightning=m=>m.projection.find(r=>r.key==='lightning');
test('known character downside wins over item improvements; exact before/after and shortfall',()=>{
 const m=compare({equipped,candidate,character});
 assert.equal(m.state,'breaks');assert.equal(m.outcome,'Breaks a constraint');
 assert.deepEqual(lightning(m),{key:'lightning',label:'Lightning resistance',scope:'character',before:82,after:72,delta:-10,
  trust:'known',floor:75,shortfall:3});
 assert.match(m.breaks[0].message,/72, 3 short of 75/);
 assert.equal(m.breaks[0].scope,'character');
 assert.deepEqual(m.gains.map(r=>[r.key,r.before,r.after,r.delta]),[['life',133,145,12]]);
 assert.deepEqual(m.losses.map(r=>[r.key,r.before,r.after,r.delta]),[['manaRegen',42,35,-7],['lightning',30,20,-10]]);
 assert.match(m.breaks.find(r=>r.key==='manaRegen').message,/35%.*42%/);
 assert.ok(m.projection.every(r=>r.scope==='character'));
});
test('capped or unconfirmed baselines never stand in for actual uncapped totals; item results still present',()=>{
 for(const c of [{...character,resistanceMode:'capped',resistances:{fire:75,cold:75,lightning:75}},{...character,confirmed:false}]){
   const m=compare({equipped,candidate,character:c,options:{manaRegenFloor:34}});
   assert.equal(lightning(m).after,null);assert.equal(lightning(m).delta,null);
   assert.equal(m.outcome,'Not enough information');
   assert.equal(m.gains.find(r=>r.key==='life').delta,12);
   assert.ok(m.unknowns.some(r=>r.key==='lightning'));
   assert.ok(m.suggestions.every(r=>r.key!=='allres'));
 }
});
test('unknown or conditional modifiers do not become zero; known unrelated values remain measured',()=>{
 const item=withRolls(['+145 to maximum Life','+6% to Lightning Resistance while moving','A unique mechanic']);
 const n=normalize(item);
 assert.equal(n.values.lightning,null);assert.equal(n.values.life,145);assert.equal(n.values.manaRegen,null);
 const m=compare({equipped,candidate:item,character});
 assert.equal(m.state,'unknown');assert.equal(lightning(m).after,null);
 assert.ok(m.unknowns.find(x=>x.key==='unknownAffixes').details.some(s=>s.includes('while moving')));
 assert.equal(m.gains.find(r=>r.key==='life').delta,12);
});
test('copied implicit and all-elemental modifiers combine; explicit zero differs from missing',()=>{
 const copy=withRolls(['+10% to all Elemental Resistances (implicit)','+5% to Cold Resistance','0% increased Mana Regeneration Rate','+7 to all Attributes']);
 const v=normalize(copy).values;
 assert.deepEqual([v.fire,v.cold,v.lightning,v.chaos,v.manaRegen,v.str,v.dex,v.int],[10,15,10,0,0,7,7,7]);
 assert.equal(normalize({cls:'Amulets',values:{life:0}}).values.life,0);
 assert.equal(normalize({cls:'Amulets',values:{life:0}}).values.mana,null);
 assert.equal(normalize({...copy,unknown:true}).values.fire,null);
});
test('attribute requirements distinguish equipping the candidate from remaining gear after the swap',()=>{
 const old=withRolls(['+10 to Strength']);
 const newer=withRolls(['+30 to Strength'],{req:{str:50}});
 const testChar={...character,attributeRequirements:{dex:50},attributes:{str:55,dex:44,int:91}};
 const m=compare({equipped:old,candidate:newer,character:testChar});
 const strength=m.projection.find(r=>r.key==='str');
 assert.deepEqual([strength.beforeEquip,strength.after,strength.candidateRequirement],[45,75,50]);
 assert.match(m.breaks.find(r=>r.key==='str').message,/before equipping/);
 assert.match(m.breaks.find(r=>r.key==='dex').message,/other gear/);
});
test('three-state outcomes and same category guard',()=>{
 const m=compare({equipped,candidate:equipped,character});
 assert.equal(m.outcome,'Meets checked constraints');
 assert.equal(compare({equipped,candidate:{cls:'Amulets',values:{life:10}},character}).outcome,'Not enough information');
 assert.equal(compare({equipped,candidate:null,character}).outcome,'Not enough information');
});
test('suggestions can be drafted without a candidate; no cost conversion or unresolved trade IDs',()=>{
 const options={maxPrice:{amount:0,currency:'chaos'}};
 const m=suggest({equipped,character,options});
 assert.deepEqual(m.map(r=>[r.key,r.min??r.max]),[['allres',23],['manaRegen',42],['budget',0]]);
 assert.ok(m.every(r=>r.reason&&!Object.hasOwn(r,'id')));
 assert.deepEqual(compare({equipped,candidate:null,character,options}).suggestions,m);
 const mismatched=compare({equipped,candidate:{...equipped,price:{amount:1,currency:'exalted'}},character,options});
 assert.equal(mismatched.state,'unknown');
 assert.match(mismatched.unknowns.find(r=>r.key==='budget').message,/same-currency/);
 const quote=compare({equipped,candidate:{...equipped,price:{amount:1,currency:'chaos'}},character,options});
 assert.equal(quote.state,'breaks');
 assert.match(quote.breaks.find(r=>r.key==='budget').message,/exceeds/);
});

test('protected remaining-gear requirements distinguish zero from not entered',()=>{
 const input={equipped,candidate:equipped,options:{protectAttributes:true}};
 const missing=compare({...input,character:{...character,attributeRequirements:{str:0}}});
 assert.equal(missing.outcome,'Not enough information');
 assert.deepEqual(missing.unknowns.map(r=>r.key),['dex','int']);
 const complete=compare({...input,character:{...character,attributeRequirements:{str:0,dex:0,int:0}}});
 assert.equal(complete.outcome,'Meets checked constraints');
});
