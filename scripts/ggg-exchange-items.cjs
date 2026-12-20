'use strict';

// This is not a catalog. Metadata is the identity; only names with known IDs
// are marked confirmed. Other labels are a search/display aid.
const CORE = Object.freeze({
  'Metadata/Items/Currency/CurrencyAddModToRare': ['exalted', 'Exalted Orb'],
  'Metadata/Items/Currency/CurrencyRerollRare': ['chaos', 'Chaos Orb'],
  'Metadata/Items/Currency/CurrencyModValues': ['divine', 'Divine Orb']
});
const CORE_IDS = new Set(Object.values(CORE).map(a=>a[0]));
const KNOWN = new Map(Object.values(CORE));
const MAX_ITEMS = 4000, MAX_POINTS = 169, STATE_POINTS = 24000, STATE_EDGES = 6500;
const PRIORITY_PER_QUOTE = 32;
const MAX_VIEW_BYTES = 970000;
const HOUR=3_600_000;
const METADATA = /^Metadata\/Items(?:\/[A-Za-z0-9_-]+){2,12}$/;
const units = n=>Number.isSafeInteger(n)&&n>0;
const rate = n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1e12;
const metadata = id=>typeof id==='string'&&id.length<=180&&METADATA.test(id);
const identity = id=>CORE_IDS.has(id)||metadata(id)&&!Object.hasOwn(CORE,id);
const measure = obj=>Buffer.byteLength(JSON.stringify(obj),'utf8');
const timestamp=n=>typeof n==='string'&&/^\d{4}-\d\d-\d\dT\d\d:00:00\.000Z$/.test(n)&&
  Number.isFinite(Date.parse(n))&&new Date(n).toISOString()===n?Date.parse(n):NaN;
const edgeKey=(a,b)=>a+'|'+b;
function hourlyPercent(current, prior) {
  if(!rate(current)||!rate(prior))return null;
  const percent=(current-prior)/prior*100;
  // The browser rejects provider deltas outside its normalized bounds.
  return Number.isFinite(percent)&&percent>=-100&&percent<=1e7?percent:null;
}

function nameFor(id) {
  if(KNOWN.has(id))return {name:KNOWN.get(id),nameKnown:true};
  const leaf=id.slice(id.lastIndexOf('/')+1);
  const words=leaf.replace(/[_-]+/g,' ').replace(/([a-z\d])([A-Z])/g,'$1 $2').replace(/([A-Z])([A-Z][a-z])/g,'$1 $2').trim();
  return {name:(words||leaf).slice(0,100),nameKnown:false};
}
function stableId(path){return CORE[path]?.[0]||path;}
function quantity(row,key,base,quote) {
  const d=row[key];
  if(!d||Object.keys(d).length!==2||!Object.hasOwn(d,base)||!Object.hasOwn(d,quote)||!units(d[base])||!units(d[quote]))return null;
  return [d[base],d[quote]];
}
function directed(row,rawBase,rawQuote) {
  const amounts=quantity(row,'volume_traded',rawBase,rawQuote);
  if(!amounts||!rate(amounts[1]/amounts[0]))return null;
  const price=amounts[1]/amounts[0];
  // Do not assume GGG's lower/upper labels are in our unit orientation. Both
  // endpoint tuples must provide explicitly keyed amounts for this same pair;
  // express each in this quote denomination, then take their mathematical range.
  const endpoints=['lowest_ratio','highest_ratio'].map(k=>quantity(row,k,rawBase,rawQuote)).map(v=>v?v[1]/v[0]:null);
  let low=null,high=null;
  if(endpoints.every(rate)) {
    const min=Math.min(...endpoints),max=Math.max(...endpoints);
    if(price>=min*(1-1e-12)&&price<=max*(1+1e-12)){low=min;high=max;}
  }
  const id=stableId(rawBase), quoteId=stableId(rawQuote);
  const quote=nameFor(quoteId);
  return {id,...nameFor(id),quoteId,quoteName:quote.name,quoteNameKnown:quote.nameKnown,
    price,low,high,baseVolume:amounts[0],quoteVolume:amounts[1]};
}
function marketPair(row) {
  if(!Array.isArray(row?.market_pair)||row.market_pair.length!==2)return null;
  const [a,b]=row.market_pair;
  if(!metadata(a)||!metadata(b)||a===b||typeof row.market_id!=='string')return null;
  return row.market_id===a+'|'+b||row.market_id===b+'|'+a?[a,b]:null;
}
function hasTradeVolume(row) {
  const pair=marketPair(row);
  const volumes=pair&&quantity(row,'volume_traded',...pair);
  return !!volumes&&rate(volumes[1]/volumes[0])&&rate(volumes[0]/volumes[1]);
}
function pickItems(markets,league) {
  const trusted=new Map(), seen=new Set(), invalid=new Set();
  for(const row of markets){
    if(row?.league!==league)continue;
    const pair=marketPair(row);
    if(!pair)continue;
    const [a,b]=pair;
    const key=[a,b].sort().join('|');
    if(seen.has(key)){trusted.delete(key);invalid.add(key);continue;}
    seen.add(key);
    const ab=directed(row,a,b),ba=directed(row,b,a);
    if(ab&&ba&&!invalid.has(key))trusted.set(key,[ab,ba]);
  }
  const marketsByBase=new Map();
  for(const records of trusted.values())for(const row of records) {
    const group=marketsByBase.get(row.id)||{core:[],best:null};
    if(CORE_IDS.has(row.quoteId))group.core.push(row);
    // Comparing how much of this same base traded is meaningful even when
    // different pairs use different quote currencies. Never compare their quote volumes.
    if(!group.best||row.baseVolume>group.best.baseVolume||
      (row.baseVolume===group.best.baseVolume&&row.quoteId<group.best.quoteId))group.best=row;
    marketsByBase.set(row.id,group);
  }
  const result=[...marketsByBase.values()].flatMap(x=>x.core.length?x.core:[x.best]);
  if(result.length>MAX_ITEMS)throw Error('GGG exchange exceeds the safe per-hour row limit.');
  return result.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:a.quoteId<b.quoteId?-1:a.quoteId>b.quoteId?1:0);
}
const asPoint=(r,time)=>({time,value:r.price,low:r.low,high:r.high,baseVolume:r.baseVolume,quoteVolume:r.quoteVolume});
function rangeOk(o,value) {
  return (o.low===null&&o.high===null)||(rate(o.low)&&rate(o.high)&&o.low<=o.high&&value>=o.low*(1-1e-12)&&value<=o.high*(1+1e-12));
}
function validPoint(p){return p&&rate(p.value)&&units(p.baseVolume)&&units(p.quoteVolume)&&
  p.value===p.quoteVolume/p.baseVolume&&Number.isFinite(timestamp(p.time))&&rangeOk(p,p.value);}
function validHistory(points, end, cap=MAX_POINTS) {
  return Array.isArray(points)&&points.length<=cap&&points.every((p,i)=>validPoint(p)&&timestamp(p.time)<=end&&
    (i===0||timestamp(p.time)>timestamp(points[i-1].time)));
}
function validRow(r,end) {
  if(!r||!identity(r.id)||!identity(r.quoteId)||r.id===r.quoteId||timestamp(r.observedAt)!==end||
    !rate(r.price)||!units(r.baseVolume)||!units(r.quoteVolume)||r.price!==r.quoteVolume/r.baseVolume||!rangeOk(r,r.price))return false;
  const names=nameFor(r.id), q=nameFor(r.quoteId);
  return r.name===names.name&&r.nameKnown===names.nameKnown&&r.quoteName===q.name&&r.quoteNameKnown===q.nameKnown&&
    validHistory(r.history,end)&&r.history.every(p=>timestamp(p.time)>end-MAX_POINTS*HOUR)&&
    (!r.history.length||Object.entries(asPoint(r,r.observedAt)).every(([key,value])=>r.history.at(-1)[key]===value))&&
    validHourlyChange(r,end);
}
function validHourlyChange(r,end) {
  // Older public/cache rows omitted both fields; existing history remains valid.
  if(r.change===null||r.change===undefined)return r.previousRate===undefined;
  const previous=r.history.find(p=>timestamp(p.time)===end-HOUR);
  return r.change===hourlyPercent(r.price,r.previousRate)&&(!previous||previous.value===r.previousRate);
}
function validItems(items,end) {
  return Array.isArray(items)&&items.length<=MAX_ITEMS&&new Set(items.map(r=>edgeKey(r?.id,r?.quoteId))).size===items.length&&
    items.every(r=>validRow(r,end));
}
function edgeId(key) {
  const a=typeof key==='string'?key.split('|'):[];
  return a.length===2&&identity(a[0])&&identity(a[1])&&a[0]!==a[1];
}
function validSeries(series,end) {
  return !!series&&typeof series==='object'&&!Array.isArray(series)&&Object.keys(series).length<=STATE_EDGES&&
    Object.entries(series).every(([key,points])=>edgeId(key)&&validHistory(points,end))&&
    Object.values(series).reduce((n,p)=>n+p.length,0)<=STATE_POINTS;
}
function rankPerQuote(rows) {
  const groups=new Map();
  for(const r of rows) {const list=groups.get(r.quoteId)||[];list.push(r);groups.set(r.quoteId,list);}
  for(const list of groups.values())list.sort((a,b)=>b.quoteVolume-a.quoteVolume||a.id.localeCompare(b.id));
  const leading=['exalted','chaos','divine'].map(k=>groups.get(k)||[]);
  const priority=[];
  for(let i=0;i<PRIORITY_PER_QUOTE;i++)for(const ls of leading)if(ls[i])priority.push(ls[i]);
  const top=new Set(priority.map(r=>edgeKey(r.id,r.quoteId)));
  const other=[];
  const optional=[...groups.entries()].filter(([k])=>!CORE_IDS.has(k)).sort(([a],[b])=>a.localeCompare(b)).map(([,v])=>v);
  // Never compare volumes across unlike quote currencies: group locally,
  // then round-robin distinct quote units without ranking units themselves.
  const rest=[...leading.map(xs=>xs.slice(PRIORITY_PER_QUOTE)),...optional];
  const depth=Math.max(0,...rest.map(xs=>xs.length));
  for(let i=0;i<depth;i++)for(const xs of rest)if(xs[i])other.push(xs[i]);
  return {priority,other,top};
}
function nextSeries(prior, rows, end) {
  const observedAt=new Date(end).toISOString(), result=Object.create(null);
  for(const r of rows) result[edgeKey(r.id,r.quoteId)]=[asPoint(r,observedAt)];
  const {top}=rankPerQuote(rows), limit=end-MAX_POINTS*HOUR;
  const older=Object.entries(prior||{}).flatMap(([key,points])=>points.filter(p=>timestamp(p.time)>limit&&timestamp(p.time)<end).map(p=>[key,p]));
  // Keep the immediately preceding observation for every currently active
  // directed pair before distributing the rest of the bounded chart history.
  const adjacent=([key,p])=>Object.hasOwn(result,key)&&timestamp(p.time)===end-HOUR;
  older.sort((a,b)=>Number(adjacent(b))-Number(adjacent(a))||Number(top.has(b[0]))-Number(top.has(a[0]))||
    timestamp(b[1].time)-timestamp(a[1].time)||a[0].localeCompare(b[0]));
  let remaining=STATE_POINTS-rows.length, edges=Object.keys(result).length;
  for(const [key,p] of older) {
    if(remaining<=0)break;
    if(!result[key]){if(edges>=STATE_EDGES)continue; result[key]=[];edges++;}
    if(result[key].length>=MAX_POINTS)continue;
    result[key].push(p);remaining--;
  }
  for(const ps of Object.values(result))ps.reverse();
  return result;
}
function addItems(view, rows, series) {
  const end=timestamp(view.fetchedAt);
  const entries=rows.map(r=>{
    const history=series[edgeKey(r.id,r.quoteId)]||[];
    const prior=history.at(-2);
    const change=timestamp(prior?.time)===end-HOUR?hourlyPercent(r.price,prior.value):null;
    // Carry a compact numeric baseline independently of thinned chart history.
    return {...r,observedAt:view.fetchedAt,history:[],change,...(change===null?{}:{previousRate:prior.value})};
  });
  view.exchangeItems=entries;
  // Full 31-day canonical histories live in durable state. If a busy
  // digest needs space, thin only public older pair points while retaining
  // exact comparison anchors, current points and the recent 24-hour plot.
  if(measure(view)>MAX_VIEW_BYTES-45000&&Array.isArray(view.pairs)) {
    for(const p of view.pairs)if(Array.isArray(p.history))p.history=p.history.filter(x=>{
      const hours=(end-timestamp(x.time))/HOUR;
      return hours<=24||hours===168||hours===720||hours%24===0;
    });
  }
  let remaining=MAX_VIEW_BYTES-measure(view);
  if(remaining<0)throw Error('Current GGG exchange rows exceed the safe public byte budget.');
  const {priority,other}=rankPerQuote(entries);
  const data=r=>series[edgeKey(r.id,r.quoteId)]||[];
  const included=new Map(entries.map(r=>[r,new Set()]));
  function add(r,p) {
    if(!p||included.get(r).has(p.time))return;
    // A history offered to clients always includes the current observation.
    // The same point is already present as row fields even when no chart fits.
    const added=r.history.length||p.time===r.observedAt?[p]:[data(r).at(-1),p];
    if(added.some(x=>!x))return;
    const bytes=added.reduce((n,x)=>n+measure(x),0)+added.length-(r.history.length?0:1);
    if(bytes>remaining)return;
    r.history.push(...added);for(const x of added)included.get(r).add(x.time);
    remaining-=bytes;
  }
  const byTime=new Map(entries.map(r=>[r,new Map(data(r).map(p=>[timestamp(p.time),p]))]));
  const anchor=(r,hours)=>byTime.get(r).get(end-hours*HOUR);
  // Reserve exact comparison anchors for the most-traded pairs within
  // each quote unit, then fill actual recent observations (never pad gaps).
  for(const r of priority)add(r,anchor(r,24));
  for(let h=0;h<24;h++)for(const r of priority)add(r,anchor(r,h));
  for(const r of priority)add(r,anchor(r,168));
  for(const r of other)add(r,anchor(r,24));
  // If the payload has space, retain a genuine week view. Spread larger
  // gaps first to preserve reach rather than squeezing all points into day two.
  for(const h of [144,120,96,72,48,36])for(const r of priority)add(r,anchor(r,h));
  for(let h=0;h<24;h++)for(const r of other)add(r,anchor(r,h));
  for(const r of other)add(r,anchor(r,168));
  const ordered=[...priority,...other];
  for(let h=25;h<168&&remaining>90;h++)for(const r of ordered)add(r,anchor(r,h));
  for(const r of entries)r.history.sort((a,b)=>timestamp(a.time)-timestamp(b.time));
  return view;
}

function stageItems(items) {
  const select=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
  return items.map(r=>({...select(r,['id','name','nameKnown','quoteId','quoteName','quoteNameKnown','price','low','high','baseVolume','quoteVolume','observedAt','change','previousRate']),
    history:r.history.map(p=>select(p,['time','value','low','high','baseVolume','quoteVolume']))}));
}
module.exports={hasTradeVolume,pickItems,validItems,validSeries,nextSeries,addItems,edgeKey,rangeOk,validHistory,stageItems,hourlyPercent};
