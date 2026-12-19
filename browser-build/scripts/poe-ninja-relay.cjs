'use strict';
// Optional localhost-only launcher. No dependencies, credentials or arbitrary upstream URLs.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createEconomy,normalize,LEAGUE,EXCHANGE,STASH}=require('./poe-ninja-economy.cjs');
function makeRelay({fetcher=globalThis.fetch,now=Date.now,port=48231,html=path.join(__dirname,'..','index.html')}={}){
 const contact=(process.env.EXILES_COMPENDIUM_CONTACT||process.env.EXILARIUM_CONTACT||'').replace(/[^\x20-\x7e]/g,'').slice(0,140);
 const agent='exiles-compendium/0.4.2-alpha (Laxus.Dev; '+(contact||'https://github.com/GodLaxus/ExilesCompendium/issues; localhost preview')+')';
 const feeds=createEconomy({fetcher,now,agent});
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
  if(/^\/assets\/market-art\/(?:divine|chaos|exalted|omen|essence|rune|gem|fragment|scrap)\.webp$/.test(reqURL.pathname)){
   try{return send(200,fs.readFileSync(path.join(path.dirname(html),reqURL.pathname.slice(1))),'image/webp',{'Cache-Control':'public, max-age=3600'});}
   catch{return send(404,{error:'Artwork unavailable.'});}
  }
  if(reqURL.pathname==='/manifest.webmanifest'){try{return send(200,fs.readFileSync(path.join(path.dirname(html),'manifest.webmanifest')),'application/manifest+json');}catch{return send(404,{error:'Asset unavailable.'});}}
  if(reqURL.pathname==='/assets/exiles-compendium-mark.svg'){try{return send(200,fs.readFileSync(path.join(path.dirname(html),'assets/exiles-compendium-mark.svg')),'image/svg+xml');}catch{return send(404,{error:'Asset unavailable.'});}}
  if(reqURL.pathname==='/assets/exiles-compendium-hero-ruins.webp'){try{return send(200,fs.readFileSync(path.join(path.dirname(html),'assets/exiles-compendium-hero-ruins.webp')),'image/webp');}catch{return send(404,{error:'Asset unavailable.'});}}
  if(reqURL.pathname==='/'||reqURL.pathname==='/index.html'){
   try{return send(200,fs.readFileSync(html),'text/html; charset=utf-8');}catch{return send(500,{error:'index.html is unavailable.'});}
  }
  const route=reqURL.pathname,params=reqURL.searchParams,counts=(...keys)=>params.size===keys.length&&keys.every(k=>params.getAll(k).length===1);
  try{
   if(route==='/api/poe-ninja/leagues'){
    if(params.size)return send(400,{error:'League catalogue does not take parameters.'});
    return send(200,await feeds.snapshot('','leagues'));
   }
   if(route!=='/api/poe-ninja/currency'&&route!=='/api/poe-ninja/market')return send(404,{error:'Not found.'});
   const marketRoute=route==='/api/poe-ninja/market', league=params.get('league'),category=params.get('category');
   if(!(marketRoute?counts('league','category'):counts('league'))||!league||!LEAGUE.test(league))
    return send(400,{error:'Enter a valid league and category.'});
   if(marketRoute&&!EXCHANGE.has(category)&&!STASH.has(category))return send(400,{error:'Unsupported PoE 2 category.'});
   return send(200,marketRoute?await feeds.snapshot(league,category):await feeds.rates(league));
  }catch(e){return send(e.status||502,{error:e.message},undefined,e.retry?{'Retry-After':String(e.retry)}:{});}

 });
}
function startRelay(options={}){
 const port=48231,server=makeRelay({port,...options});
 server.on('error',err=>{console.error("Could not start Exile's Compendium: "+err.message);process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log("Exile's Compendium ready: http://127.0.0.1:"+port+'/  (Ctrl+C to stop)'));
}
if(require.main===module)startRelay();
module.exports={makeRelay,startRelay,normalize};
