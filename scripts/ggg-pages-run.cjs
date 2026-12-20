'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {releasePolicy}=require('./ggg-pages-policy.cjs');
const {collect,publicSnapshot}=require('./ggg-market.cjs');
const {publicView,select,points}=require('./ggg-public-view.cjs');
const MAX_STATE_BYTES=10_000_000, MAX_PUBLIC_BYTES=1_000_000;
const ms=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?s:null;
const fileSize=s=>Buffer.byteLength(s,'utf8');
const projection=(items, pick)=>Object.fromEntries(Object.entries(items).map(([k,v])=>[k,pick(v)]));

function cacheState(state) {
  // The cache is readable by repo readers/PR workflows on GitHub. Store only
  // allowed public facts, cursor/ETag/backoff and chart history. No private
  // config, request/response records, raw GGG payloads, or credentials.
  return {...select(state,['schema','league','cursor','etag','backoffUntil','failures','tradeLeaguesObservedAt']),
    ...(state.tradeLeagueSeen?{tradeLeagueSeen:state.tradeLeagueSeen.map(r=>select(r,['name','observedAt']))}:{}),
    lastAttemptAt:ms(state.lastAttemptAt),view:state.view?publicView(state.view):null,
    series:projection(state.series,series=>series.map(p=>select(p,['time','value']))),
    pairSeries:projection(state.pairSeries||{},points),exchangeSeries:projection(state.exchangeSeries||{},points)};
}
const withoutAttempt=s=>JSON.stringify({...s,lastAttemptAt:null});
function readPrior(filename) {
  if(!fs.existsSync(filename))return null;
  const stat=fs.lstatSync(filename);
  if(!stat.isFile()||stat.size>MAX_STATE_BYTES)throw Error('Invalid GGG cache entry; keeping the current Pages snapshot.');
  return JSON.parse(fs.readFileSync(filename,'utf8'));
}
function writeJson(filename,value,capacity) {
  const body=JSON.stringify(value)+'\n';
  if(fileSize(body)>capacity)throw Error('Normalized GGG output exceeded its transfer budget.');
  fs.mkdirSync(path.dirname(filename),{recursive:true,mode:0o700});
  const temp=filename+'.new';
  fs.writeFileSync(temp,body,{mode:0o600,flag:'wx'});
  fs.renameSync(temp,filename);
}
function outputs(filename,pairs) {
  if(!filename)throw Error('Missing Actions output file.');
  fs.appendFileSync(filename,Object.entries(pairs).map(([k,v])=>k+'='+v+'\n').join(''));
}
async function refresh({env,cacheFile,publicFile,run=collect}) {
  const policy=releasePolicy(env);
  if(!policy.collect)throw Error('GGG Actions collection is not authorized for this event and branch.');
  if(!cacheFile||!publicFile||path.resolve(cacheFile)===path.resolve(publicFile))throw Error('Provide distinct cache and public paths.');
  const prior=readPrior(cacheFile);
  const state=cacheState(await run({cfg:policy.cfg,prior}));
  // Compare actual state (cursor/ETag/backoff/view/history), not just when a
  // successful revalidation happened. Save only substantive cache changes.
  const cacheChanged=!prior||withoutAttempt(prior)!==withoutAttempt(state);
  const available=!!state.view;
  // Deliberately emit no input artifact on a cold cache/invalid upstream:
  // an automated retry must never replace the currently deployed site.
  if(available)writeJson(publicFile,publicSnapshot(state,policy.cfg.attribution),MAX_PUBLIC_BYTES);
  if(cacheChanged)writeJson(cacheFile,state,MAX_STATE_BYTES);
  return {available,cacheChanged};
}
async function main() {
  const [mode,cacheFile,publicFile]=process.argv.slice(2);
  if(mode==='decide') {
    const p=releasePolicy(process.env);
    outputs(process.env.GITHUB_OUTPUT,{collect:p.collect,stage:p.stage,deploy:p.deploy,cache_scope:p.cacheScope});
  }else if(mode==='refresh') {
    const r=await refresh({env:process.env,cacheFile,publicFile});
    console.log(r.available?'Prepared approved normalized GGG market data.':'No validated GGG snapshot. Retaining the current Pages deployment.');
    outputs(process.env.GITHUB_OUTPUT,{available:r.available,cache_changed:r.cacheChanged});
  }else throw Error('Usage: ggg-pages-run.cjs decide|refresh [CACHE_JSON PUBLIC_JSON]');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={refresh,cacheState};
