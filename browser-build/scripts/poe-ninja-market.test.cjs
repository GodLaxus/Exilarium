'use strict';
const assert=require('node:assert/strict');
const {makeRelay}=require('./poe-ninja-relay.cjs');
const {market}=require('./poe-ninja-economy.cjs');
const HOUR=3600000;
let now=Date.now(),op='good',seen=[];
const core={primary:'divine',items:[{id:'exalted',name:'Exalted Orb'},{id:'chaos',name:'Chaos Orb'},{id:'divine',name:'Divine Orb'}]};
const currency={core,lines:[
 {id:'exalted',primaryValue:0.004,volumePrimaryValue:100,maxVolumeCurrency:'divine',sparkline:{data:[null,-2,1],totalChange:1}},
 {id:'chaos',primaryValue:.06,volumePrimaryValue:900,maxVolumeCurrency:'divine',sparkline:{data:[1,2,3],totalChange:3}},
 {id:'lesser-rune',primaryValue:.005}]};
const stash={core,lines:[{id:1,name:'Test Unique',baseType:'Example Bow',primaryValue:12,listingCount:5,corrupted:true,sparkLine:{data:[0,null,7],totalChange:7},volumePrimaryValue:999}]};
(async()=>{
 const s=makeRelay({port:0,now:()=>now,fetcher:async(u,o)=>{
  seen.push([u.pathname,u.searchParams.get('league'),u.searchParams.get('type'),o.headers['if-none-match']]);
  assert.equal(u.origin,'https://poe.ninja');assert.equal(o.redirect,'error');
  if(op==='429')return new Response(null,{status:429,headers:{'retry-after':'90'}});
  if(op==='304')return new Response(null,{status:304});
  if(op==='bad')return new Response(JSON.stringify({lines:'broken'}));
  const body=u.pathname.endsWith('/leagues')?[{id:'Standard',name:'Standard'},{id:'Hardcore',name:'Hardcore'}]:
   u.pathname.includes('/stash/')?stash:currency;
  return new Response(JSON.stringify(body),{headers:{etag:'"preview"','cache-control':'public, max-age=600'}});
 }});
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 try{
  const b='http://127.0.0.1:'+s.address().port+'/api/poe-ninja/';
  const get=(route,init)=>fetch(b+route,init);
  assert.equal((await get('market?league=Standard&category=SkillGem')).status,400);
  assert.equal((await get('market?league=Standard&category=Currency&category=Runes')).status,400);
  assert.equal((await get('market?league=Standard&category=Currency',{headers:{origin:'https://unrelated.invalid'}})).status,403);
  assert.equal(seen.length,0);
  assert.equal((await (await get('leagues')).json()).leagues.length,2);
  const route='market?league=Standard&category=Currency';
  let res=await (await get(route)).json();
  assert.equal(res.rates.chaosRate,15);assert.equal(res.rates.divineRate,250);
  assert.equal(res.rows[0].activity,100);assert.equal(res.rows[0].pair,'Divine Orb');
  assert.deepEqual(res.rows[0].samples,[null,-2,1]);
  assert.equal((await (await get('currency?league=Standard')).json()).chaosRate,15);assert.equal(seen.length,2);
  now+=HOUR-1;
  assert.equal((await (await get(route)).json()).fetchedAt,res.fetchedAt);assert.equal(seen.length,2);
  now+=1;op='304';
  const cached=await (await get(route)).json();
  assert.equal(seen.at(-1)[3],'"preview"');assert.equal(cached.fetchedAt,res.fetchedAt);
  assert.equal(Date.parse(cached.refreshAfter),now+HOUR);
  now+=HOUR;op='429';
  const fallback=await (await get(route)).json();
  assert.equal(fallback.stale,true);assert.equal(fallback.rates.chaosRate,15);
  const other=await get(route.replace('Standard','Hardcore'));
  assert.equal(other.status,429);assert.equal(other.headers.get('retry-after'),'90');
  now+=90001;op='good';
  const unique=await (await get('market?league=Standard&category=UniqueWeapons')).json();
  assert.equal(unique.kind,'stash');assert.equal(unique.rows[0].activity,5);
  assert.match(unique.rows[0].variant,/Corrupted/);
  assert.equal(unique.rates,undefined);
  assert.equal(seen.at(-1)[0],'/poe2/api/economy/stash/current/item/overview');
  now+=HOUR;op='bad';
  const invalid=await (await get('market?league=Standard&category=UniqueWeapons')).json();
  assert.equal(invalid.stale,true);assert.equal(invalid.rows[0].name,'Test Unique');
  assert.equal(market({...currency,lines:[{id:'bad',primaryValue:1,sparkline:{data:[null,'bogus'],totalChange:9}}]},'Standard','Currency').rows[0].change,null);
  console.log('PASS economy relay: supported routes, per-league/category caching, currency reuse, conditional 304, 429, stale fallback, listings vs volume, and CORS/input controls');
 }finally{await new Promise(resolve=>s.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const {market,changes,equivalents}=require('./market-snapshot.cjs');
 const now=Date.parse('2026-12-17T15:00:00Z');
 const dated={id:50,name:'Timed Staff',primaryValue:2,listingCount:11,updatedAt:'2026-12-17T15:00:00Z',
  history:{unit:'divine',points:[{timestamp:'2026-12-10T15:00:00Z',value:1},{timestamp:'bad',value:33},{timestamp:'2026-12-16T15:00:00Z',value:1.6},{timestamp:'2026-12-17T15:00:00Z',value:2}]}};
 const sparse={id:51,name:'Provider relative',primaryValue:3,sparkLine:{data:[0,null,5],totalChange:5}};
 const absent={id:52,name:'Quantity only',listingCount:0};
 const out=market({core:{primary:'divine',rates:{exalted:240,chaos:20}},lines:[dated,sparse,absent]},'Standard','UniqueWeapons',now);
 assert.deepEqual(out.rows[0].history.map(x=>x.value),[1,1.6,2]);assert.equal(out.rows[0].partial,true);
 assert.deepEqual(changes(out.rows[0],now),{day:25,week:100});
 assert.deepEqual(equivalents(2,out.refs),{exalted:480,chaos:40,divine:2});
 assert.deepEqual(out.rows[1].samples,[0,null,5]);assert.equal(out.rows[1].history,undefined);
 assert.equal(out.rows[2].price,null);assert.deepEqual(out.rows[2].samples,[]);assert.equal(out.rows[2].activity,0);
 assert.deepEqual(changes(out.rows[2],now),{day:null,week:null});
 assert.deepEqual(equivalents(2,{divine:1}),{exalted:null,chaos:null,divine:2});
 const unverified=market({core:{primary:'divine'},lines:[{id:5,name:'Wrong unit',primaryValue:3,series:{unit:'chaos',data:[['2026-12-16T15:00:00Z',30]]}}]},'Standard','UniqueWeapons',now);
 assert.equal(unverified.rows[0].history,undefined);
 assert.deepEqual(changes(out.rows[0],now+60000),{day:null,week:null});
 console.log('PASS market fixtures: timed prices and exact deltas, sparse relative history, partial/missing history, verified same-snapshot equivalents and no fabricated prices');
}
