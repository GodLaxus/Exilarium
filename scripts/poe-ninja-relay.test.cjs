'use strict';
const assert=require('node:assert/strict');
const {makeRelay,normalize}=require('./poe-ninja-relay.cjs');
const base=Date.parse('2025-09-12T00:00Z');let now=base,count=0,op='good';
const json={core:{primary:'divine'},lines:[{id:'exalted',primaryValue:1/240},{id:'chaos',primaryValue:1/20},{id:'divine',primaryValue:1}]};
const close=server=>new Promise(resolve=>server.close(resolve));
(async()=>{
 assert.throws(()=>normalize({...json,lines:json.lines.slice(1)},'Standard',now),/missing/);
 assert.throws(()=>normalize({...json,lines:[...json.lines,json.lines[0]]},'Standard',now),/missing/);
 assert.deepEqual(normalize({core:{primary:'exalted'},lines:[{id:'chaos',primaryValue:12},{id:'divine',primaryValue:240}]},'Standard',now),{schema:'exilarium-poe-ninja-v1',league:'Standard',chaosRate:12,divineRate:240,fetchedAt:new Date(now).toISOString()});
 const server=makeRelay({port:0,now:()=>now,fetcher:async(url,options)=>{
   count++;
   assert.equal(url.origin,'https://poe.ninja');assert.equal(url.pathname,'/poe2/api/economy/exchange/current/overview');
   assert.equal(url.searchParams.get('type'),'Currency');assert.equal(options.redirect,'error');
   assert.match(options.headers['user-agent'],/Exilarium/);
   if(op==='304'){assert.equal(options.headers['if-none-match'],'"test"');return new Response(null,{status:304})}
   if(op==='429')return new Response(null,{status:429,headers:{'retry-after':'90'}});
   if(op==='network')throw new Error('synthetic connection drop');
   if(op==='broken')return new Response('{broken');
   return new Response(JSON.stringify(json),{headers:{etag:'"test"','cache-control':'public, max-age=600'}});
 }});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const b='http://127.0.0.1:'+server.address().port, url=b+'/api/poe-ninja/currency?league=Standard';
  const blocked=await fetch(url,{headers:{origin:'https://other.test'}});assert.equal(blocked.status,403);assert.equal(count,0);
  assert.equal((await fetch(url+'&url=https://other.test')).status,400);assert.equal(count,0);
  const initial=await fetch(url);assert.equal(initial.status,200);
  assert.equal(initial.headers.get('access-control-allow-origin'),null);
  const saved=await initial.json();assert.equal(saved.chaosRate,12);assert.equal(saved.divineRate,240);assert.equal(count,1);
  now+=599999;assert.deepEqual(await (await fetch(url)).json(),saved);assert.equal(count,1);
  now+=1;op='304';assert.deepEqual(await (await fetch(url)).json(),saved);assert.equal(count,2);
  now+=600001;op='429';const busy=await fetch(url);assert.equal(busy.status,429);assert.equal(busy.headers.get('retry-after'),'90');
  assert.equal((await fetch(url.replace('Standard','Hardcore'))).status,429);assert.equal(count,3);
  now+=90001;op='network';assert.equal((await fetch(url)).status,502);
  now+=15001;op='broken';assert.equal((await fetch(url)).status,502);
  console.log('PASS relay: fixed upstream, origin/input checks, unit normalization, caching, ETag, 429 backoff, unreachable and malformed responses');
 }finally{await close(server)}
})().catch(e=>{console.error(e);process.exitCode=1});
