'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {stage}=require('./stage-ggg-pages.cjs');
const {config,PUBLIC_SCHEMA,PROVIDER}=require('./ggg-market.cjs');

const revision='abcdef0123456789abcdef0123456789abcdef01';
const releaseEnv={
  PAGES_DEPLOY_AUTHORIZED:'YES',GGG_DATA_PUBLICATION_APPROVED:'YES',
  GGG_DATA_REUSE_REFERENCE:'private upstream approval reference',
  GGG_DATA_ATTRIBUTION:'Grinding Gear Games Currency Exchange',
  GGG_DATA_CONTACT:'mailto:test@example.invalid',POE2_MARKET_LEAGUE:'Standard'
};
const stamp='2026-12-18T18:00:00.000Z';
const observed='2026-12-18T19:00:00.000Z';
const cfg=config(releaseEnv);
function fakeFeed() {
  return {schema:PUBLIC_SCHEMA,provider:PROVIDER,league:'Standard',attribution:cfg.attribution,
    status:{lastAttemptAt:observed,rawResponse:'private'}, privateCollectorState:'private',
    views:[{
      schema:'exilarium-poe-ninja-market-v1',league:'Standard',category:'Currency',primary:'exalted',
      kind:'exchange',refs:{exalted:1,chaos:2,private:'private'},method:'paired-volume-weighted',
      observationStart:'2026-12-18T17:00:00.000Z',fetchedAt:stamp,refreshAfter:'2026-12-18T20:00:00.000Z',stale:true,
      pairs:[{base:'chaos',quote:'exalted',baseVolume:10,quoteVolume:20,rate:2,extra:'private'}],
      warning:'Retaining previously observed public prices.',tag:'private',
      rows:[{id:'chaos',name:'Chaos Orb',variant:'',price:2,activity:20,pair:'Exalted Orb',samples:[],change:null,observedAt:stamp,history:[{time:stamp,value:2,extra:'private'}],rawTrades:['private']}]
    }]};
}
function fixture(callback) {
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'compendium-ggg-stage-'));
  try {
    const src=path.join(tmp,'source');
    fs.mkdirSync(src);
    const seed={schema:'exiles-compendium-bundled-market-v1',source:'fictional',league:'Standard',views:[]};
    const put=(name,content='fixture')=>{
      const dest=path.join(src,name);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.writeFileSync(dest,content);
    };
    put('index.html','<meta name="compendium-revision" content="local-unpublished">\n'+
      '<meta name="compendium-market-feed" content="disabled">\nconst bundledMarket=Object.freeze('+JSON.stringify(seed)+');\n');
    put('bundled-market-v1.json',JSON.stringify(seed));
    for(const name of ['LICENSE','NOTICE.md','manifest.webmanifest','assets/exiles-compendium-hero-ruins.webp',
      'assets/exiles-compendium-mark.svg',...'chaos divine essence exalted fragment gem omen rune'.split(' ').map(x=>'assets/market-art/'+x+'.webp'),
      'assets/market-art/scrap.webp','scripts/poe-ninja-relay.cjs','market/automatic-v1.json','private-reuse-reference.json']) put(name);
    const marketFile=path.join(tmp,'candidate.json');
    const writeFeed=payload=>fs.writeFileSync(marketFile,JSON.stringify(payload));
    const run=(name,configOverride=cfg,repository)=>stage({src,destination:path.join(tmp,name),revision,cfg:configOverride,marketFile,repository});
    const output=(name,file)=>path.join(tmp,name,file);
    callback({tmp,put,writeFeed,run,output,seed});
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
test('repo HOLD or missing GGG approval reference stays sample-only even if a captured file is present',()=>fixture(({writeFeed,run,output})=>{
  writeFeed(fakeFeed());
  const keys=['PAGES_DEPLOY_AUTHORIZED','GGG_DATA_PUBLICATION_APPROVED','GGG_DATA_REUSE_REFERENCE','GGG_DATA_ATTRIBUTION','GGG_DATA_CONTACT'];
  for(const key of keys) {
    const denied=config({...releaseEnv,[key]:''});
    assert.equal(denied.allowed,false,key);
    assert.equal(run(key,denied).market,false);
    assert.match(fs.readFileSync(output(key,'index.html'),'utf8'),/compendium-market-feed" content="disabled"/);
    assert.equal(fs.existsSync(output(key,'market')),false);
    assert.equal(fs.existsSync(output(key,'scripts')),false);
    assert.equal(fs.existsSync(output(key,'assets/market-art/scrap.webp')),false);
    assert.equal(fs.existsSync(output(key,'private-reuse-reference.json')),false);
  }
}));
test('only the approved GGG Currency path is staged and original capture date is preserved',()=>fixture(({writeFeed,run,output})=>{
  assert.equal(cfg.allowed,true);
  writeFeed(fakeFeed());
  assert.deepEqual(run('approved'),{revision:'abcdef012345',market:true});
  const html=fs.readFileSync(output('approved','index.html'),'utf8');
  assert.match(html,/compendium-market-feed" content="enabled"/);
  assert.match(html,/compendium-revision" content="abcdef012345"/);
  assert.deepEqual(fs.readdirSync(output('approved','market')),['ggg-currency-v1.json']);
  const raw=fs.readFileSync(output('approved','market/ggg-currency-v1.json'),'utf8');
  const result=JSON.parse(raw);
  assert.equal(result.views[0].fetchedAt,stamp);
  assert.equal(result.views[0].stale,true);
  assert.equal(result.status.lastAttemptAt,observed);
  assert.doesNotMatch(raw,/private|rawTrades|tag/);
}));
test('Pages stages only the exact adjacent-hour change, rejecting a forged value',()=>fixture(({writeFeed,run,output})=>{
 const feed=fakeFeed(), row=feed.views[0].rows[0];
 row.history.unshift({time:'2026-12-18T17:00:00.000Z',value:1,extra:'private'});
 row.change=100;
 writeFeed(feed);assert.equal(run('hourly-delta').market,true);
 const staged=JSON.parse(fs.readFileSync(output('hourly-delta','market/ggg-currency-v1.json'),'utf8'));
 assert.deepEqual(staged.views[0].rows[0].history,[{time:'2026-12-18T17:00:00.000Z',value:1},{time:stamp,value:2}]);
 assert.equal(staged.views[0].rows[0].change,100);
 row.change=99;writeFeed(feed);
 assert.throws(()=>run('invalid-delta'),/invalid GGG Currency Exchange snapshot/);
}));
test('wrong provider, league, category or attribution fails closed; empty approved input stays sample-only',()=>fixture(({run,writeFeed,output})=>{
  for (const [i,bad] of [
    {...fakeFeed(),provider:'poe.ninja'},
    {...fakeFeed(),attribution:'unapproved text'},
    {...fakeFeed(),league:'Hardcore'},
    {...fakeFeed(),views:[{...fakeFeed().views[0],category:'UniqueWeapons'}]},
    {...fakeFeed(),views:[...fakeFeed().views,...fakeFeed().views]}
  ].entries()) {
    writeFeed(bad);
    assert.throws(()=>run('bad'+i),/invalid GGG Currency/);
    assert.equal(fs.existsSync(output('bad'+i,'index.html')),false);
  }
  writeFeed({...fakeFeed(),views:[]});
  assert.equal(run('waiting').market,false);
  assert.match(fs.readFileSync(output('waiting','index.html'),'utf8'),/content="disabled"/);
}));
test('Pages workflow exposes only GGG schedule/manual ingress; no retired publisher CLI',()=>{
  const yml=fs.readFileSync(path.join(__dirname,'../.github/workflows/pages-economy.yml'),'utf8');
  assert.match(yml,/schedule:\n\s+- cron: '17 \* \* \* \*'/);
  assert.match(yml,/^  workflow_dispatch:/m);
  assert.doesNotMatch(yml,/^  (?:push|pull_request):|scripts\/(?:pages-market|stage-pages|persist-market-state)|MARKET_DATA_REUSE_APPROVED/m);
  assert.match(yml,/github\.event\.repository\.default_branch/);
  assert.match(yml,/needs\.decision\.outputs\.collect == 'true'/);
  assert.match(yml,/node scripts\/stage-ggg-pages\.cjs/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'pages-market.cjs'),'utf8'),/require\.main|fetcher\s*=\s*fetch/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'stage-legacy-market-fixture.cjs'),'utf8'),/require\.main/);
  assert.match(fs.readFileSync(path.join(__dirname,'stage-pages.cjs'),'utf8'),/^'use strict';\nrequire\('.\/stage-ggg-pages\.cjs'\)\.runCli\(\);\n$/);
});

test('approved normalized broad quotes retain safe labels and unit-specific data only',()=>fixture(({writeFeed,run,output})=>{
  const feed=fakeFeed(), view=feed.views[0];
  const known={id:'chaos',name:'Chaos Orb',nameKnown:true,quoteId:'exalted',quoteName:'Exalted Orb',quoteNameKnown:true,
    price:2,low:1,high:3,baseVolume:10,quoteVolume:20,observedAt:stamp,
    history:[{time:stamp,value:2,low:1,high:3,baseVolume:10,quoteVolume:20,raw:'private'}],raw:'private'};
  const unknown={...known,id:'Metadata/Items/MapFragments/MockLabToken',name:'Mock Lab Token',nameKnown:false};
  view.exchangeItems=[known,unknown];
  Object.assign(view.pairs[0],{low:1,high:3,history:known.history});
  writeFeed(feed);
  assert.equal(run('extension').market,true);
  const raw=fs.readFileSync(output('extension','market/ggg-currency-v1.json'),'utf8');
  const data=JSON.parse(raw).views[0];
  assert.equal(data.exchangeItems[0].nameKnown,true);
  assert.equal(data.exchangeItems[1].nameKnown,false);
  assert.equal(data.exchangeItems[1].quoteId,'exalted');
  assert.equal(data.exchangeItems[1].history[0].quoteVolume,20);
  assert.equal(data.pairs[0].low,1);
  assert.doesNotMatch(raw,/private|rawTrades|tag/);
  view.exchangeItems[1].nameKnown=true;
  writeFeed(feed);
  assert.throws(()=>run('unsafe-name'),/invalid GGG Currency/);
}));

test('broad staged deltas retain only their normalized baseline and reject inconsistent history',()=>fixture(({writeFeed,run,output})=>{
 const feed=fakeFeed(), view=feed.views[0];
 const known={id:'chaos',name:'Chaos Orb',nameKnown:true,quoteId:'exalted',quoteName:'Exalted Orb',quoteNameKnown:true,
   price:2,low:null,high:null,baseVolume:10,quoteVolume:20,observedAt:stamp,change:100,previousRate:1,
   history:[{time:'2026-12-18T17:00:00.000Z',value:1,low:null,high:null,baseVolume:10,quoteVolume:10},
     {time:stamp,value:2,low:null,high:null,baseVolume:10,quoteVolume:20}],raw:'private'};
 const unknown={...known,id:'Metadata/Items/Currency/Abyss/AbyssPinnacleKey',name:'Abyss Pinnacle Key',nameKnown:false,history:[]};
 view.exchangeItems=[known,unknown];
 Object.assign(view.pairs[0],{low:null,high:null,history:known.history});
 writeFeed(feed);assert.equal(run('broad-deltas').market,true);
 const raw=fs.readFileSync(output('broad-deltas','market/ggg-currency-v1.json'),'utf8');
 const staged=JSON.parse(raw).views[0].exchangeItems;
 assert.deepEqual(staged.map(r=>[r.id,r.change,r.previousRate]),[['chaos',100,1],[unknown.id,100,1]]);
 assert.doesNotMatch(raw,/private/);
 // The formula matches the replacement rate, but the actual previous point does not.
 known.change=0;known.previousRate=2;writeFeed(feed);
 assert.throws(()=>run('forged-broad-baseline'),/invalid GGG Currency/);
}));

const {pagesBase}=require('./pages-metadata.cjs');
const relativeHead=[
  '<link rel="canonical" href="./">',
  '<meta property="og:url" content="./">',
  '<meta property="og:image" content="./assets/exiles-compendium-hero-ruins.webp">',
  '<meta name="twitter:image" content="./assets/exiles-compendium-hero-ruins.webp">'
].join('\n');
function indexFixture(seed, extra=''){
  return '<!doctype html><head>'+
    '<meta name="compendium-revision" content="local-unpublished">'+
    '<meta name="compendium-market-feed" content="disabled">'+relativeHead+extra+
    '<link rel="manifest" href="./manifest.webmanifest"></head>'+
    '<script>\nconst bundledMarket=Object.freeze('+JSON.stringify(seed)+');\n</script>';
}
test('Pages staging stamps canonical and social metadata for the actual pre-rename or post-rename repository',()=>fixture(({put,run,output,seed})=>{
  put('index.html',indexFixture(seed));
  put('manifest.webmanifest',JSON.stringify({id:'./',start_url:'./',scope:'./',icons:[{src:'./assets/exiles-compendium-mark.svg'}]}));
  for(const [name,repository] of [['old','GodLaxus/Exilarium'],['new','GodLaxus/Exiles-Compendium'],['local',undefined]]){
    const base=repository?'https://godlaxus.github.io/'+repository.split('/')[1]+'/':'./';
    assert.deepEqual(run(name,config({}),repository),{revision:'abcdef012345',market:false});
    const html=fs.readFileSync(output(name,'index.html'),'utf8');
    assert.ok(html.includes('<link rel="canonical" href="'+base+'">'));
    assert.ok(html.includes('<meta property="og:url" content="'+base+'">'));
    const asset=repository?'assets/exiles-compendium-social-preview.png':'assets/exiles-compendium-hero-ruins.webp';
    assert.ok(html.includes('<meta property="og:image" content="'+base+asset+'">'));
    assert.ok(html.includes('<meta name="twitter:image" content="'+base+asset+'">'));
    if (repository) {
      assert.match(html, /og:image:width" content="1280"/);
      assert.match(html, /og:image:height" content="640"/);
      assert.match(html, /og:image:alt" content="Exiles Compendium/);
      assert.match(html, /twitter:image:alt" content="Exiles Compendium/);
      assert.deepEqual(fs.readFileSync(output(name, 'assets/exiles-compendium-social-preview.png')),
        fs.readFileSync(path.resolve(__dirname, '..', 'social-preview.png')));
    } else {
      assert.equal(fs.existsSync(output(name,'assets/exiles-compendium-social-preview.png')),false);
    }

    assert.ok(html.includes('<link rel="manifest" href="./manifest.webmanifest">'));
    assert.match(html,/compendium-market-feed" content="disabled"/);
    assert.equal(fs.existsSync(output(name,'market')),false);
    assert.deepEqual(JSON.parse(fs.readFileSync(output(name,'manifest.webmanifest'),'utf8')),
      {id:'./',start_url:'./',scope:'./',icons:[{src:'./assets/exiles-compendium-mark.svg'}]});
  }
}));
test('renamed authorized GGG artifact preserves the market relative path and normalized source contract',()=>fixture(({put,run,output,seed,writeFeed})=>{
  put('index.html',indexFixture(seed));writeFeed(fakeFeed());
  assert.deepEqual(run('renamed',cfg,'GodLaxus/exiles-compendium'),{revision:'abcdef012345',market:true});
  assert.deepEqual(fs.readdirSync(output('renamed','market')),['ggg-currency-v1.json']);
  const payload=JSON.parse(fs.readFileSync(output('renamed','market/ggg-currency-v1.json'),'utf8'));
  assert.equal(payload.provider,PROVIDER);assert.equal(payload.schema,PUBLIC_SCHEMA);
  assert.equal(payload.views[0].fetchedAt,stamp);
  const html=fs.readFileSync(output('renamed','index.html'),'utf8');
  assert.match(html,/compendium-market-feed" content="enabled"/);
  assert.match(html,/https:\/\/godlaxus\.github\.io\/exiles-compendium\//);
  assert.doesNotMatch(html,/godlaxus\.github\.io\/Exilarium\//);
}));
test('malformed Pages repository identities or conflicting metadata fail closed before publication',()=>fixture(({put,run,output,seed})=>{
  put('index.html',indexFixture(seed));
  for(const invalid of ['GodLaxus/..','GodLaxus/../Exilarium','GodLaxus/evil?x=1','bad.example/repo','GodLaxus/a%2f..','/Exilarium']){
    assert.throws(()=>run('invalid',config({}),invalid),/Invalid GitHub Pages repository identity/);
  }
  assert.equal(fs.existsSync(output('invalid','index.html')),false);
  assert.equal(pagesBase('User/User.github.io'),'https://user.github.io/');
  assert.equal(pagesBase('User/COVER'),'https://user.github.io/COVER/');
  put('index.html',indexFixture(seed,'<link href="https://unrelated.invalid/" rel="canonical">'));
  assert.throws(()=>run('duplicate',config({}),'GodLaxus/exiles-compendium'),/ambiguous relative Pages metadata/);
  assert.equal(fs.existsSync(output('duplicate','index.html')),false);
}));

test('Pages keeps only validated Trade discovery alongside a stale but valid Economy view',()=>fixture(({run,writeFeed,output})=>{
 const data={...fakeFeed(),tradeLeagues:['Standard','Hardcore The Next Dawn','The Next Dawn'],tradeLeaguesObservedAt:observed,
   tradeLeagueSeen:[{name:'test',observedAt:observed}],untrusted:{token:'secret'}};
 writeFeed(data);
 assert.equal(run('trade-leagues').market,true);
 const raw=fs.readFileSync(output('trade-leagues','market/ggg-currency-v1.json'),'utf8');
 const pub=JSON.parse(raw);
 assert.deepEqual(pub.tradeLeagues,data.tradeLeagues);
 assert.equal(pub.tradeLeaguesObservedAt,observed);
 assert.equal(pub.views[0].fetchedAt,stamp);
 assert.equal(pub.views[0].stale,true);
 assert.doesNotMatch(raw,/tradeLeagueSeen|token|secret/);
 writeFeed({...data,tradeLeagues:['Standard','HCSSF The Next Dawn']});
 assert.equal(run('bad-trade-leagues').market,true);
 const without=JSON.parse(fs.readFileSync(output('bad-trade-leagues','market/ggg-currency-v1.json'),'utf8'));
 assert.equal(without.tradeLeagues,undefined);
 assert.equal(without.tradeLeaguesObservedAt,undefined);
 assert.equal(without.views[0].fetchedAt,stamp);
}));
