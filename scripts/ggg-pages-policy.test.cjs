'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {releasePolicy}=require('./ggg-pages-policy.cjs');
const {refresh}=require('./ggg-pages-run.cjs');
const {collect}=require('./ggg-market.cjs');

const github={GITHUB_ACTIONS:'true',GITHUB_REF:'refs/heads/main',COMPENDIUM_DEFAULT_BRANCH_REF:'refs/heads/main'};
const signed={GGG_DATA_PUBLICATION_APPROVED:'YES',GGG_DATA_REUSE_REFERENCE:'private reuse reference',
  GGG_DATA_ATTRIBUTION:'GGG mock fixture',GGG_DATA_CONTACT:'mailto:test@example.invalid',POE2_MARKET_LEAGUE:'Standard'};
const manual={...github,GITHUB_EVENT_NAME:'workflow_dispatch'};
const scheduled={...github,GITHUB_EVENT_NAME:'schedule'};
const verdict=env=>{const x=releasePolicy(env);return [x.collect,x.stage,x.deploy];};

test('hourly disabled by default and cannot borrow a one-off manual deploy approval',()=>{
  for(const env of [scheduled,{...scheduled,...signed},{...scheduled,...signed,PAGES_DEPLOY_AUTHORIZED:'YES'},
    {...scheduled,...signed,MARKET_SCHEDULE_ENABLED:'yes'},{...scheduled,MARKET_SCHEDULE_ENABLED:'YES'},
    {...scheduled,...signed,MARKET_SCHEDULE_ENABLED:'YES',GGG_DATA_CONTACT:''}])
    assert.deepEqual(verdict(env),[false,false,false]);
  const scheduleEnabled={...scheduled,...signed,MARKET_SCHEDULE_ENABLED:'YES'};
  assert.deepEqual(verdict(scheduleEnabled),[true,true,true]);
  assert.deepEqual(verdict({...scheduleEnabled,PAGES_DEPLOY_AUTHORIZED:''}),[true,true,true]);
  assert.deepEqual(verdict({...scheduleEnabled,GGG_DATA_PUBLICATION_APPROVED:'NO',MARKET_DATA_REUSE_APPROVED:'YES'}),[false,false,false]);
});
test('manual sample/stage and real deploy are independently scoped to the exact one-off authorization',()=>{
  assert.deepEqual(verdict(manual),[false,true,false]);
  assert.deepEqual(verdict({...manual,...signed,MARKET_SCHEDULE_ENABLED:'YES'}),[false,true,false]);
  assert.deepEqual(verdict({...manual,PAGES_DEPLOY_AUTHORIZED:'YES'}),[false,true,true]);
  assert.deepEqual(verdict({...manual,...signed,PAGES_DEPLOY_AUTHORIZED:'YES'}),[true,true,true]);
});
test('never authorize outside default-branch Actions; cache scope isolates the configured league and branch',()=>{
  const yes={...scheduled,...signed,MARKET_SCHEDULE_ENABLED:'YES',PAGES_DEPLOY_AUTHORIZED:'YES'};
  for(const invalid of [{GITHUB_REF:'refs/heads/review'}, {GITHUB_EVENT_NAME:'pull_request'},
    {GITHUB_EVENT_NAME:'push'}, {GITHUB_ACTIONS:''}, {COMPENDIUM_DEFAULT_BRANCH_REF:''}])
    assert.deepEqual(verdict({...yes,...invalid}),[false,false,false]);
  const scope=releasePolicy(yes).cacheScope;
  assert.match(scope,/^[0-9a-f]{24}$/);
  assert.notEqual(releasePolicy({...yes,POE2_MARKET_LEAGUE:'Hardcore'}).cacheScope,scope);
  assert.notEqual(releasePolicy({...yes,GITHUB_REF:'refs/heads/production',COMPENDIUM_DEFAULT_BRANCH_REF:'refs/heads/production'}).cacheScope,scope);
  assert.equal(releasePolicy({...manual,...signed,PAGES_DEPLOY_AUTHORIZED:'YES'}).cacheScope,scope);
});

function scope(fn) {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'compendium-actions-cache-'));
  return Promise.resolve().then(()=>fn(path.join(temp,'cache','state-v1.json'),path.join(temp,'public.json')))
   .finally(()=>fs.rmSync(temp,{force:true,recursive:true}));
}
const approved={...scheduled,...signed,MARKET_SCHEDULE_ENABLED:'YES'};
const state={schema:'exiles-compendium-ggg-state-v1',league:'Standard',backoffUntil:0,failures:0,
  cursor:1797613200,etag:null,lastAttemptAt:'2026-12-18T18:02:00.000Z',series:{},pairSeries:{},exchangeSeries:{},view:null};
test('collection on HOLD will not call the collector or write files; cold miss keeps current Pages artifact',()=>scope(async(cacheFile,publicFile)=>{
  let calls=0;
  const run=()=>{calls++;return state;};
  await assert.rejects(refresh({env:scheduled,cacheFile,publicFile,run}),/not authorized/);
  assert.equal(calls,0);
  assert.equal(fs.existsSync(cacheFile),false);
  const result=await refresh({env:approved,cacheFile,publicFile,run});
  assert.deepEqual(result,{available:false,cacheChanged:true});
  assert.equal(calls,1);
  assert.equal(fs.existsSync(publicFile),false);
  assert.equal(fs.existsSync(cacheFile),true);
}));
test('bounded cache contains approved normalized GGG only; unchanged revalidation does not create a cache entry',()=>scope(async(cacheFile,publicFile)=>{
  const now=Date.parse('2026-12-18T18:17:00Z');
  const a='Metadata/Items/Currency/CurrencyRerollRare',b='Metadata/Items/Currency/CurrencyAddModToRare';
  const actual=await collect({cfg:releasePolicy(approved).cfg,clock:()=>now,pause:async()=>{},startAtLatest:true,
    fetcher:async u=>new Response(JSON.stringify({next_change_id:+u.pathname.split('/').at(-1)+3600,
      markets:[{league:'Standard',market_id:a+'|'+b,market_pair:[a,b],volume_traded:{[a]:2,[b]:3}}]}),{headers:{etag:'"stable"'}})});
  assert.ok(actual.view);
  const value=structuredClone(actual);
  value.secret='private raw collector data';value.view.secret='private original response';
  value.view.exchangeItems[0].raw='private raw row';
  const first=await refresh({env:approved,cacheFile,publicFile,run:async()=>value});
  assert.deepEqual(first,{available:true,cacheChanged:true});
  const original=fs.readFileSync(cacheFile,'utf8'), originalPub=JSON.parse(fs.readFileSync(publicFile,'utf8'));
  assert.doesNotMatch(original,/private|test@example|GGG mock fixture/);
  assert.equal(originalPub.views[0].fetchedAt,actual.view.fetchedAt);
  assert.equal(originalPub.provider,'ggg-currency-exchange');
  assert.deepEqual(originalPub.tradeLeagues,['Standard']);
  assert.equal(originalPub.tradeLeaguesObservedAt,actual.view.fetchedAt);
  assert.deepEqual(JSON.parse(original).tradeLeagueSeen,[{name:'Standard',observedAt:actual.view.fetchedAt}]);
  assert.doesNotMatch(JSON.stringify(originalPub),/secret|ETag|backoffUntil|cursor|private/i);
  const later=await refresh({env:approved,cacheFile,publicFile,run:async({prior})=>({...prior,lastAttemptAt:'2026-12-18T19:02:00.000Z'})});
  assert.deepEqual(later,{available:true,cacheChanged:false});
  assert.equal(fs.readFileSync(cacheFile,'utf8'),original);
  assert.equal(JSON.parse(fs.readFileSync(publicFile,'utf8')).views[0].fetchedAt,actual.view.fetchedAt);
}));
test('old public Git archive is not used; both cache actions and skip-on-unavailable wiring are present',()=>{
 const workflow=fs.readFileSync(path.join(__dirname,'../.github/workflows/pages-economy.yml'),'utf8');
 assert.doesNotMatch(workflow,/contents:\s+write|persist-credentials:\s+true|persist-ggg-state|git push|poe\.ninja/i);
 assert.match(workflow,/actions\/cache\/restore@v4/);
 assert.match(workflow,/actions\/cache\/save@v4/);
 assert.match(workflow,/restore-keys:[\s\S]+?compendium-ggg-normalized-v1-/);
 assert.match(workflow,/needs.collect.outputs.available == 'true'/);
 assert.match(workflow,/cache_changed == 'true'/);
 assert.match(workflow,/needs\.decision\.outputs\.deploy == 'true'/);
 assert.equal(fs.existsSync(path.join(__dirname,'persist-ggg-state.sh')),false);
});
test('CLI refuses a cold scheduled GGG staging even if invoked outside the workflow dependency graph',()=>scope((cacheFile, publicFile)=>{
  const out=path.join(path.dirname(publicFile),'staged');
  const r=spawnSync(process.execPath,['scripts/stage-ggg-pages.cjs',out,publicFile],{cwd:path.join(__dirname,'..'),env:{...approved,GITHUB_REPOSITORY:'GodLaxus/Exilarium'},encoding:'utf8'});
  assert.equal(r.status,1);
  assert.match(r.stderr,/current|running Pages|not replaced/);
  assert.equal(fs.existsSync(out),false);
}));
