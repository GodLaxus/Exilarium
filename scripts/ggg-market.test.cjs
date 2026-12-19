'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./ggg-market.cjs');
const H=3_600_000, stamp=Date.parse('2026-12-19T03:17:00.000Z');
const cursor=Math.floor(stamp/H)*3600-7200;
const iso=n=>new Date(n).toISOString();
const ids=Object.fromEntries(Object.entries({exalted:'CurrencyAddModToRare',chaos:'CurrencyRerollRare',divine:'CurrencyModValues'}).map(([k,v])=>[k,'Metadata/Items/Currency/'+v]));
const env={PAGES_DEPLOY_AUTHORIZED:'YES',GGG_DATA_PUBLICATION_APPROVED:'YES',GGG_DATA_REUSE_REFERENCE:'test config only',
 GGG_DATA_ATTRIBUTION:'Source: GGG (mock only)',GGG_DATA_CONTACT:'mailto:test@example.invalid',POE2_MARKET_LEAGUE:'Standard'};
const cfg=M.config(env);
const row=(a,b,x,y,league='Standard')=>({league,market_id:ids[b]+'|'+ids[a],market_pair:[ids[b],ids[a]],
 volume_traded:{[ids[a]]:x,[ids[b]]:y},lowest_ratio:{[ids[a]]:1,[ids[b]]:991},highest_ratio:{[ids[a]]:1,[ids[b]]:992}});
const pairs=()=>[row('chaos','exalted',8,50),row('divine','exalted',2,400),row('divine','chaos',3,124)];
const response=(n, markets, headers={})=>new Response(JSON.stringify({next_change_id:n,markets}),{status:200,headers});
const latest=(n,markets)=>u=>Number(u.pathname.split('/').at(-1))===n?response(n+3600,markets):response(n+3600,[]);
const run=(fetcher,prior=null,now=stamp,c=cfg)=>M.collect({cfg:c,prior,fetcher,clock:()=>now,pause:async()=>{}});
test('fail closed with no HTTP or OAuth secret when any approval is absent',async()=>{
 for(const key of Object.keys(env).filter(k=>k!=='POE2_MARKET_LEAGUE')) {
  await assert.rejects(run(()=>{throw new Error('must not request');},null,stamp,M.config({...env,[key]:''})),/approval/);
 }
 assert.throws(()=>M.config({...env,POE2_MARKET_LEAGUE:'bad/league'}),/league/);
});
test('one configured league, canonical direct pairs, completed-hour observations, unit ratios',async()=>{
 const calls=[];
 const state=await run((url,options)=>{
  assert.equal(url.origin,'https://web.poecdn.com');
  const n=Number(url.pathname.split('/').at(-1));calls.push(n);
  assert.equal(url.pathname,'/api/currency-exchange/poe2/'+n);
  assert.equal(options.headers.authorization,undefined);
  assert.match(options.headers['user-agent'],/^OAuth exiles-compendium\/0.4.2-alpha \(contact: test@example\.invalid\)$/);
  if(n===cursor)return response(n+3600,[...pairs(),row('chaos','exalted',1,9000,'Hardcore'),
   {league:'Standard',market_pair:['random-other-item',ids.exalted]}]);
  return response(n,[]);
 });
 assert.deepEqual(calls,[cursor,cursor+3600]);
 const doc=M.publicSnapshot(state,cfg.attribution), view=doc.views[0];
 assert.equal(doc.schema,M.PUBLIC_SCHEMA);assert.equal(doc.provider,M.PROVIDER);
 assert.equal(doc.attribution,cfg.attribution);assert.equal(view.observationStart,iso(cursor*1000));
 assert.equal(view.fetchedAt,iso((cursor+3600)*1000));assert.notEqual(view.fetchedAt,state.lastAttemptAt);
 assert.deepEqual(view.pairs.map(p=>[p.base,p.quote,p.rate]),[['chaos','exalted',6.25],['divine','exalted',200],['divine','chaos',124/3]]);
 assert.deepEqual(view.rows.map(x=>[x.observedAt,x.price,x.activity,x.change]),[[view.fetchedAt,6.25,50,null],[view.fetchedAt,200,400,null]]);
 assert.equal(view.rates.schema,M.RATE_SCHEMA);assert.equal(view.rates.chaosRate,6.25);assert.equal(view.rates.divineRate,200);
 assert.ok(M.isView(view,cfg.league));assert.ok(!M.isView(view,'Hardcore'));
});
test('missing or ambiguous Exalted pairs cannot apply rates; Divine/Chaos only remains valid',async()=>{
 const state=await run(latest(cursor,[row('divine','chaos',3,124),row('chaos','exalted',2,50),
  row('exalted','chaos',50,2),row('divine','exalted',0,25),row('divine','exalted',1.01,25)]));
 assert.equal(state.view.rows.length,0);assert.equal(state.view.pairs.length,1);assert.equal(state.view.rates,undefined);
 assert.ok(M.isView(state.view,cfg.league));
});
test('read-only failed/empty/unchanged/304 preserve last observation and history',async()=>{
 const first=await run((_,opt)=>latest(cursor,pairs())(_,opt));
 assert.equal(first.view.rows[0].history.length,1);
 const at=stamp+2*H, n=first.cursor;
 const bad=await run(()=>new Response('invalid json',{status:200}),first,at);
 assert.equal(bad.cursor,n);assert.equal(bad.view.fetchedAt,first.view.fetchedAt);assert.equal(bad.view.stale,true);
 assert.deepEqual(bad.view.rows,first.view.rows);
 const empty=await run(()=>response(n+3600,[],{etag:'"same"'}),first,at);
 assert.equal(empty.cursor,n);
 const notModified=await run((_,options)=>{
   assert.equal(options.headers['if-none-match'],'"same"');return new Response(null,{status:304});
 },empty,at+H);
 assert.equal(notModified.cursor,n);assert.deepEqual(notModified.view,empty.view);
 const unchanged=await run(()=>response(n,pairs()),first,at);
 assert.deepEqual(unchanged.view,first.view);
 const leap=await run(()=>response(n+7200,pairs()),first,at);
 assert.equal(leap.cursor,n);assert.equal(leap.view.fetchedAt,first.view.fetchedAt);
});
test('published history records distinct completed windows only, no cross-league fallback',async()=>{
 const first=await run(latest(cursor,pairs())), n=first.cursor, at=stamp+2*H;
 const next=await run(u=>{
  const c=Number(u.pathname.split('/').at(-1));
  if(c===n)return response(c+3600,[row('divine','exalted',2,440)]);
  if(c===n+3600)return response(c+3600,[row('chaos','exalted',8,60)]);
  return response(c,[]);
 },first,at);
 assert.deepEqual(next.view.rows.map(r=>[r.id,r.history.map(x=>x.time)]),[['chaos',[iso(n*1000),iso((n+7200)*1000)]]]);
 assert.equal(next.view.rates,undefined);
 const another=await run(u=>response(Number(u.pathname.split('/').at(-1)),[]),next,at,M.config({...env,POE2_MARKET_LEAGUE:'Hardcore'}));
 assert.deepEqual(M.publicSnapshot(another,cfg.attribution).views,[]);
});
test('rate-limit and exponential backoff persist, and requests, response size and duration are bounded',async()=>{
 const names={'Retry-After':'4000','X-Rate-Limit-Rules':'Client','X-Rate-Limit-Client':'2:60:60',
  'X-Rate-Limit-Client-State':'2:60:7200'};
 assert.equal(M.rateDelay(new Headers(names),stamp),2*H);
 let calls=0;
 const limited=await run(()=>{calls++;return new Response(null,{status:429,headers:names});});
 assert.equal(calls,1);assert.equal(limited.backoffUntil,stamp+2*H);
 await run(()=>{calls++;throw new Error('No request during backoff.');},limited,stamp+H);
 assert.equal(calls,1);
 const again=await run(()=>{throw new Error('network');},limited,stamp+2*H);
 assert.equal(again.failures,2);assert.equal(again.backoffUntil,stamp+4*H);
 const big=await run(()=>new Response('{}',{headers:{'content-length':'999999999'}}));
 assert.equal(big.cursor,cursor);assert.equal(big.view,null);assert.equal(big.failures,1);
 const at=stamp+12*H;
 const capped=await run((u,o)=>{
   calls++;assert.ok(o.signal);
   const n=Number(u.pathname.split('/').at(-1));
   return response(n+3600,pairs());
 },limited,at);
 assert.equal(calls,5);assert.equal(capped.cursor,cursor+4*3600);
});
