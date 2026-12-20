'use strict';
const fs = require('node:fs');
const X = require('./ggg-exchange-items.cjs');
const PUBLIC_SCHEMA = 'exiles-compendium-ggg-currency-v1';
const STATE_SCHEMA = 'exiles-compendium-ggg-state-v1';
const RATE_SCHEMA = 'exiles-compendium-ggg-rates-v1';
const VIEW_SCHEMA = 'exilarium-poe-ninja-market-v1'; // Existing renderer envelope, not a source label.
const PROVIDER = 'ggg-currency-exchange';
const HOUR = 3_600_000, SECONDS = 3600, MAX = 24 * 1024 * 1024, MAX_TOTAL = 48 * 1024 * 1024, LIMIT = 4;
const CORE_PAIR_POINTS = 744;
const TRADE_LEAGUE_LIMIT = 32, TRADE_LEAGUE_WINDOW = 48 * HOUR;
const ORIENT = [['chaos','exalted'],['divine','exalted'],['divine','chaos']];
const NAMES = {chaos:'Chaos Orb', divine:'Divine Orb'};
const iso = ms=>new Date(ms).toISOString(), floor = ms=>Math.floor(ms/HOUR)*SECONDS;
const safe=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
const leagueOk=s=>typeof s==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} .’'_-]{0,79}$/u.test(s);
const tick=n=>Number.isSafeInteger(n)&&n>=1_577_836_800&&n%SECONDS===0&&n<=4_102_444_800;
const etag=s=>safe(s,180)&&/^(?:W\/)?"[^"]*"$/.test(s)?s:null;
const uint=n=>Number.isSafeInteger(n)&&n>0;
const boundedRate=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1e12;

function config(env, {publishAuthorized=env.PAGES_DEPLOY_AUTHORIZED==='YES'}={}) {
  const league=env.POE2_MARKET_LEAGUE||'Conquerors of Wraeclast', contact=env.GGG_DATA_CONTACT;
  const id=env.GGG_USER_AGENT_ID||'exiles-compendium';
  if (!leagueOk(league)||!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw Error('Invalid GGG league or User-Agent identifier.');
  const allowed=publishAuthorized===true&&env.GGG_DATA_PUBLICATION_APPROVED==='YES'&&
    safe(env.GGG_DATA_REUSE_REFERENCE,200)&&safe(env.GGG_DATA_ATTRIBUTION,200)&&safe(contact,140)&&
    /^(?:mailto:[\x21-\x7e]+@[\x21-\x7e]+|https:\/\/[\x21-\x7e]+)$/.test(contact);
  return {league,allowed,attribution:allowed?env.GGG_DATA_ATTRIBUTION:'',
    agent:allowed?'OAuth '+id+'/0.4.2-alpha (contact: '+contact.replace(/^mailto:/,'')+')':''};
}
function validPairs(pairs) {
  return Array.isArray(pairs)&&pairs.length<=3&&
    new Set(pairs.map(p=>p?.base+'/'+p?.quote)).size===pairs.length&&pairs.every(p=>p&&
    ORIENT.some(([base,quote])=>p.base===base&&p.quote===quote)&&uint(p.baseVolume)&&uint(p.quoteVolume)&&
    boundedRate(p.rate)&&p.rate===p.quoteVolume/p.baseVolume);
}
function windowTime(s) {
  const n=typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:00:00\.000Z$/.test(s)?Date.parse(s):NaN;
  return tick(n/1000)&&iso(n)===s?n:NaN;
}
const tradeLeagueOk=s=>leagueOk(s)&&s===s.trim()&&!/\b(?:hcssf|ssf|solo[ -]+self[ -]+found)\b/i.test(s);
const leagueKey=s=>s.toLowerCase();
const leagueOrder=(a,b)=>a===b?0:a<b?-1:1;
function validTradeLeagues(names,observedAt,max=Date.now()) {
  return Array.isArray(names)&&names.length>0&&names.length<=TRADE_LEAGUE_LIMIT&&
    names.every(tradeLeagueOk)&&new Set(names.map(leagueKey)).size===names.length&&windowTime(observedAt)<=max;
}
function validTradeLeagueState(state) {
  const {tradeLeagueSeen,tradeLeaguesObservedAt,cursor}=state;
  if(tradeLeagueSeen===undefined&&tradeLeaguesObservedAt===undefined)return true; // pre-extension cache
  if(!Array.isArray(tradeLeagueSeen)||
     !tradeLeagueSeen.every(row=>row&&Object.keys(row).length===2&&tradeLeagueOk(row.name)))return false;
  if(!validTradeLeagues(tradeLeagueSeen.map(r=>r.name),tradeLeaguesObservedAt,cursor*1000))return false;
  const end=windowTime(tradeLeaguesObservedAt);
  return tradeLeagueSeen.every(r=>windowTime(r.observedAt)>end-TRADE_LEAGUE_WINDOW&&windowTime(r.observedAt)<=end);
}
// Currency Exchange proves recent trade activity only, not league eligibility.
// Use the existing PoE2 digest across leagues, even when the selected Economy
// league has no eligible pair in this hour. Retain sparse variants for 48 hours.
function updateTradeLeagueActivity(state,markets,end) {
  if(end<windowTime(state.tradeLeaguesObservedAt))return;
  const observedAt=iso(end), found=new Map();
  for(const row of markets){
    const name=row?.league;
    if(!tradeLeagueOk(name)||!X.hasTradeVolume(row))continue;
    const key=leagueKey(name), previous=found.get(key);
    if(!previous||leagueOrder(name,previous.name)<0)found.set(key,{name,observedAt});
  }
  if(!found.size)return; // Failed, empty, SSF-only or otherwise untrusted observations do not advance activity.
  for(const row of state.tradeLeagueSeen||[])if(windowTime(row.observedAt)>end-TRADE_LEAGUE_WINDOW&&!found.has(leagueKey(row.name)))found.set(leagueKey(row.name),row);
  state.tradeLeagueSeen=[...found.values()].sort((a,b)=>leagueOrder(b.observedAt,a.observedAt)||leagueOrder(a.name,b.name)).slice(0,TRADE_LEAGUE_LIMIT);
  state.tradeLeaguesObservedAt=observedAt;
}
const volumeFor=(pairs,id)=>pairs.find(p=>p.base===id&&p.quote==='exalted');
// A reported mover always compares completed observations for the same fixed
// quote basis, one hour apart. A missing pair leaves a gap; do not bridge it.
function hourlyChange(history, end) {
  const prior=history.at(-2), current=history.at(-1);
  if(windowTime(prior?.time)!==end-HOUR||windowTime(current?.time)!==end||
    !boundedRate(prior.value)||!boundedRate(current.value))return null;
  const percent=(current.value-prior.value)/prior.value*100;
  // Stay inside the browser's normalized provider-change contract. Extreme
  // rates remain usable; only hide the suspect comparison percentage.
  return Number.isFinite(percent)&&percent>=-100&&percent<=1e7?percent:null;
}
function isView(v, league) {
  if (!(v?.schema===VIEW_SCHEMA&&v.league===league&&v.category==='Currency'&&v.kind==='exchange'&&v.primary==='exalted'&&
    v.method==='paired-volume-weighted'&&windowTime(v.fetchedAt)-windowTime(v.observationStart)===HOUR&&
    windowTime(v.refreshAfter)===windowTime(v.fetchedAt)+2*HOUR&&typeof v.stale==='boolean'&&
    typeof v.warning==='string'&&v.warning.length<=200&&validPairs(v.pairs)&&Array.isArray(v.rows)&&v.rows.length<=2))return false;
  const end=windowTime(v.fetchedAt);
  if(v.exchangeItems!==undefined&&!X.validItems(v.exchangeItems,end))return false;
  if(!v.pairs.length&&!v.exchangeItems?.length)return false;
  if(!v.pairs.every(p=>{
    if(p.low===undefined&&p.high===undefined&&p.history===undefined)return true; // pre-extension state
    return X.rangeOk(p,p.rate)&&X.validHistory(p.history,end,CORE_PAIR_POINTS)&&p.history.length>0&&p.history.at(-1).time===v.fetchedAt&&p.history.at(-1).value===p.rate;
  }))return false;
  if(v.exchangeItems&&!v.pairs.every(p=>{
    const r=v.exchangeItems.find(x=>x.id===p.base&&x.quoteId===p.quote);
    return r&&r.price===p.rate&&r.baseVolume===p.baseVolume&&r.quoteVolume===p.quoteVolume&&r.low===p.low&&r.high===p.high;
  }))return false;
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
      r.variant===''&&r.pair==='Exalted Orb'&&Array.isArray(r.samples)&&!r.samples.length&&
      Array.isArray(r.history)&&r.history.length>=1&&r.history.length<=168&&
      r.history.at(-1)?.time===v.fetchedAt&&r.history.at(-1)?.value===p.rate&&
      r.history.every((point,i)=>boundedRate(point?.value)&&windowTime(point?.time)<=windowTime(v.fetchedAt)&&
        (!i||windowTime(point.time)>windowTime(r.history[i-1].time)))&&
      // Legacy cache/Pages snapshots can have null even with a retained baseline.
      (r.change===null||r.change===hourlyChange(r.history,end));
  });
}

function corePairs(items) {
  return ORIENT.map(([base,quote])=>{
    const row=items.find(r=>r.id===base&&r.quoteId===quote);
    return row&&{base,quote,baseVolume:row.baseVolume,quoteVolume:row.quoteVolume,rate:row.price,low:row.low,high:row.high};
  }).filter(Boolean);
}
function pickPairs(markets, league) { return corePairs(X.pickItems(markets,league)); }
function blank(league, now) {
  return {schema:STATE_SCHEMA,league,cursor:floor(now)-SECONDS*2,etag:null,failures:0,backoffUntil:0,lastAttemptAt:null,series:{},pairSeries:{},exchangeSeries:{},view:null};
}
function stateFrom(prior, league, now) {
  if(!prior)return blank(league,now);
  if(!(prior.schema===STATE_SCHEMA&&leagueOk(prior.league)&&tick(prior.cursor)&&validTradeLeagueState(prior)&&
    (prior.etag===null||etag(prior.etag))&&Number.isSafeInteger(prior.failures)&&prior.failures>=0&&prior.failures<=12&&
    Number.isSafeInteger(prior.backoffUntil)&&prior.backoffUntil>=0&&
    [null,'string'].includes(prior.lastAttemptAt===null?null:typeof prior.lastAttemptAt)&&
    prior.series&&typeof prior.series==='object'&&!Array.isArray(prior.series)&&
    Object.entries(prior.series).every(([id,series])=>['chaos','divine'].includes(id)&&Array.isArray(series)&&series.length<=168&&
      series.every((p,i)=>boundedRate(p?.value)&&windowTime(p?.time)/1000<=prior.cursor&&
       (!i||windowTime(p.time)>windowTime(series[i-1].time))))&&
    (prior.exchangeSeries===undefined||X.validSeries(prior.exchangeSeries,prior.cursor*1000))&&
    (prior.pairSeries===undefined||(prior.pairSeries&&typeof prior.pairSeries==='object'&&!Array.isArray(prior.pairSeries)&&
      Object.entries(prior.pairSeries).every(([key,points])=>ORIENT.some(ids=>ids.join('|')===key)&&X.validHistory(points,prior.cursor*1000,CORE_PAIR_POINTS))))&&
    (prior.view===null||(isView(prior.view,prior.league)&&windowTime(prior.view.fetchedAt)/1000<=prior.cursor)))) {
    throw Error('Invalid GGG collector state; retained existing files.');
  }
  if(prior.league!==league)return {...blank(league,now),backoffUntil:prior.backoffUntil};
  return JSON.parse(JSON.stringify(prior));
}
function createView(state,items,start,end) {
  const fetchedAt=iso(end), refs={exalted:1}, rows=[], pairSeries={...state.pairSeries}, legacySeries={...state.series};
  const pairs=corePairs(items).map(p=>{
    const key=X.edgeKey(p.base,p.quote);
    const {rate,low,high,baseVolume,quoteVolume}=p;
    const history=[...(pairSeries[key]||[]),{time:fetchedAt,value:rate,low,high,baseVolume,quoteVolume}]
      .filter(x=>Date.parse(x.time)>end-CORE_PAIR_POINTS*HOUR).slice(-CORE_PAIR_POINTS);
    pairSeries[key]=history;
    return {...p,history};
  });
  const exchangeSeries=X.nextSeries(state.exchangeSeries||{},items,end);
  for(const id of Object.keys(NAMES)) {
    const p=volumeFor(pairs,id);
    if(!p)continue;
    refs[id]=p.rate;
    const history=[...(legacySeries[id]||[]),{time:fetchedAt,value:p.rate}].filter(x=>Date.parse(x.time)>end-168*HOUR).slice(-168);
    legacySeries[id]=history;
    rows.push({id,name:NAMES[id],variant:'',pair:'Exalted Orb',price:p.rate,activity:p.quoteVolume,
      observedAt:fetchedAt,samples:[],change:hourlyChange(history,end),history});
  }
  const view={schema:VIEW_SCHEMA,league:state.league,category:'Currency',kind:'exchange',primary:'exalted',
    method:'paired-volume-weighted',observationStart:iso(start),fetchedAt,refreshAfter:iso(end+2*HOUR),
    stale:false,warning:'',refs,pairs,rows};
  if(refs.chaos&&refs.divine)view.rates={schema:RATE_SCHEMA,league:state.league,fetchedAt,chaosRate:refs.chaos,divineRate:refs.divine};
  X.addItems(view,items,exchangeSeries);
  if(!isView(view,state.league))throw Error('Invalid derived currencies.');
  state.series=legacySeries;state.pairSeries=pairSeries;state.exchangeSeries=exchangeSeries;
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
  const tradeLeagues=(state.tradeLeagueSeen||[]).map(r=>r.name);
  return {schema:PUBLIC_SCHEMA,provider:PROVIDER,league:state.league,attribution,views:state.view?[state.view]:[],
    status:{lastAttemptAt:state.lastAttemptAt},
    ...(validTradeLeagues(tradeLeagues,state.tradeLeaguesObservedAt,state.cursor*1000)?{tradeLeagues,tradeLeaguesObservedAt:state.tradeLeaguesObservedAt}:{})};
}
async function collect({cfg,prior,startAtLatest=false,fetcher=fetch,clock=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms))}) {
  if(!cfg.allowed)throw Error('Deployment and GGG publication approval are required.');
  const now=clock(), state=stateFrom(prior,cfg.league,now);
  if(startAtLatest&&!prior)state.cursor=floor(now)-SECONDS;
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
      const items=X.pickItems(raw.markets,cfg.league);
      if(items.length)state.view=createView(state,items,requested*1000,raw.next_change_id*1000);
      else mark('No eligible exchange items traded in the latest checked hour; showing the previous observation.');
      updateTradeLeagueActivity(state,raw.markets,raw.next_change_id*1000);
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
module.exports={config,collect,publicSnapshot,isView,validTradeLeagues,pickPairs,rateDelay,PUBLIC_SCHEMA,PROVIDER,RATE_SCHEMA};
