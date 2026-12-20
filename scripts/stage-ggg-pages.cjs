'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {config, isView, validTradeLeagues, PUBLIC_SCHEMA, PROVIDER} = require('./ggg-market.cjs');
const {stageStatic} = require('./stage-static.cjs');
const {publicView} = require('./ggg-public-view.cjs');
const {releasePolicy} = require('./ggg-pages-policy.cjs');

function stage({src, destination, revision, cfg, marketFile, requireMarket=false, repository}) {
  let market = null;
  if (cfg.allowed && marketFile && fs.existsSync(marketFile)) {
    const stat = fs.lstatSync(marketFile);
    if (!stat.isFile() || stat.size > 1_000_000) throw Error('Invalid public snapshot file.');
    const {schema, provider, league, attribution, views, status, tradeLeagues, tradeLeaguesObservedAt} = JSON.parse(fs.readFileSync(marketFile,'utf8'));
    if (schema !== PUBLIC_SCHEMA || provider !== PROVIDER || league !== cfg.league || attribution !== cfg.attribution ||
      !Array.isArray(views) || views.length > 1 ||
      views.some(v=>v?.category !== 'Currency' || !isView(v, league))) {
      throw Error('Refusing to publish an invalid GGG Currency Exchange snapshot.');
    }
    if (views.length) {
      // Republish only the allowlisted normalized contract, not collector state
      // such as ETags, retry timers, source responses or the approval reference.
      const view=publicView(views[0]);
      const observed=status?.lastAttemptAt;
      // League discovery is optional metadata; keep serving a valid price
      // snapshot if the independent activity hint is missing or invalid.
      market={schema,provider,league,attribution,views:[view],
        ...(validTradeLeagues(tradeLeagues,tradeLeaguesObservedAt)?{tradeLeagues,tradeLeaguesObservedAt}:{}),
        ...(typeof observed==='string'&&/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(observed)?{status:{lastAttemptAt:observed}}:{})};
    }
  }
  if(requireMarket&&!market)throw Error('Validated official GGG data unavailable; the running Pages build was not replaced.');
  return stageStatic({src,destination,revision,market,feedName:'ggg-currency-v1.json',repository});
}
function runCli() {
  try {
    const [destination,marketFile] = process.argv.slice(2);
    if (!destination) throw Error('Usage: node scripts/stage-pages.cjs DESTINATION [APPROVED_GGG_JSON]');
    const policy=process.env.GITHUB_ACTIONS==='true'?releasePolicy(process.env):null;
    if(policy&&!policy.stage)throw Error('Pages staging is not authorized for this event and branch.');
    const cfg=policy?policy.cfg:config(process.env);
    if(policy&&!process.env.GITHUB_REPOSITORY)throw Error('Missing GitHub Pages repository identity.');
    const result=stage({src:path.resolve(__dirname,'../browser-build'),destination,marketFile,
      revision:process.env.GITHUB_SHA || 'local-unpublished',cfg,requireMarket:!!policy?.collect,repository:process.env.GITHUB_REPOSITORY});
    console.log('Prepared Pages artifact ('+result.revision+'): '+(result.market?'approved GGG Currency Exchange':'fictional sample only'));
  } catch (e) {
    console.error(e.message);process.exitCode=1;
  }
}
if (require.main === module) runCli();
module.exports={stage,runCli};
