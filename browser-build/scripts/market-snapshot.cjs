'use strict';
const MarketSnapshot=(()=>{
 const art=typeof ArtRefs!=='undefined'?ArtRefs:require('./art-reference.cjs');
 const LEAGUE=/^[\p{L}\p{N}][\p{L}\p{N} .’'_-]{0,79}$/u;
 const EXCHANGE=new Set('Currency Fragments Abyss UncutGems LineageSupportGems Essences SoulCores Idols Runes Ritual Expedition Delirium Breach Verisium Forgemarks'.split(' '));
 const STASH=new Set('UniqueWeapons UniqueArmours UniqueAccessories UniqueFlasks UniqueCharms UniqueJewels UniqueSanctumRelics UniqueTablets PrecursorTablets'.split(' '));
 const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1e12;
 const nonneg=n=>n===0||pos(n);
 const delta=n=>typeof n==='number'&&Number.isFinite(n)&&n>=-100&&n<=1e7;
 const short=(v,n=120)=>typeof v==='string'&&v.trim()?v.trim().slice(0,n):'';
 const currencyId=s=>typeof s==='string'&&/^[a-z0-9-]{1,50}$/.test(s);
 const timestamp=s=>{
  if(Number.isSafeInteger(s)&&s>=946684800&&s<=4102444800)return s*1000;
  if(Number.isSafeInteger(s)&&s>=946684800000&&s<=4102444800000)return s;
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d))?$/.test(s))return NaN;
  const date=s.slice(0,10), day=Date.parse(date);
  if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date)return NaN;
  return Date.parse(s);
 };
 function references(raw){
  if(!raw?.core||!currencyId(raw.core.primary)||!Array.isArray(raw.lines))return {};
  const out=Object.create(null),counts=Object.create(null);
  const primary=raw.core.primary;
  out[primary]=1;
  if(raw.core.rates&&typeof raw.core.rates==='object'&&!Array.isArray(raw.core.rates)){
   for(const [id,rate] of Object.entries(raw.core.rates).slice(0,100))if(id!==primary&&currencyId(id)&&pos(rate)&&pos(1/rate))out[id]=1/rate;
  }
  for(const r of raw.lines)if(currencyId(r?.id)){
   const id=r.id;
   counts[id]=(counts[id]||0)+1;
   if(counts[id]>1){delete out[id];continue;}
   if(pos(r.primaryValue)&&id!==primary)out[id]=r.primaryValue;
  }
  const index=Object.create(null);
  for(const [id,n] of Object.entries(out))if(pos(n))index[id]=n;
  return index;
 }
 function rates(raw,league,at){
  if(!raw||!Array.isArray(raw.lines)||!currencyId(raw.core?.primary))throw Error('PoE Ninja response format changed.');
  const r=references(raw);
  if(!['exalted','chaos','divine'].every(id=>pos(r[id])))throw Error('PoE Ninja response is missing valid currency prices.');
  const chaosRate=r.chaos/r.exalted,divineRate=r.divine/r.exalted;
  if(!pos(chaosRate)||!pos(divineRate))throw Error('PoE Ninja rates are out of range.');
  const icons=art.rows(raw);
  return {schema:'exilarium-poe-ninja-v1',league,chaosRate,divineRate,fetchedAt:new Date(at).toISOString(),...(icons.length?{icons}:{})};
 }
 function cleanSpark(s){
  const a=Array.isArray(s)?s:s?.data;
  if(!Array.isArray(a))return {samples:[],change:null};
  const samples=a.slice(-64).map(v=>delta(v)?v:null);
  return {samples,change:delta(s?.totalChange)&&samples.some(v=>v!==null)?s.totalChange:null};
 }
 function history(source,unit,at){
  const pts=Array.isArray(source)?source:source?.points||source?.data;
  if(!Array.isArray(pts)||(source?.unit&&source.unit!==unit)||(source?.currency&&source.currency!==unit))return null;
  const by=new Map(), bad=new Set();let partial=false;
  for(const p of pts.slice(-400)){
   const time=Array.isArray(p)?p[0]:p?.timestamp??p?.at??p?.date??p?.time;
   const v=Array.isArray(p)?p[1]:p?.primaryValue??p?.price??p?.value;
   if(!Array.isArray(p)&&(p?.unit&&p.unit!==unit||p?.currency&&p.currency!==unit)){partial=true;continue;}
   const t=timestamp(time);
   if(!Number.isFinite(t)||t>at||!pos(v)){partial=true;continue;}
   if(by.has(t)&&by.get(t).value!==v){partial=true;by.delete(t);bad.add(t);continue;}
   if(!bad.has(t))by.set(t,{time:typeof time==='string'?time:new Date(t).toISOString(),value:v});
  }
  const points=[...by.entries()].sort((a,b)=>a[0]-b[0]).slice(-168).map(e=>e[1]);
  return points.length?{points,partial}:null;
 }
 function market(raw,league,category,at=Date.now()){
  if(!raw||!currencyId(raw.core?.primary)||!Array.isArray(raw.lines)||raw.lines.length>6000)throw Error('PoE Ninja overview format changed.');
  const exchange=EXCHANGE.has(category);
  if(!exchange&&!STASH.has(category))throw Error('Choose a supported PoE 2 market category.');
  const names=new Map(),icons=art.rows(raw),rows=[],seen=new Set(),refs=references(exchange?raw:{...raw,lines:[]});
  for(const m of [...(Array.isArray(raw.core.items)?raw.core.items:[]),...(Array.isArray(raw.items)?raw.items:[])].slice(0,6000)){
   if(currencyId(m?.id)&&short(m.name))names.set(m.id,short(m.name));
  }
  for(const r of raw.lines){
   if(!r)continue;
   const id=exchange?(currencyId(r.id)?r.id:''):(Number.isSafeInteger(r.id)&&r.id>=0?String(r.id):'');
   const name=exchange?(names.get(id)||short(id)):short(r.name),pairId=exchange&&currencyId(r.maxVolumeCurrency)?r.maxVolumeCurrency:'';
   if(!id||!name||seen.has(id))continue;
   const pairRate=pairId&&pos(r.maxVolumeRate)?r.maxVolumeRate:null;
   const price=pos(r.primaryValue)?r.primaryValue:exchange&&pos(refs[id])?refs[id]:null;
   const activity=exchange?(nonneg(r.volumePrimaryValue)?r.volumePrimaryValue:null):(Number.isSafeInteger(r.listingCount)&&r.listingCount>=0?r.listingCount:null);
   const trend=cleanSpark((exchange?r.sparkline:r.sparkLine)??r.sparkline??r.sparkLine);
   const series=history(r.history??r.series,raw.core.primary,at),observed=r.observedAt??r.timestamp;
   if(price===null&&activity===null&&!trend.samples.some(x=>x!==null)&&!series)continue;
   seen.add(id);
   const icon=exchange?art.exact(icons,name):art.url(r.icon)||art.url(r.image);
   rows.push({id,name,...(icon?{icon,base:exchange?'':short(r.baseType)}:{}),variant:exchange?'':short([r.baseType,r.variant,r.corrupted?'Corrupted':''].filter(x=>typeof x==='string'&&x.trim()).join(' · '),150),
    price,activity,...(Number.isFinite(timestamp(observed))&&timestamp(observed)<=at?{observedAt:typeof observed==='string'?observed:new Date(timestamp(observed)).toISOString()}:{}),pair:pairId?(names.get(pairId)||pairId):'',...(pairRate?{pairRate,pairId}:{}),...trend,...(series?{history:series.points,partial:series.partial}:{})});
  }
  if(raw.lines.length&&!rows.length)throw Error('PoE Ninja did not return recognizable price, activity or trend rows.');
  return {schema:'exilarium-poe-ninja-market-v1',league,category,primary:raw.core.primary,kind:exchange?'exchange':'stash',refs,rows,...(exchange&&icons.length?{icons}:{})};
 }
 function changes(row,now){
  const points=row?.history||[];
  if(!pos(row?.price)||!Number.isFinite(now))return {day:null,week:null};
  function atHours(h){
   // Only exactly reported intervals. Date-only points are calendar dates,
   // not hour-level observations, so they do not claim an exact 24h delta.
   const pt=points.find(p=>!/^\d{4}-\d\d-\d\d$/.test(p.time)&&timestamp(p.time)===now-h*3600000);
   return pt&&pos(pt.value)?(row.price/pt.value-1)*100:null;
  }
  return {day:atHours(24),week:atHours(168)};
 }
 function equivalents(price,refs={}){
  return Object.fromEntries(['exalted','chaos','divine'].map(id=>[id,pos(price)&&pos(refs[id])&&pos(price/refs[id])?price/refs[id]:null]));
 }
 return {market,rates,references,cleanSpark,history,changes,equivalents,timestamp,pos,nonneg,delta,LEAGUE,EXCHANGE,STASH};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MarketSnapshot;
