'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {SCHEMA,normalize,iconURL,sync}=require('./sync-economy-item-icons.cjs');
const {validIcon}=require('./cache-economy-art-preview.cjs');
const divine={id:'divine-orb',name:'Divine Orb',aliases:['divine','Metadata/Items/Currency/CurrencyModValues'],
 url:'https://assets.poe.ninja/poe2/items/stackablecurrency/currencymodvalues.webp'};
const pack=(...items)=>({schema:SCHEMA,items});
test('canonical paths, exact aliases, explicit host+realm and deterministic source',()=>{
 const tag='<script id="economyItemArt" type="application/json">{"x":0}</script>';
 const html=sync(tag,pack(divine));
 assert.equal(sync(html,pack(divine)),html);
 assert.match(html,/currencymodvalues\.webp/);
 assert.throws(()=>sync(tag+tag,pack(divine)),/one embedded/);
 assert.throws(()=>normalize(pack(divine,{...divine,id:'chaos-orb',name:'Chaos Orb'})),/Ambiguous/);
 assert.throws(()=>normalize(pack({...divine,local:'assets/icons/poe2/divine-orb.webp'})),/Invalid Economy/);
 assert.equal(normalize(pack({...divine,local:'assets/icons/poe2/divine-orb.webp'}),{privateCache:true}).items[0].local,'assets/icons/poe2/divine-orb.webp');
 assert.throws(()=>normalize(pack({...divine,local:'../../divine-orb.webp'}),{privateCache:true}),/Unsafe/);
 for(const u of [
  'http://assets.poe.ninja/poe2/items/x.webp','https://assets.poe.ninja/poe1/items/x.webp','https://assets.poe.ninja.evil.example/poe2/items/x.webp',
  'https://assets.poe.ninja/poe2/items/%2e%2e/x.webp','https://web.poecdn.com/api/x.png','https://assets.poe.ninja/poe2/items/x.webp?secret=x',
  'https://somebody@web.poecdn.com/gen/image/z/x.png','javascript:alert(1)'
 ])assert.equal(iconURL(u),false,u);
});
test('personal cache requires a 200 image with the expected signature and size',async()=>{
 const valid=Buffer.from('RIFF\0\0\0\0WEBP','ascii');
 const req=async(_,o)=>{assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.redirect,'error');return new Response(valid,{headers:{'content-type':'image/webp'}});};
 assert.deepEqual(await validIcon(divine,req),valid);
 for(const [bytes,status,type] of [['not an image',200,'image/webp'],[valid,404,'image/webp'],[valid,200,'text/html'],[Buffer.concat([valid,Buffer.alloc(200000)]),200,'image/webp']]){
  await assert.rejects(()=>validIcon(divine,async()=>new Response(bytes,{status,headers:{'content-type':type}})));
 }
});

test('every named artwork item in the standalone Economy fixture has an exact record',()=>{
 const {fixture}=require('./build-hourly-preview.cjs');
 const {key}=require('./sync-economy-item-icons.cjs');
 const records=normalize(require('../browser-build/economy-item-icons.json')).items;
 const fixtureKeys=new Map(records.flatMap(r=>[r.id,...r.aliases].map(k=>[key(k),r])));
 const {exchangeItems}=fixture().views[0];
 for(const row of exchangeItems)for(const [id,name] of [[row.id,row.name],[row.quoteId,row.quoteName]]){
  assert.equal(fixtureKeys.get(key(id))?.name,name,`Missing or mismatched artwork: ${id}`);
 }
});
