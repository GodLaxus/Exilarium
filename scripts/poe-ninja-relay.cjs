'use strict';
// Optional localhost-only launcher. No dependencies, credentials or arbitrary upstream URLs.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const UPSTREAM='https://poe.ninja/poe2/api/economy/exchange/current/overview';
const FIVE_MIN=300000, MAX=128*1024, LEAGUE=/^[\p{L}\p{N}][\p{L}\p{N} .’'_-]{0,79}$/u;
class FeedError extends Error{constructor(status,message,retry=0){super(message);this.status=status;this.retry=retry;}}
function normalize(raw,league,at){
 if(!raw||!Array.isArray(raw.lines)||!raw.core||typeof raw.core.primary!=='string')throw new FeedError(502,'PoE Ninja response format changed.');
 const refs={};
 for(const id of ['exalted','chaos','divine']){
  const matches=raw.lines.filter(r=>r&&r.id===id);
  let n=matches.length===1?matches[0].primaryValue:matches.length===0&&raw.core.primary===id?1:null;
  if(typeof n!=='number'||!Number.isFinite(n)||!(n>0)||n>1e12)throw new FeedError(502,'PoE Ninja response is missing valid currency prices.');
  refs[id]=n;
 }
 const chaosRate=refs.chaos/refs.exalted,divineRate=refs.divine/refs.exalted;
 if([chaosRate,divineRate].some(n=>!Number.isFinite(n)||n<=0||n>1e12))throw new FeedError(502,'PoE Ninja rates are out of range.');
 return {schema:'exilarium-poe-ninja-v1',league,chaosRate,divineRate,fetchedAt:new Date(at).toISOString()};
}
async function readPayload(response){
 if(Number(response.headers.get('content-length'))>MAX)throw new FeedError(502,'PoE Ninja response is too large.');
 const chunks=[];let size=0;
 for await(const value of response.body||[]){size+=value.byteLength;if(size>MAX)throw new FeedError(502,'PoE Ninja response is too large.');chunks.push(Buffer.from(value));}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new FeedError(502,'PoE Ninja did not return valid JSON.');}
}
function makeRelay({fetcher=globalThis.fetch,now=Date.now,port=48231,html=path.join(__dirname,'..','index.html')}={}){
 const cache=new Map();let busy=false,nextRequest=0,rateLimitedUntil=0;
 const contact=(process.env.EXILARIUM_CONTACT||'').replace(/[^\x20-\x7e]/g,'').slice(0,140);
 const agent='Exilarium/0.4.2-alpha (Laxus.Dev; '+(contact||'localhost personal preview')+')';
 async function getRates(league){
  const previous=cache.get(league), t=now();
  if(previous&&t<previous.expires)return previous.payload;
  if(t<rateLimitedUntil)throw new FeedError(429,'PoE Ninja is rate-limiting requests.',Math.ceil((rateLimitedUntil-t)/1000));
  if(busy||t<nextRequest)throw new FeedError(429,'The local launcher is cooling down.',Math.max(1,Math.ceil((nextRequest-t)/1000)));
  busy=true;nextRequest=t+15000;
  try{
   const u=new URL(UPSTREAM);u.searchParams.set('league',league);u.searchParams.set('type','Currency');
   const headers={'accept':'application/json','user-agent':agent};
   if(previous?.etag)headers['if-none-match']=previous.etag;
   const response=await fetcher(u,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(8000)});
   const maxAge=/(?:^|,)\s*max-age=(\d+)/i.exec(response.headers.get('cache-control')||'');
   const period=Math.max(FIVE_MIN,Math.min(3600000,Number(maxAge?.[1]||0)*1000));
   if(response.status===304&&previous){previous.expires=now()+period;return previous.payload;}
   if(response.status===429){
    const raw=response.headers.get('retry-after'), n=raw&&/^\d+$/.test(raw)?Number(raw):raw?Math.ceil((Date.parse(raw)-now())/1000):0;
    const wait=Number.isFinite(n)?Math.max(60,n):60;
    rateLimitedUntil=now()+wait*1000;
    throw new FeedError(429,'PoE Ninja is rate-limiting requests.',wait);
   }
   if(response.status===404)throw new FeedError(404,'PoE Ninja does not recognize this league.');
   if(!response.ok)throw new FeedError(502,'PoE Ninja returned HTTP '+response.status+'.');
   const payload=normalize(await readPayload(response),league,now());
   if(cache.size>=12&&!cache.has(league))cache.delete(cache.keys().next().value);
   cache.set(league,{expires:now()+period,etag:response.headers.get('etag'),payload});
   return payload;
  }catch(e){if(e instanceof FeedError)throw e;throw new FeedError(502,'PoE Ninja could not be reached.');}
  finally{busy=false;}
 }
 return http.createServer(async (req,res)=>{
  const send=(status,body,type='application/json; charset=utf-8',extra={})=>{
   res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',...extra});
   res.end(type.startsWith('application/json')?JSON.stringify(body):body);
  };
  // No wildcard CORS; an unrelated website cannot read or trigger upstream requests.
  const actualPort=port||res.socket.localPort, host='127.0.0.1:'+actualPort;
  if(req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)||(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site'])))return send(403,{error:'Local launcher only.'});
  if(req.method!=='GET')return send(405,{error:'GET only.'});
  let reqURL;try{reqURL=new URL(req.url,'http://'+host);}catch{return send(400,{error:'Invalid request.'});}
  if(reqURL.host!==host)return send(400,{error:'Invalid request.'});
  if(reqURL.pathname==='/'||reqURL.pathname==='/index.html'){
   try{return send(200,fs.readFileSync(html),'text/html; charset=utf-8');}catch{return send(500,{error:'index.html is unavailable.'});}
  }
  if(reqURL.pathname!=='/api/poe-ninja/currency')return send(404,{error:'Not found.'});
  const league=reqURL.searchParams.get('league');
  if(reqURL.searchParams.size!==1||!league||!LEAGUE.test(league))return send(400,{error:'Enter a valid league name.'});
  try{return send(200,await getRates(league));}catch(e){return send(e.status||502,{error:e.message},undefined,e.retry?{'Retry-After':String(e.retry)}:{});}
 });
}
if(require.main===module){
 const port=48231,server=makeRelay({port});
 server.on('error',err=>{console.error('Could not start Exilarium: '+err.message);process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log('Exilarium ready: http://127.0.0.1:'+port+'/  (Ctrl+C to stop)'));
}
module.exports={makeRelay,normalize};
