'use strict';
// Standalone review HTML only, from deterministic fictional data. This is
// not the production stager and never reads a snapshot or calls an API.
const {readFileSync,writeFileSync}=require('node:fs');
const {resolve}=require('node:path');
const HOUR=3_600_000;
const marker='<meta name="compendium-economy-review" content="disabled">';
const jsonMarker='<script type="application/json" id="compendiumEconomyReview">{}</script>';
const league='Conquerors of Wraeclast';
const names={exalted:'Exalted Orb',chaos:'Chaos Orb',divine:'Divine Orb'};
const seeds=[
 ['chaos','Chaos Orb','Currency',10.5,9541],
 ['divine','Divine Orb','Currency',183,2800],
 ['regal','Regal Orb','Currency',0.36,12700],
 ['annulment','Orb of Annulment','Currency',3.2,3100],
 ['essence-of-battle','Essence of Battle','Essences',8.2,1400],
 ['omen-of-corruption','Omen of Corruption','Omens',19.9,180],
 ['desert-rune','Desert Rune','Runes',0.9,3350],
 ['iron-rune','Iron Rune','Runes',1.4,4590],
 ['adaptive-catalyst','Adaptive Catalyst','Catalysts',2.7,2100],
 ['concentrated-liquid-fear','Concentrated Liquid Fear','Distilled Emotions',6.9,980],
 ['breach-splinter','Breach Splinter','Fragments',0.44,23800],
 ['soul-core-of-azcapa','Soul Core of Azcapa','Fragments',38,275],
 ['uncut-skill-gem','Uncut Skill Gem','Gems',2.4,1750],
];
function fixture(now=Date.now()) {
  const end=Math.floor(now/HOUR)*HOUR, fetchedAt=new Date(end).toISOString(), refs={exalted:1}, pairs=[], exchangeItems=[];
  const offsets=[...Array.from({length:28},(_,i)=>i-31).map(d=>d*24),...Array.from({length:96},(_,i)=>i-95)];
  function make(id,name,category,quoteId,baseRate,liquidity) {
    const wave=(k)=>Math.sin(k*.49+id.length)*.046+Math.sin(k*.22+quoteId.length)*.055+(k%9)/220;
    const history=offsets.map((k,i)=>{
      const baseVolume=Math.max(1,Math.round(liquidity*(1+Math.sin(i*1.2)*.45)));
      const quoteVolume=Math.max(1,Math.round(baseVolume*baseRate*(1+wave(k))));
      const value=quoteVolume/baseVolume;
      return {time:new Date(end+k*HOUR).toISOString(),value,low:value*.92,high:value*1.08,baseVolume,quoteVolume};
    });
    const {value:price,low,high,baseVolume,quoteVolume}=history.at(-1);
    const row={id,name,quoteId,quoteName:names[quoteId],nameKnown:true,quoteNameKnown:true,category,price,low,high,baseVolume,quoteVolume,observedAt:fetchedAt,history};
    exchangeItems.push(row);return row;
  }
  for (const [id,name,category,rate,volume] of seeds) {
    const ex=make(id,name,category,'exalted',rate,volume);
    if (id==='chaos'||id==='divine') {
      refs[id]=ex.price;pairs.push({base:id,quote:'exalted',rate:ex.price,baseVolume:ex.baseVolume,quoteVolume:ex.quoteVolume,low:ex.low,high:ex.high,history:ex.history});
    }
    if (id!=='chaos') {
      const c=make(id,name,category,'chaos',rate/10.5,Math.floor(volume*.79));
      if (id==='divine')pairs.push({base:id,quote:'chaos',rate:c.price,baseVolume:c.baseVolume,quoteVolume:c.quoteVolume,low:c.low,high:c.high,history:c.history});
    }
    if (id!=='chaos'&&id!=='divine')make(id,name,category,'divine',rate/183,Math.max(volume,650));
  }
  const rows=pairs.filter(p=>p.quote==='exalted').map(p=>({id:p.base,name:names[p.base],variant:'',pair:'Exalted Orb',
    price:p.rate,activity:p.quoteVolume,observedAt:fetchedAt,samples:[],change:null,
    history:p.history.map(({time,value})=>({time,value}))}));
  return {schema:'exiles-compendium-ggg-currency-v1',provider:'ggg-currency-exchange',league,
    attribution:'Fictional prices for design review. Not provided by Grinding Gear Games.',
    views:[{schema:'exilarium-poe-ninja-market-v1',league,category:'Currency',kind:'exchange',
      primary:'exalted',method:'paired-volume-weighted',observationStart:new Date(end-HOUR).toISOString(),
      fetchedAt,refreshAfter:new Date(end+2*HOUR).toISOString(),stale:false,warning:'',refs,rows,pairs,exchangeItems}]};
}
function build(source,target) {
  const html=readFileSync(source,'utf8');
  if(html.split(marker).length!==2||html.split(jsonMarker).length!==2||
    !html.includes('name="compendium-market-feed" content="disabled"'))throw Error('Expected untouched local-review and closed-feed markers.');
  const escaped=JSON.stringify(fixture()).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  const preview=html.replace(marker,marker.replace('disabled','enabled')).replace(jsonMarker,jsonMarker.replace('{}',escaped));
  writeFileSync(target,preview,{flag:'wx'});
}
if(require.main===module){
  const [destination]=process.argv.slice(2);
  if(!destination)throw Error('Usage: node scripts/build-hourly-preview.cjs OUTPUT.html');
  build(resolve(__dirname,'../browser-build/index.html'),destination);
}
module.exports={fixture,build};
