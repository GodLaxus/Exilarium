'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {config, isView, PUBLIC_SCHEMA, PROVIDER} = require('./ggg-market.cjs');
const {stageStatic} = require('./stage-static.cjs');
const {stageItems} = require('./ggg-exchange-items.cjs');

function stage({src, destination, revision, cfg, marketFile}) {
  let market = null;
  if (cfg.allowed && marketFile && fs.existsSync(marketFile)) {
    const stat = fs.lstatSync(marketFile);
    if (!stat.isFile() || stat.size > 1_000_000) throw Error('Invalid public snapshot file.');
    const {schema, provider, league, attribution, views, status} = JSON.parse(fs.readFileSync(marketFile,'utf8'));
    if (schema !== PUBLIC_SCHEMA || provider !== PROVIDER || league !== cfg.league || attribution !== cfg.attribution ||
      !Array.isArray(views) || views.length > 1 ||
      views.some(v=>v?.category !== 'Currency' || !isView(v, league))) {
      throw Error('Refusing to publish an invalid GGG Currency Exchange snapshot.');
    }
    if (views.length) {
      // Republish only the allowlisted normalized contract, not collector state
      // such as ETags, retry timers, source responses or the approval reference.
      const v=views[0];
      const select=(obj,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,obj[key]]));
      const view=select(v,['schema','league','category','primary','kind','refs','rows','fetchedAt','refreshAfter','stale','warning','rates','method','observationStart','pairs']);
      view.refs=select(view.refs,['exalted','chaos','divine']);
      const points=history=>history.map(p=>select(p,['time','value','low','high','baseVolume','quoteVolume']));
      view.pairs=view.pairs.map(pair=>({...select(pair,['base','quote','baseVolume','quoteVolume','rate','low','high']),
        ...(pair.history?{history:points(pair.history)}:{})}));
      if(v.exchangeItems)view.exchangeItems=stageItems(v.exchangeItems);
      view.rows=view.rows.map(row=>({...select(row,['id','name','variant','price','activity','pair','samples','change','observedAt']),
        history:row.history.map(point=>select(point,['time','value']))}));
      if(view.rates)view.rates=select(view.rates,['schema','league','fetchedAt','chaosRate','divineRate']);
      const observed=status?.lastAttemptAt;
      market={schema,provider,league,attribution,views:[view],...(typeof observed==='string'&&/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(observed)?{status:{lastAttemptAt:observed}}:{})};
    }
  }
  return stageStatic({src,destination,revision,market,feedName:'ggg-currency-v1.json'});
}
function runCli() {
  try {
    const [destination,marketFile] = process.argv.slice(2);
    if (!destination) throw Error('Usage: node scripts/stage-pages.cjs DESTINATION [APPROVED_GGG_JSON]');
    const result=stage({src:path.resolve(__dirname,'../browser-build'),destination,marketFile,
      revision:process.env.GITHUB_SHA || 'local-unpublished',cfg:config(process.env)});
    console.log('Prepared Pages artifact ('+result.revision+'): '+(result.market?'approved GGG Currency Exchange':'fictional sample only'));
  } catch (e) {
    console.error(e.message);process.exitCode=1;
  }
}
if (require.main === module) runCli();
module.exports={stage,runCli};
