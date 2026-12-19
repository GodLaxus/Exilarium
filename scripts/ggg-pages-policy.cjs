'use strict';
const {createHash}=require('node:crypto');
const {config}=require('./ggg-market.cjs');

function releasePolicy(env) {
  const event=env.GITHUB_EVENT_NAME;
  const manual=event==='workflow_dispatch', scheduled=event==='schedule';
  const defaultRef=env.COMPENDIUM_DEFAULT_BRANCH_REF;
  const rightBranch=env.GITHUB_ACTIONS==='true'&&typeof defaultRef==='string'&&
    /^refs\/heads\/[^\s]+$/.test(defaultRef)&&env.GITHUB_REF===defaultRef;
  if(!rightBranch||!(manual||scheduled))return {collect:false,stage:false,deploy:false,cacheScope:'',cfg:null};

  // A manual deploy switch is intentionally meaningless to schedule runs.
  // Likewise the hourly schedule switch grants no manual deploy permission.
  const publishAuthorized=manual?env.PAGES_DEPLOY_AUTHORIZED==='YES':env.MARKET_SCHEDULE_ENABLED==='YES';
  const cfg=config(env,{publishAuthorized});
  const collect=cfg.allowed;
  const stage=manual||collect;
  const deploy=manual?publishAuthorized:collect;
  const cacheScope=collect?createHash('sha256').update(defaultRef+'\0'+cfg.league).digest('hex').slice(0,24):'';
  return {collect,stage,deploy,cacheScope,cfg};
}
module.exports={releasePolicy};
