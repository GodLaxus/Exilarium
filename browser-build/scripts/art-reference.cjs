'use strict';
// Shared browser/relay allowlist for public PoE 2 image references. No asset fetching.
const ArtRefs=(()=>{
 const clip=(v,n)=>typeof v==='string'&&v.length<=n?v.trim():'';
 const key=v=>clip(v,160).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const currencies=Object.freeze({'divine orb':'divine','chaos orb':'chaos','exalted orb':'exalted',"armourer s scrap":'scrap'});
 const known=Object.freeze({divine:'Divine Orb',chaos:'Chaos Orb',exalted:'Exalted Orb',scrap:"Armourer's Scrap"});
 function currency(v){return Object.hasOwn(currencies,key(v))?currencies[key(v)]:null;}
 function url(raw){
  if(!clip(raw,1400)||raw!==raw.trim()||/[\\\s<>"'\u0000-\u001f]/.test(raw))return '';
  try{
   const u=new URL(raw);
   if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.search||!/^[a-z0-9\/_.%~-]+$/i.test(u.pathname)||/%(?:2e|2f|5c|00)/i.test(u.pathname)||!/\.(?:webp|png|jpe?g|avif)$/i.test(u.pathname))return '';
   if(u.hostname==='assets.poe.ninja'&&u.pathname.startsWith('/poe2/items/'))return u.href;
   if(u.hostname==='web.poecdn.com'&&u.pathname.startsWith('/gen/image/'))return u.href;
  }catch{}
  return '';
 }
 function rows(source,max=350){
  if(!source||typeof source!=='object')return [];
  const sources=Array.isArray(source)?[source]:[source.core?.items,source.items,source.icons,source.lines,source.rows];
  const seen=new Set(),out=[];
  for(const list of sources){
   if(!Array.isArray(list))continue;
   for(const r of list.slice(0,6000)){
    if(!r||typeof r!=='object')continue;
    const src=[r.icon,r.image,r.url].map(url).find(Boolean);
    if(!src)continue;
    const id=clip(typeof r.id==='number'&&Number.isSafeInteger(r.id)?String(r.id):r.id,100);
    const derived=Object.hasOwn(known,id)?known[id]:'';
    const name=clip(r.name,160)||derived,base=clip(r.baseType||r.base,160);
    if(!name||!key(name))continue;
    // A reused marketplace row id must not make differently named items share an icon.
    const idkey=[key(name),key(base),src].join('|');
    if(seen.has(idkey))continue;
    seen.add(idkey);out.push({id,name,base,icon:src});
    if(out.length>=max)return out;
   }
  }
  return out;
 }
 function exact(list,name,base=''){
  const n=key(name),b=key(base);
  if(!n)return '';
  let matches=list.filter(r=>key(r.name)===n);
  const c=currency(name);
  if(c)matches=matches.filter(r=>r.id===c||!r.id||currency(r.name)===c);
  else if(b&&b!==n)matches=matches.filter(r=>key(r.base)===b);
  // Variants can share artwork; conflicting artwork is never guessed.
  const icons=[...new Set(matches.map(r=>url(r.icon)).filter(Boolean))];
  return icons.length===1?icons[0]:'';
 }
 return Object.freeze({url,rows,exact,currency});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ArtRefs;
