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
test('adjacent completed hours emit same-league changes, including decreases and zero',async()=>{
 const {cacheState}=require('./ggg-pages-run.cjs');
 const first=await run(latest(cursor,[row('chaos','exalted',10,40),row('divine','exalted',2,400)]));
 const n=first.cursor, now=stamp+2*H, calls=[];
 const next=await run(u=>{
  const requested=Number(u.pathname.split('/').at(-1));calls.push(requested);
  return latest(n,[row('chaos','exalted',10,50),row('divine','exalted',2,360),
    row('chaos','exalted',1,400,'Hardcore')])(u);
 },cacheState(first),now);
 assert.deepEqual(calls,[n,n+3600]);
 assert.deepEqual(next.view.rows.map(({id,change})=>[id,change]),[['chaos',25],['divine',-10]]);
 const persisted=cacheState(next);
 assert.deepEqual(persisted.view.rows.map(r=>r.change),[25,-10]);
 const bad=structuredClone(next.view);bad.rows[0].change=26;
 assert.equal(M.isView(bad,cfg.league),false);
 // Existing stored snapshots used null even where a prior price was retained.
 persisted.view.rows.forEach(r=>{r.change=null;});
 const again=await run(latest(next.cursor,[row('chaos','exalted',10,50),row('divine','exalted',2,360)]),persisted,now+2*H);
 assert.deepEqual(again.view.rows.map(r=>r.change),[0,0]);
 const changedLeague=await run(latest(Math.floor((now+H)/H)*3600-7200,[row('chaos','exalted',10,50,'Hardcore')]),
  persisted,now+H,M.config({...env,POE2_MARKET_LEAGUE:'Hardcore'}));
 assert.equal(changedLeague.view.rows[0].change,null);
});
test('extreme hourly percentages stay null without discarding valid rates',async()=>{
 const first=await run(latest(cursor,[row('chaos','exalted',1_000_000,1)]));
 const next=await run(latest(first.cursor,[row('chaos','exalted',1,1)]),first,stamp+2*H);
 assert.equal(next.view.rows[0].price,1);
 assert.equal(next.view.rows[0].change,null);
 assert.ok(M.isView(next.view,cfg.league));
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
 assert.equal(next.view.rows[0].change,null);
 const forged=structuredClone(next.view);forged.rows[0].change=20;
 assert.equal(M.isView(forged,cfg.league),false);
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

function rawPair(a,b,baseVolume,quoteVolume,league='Standard',first=null,second=null) {
  const pack=v=>v&&{[a]:v[0],[b]:v[1]};
  return {league,market_id:b+'|'+a,market_pair:[b,a],volume_traded:pack([baseVolume,quoteVolume]),
    lowest_ratio:pack(first),highest_ratio:pack(second)};
}
const unknown='Metadata/Items/MapFragments/ExampleRubyFog', other='Metadata/Items/Expedition/ExampleCopperRune';
test('official item rows retain direct unit bases, safely label unknown IDs, and do not mix league or range',async()=>{
 const market=[
  rawPair(unknown,ids.exalted,3,9,'Standard',[1,4],[1,2]), // Labels intentionally inverted vs view orientation.
  rawPair(unknown,ids.chaos,4,12,'Standard',[1,900],[1,999]), // Weighted aggregate outside source endpoint range.
  rawPair(unknown,ids.divine,2,1,'Hardcore',[1,4],[1,2]),
  rawPair(other,unknown,20,80,'Standard',[1,2],[1,5]),
  rawPair(ids.chaos,ids.exalted,10,40,'Standard',[1,2],[1,6]),
  rawPair('Metadata/Items/Gems/OnlyMint',other,5,17,'Standard')
 ];
 const result=await run(latest(cursor,market));
 const v=result.view;
 const direct=(id,q)=>v.exchangeItems.find(r=>r.id===id&&r.quoteId===q);
 const ex=direct(unknown,'exalted'), ch=direct(unknown,'chaos');
 assert.deepEqual([ex.name,ex.nameKnown,ex.quoteName,ex.quoteNameKnown],['Example Ruby Fog',false,'Exalted Orb',true]);
 assert.deepEqual([ex.price,ex.low,ex.high,ex.baseVolume,ex.quoteVolume],[3,2,4,3,9]);
 assert.deepEqual([ch.price,ch.low,ch.high],[3,null,null]);
 assert.equal(direct(unknown,'divine'),undefined);
 assert.deepEqual([direct(other,unknown).price,direct(other,unknown).quoteNameKnown],[4,false]);
 assert.equal(direct('Metadata/Items/Gems/OnlyMint',other).price,3.4);
 assert.deepEqual([v.pairs[0].low,v.pairs[0].high],[2,6]);
 assert.equal(v.pairs[0].history[0].quoteVolume,40);
 assert.equal(v.rates,undefined);
 assert.ok(M.isView(v,cfg.league));
});
test('exchange item history is keyed by its fixed quote basis and preserves missing hours',async()=>{
 const first=await run(latest(cursor,[rawPair(unknown,ids.exalted,4,8),rawPair(unknown,ids.chaos,2,10)]));
 const n=first.cursor, now=stamp+2*H;
 const next=await run(u=>{
  const c=Number(u.pathname.split('/').at(-1));
  if(c===n)return response(c+3600,[rawPair(unknown,ids.chaos,10,70)]);
  if(c===n+3600)return response(c+3600,[rawPair(unknown,ids.exalted,1,4)]);
  return response(c,[]);
 },first,now);
 const r=next.view.exchangeItems.find(x=>x.id===unknown&&x.quoteId==='exalted');
 assert.deepEqual(r.history.map(p=>[p.time,p.value]),[[iso(n*1000),2],[iso((n+7200)*1000),4]]);
 assert.equal(next.view.exchangeItems.some(x=>x.id===unknown&&x.quoteId==='chaos'),false);
 assert.ok(M.isView(next.view,cfg.league));
});
test('all published directional quotes emit their own adjacent-hour changes, without crossing gaps or units',async()=>{
 const {cacheState}=require('./ggg-pages-run.cjs');
 const base="Metadata/Items/Currency/CurrencyUpgradeMagicToRare", quoteId="Metadata/Items/Currency/CurrencyLesserEssenceAlly";
 const first=await run(latest(cursor,[
  row('divine','chaos',3,120),rawPair(base,ids.exalted,4,8),rawPair(base,ids.chaos,2,10),
  rawPair(quoteId,base,2,16)
 ]));
 assert.ok(first.view.exchangeItems.every(r=>r.change===null&&r.previousRate===undefined));
 const n=first.cursor, now=stamp+2*H, calls=[];
 const second=await run(u=>{
  calls.push(Number(u.pathname.split('/').at(-1)));
  return latest(n,[row('divine','chaos',3,150), rawPair(base,ids.chaos,2,10),rawPair(quoteId,base,2,20)])(u);
 },cacheState(first),now);
 assert.deepEqual(calls,[n,n+3600]);
 const get=(state,id,quote)=>state.view.exchangeItems.find(r=>r.id===id&&r.quoteId===quote);
 for(const [id,quote,previousRate,change] of [
  ['divine','chaos',40,25],['chaos','divine',1/40,(1/50-1/40)/(1/40)*100],
  [base,'chaos',5,0],[quoteId,base,8,25]
 ]) {
  const r=get(second,id,quote);
  assert.deepEqual([r.previousRate,r.change],[previousRate,change]);
  const saved=get(cacheState(second),id,quote);
  assert.deepEqual([saved.previousRate,saved.change],[previousRate,change]);
 }
 const third=await run(latest(second.cursor,[rawPair(base,ids.exalted,4,12)]),cacheState(second),now+H);
 assert.equal(get(third,base,'exalted').change,null);
 assert.equal(get(third,base,'exalted').previousRate,undefined);
 assert.ok(M.isView(third.view,cfg.league));
});
test('full breadth of synthetic liquid markets stays under browser byte cap without dropping current rows',async()=>{
 const markets=[];
 for(let i=0;i<700;i++) {
  const id='Metadata/Items/Currency/ExampleExchangeItem'+i;
  for(const q of Object.values(ids))markets.push(rawPair(id,q,9,12,'Standard',[1,1],[1,2]));
 }
 const initial=await run(latest(cursor,markets));
 assert.ok(initial.view);
 assert.equal(initial.view.exchangeItems.length,2103);
 assert.ok(Buffer.byteLength(JSON.stringify(M.publicSnapshot(initial,cfg.attribution)))<1_000_000);
 const n=initial.cursor;
 const result=await run(latest(n,markets),initial,stamp+2*H);
 assert.equal(result.view.exchangeItems.length,2103);
 assert.ok(result.view.exchangeItems.every(r=>r.change===0&&r.previousRate===r.price));
 assert.ok(Buffer.byteLength(JSON.stringify(M.publicSnapshot(result,cfg.attribution)))<1_000_000);
 assert.ok(M.isView(result.view,cfg.league));
});

test('item 24-hour and 7-day anchors and a 30-day core pair anchor survive staged byte budgeting',async()=>{
 const first=await run(latest(cursor,pairs())), n=first.cursor, end=(n+3600)*1000;
 const point=(h,value)=>({time:iso(end-h*H),value,low:null,high:null,baseVolume:2,quoteVolume:value*2});
 first.exchangeSeries['chaos|exalted']=[point(168,5),point(24,6),point(1,6.5)];
 first.pairSeries['divine|exalted']=[point(720,180),point(168,190),point(24,195),point(1,200)];
 const markets=pairs();
 for(let i=0;i<700;i++)for(const q of Object.values(ids))
  markets.push(rawPair('Metadata/Items/Currency/ExampleBudgetComparison'+i,q,2,5));
 const ready=await run(latest(n,markets),first,stamp+2*H);
 assert.equal(ready.view.fetchedAt,iso(end));
 const item=ready.view.exchangeItems.find(r=>r.id==='chaos'&&r.quoteId==='exalted');
 assert.deepEqual(item.history.map(p=>p.time),[168,24,1,0].map(h=>iso(end-h*H)));
 const core=ready.view.pairs.find(r=>r.base==='divine'&&r.quote==='exalted');
 assert.deepEqual(core.history.map(p=>p.time),[720,168,24,1,0].map(h=>iso(end-h*H)));
 assert.ok(ready.view.rows.find(r=>r.id==='divine').history.length<=168);
 assert.ok(M.isView(ready.view,cfg.league));
 assert.ok(Buffer.byteLength(JSON.stringify(M.publicSnapshot(ready,cfg.attribution)))<1_000_000);
});

test('Trade league activity comes from validated completed-hour PoE2 markets independently of the Economy view',async()=>{
 const a='The Next Dawn',b='Hardcore The Next Dawn';
 const hits=[...pairs(),row('chaos','exalted',1,55,a),row('divine','exalted',1,77,b),
   row('chaos','exalted',1,2,'Hardcore SSF '+a),row('chaos','exalted',1,2,'HCSSF '+a),row('chaos','exalted',1,2,'Solo Self-Found '+a),
   row('chaos','exalted',0,77,'No Volume'),
   {...row('chaos','exalted',1,2,'Bad Pair'),market_id:'bad'},
   row('chaos','exalted',1,2,'<script>bad</script>')];
 const first=await run(latest(cursor,hits));
 const firstDoc=M.publicSnapshot(first,cfg.attribution);
 assert.deepEqual(firstDoc.tradeLeagues,[b,'Standard',a]);
 assert.equal(firstDoc.tradeLeaguesObservedAt,firstDoc.views[0].fetchedAt);
 assert.equal(firstDoc.views[0].league,'Standard');
 const j=first.cursor, now=stamp+2*H;
 const second=await run(latest(j,[row('chaos','exalted',1,4,'Later Dawn')]),first,now);
 const doc=M.publicSnapshot(second,cfg.attribution);
 assert.equal(doc.views[0].fetchedAt,firstDoc.views[0].fetchedAt);
 assert.equal(doc.views[0].stale,true);
 assert.deepEqual(doc.tradeLeagues,['Later Dawn',b,'Standard',a]);
 assert.equal(doc.tradeLeaguesObservedAt,iso((j+3600)*1000));
 const n=second.cursor;
 for(const fetcher of [()=>response(n+3600,[]),()=>new Response(null,{status:503}),()=>response(n+7200,hits)]){
   const interrupted=M.publicSnapshot(await run(fetcher,second,now+H),cfg.attribution);
   assert.deepEqual(interrupted.tradeLeagues,doc.tradeLeagues);
   assert.equal(interrupted.tradeLeaguesObservedAt,doc.tradeLeaguesObservedAt);
 }
 const laterCursor=n+48*3600;
 const next=await run(latest(laterCursor,[row('chaos','exalted',1,4,'Later Dawn')]),{...second,cursor:laterCursor},now+49*H);
 assert.deepEqual(M.publicSnapshot(next,cfg.attribution).tradeLeagues,['Later Dawn']);
});
test('unsupported or duplicated Trade names and invalid timestamps are rejected',()=>{
 const names=['Standard','Hardcore The Next Dawn'], at=iso((cursor+3600)*1000);
 assert.ok(M.validTradeLeagues(names,at,(cursor+3600)*1000));
 for(const bad of [[],['HCSSF'],['SSF The Next Dawn'],['Standard','standard'],['<unsafe>'],['Standard '],Array.from({length:33},(_,i)=>'League '+i)]){
   assert.ok(!M.validTradeLeagues(bad,at,(cursor+3600)*1000), JSON.stringify(bad));
 }
 assert.ok(!M.validTradeLeagues(names,at,cursor*1000));
 assert.ok(!M.validTradeLeagues(names,iso((cursor+1800)*1000),(cursor+3600)*1000));
});
