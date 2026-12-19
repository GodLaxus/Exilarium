const apiArtworkCacheKey='exiles-compendium-art-references-v1';
let apiArtworkCache=[],apiArtworkRaw=null,apiArtworkWritable=true;
function cleanArtScope(value){return typeof value==='string'&&value.length<=100?value.trim():'';}
try{
 if(typeof localStorage!=='undefined'){
  apiArtworkRaw=localStorage.getItem(apiArtworkCacheKey);
  if(apiArtworkRaw!==null){
   if(apiArtworkRaw.length>1600000)throw Error('Artwork cache limit.');
   const prior=JSON.parse(apiArtworkRaw);
   if(!Array.isArray(prior)||prior.length>12||prior.some(b=>!b||!Array.isArray(b.icons)||b.icons.length>350))throw Error('Artwork cache shape.');
   apiArtworkCache=prior.map(b=>({league:cleanArtScope(b.league),group:cleanArtScope(b.group),icons:ArtRefs.rows(b.icons)}));
  }
 }
}catch{apiArtworkWritable=false;}
function rememberApiArtwork(snapshot,league='',group='Currency'){
 const icons=ArtRefs.rows(snapshot);
 if(!icons.length)return 0;
 const l=cleanArtScope(league),g=cleanArtScope(group);
 const old=apiArtworkCache.find(b=>b.league===l&&b.group===g);
 if(old&&JSON.stringify(old.icons)===JSON.stringify(icons))return icons.length;
 apiArtworkCache=[{league:l,group:g,icons},...apiArtworkCache.filter(b=>b.league!==l||b.group!==g)].slice(0,12);
 try{
  if(apiArtworkWritable&&localStorage.getItem(apiArtworkCacheKey)===apiArtworkRaw){
   let raw=JSON.stringify(apiArtworkCache);
   while(raw.length>1400000&&apiArtworkCache.length>1){apiArtworkCache.pop();raw=JSON.stringify(apiArtworkCache);}
   localStorage.setItem(apiArtworkCacheKey,raw);apiArtworkRaw=raw;
  }else apiArtworkWritable=false;
 }catch{apiArtworkWritable=false;}
 return icons.length;
}
function apiArtworkFor(name,base='',league=''){
 const l=cleanArtScope(league),c=ArtRefs.currency(name);
 const find=(list)=>ArtRefs.exact(list.flatMap(b=>b.icons),name,base);
 const manual=apiArtworkCache.filter(b=>b.group==='Manual artwork');
 const market=apiArtworkCache.filter(b=>b.group!=='Manual artwork');
 const match=(list)=>find(list.filter(b=>b.league===l))||(l?find(list.filter(b=>!b.league)):'');
 // An explicit override wins over provider snapshots. Never borrow another
 // league's item variant; only core currency imagery may use the bundle.
 return match(manual)||match(market)||(c?find(market.filter(b=>b.league&&b.league!==l))||ArtRefs.exact(bundledCurrencyArt,name,base):'');
}
