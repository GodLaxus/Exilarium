'use strict';
const S=require('./market-snapshot.cjs');
const ROOT='https://poe.ninja';
const PATH='/poe2/api/economy/';
const {LEAGUE,EXCHANGE,STASH}=S;
const HOUR=3600000, MAX=4*1024*1024;
const short=(v,n=120)=>typeof v==='string'&&v.trim()?v.trim().slice(0,n):'';
class FeedError extends Error{
 constructor(status,message,retry=0){super(message);this.status=status;this.retry=retry;}
}
function normalize(raw,league,at){try{return S.rates(raw,league,at)}catch(e){throw new FeedError(502,e.message)}}
function market(raw,league,category,at){try{return S.market(raw,league,category,at)}catch(e){throw new FeedError(502,e.message)}}
function leagues(raw){
 if(!Array.isArray(raw)||raw.length>100)throw new FeedError(502,'PoE Ninja league list format changed.');
 const seen=new Set(),out=[];
 for(const r of raw){if(typeof r?.id!=='string'||!LEAGUE.test(r.id)||!short(r.name)||seen.has(r.id))continue;seen.add(r.id);out.push({id:r.id,name:short(r.name)});}
 if(!out.length)throw new FeedError(502,'PoE Ninja did not return active leagues.');
 return out;
}
async function readPayload(response){
 if(Number(response.headers.get('content-length'))>MAX)throw new FeedError(502,'PoE Ninja response is too large.');
 const chunks=[];let size=0;
 for await(const value of response.body||[]){size+=value.byteLength;if(size>MAX)throw new FeedError(502,'PoE Ninja response is too large.');chunks.push(Buffer.from(value));}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new FeedError(502,'PoE Ninja did not return valid JSON.');}
}
function createEconomy({fetcher,now,agent}){
 const cache=new Map(),pending=new Map();
 let busy=false,nextOverview=0,nextCatalog=0,rateLimitedUntil=0;
 const key=(league,category)=>JSON.stringify([league,category]);
 function view(entry,stale=false,warning=''){
  return {entry,stale,warning};
 }
 function get(league,category,{full=true}={}){
  const k=key(league,category),previous=cache.get(k),t=now(),catalog=category==='leagues';
  if(previous&&t<(full?previous.refreshAfter:previous.legacyAfter))return Promise.resolve(view(previous));
  if(pending.has(k))return pending.get(k).catch(e=>{if(full&&previous&&now()-previous.at<=7*24*HOUR)return view(previous,true,e.message);throw e});
  const retryAt=Math.max(rateLimitedUntil,catalog?nextCatalog:nextOverview);
  if(busy||t<retryAt){
   const e=new FeedError(429,t<rateLimitedUntil?'PoE Ninja is rate-limiting requests.':'The local launcher is cooling down.',Math.max(1,Math.ceil((retryAt-t)/1000)));
   if(full&&previous&&t-previous.at<=7*24*HOUR)return Promise.resolve(view(previous,true,e.message));
   return Promise.reject(e);
  }
  busy=true;
  if(catalog)nextCatalog=t+15000;else nextOverview=t+15000;
  const work=Promise.resolve().then(async()=>{
   try{
    const u=new URL(PATH+(catalog?'leagues':EXCHANGE.has(category)?'exchange/current/overview':'stash/current/item/overview'),ROOT);
    if(!catalog){u.searchParams.set('league',league);u.searchParams.set('type',category);}
    const headers={'accept':'application/json','user-agent':agent};
    if(previous?.etag)headers['if-none-match']=previous.etag;
    const response=await fetcher(u,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(8000)});
    const cc=response.headers.get('cache-control')||'';
    const maxAge=/(?:^|,)\s*max-age=(\d+)/i.exec(cc);
    const age=Number(response.headers.get('age')||0);
    const period=Math.max(300000,Number(maxAge?.[1]||0)*1000-(Number.isFinite(age)&&age>=0?age*1000:0));
    const stamp=now(),legacyAfter=stamp+period,refreshAfter=stamp+Math.max(HOUR,period);
    if(response.status===304&&previous){Object.assign(previous,{legacyAfter,refreshAfter});return view(previous);}
    if(response.status===429){
     const raw=response.headers.get('retry-after'),n=raw&&/^\d+$/.test(raw)?Number(raw):raw?Math.ceil((Date.parse(raw)-now())/1000):0;
     const wait=Number.isFinite(n)?Math.max(60,n):60;
     rateLimitedUntil=now()+wait*1000;
     throw new FeedError(429,'PoE Ninja is rate-limiting requests.',wait);
    }
    if(response.status===404)throw new FeedError(404,'PoE Ninja does not recognize this league or category.');
    if(!response.ok)throw new FeedError(502,'PoE Ninja returned HTTP '+response.status+'.');
    const raw=await readPayload(response);
    const data=catalog?{schema:'exilarium-poe-ninja-leagues-v1',leagues:leagues(raw)}:market(raw,league,category,stamp);
    let rates=null;
    if(category==='Currency'){try{rates=normalize(raw,league,stamp)}catch(e){if(!full)throw e}}
    const entry={at:stamp,refreshAfter,legacyAfter,etag:response.headers.get('etag'),data,rates};
    if(cache.size>=24&&!cache.has(k))cache.delete(cache.keys().next().value);
    cache.set(k,entry);
    return view(entry);
   }catch(e){
    if(e instanceof FeedError)throw e;
    throw new FeedError(502,'PoE Ninja could not be reached.');
   }finally{busy=false;pending.delete(k);}
  });
  pending.set(k,work);
  return work.catch(e=>{if(full&&previous&&now()-previous.at<=7*24*HOUR)return view(previous,true,e.message);throw e;});
 }
 return {
  async rates(league){const {entry}=await get(league,'Currency',{full:false});if(!entry.rates)throw new FeedError(502,'PoE Ninja response is missing valid currency prices.');return entry.rates;},
  async snapshot(league,category){
   const {entry,stale,warning}=await get(league,category);
   return {...entry.data,...(entry.rates?{rates:entry.rates}:{}),fetchedAt:new Date(entry.at).toISOString(),refreshAfter:new Date(entry.refreshAfter).toISOString(),stale,warning};
  }
 };
}
module.exports={createEconomy,normalize,market,leagues,LEAGUE,EXCHANGE,STASH};
