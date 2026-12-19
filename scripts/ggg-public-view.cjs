'use strict';
const {stageItems}=require('./ggg-exchange-items.cjs');

const select=(obj,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,obj[key]]));
const points=history=>history.map(p=>select(p,['time','value','low','high','baseVolume','quoteVolume']));
function publicView(v) {
  const view=select(v,['schema','league','category','primary','kind','refs','rows','fetchedAt','refreshAfter','stale','warning','rates','method','observationStart','pairs']);
  view.refs=select(view.refs,['exalted','chaos','divine']);
  view.pairs=view.pairs.map(pair=>({...select(pair,['base','quote','baseVolume','quoteVolume','rate','low','high']),
    ...(pair.history?{history:points(pair.history)}:{})}));
  if(v.exchangeItems)view.exchangeItems=stageItems(v.exchangeItems);
  view.rows=view.rows.map(row=>({...select(row,['id','name','variant','price','activity','pair','samples','change','observedAt']),
    history:row.history.map(point=>select(point,['time','value']))}));
  if(view.rates)view.rates=select(view.rates,['schema','league','fetchedAt','chaosRate','divineRate']);
  return view;
}
module.exports={publicView,select,points};
