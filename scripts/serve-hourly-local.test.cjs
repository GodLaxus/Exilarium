'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {request}=require('node:http');
const {previewConfig,startPreview}=require('./serve-hourly-local.cjs');
const HOUR=3_600_000, initial=Date.UTC(2026,1,10,12,22);
const path='/market/ggg-currency-v1.json';

function hit(url,{headers={},method='GET'}={}){
  return new Promise((ok,no)=>{
    const req=request(url,{headers,method},res=>{
      let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);
      res.on('end',()=>ok({status:res.statusCode,headers:res.headers,body}));
    });
    req.on('error',no);req.end();
  });
}

test('loopback settings do not read or modify publication flags',()=>{
  assert.deepEqual(previewConfig({}),previewConfig({PAGES_DEPLOY_AUTHORIZED:'NO',GGG_DATA_PUBLICATION_APPROVED:'NO'}));
  assert.throws(()=>previewConfig({POE2_MARKET_LEAGUE:'a\nb'}));
  assert.throws(()=>previewConfig({GGG_DATA_CONTACT:'javascript:example'}));
  assert.match(previewConfig({}).agent,/\(contact: https:\/\/github\.com\/GodLaxus\)$/);
  assert.match(previewConfig({GGG_DATA_CONTACT:'https://example.invalid/contact'}).agent,/\(contact: https:\/\/example\.invalid\/contact\)$/);
});

test('local preview is loopback-only, single-flight hourly, no provider or file leakage',async t=>{
  let count=0,now=initial,broken=false;
  const server=startPreview({clock:()=>now,run:async({prior,cfg,startAtLatest})=>{
    assert.equal(startAtLatest,true);
    assert.equal(cfg.league,'Conquerors of Wraeclast');
    assert.equal(Boolean(prior),count>0);
    count++;
    if(broken)throw Error('not available');
    return {league:cfg.league,view:{fetchedAt:new Date(Math.floor(now/HOUR)*HOUR).toISOString(),stale:false},lastAttemptAt:null};
  }});
  t.after(()=>{server.closeAllConnections();server.close();});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const home=await hit(url);
  assert.equal(home.status,200);assert.match(home.body,/compendium-market-feed" content="local-preview"/);assert.equal(count,0);
  assert.equal((await hit(url+path,{headers:{Host:'unexpected.example'}})).status,403);
  assert.equal((await hit(url+path,{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  assert.equal((await hit(url+path,{headers:{Origin:'https://unrelated.example'}})).status,403);
  assert.equal((await hit(url+path,{method:'POST'})).status,405);
  assert.equal((await hit(url+path,{method:'HEAD'})).status,503);
  assert.equal((await hit(url+'/scripts/ggg-market.cjs')).status,404);
  assert.equal(count,0);
  const requests=await Promise.all([hit(url+path),hit(url+path),hit(url+path)]);
  assert.equal(count,1);
  assert.ok(requests.every(r=>r.status===200&&r.body===requests[0].body));
  assert.ok(requests[0].headers.etag);
  const old=JSON.parse(requests[0].body).views[0];
  assert.equal((await hit(url+path,{headers:{'If-None-Match':requests[0].headers.etag}})).status,304);
  broken=true;now+=HOUR;
  const stale=JSON.parse((await hit(url+path)).body).views[0];
  assert.equal(count,2);assert.equal(stale.stale,true);assert.equal(stale.fetchedAt,old.fetchedAt);
  await hit(url+path);assert.equal(count,2);
  broken=false;now+=HOUR;
  const fresh=JSON.parse((await hit(url+path)).body).views[0];
  assert.equal(count,3);assert.equal(fresh.stale,false);assert.notEqual(fresh.fetchedAt,old.fetchedAt);
});
