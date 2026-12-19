'use strict';
// Optional reviewer tool. Never hosted by Pages; binds to IPv4 loopback only.
const {createServer}=require('node:http');
const {createHash}=require('node:crypto');
const {readFile}=require('node:fs/promises');
const {join,resolve}=require('node:path');
const {collect,publicSnapshot}=require('./ggg-market.cjs');
const HOUR=3_600_000, LIMIT=1_000_000;
const source=resolve(__dirname,'../browser-build');
const marker='<meta name="compendium-market-feed" content="disabled">';
const assetPattern=/^\/assets\/(?:exiles-compendium-(?:mark\.svg|hero-ruins\.webp)|market-art\/(?:chaos|divine|essence|exalted|fragment|gem|omen|rune|scrap)\.webp)$/;
const contactOk=/^(?:mailto:[\x21-\x7e]+@[\x21-\x7e]+|https:\/\/[\x21-\x7e]+)$/;
const leagueOk=/^[\p{L}\p{N}][\p{L}\p{N} .’'_-]{0,79}$/u;
const originPattern=/^https?:\/\/(?:127\.0\.0\.1|localhost):\d+$/;

function previewConfig(env={}) {
  const league=env.POE2_MARKET_LEAGUE||'Conquerors of Wraeclast';
  const contact=env.GGG_DATA_CONTACT||'https://github.com/GodLaxus/Exilarium/issues';
  if(!leagueOk.test(league)||!contactOk.test(contact)||contact.length>140)throw Error('Invalid preview league or contact URL.');
  // Read-only permission for this in-memory loopback session. Does not set or
  // read Pages flags and cannot be passed by a browser request.
  return {league,allowed:true,attribution:'Grinding Gear Games Currency Exchange',
    agent:'OAuth exiles-compendium-local/0.4.2-alpha (contact: '+contact.replace(/^mailto:/,'')+')'};
}

function startPreview({env={},run=collect,clock=Date.now}={}) {
  const cfg=previewConfig(env);
  let state=null, running=null, checked=-1;
  let lastBody=null,lastTag=null;
  function update() {
    if (running) return running;
    const hour=Math.floor(clock()/HOUR);
    if(checked===hour)return null;
    checked=hour;
    running=Promise.resolve().then(()=>run({cfg,prior:state,startAtLatest:true,clock})).then(next=>{
      state=next;
      if(!state?.view)return;
      const candidate=JSON.stringify(publicSnapshot(state,cfg.attribution));
      if(Buffer.byteLength(candidate)>LIMIT)throw Error('Normalized preview exceeds transfer budget.');
      lastBody=candidate;
      lastTag='"'+createHash('sha256').update(candidate).digest('hex')+'"';
    }).catch(()=>{
      // The collector normally retains last-good already. Unexpected errors
      // must not advance an observation or make a held snapshot look fresh.
      if(!lastBody)return;
      const old=JSON.parse(lastBody);
      old.views[0].stale=true;
      old.views[0].warning='Local refresh unavailable; showing the last observed hour.';
      lastBody=JSON.stringify(old);
      lastTag='"'+createHash('sha256').update(lastBody).digest('hex')+'"';
    }).finally(()=>{running=null;});
    return running;
  }
  return createServer(async (req,res)=>{
    const end=(code,body='',type='text/plain; charset=utf-8',headers={})=>{
      res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Cross-Origin-Resource-Policy':'same-origin',...headers});
      res.end(req.method==='HEAD'?undefined:body);
    };
    const origin='http://'+req.headers.host;
    const peer=req.socket.remoteAddress;
    if(!originPattern.test(origin)||!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(peer)||
      (req.headers.origin&&req.headers.origin!==origin))return end(403,'Loopback preview only.');
    if(req.method!=='GET'&&req.method!=='HEAD')return end(405,'Use GET.',undefined,{Allow:'GET, HEAD'});
    const pathname=req.url?.split('?')[0];
    try {
      if(pathname==='/market/ggg-currency-v1.json'){
        if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))return end(403);
        if(req.method==='GET')await update();
        if(!lastBody)return end(503,'No completed GGG hour is available to this local preview.');
        if(req.headers['if-none-match']===lastTag)return end(304,'','application/json',{ETag:lastTag});
        return end(200,lastBody,'application/json; charset=utf-8',{ETag:lastTag});
      }
      if(pathname==='/'||pathname==='/index.html'){
        const html=await readFile(join(source,'index.html'),'utf8');
        if(html.split(marker).length!==2)throw Error('Expected unpublished source marker.');
        return end(200,html.replace(marker,marker.replace('disabled','local-preview')),'text/html; charset=utf-8');
      }
      if(pathname==='/manifest.webmanifest')return end(200,await readFile(join(source,'manifest.webmanifest')),'application/manifest+json');
      if(assetPattern.test(pathname||''))return end(200,await readFile(join(source,pathname.slice(1))),
        pathname.endsWith('.svg')?'image/svg+xml':'image/webp');
      if(pathname==='/favicon.ico')return end(204);
      return end(404,'Not available in the local review server.');
    }catch{return end(500,'Could not load the local review file.');}
  });
}

if(require.main===module){
  const [mode,portArg]=process.argv.slice(2);
  const port=Number(portArg||48232);
  if(mode!=='--official'||!Number.isInteger(port)||port<1024||port>65535){
    console.error('Usage: node scripts/serve-hourly-local.cjs --official [PORT]');process.exitCode=1;
  }else{
    try{
      startPreview({env:process.env}).on('error',e=>{console.error('Local preview: '+e.message);process.exitCode=1;})
        .listen(port,'127.0.0.1',()=>console.log('Local read-only GGG preview: http://127.0.0.1:'+port+'/ (Stop with Ctrl+C)'));
    }catch(e){console.error(e.message);process.exitCode=1;}
  }
}
module.exports={startPreview,previewConfig};
