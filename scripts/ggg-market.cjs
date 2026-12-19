'use strict';
const fs = require('node:fs');
const PUBLIC_SCHEMA = 'exiles-compendium-ggg-currency-v1';
const STATE_SCHEMA = 'exiles-compendium-ggg-state-v1';
const RATE_SCHEMA = 'exiles-compendium-ggg-rates-v1';
const VIEW_SCHEMA = 'exilarium-poe-ninja-market-v1'; // Existing renderer envelope, not a source label.
const PROVIDER = 'ggg-currency-exchange';
const HOUR = 3_600_000, SECONDS = 3600, MAX = 24 * 1024 * 1024, MAX_TOTAL = 48 * 1024 * 1024, LIMIT = 4;
const CURRENCIES = {exalted:'CurrencyAddModToRare', chaos:'CurrencyRerollRare', divine:'CurrencyModValues'};
const IDS = Object.fromEntries(Object.entries(CURRENCIES).map(([k,v])=>[k,'Metadata/Items/Currency/'+v]));
const ORIENT = [['chaos','exalted'],['divine','exalted'],['divine','chaos']];
const NAMES = {chaos:'Chaos Orb', divine:'Divine Orb'};
const iso = ms=>new Date(ms).toISOString(), floor = ms=>Math.floor(ms/HOUR)*SECONDS;
const safe=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
const leagueOk=s=>typeof s==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} .’'_-]{0,79}$/u.test(s);
const tick=n=>Number.isSafeInteger(n)&&n>=1_577_836_800&&n%SECONDS===0&&n<=4_102_444_800;
const etag=s=>safe(s,180)&&/^(?:W\/)?"[^"]*"$/.test(s)?s:null;
const uint=n=>Number.isSafeInteger(n)&&n>0;
const boundedRate=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1e12;

function config(env) {
  const league=env.POE2_MARKET_LEAGUE||'Conquerors of Wraeclast', contact=env.GGG_DATA_CONTACT;
  const id=env.GGG_USER_AGENT_ID||'exiles-compendium';
  if (!leagueOk(league)||!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw Error('Invalid GGG league or User-Agent identifier.');
  const allowed=env.PAGES_DEPLOY_AUTHORIZED==='YES'&&env.GGG_DATA_PUBLICATION_APPROVED==='YES'&&
    safe(env.GGG_DATA_REUSE_REFERENCE,200)&&safe(env.GGG_DATA_ATTRIBUTION,200)&&safe(contact,140)&&
    /^(?:mailto:[\x21-\x7e]+@[\x21-\x7e]+|https:\/\/[\x21-\x7e]+)$/.test(contact);
  return {league,allowed,attribution:allowed?env.GGG_DATA_ATTRIBUTION:'',
    agent:allowed?'OAuth '+id+'/0.4.2-alpha (contact: '+contact.replace(/^mailto:/,'')+')':''};
}
function validPairs(pairs) {
  return Array.isArray(pairs)&&pairs.length>=1&&pairs.length<=3&&
    new Set(pairs.map(p=>p?.base+'/'+p?.quote)).size===pairs.length&&pairs.every(p=>p&&
    ORIENT.some(([base,quote])=>p.base===base&&p.quote===quote)&&uint(p.baseVolume)&&uint(p.quoteVolume)&&
    boundedRate(p.rate)&&p.rate===p.quoteVolume/p.baseVolume);
}
function windowTime(s) {
  const n=typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:00:00\.000Z$/.test(s)?Date.parse(s):NaN;
  return tick(n/1000)&&iso(n)===s?n:NaN;
}
const volumeFor=(pairs,id)=>pairs.find(p=>p.base===id&&p.quote==='exalted');
function isView(v, league) {
  if (!(v?.schema===VIEW_SCHEMA&&v.league===league&&v.category==='Currency'&&v.kind==='exchange'&&v.primary==='exalted'&&
    v.method==='paired-volume-weighted'&&windowTime(v.fetchedAt)-windowTime(v.observationStart)===HOUR&&
    windowTime(v.refreshAfter)===windowTime(v.fetchedAt)+2*HOUR&&typeof v.stale==='boolean'&&
    typeof v.warning==='string'&&v.warning.length<=200&&validPairs(v.pairs)&&Array.isArray(v.rows)&&v.rows.length<=2))return false;
  const ds=volumeFor(v.pairs,'divine'), cs=volumeFor(v.pairs,'chaos');
  const direct=[cs,ds].filter(Boolean);
  if(v.rows.length!==direct.length||new Set(v.rows.map(row=>row?.id)).size!==v.rows.length)return false;
  if (!(v.refs?.exalted===1&&v.refs?.chaos===cs?.rate&&v.refs?.divine===ds?.rate))return false;
  if(ds&&cs) {
    if(!(v.rates?.schema===RATE_SCHEMA&&v.rates.league===league&&v.rates.fetchedAt===v.fetchedAt&&
      v.rates.chaosRate===cs.rate&&v.rates.divineRate===ds.rate))return false;
  } else if(v.rates!==undefined)return false;
  return v.rows.every(r=>{
    const p=r&&volumeFor(v.pairs,r.id);
    return p&&r.name===NAMES[r.id]&&r.price===p.rate&&r.activity===p.quoteVolume&&r.observedAt===v.fetchedAt&&
      r.variant===''&&r.pair==='Exalted Orb'&&Array.isArray(r.samples)&&!r.samples.length&&r.change===null&&
      Array.isArray(r.history)&&r.history.length>=1&&r.history.length<=168&&
      r.history.at(-1)?.time===v.fetchedAt&&r.history.at(-1)?.value===p.rate&&
      r.history.every((point,i)=>boundedRate(point?.value)&&windowTime(point?.time)<=windowTime(v.fetchedAt)&&
        (!i||windowTime(point.time)>windowTime(r.history[i-1].time)));
  });
}

function pickPairs(markets, league) {
  const pairs=new Map(), duplicate=new Set();
  const idToKey=new Map(Object.entries(IDS).map(([k,v])=>[v,k]));
  for(const row of markets) {
    if(row?.league!==league||!Array.isArray(row.market_pair)||row.market_pair.length!==2)continue;
    const id1=row.market_pair[0],id2=row.market_pair[1], k1=idToKey.get(id1), k2=idToKey.get(id2);
    if(!k1||!k2||k1===k2)continue;
    const mapping=ORIENT.find(([a,b])=>[a,b].includes(k1)&&[a,b].includes(k2));
    if(!mapping)continue;
    const [base,quote]=mapping, key=base+'/'+quote;
    const declared=typeof row.market_id==='string'?row.market_id.split('|'):[];
    if(declared.length!==2||new Set(declared).size!==2||!declared.includes(id1)||!declared.includes(id2))continue;
    if(pairs.has(key)||duplicate.has(key)) {pairs.delete(key);duplicate.add(key);continue;}
    const baseVolume=row.volume_traded?.[IDS[base]], quoteVolume=row.volume_traded?.[IDS[quote]];
    if(!uint(baseVolume)||!uint(quoteVolume)||!boundedRate(quoteVolume/baseVolume))continue;
    pairs.set(key,{base,quote,baseVolume,quoteVolume,rate:quoteVolume/baseVolume});
  }
  return ORIENT.map(pair=>pairs.get(pair.join('/'))).filter(Boolean);
}
function blank(league, now) {
  return {schema:STATE_SCHEMA,league,cursor:floor(now)-SECONDS*2,etag:null,failures:0,backoffUntil:0,lastAttemptAt:null,series:{},view:null};
}
function stateFrom(prior, league, now) {
  if(!prior)return blank(league,now);
  if(!(prior.schema===STATE_SCHEMA&&leagueOk(prior.league)&&tick(prior.cursor)&&
    (prior.etag===null||etag(prior.etag))&&Number.isSafeInteger(prior.failures)&&prior.failures>=0&&prior.failures<=12&&
    Number.isSafeInteger(prior.backoffUntil)&&prior.backoffUntil>=0&&
    [null,'string'].includes(prior.lastAttemptAt===null?null:typeof prior.lastAttemptAt)&&
    prior.series&&typeof prior.series==='object'&&!Array.isArray(prior.series)&&
    Object.entries(prior.series).every(([id,series])=>['chaos','divine'].includes(id)&&Array.isArray(series)&&series.length<=168&&
      series.every((p,i)=>boundedRate(p?.value)&&windowTime(p?.time)/1000<=prior.cursor&&
       (!i||windowTime(p.time)>windowTime(series[i-1].time))))&&
    (prior.view===null||(isView(prior.view,prior.league)&&windowTime(prior.view.fetchedAt)/1000<=prior.cursor)))) {
    throw Error('Invalid GGG collector state; retained existing files.');
  }
  if(prior.league!==league)return {...blank(league,now),backoffUntil:prior.backoffUntil};
  return JSON.parse(JSON.stringify(prior));
}
function createView(state,pairs,start,end) {
  const fetchedAt=iso(end), refs={exalted:1}, rows=[];
  for(const id of Object.keys(NAMES)) {
    const p=volumeFor(pairs,id);
    if(!p)continue;
    refs[id]=p.rate;
    const history=[...(state.series[id]||[]),{time:fetchedAt,value:p.rate}].filter(x=>Date.parse(x.time)>end-168*HOUR).slice(-168);
    state.series[id]=history;
    rows.push({id,name:NAMES[id],variant:'',pair:'Exalted Orb',price:p.rate,activity:p.quoteVolume,
      observedAt:fetchedAt,samples:[],change:null,history});
  }
  const view={schema:VIEW_SCHEMA,league:state.league,category:'Currency',kind:'exchange',primary:'exalted',
    method:'paired-volume-weighted',observationStart:iso(start),fetchedAt,refreshAfter:iso(end+2*HOUR),
    stale:false,warning:'',refs,pairs,rows};
  if(refs.chaos&&refs.divine)view.rates={schema:RATE_SCHEMA,league:state.league,fetchedAt,chaosRate:refs.chaos,divineRate:refs.divine};
  if(!isView(view,state.league))throw Error('Invalid derived currencies.');
  return view;
}
function rateDelay(headers,now){
  let delay=0;
  const retry=headers.get('retry-after')?.trim();
  if(retry) {
    const ms=/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-now;
    if(Number.isFinite(ms))delay=Math.max(delay,ms);
  }
  const tuples=value=>(value||'').split(',').slice(0,30).map(x=>x.trim()).filter(x=>/^\d+:\d+:\d+$/.test(x)).map(x=>x.split(':').map(Number));
  for(const rule of (headers.get('x-rate-limit-rules')||'').split(',').slice(0,20).map(x=>x.trim().toLowerCase())) {
    if(!/^[a-z][a-z0-9-]{0,40}$/.test(rule))continue;
    const limits=tuples(headers.get('x-rate-limit-'+rule));
    for(const [hits, period, restricted] of tuples(headers.get('x-rate-limit-'+rule+'-state'))) {
      if(Number.isFinite(restricted))delay=Math.max(delay,restricted*1000);
      if(limits.some(([limit,seconds])=>seconds===period&&hits>=limit))delay=Math.max(delay,period*1000);
    }
  }
  return Number.isFinite(delay)?Math.min(delay,Number.MAX_SAFE_INTEGER-now):0;
}
async function readJson(response,budget) {
  if(!response.body||Number(response.headers.get('content-length'))>Math.min(MAX,budget.left)) {
    if(response.body)await response.body.cancel();
    throw Error('GGG response size unavailable or oversized.');
  }
  const chunks=[];let size=0;
  for await(const chunk of response.body) {
    size+=chunk.byteLength;budget.left-=chunk.byteLength;
    if(size>MAX||budget.left<0)throw Error('GGG response exceeds byte budget.');
    chunks.push(Buffer.from(chunk));
  }
  const raw=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!raw||!tick(raw.next_change_id)||!Array.isArray(raw.markets)||raw.markets.length>150000)throw Error('Invalid GGG currency digest.');
  return raw;
}
function publicSnapshot(state,attribution) {
  return {schema:PUBLIC_SCHEMA,provider:PROVIDER,league:state.league,attribution,views:state.view?[state.view]:[],
    status:{lastAttemptAt:state.lastAttemptAt}};
}
async function collect({cfg,prior,fetcher=fetch,clock=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms))}) {
  if(!cfg.allowed)throw Error('Deployment and GGG publication approval are required.');
  const now=clock(), state=stateFrom(prior,cfg.league,now);
  if(now<state.backoffUntil)return state;
  if(state.cursor>=floor(now))return state;
  state.lastAttemptAt=iso(now);
  const mark=warning=>{if(state.view)state.view={...state.view,stale:true,warning};};
  const stopAtBoundary=t=>{state.backoffUntil=Math.max(state.backoffUntil,(floor(t)+SECONDS)*1000);};
  const failed=(t,retry=0)=>{
    state.failures=Math.min(12,state.failures+1);
    state.backoffUntil=Math.max(state.backoffUntil,t+Math.max(retry,Math.min(24*HOUR,HOUR*2**(state.failures-1))));
    mark('GGG update unavailable; showing the last observed hour.');
  };
  const budget={left:MAX_TOTAL};
  for(let i=0;i<LIMIT&&state.cursor<floor(clock())&&budget.left>0;i++) {
    if(i)await pause(1200);
    const requested=state.cursor;
    const headers={accept:'application/json','user-agent':cfg.agent};
    if(state.etag)headers['if-none-match']=state.etag;
    try {
      const response=await fetcher(new URL('https://web.poecdn.com/api/currency-exchange/poe2/'+requested),
        {headers,method:'GET',redirect:'error',signal:AbortSignal.timeout(15_000)});
      const t=clock(), advertised=rateDelay(response.headers,t);
      if(advertised)state.backoffUntil=Math.max(state.backoffUntil,t+advertised);
      if(response.status===304&&state.etag){stopAtBoundary(t);break;}
      if(!response.ok){if(response.body)await response.body.cancel();failed(t,advertised);break;}
      const raw=await readJson(response,budget);
      if(raw.next_change_id===requested){state.etag=etag(response.headers.get('etag'));stopAtBoundary(t);break;}
      if(raw.next_change_id!==requested+SECONDS||raw.next_change_id>floor(t)) {failed(t,advertised);break;}
      if(!raw.markets.length) {
        // End/empty response must not mint an observation or move past a potentially delayed digest.
        state.etag=etag(response.headers.get('etag')); stopAtBoundary(t); mark('Empty GGG digest; showing the last observed hour.'); break;
      }
      const pairs=pickPairs(raw.markets,cfg.league);
      if(pairs.length)state.view=createView(state,pairs,requested*1000,raw.next_change_id*1000);
      else mark('No selected pairs traded in the latest checked hour; showing the previous observation.');
      // The official next cursor confirms this nonempty hour was read, even if no tracked pair traded.
      state.cursor=raw.next_change_id;state.etag=null;state.failures=0;
      if(advertised)break;
    }catch{failed(clock());break;}
  }
  return state;
}
async function main(){
  const [old,out,published]=process.argv.slice(2);
  if(!old||!out||!published)throw Error('Usage: ggg-market.cjs PRIOR NEWSTATE PUBLICJSON');
  const cfg=config(process.env);
  const state=await collect({cfg,prior:fs.existsSync(old)?JSON.parse(fs.readFileSync(old,'utf8')):null});
  const write=(p,x)=>{fs.writeFileSync(p+'.new',JSON.stringify(x)+'\n',{mode:0o600});fs.renameSync(p+'.new',p);};
  write(out,state);write(published,publicSnapshot(state,cfg.attribution));
  console.log(state.view?'Prepared one normalized GGG currency observation.':'No current GGG currency observation to publish.');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={config,collect,publicSnapshot,isView,pickPairs,rateDelay,PUBLIC_SCHEMA,PROVIDER,RATE_SCHEMA};
