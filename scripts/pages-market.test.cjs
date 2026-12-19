'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {test} = require('node:test');
const {collect, config, publicSnapshot, CATEGORIES, PUBLIC_SCHEMA} = require('./pages-market.cjs');
const {stage} = require('./stage-legacy-market-fixture.cjs');

const baseline = Date.parse('2026-12-18T18:00:00Z');
const TWO_HOURS = 7_200_000;
const env = {
  PAGES_DEPLOY_AUTHORIZED: 'YES', MARKET_DATA_REUSE_APPROVED: 'YES',
  MARKET_DATA_REUSE_REFERENCE: 'test-only approval', MARKET_DATA_ATTRIBUTION: 'Mock fixture attribution',
  MARKET_DATA_CONTACT: 'mailto:test@example.invalid', POE2_MARKET_LEAGUE: 'Standard'
};
const cfg = config(env);
const fixture = (category, n = 0) => category === 'UniqueWeapons'
  ? {core:{primary:'divine'}, lines:[{id:17,name:'Example unique',baseType:'Test wand',primaryValue:2+n,listingCount:12+n,sparkLine:{data:[null,-1,0,5],totalChange:5}}]}
  : {core:{primary:'divine',items:[{id:'divine', name:'Divine Orb'}, {id:'chaos', name:'Chaos Orb'}, {id:'exalted', name:'Exalted Orb'}]},
    lines:['divine','chaos','exalted'].map((id,i) => ({id,primaryValue:[1,0.07+n/10,0.02][i],volumePrimaryValue:10+i,sparkline:{data:[1,null,3],totalChange:3}}))};
const response = (category, at = baseline, n = 0, options = {}) => new Response(JSON.stringify(fixture(category,n)), {
  status:200,headers:{date:new Date(at).toUTCString(),etag:'"test-' + category + '"',...options}});
const run = (fetcher, prior, at = baseline, overrideCfg = cfg) => collect({
  cfg:overrideCfg, prior, fetcher, clock:() => at, pause:async () => {}
});
const one = (url) => url.searchParams.get('type');

test('deployment and explicit provider reuse gates are independently fail-closed', async () => {
  for (const key of Object.keys(env).filter(k => k !== 'POE2_MARKET_LEAGUE')) {
    const denied = config({...env,[key]:''});
    assert.equal(denied.allowed,false,key);
    await assert.rejects(run(() => {throw Error('network should not be touched')}, null, baseline, denied), /gates/);
  }
  assert.equal(config({...env,MARKET_DATA_REUSE_APPROVED:'yes'}).allowed,false);
  assert.equal(config({...env,MARKET_DATA_CONTACT:'not a contact'}).allowed,false);
  assert.equal(config(env).allowed,true);
});

test('serial, scoped collection; normalized counts/volume and pair indices; store ETag', async () => {
  const seen = [];
  let active = 0;
  const result = await run(async (url, options) => {
    assert.equal(++active,1);
    const c = one(url); seen.push(c);
    assert.equal(url.origin,'https://poe.ninja');
    assert.equal(url.searchParams.get('league'),'Standard');
    assert.equal(url.pathname, '/poe2/api/economy/' + (c === 'UniqueWeapons' ? 'stash/current/item/overview' : 'exchange/current/overview'));
    assert.match(options.headers['user-agent'],/Exiles-Compendium.+mailto:test@example\.invalid/);
    assert.equal(options.redirect,'error');
    await Promise.resolve();
    active--;
    return response(c);
  });
  assert.deepEqual(seen,CATEGORIES);
  const out = publicSnapshot(result,cfg.attribution);
  assert.equal(out.schema,PUBLIC_SCHEMA);
  assert.equal(out.attribution,cfg.attribution);
  assert.equal(out.views[0].kind,'exchange');
  assert.equal(out.views[2].kind,'stash');
  assert.equal(out.views[2].rows[0].activity,12);
  assert.deepEqual(out.views[2].rows[0].samples,[null,-1,0,5]);
  assert.equal(out.views[2].rows[0].history,undefined);
  assert.ok(Math.abs(out.views[0].rates.chaosRate - 3.5) < 1e-12);
  assert.equal(result.entries.Currency.etag,'"test-Currency"');
  assert.ok(!JSON.stringify(out).includes('etag'));
});

test('304 and semantically identical 200 preserve capture times and produce no synthetic history', async () => {
  const previous = await run(url => response(one(url)));
  const now = baseline + TWO_HOURS;
  const next = await run((url, options) => {
    const category = one(url);
    assert.equal(options.headers['if-none-match'],'"test-' + category + '"');
    return category === 'Currency' ? response(category,now) : new Response(null,{status:304});
  }, previous, now);
  for (const c of CATEGORIES) assert.deepEqual(next.entries[c].view,previous.entries[c].view);
  assert.equal(Date.parse(next.lastAttemptAt), now);
});

test('invalid/failing responses and stale replays keep each last-good capture; success updates only its category', async () => {
  const previous = await run(url => response(one(url)));
  const now = baseline + TWO_HOURS;
  const next = await run(url => {
    const c = one(url);
    if (c === 'Currency') return new Response('invalid');
    if (c === 'Runes') throw Error('upstream unavailable');
    return response(c,now,1);
  }, previous, now);
  for (const c of ['Currency','Runes']) {
    assert.equal(next.entries[c].view.stale,true);
    assert.equal(next.entries[c].view.fetchedAt,previous.entries[c].view.fetchedAt);
    assert.deepEqual(next.entries[c].view.rows,previous.entries[c].view.rows);
  }
  assert.equal(Date.parse(next.entries.UniqueWeapons.view.fetchedAt),now);
  const replay = await run(url => response(one(url),baseline,8),next,now+TWO_HOURS);
  assert.equal(replay.entries.UniqueWeapons.view.rows[0].price,3);
});

test('429 persists retry-after, halts remaining category calls, and never crosses leagues', async () => {
  const previous = await run(url => response(one(url)));
  const now = baseline + TWO_HOURS;
  let calls = 0;
  const next = await run(() => {
    calls++;
    return new Response('',{status:429,headers:{'retry-after':'3600'}});
  },previous,now);
  assert.equal(calls,1);
  assert.equal(next.backoffUntil,now+3_600_000);
  for (const c of CATEGORIES) assert.equal(next.entries[c].view.stale,true);
  const wait = await run(() => {throw Error('must not request');},next,now+500);
  assert.equal(wait.backoffUntil,next.backoffUntil);
  const other = await run(() => new Response('',{status:503}),next,now+4_000_000,
    config({...env,POE2_MARKET_LEAGUE:'Hardcore'}));
  assert.deepEqual(publicSnapshot(other,cfg.attribution).views,[]);
});

test('Pages artifact allowlist, revision badge and default-off real feed', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'compendium-stage-test-'));
  try {
    const src = path.join(tmp,'source'); fs.mkdirSync(src);
    const seed = {schema:'exiles-compendium-bundled-market-v1',source:'fictional',league:'Standard',views:[]};
    const html = '<meta name="compendium-revision" content="local-unpublished">\n<meta name="compendium-market-feed" content="disabled">\n'
      + 'const bundledMarket=Object.freeze('+JSON.stringify(seed)+');\n';
    const put = (p,data='fixture') => {
      const file = path.join(src,p);
      fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file,data);
    };
    put('index.html',html); put('bundled-market-v1.json',JSON.stringify(seed));
    for (const p of ['LICENSE','NOTICE.md','manifest.webmanifest','assets/exiles-compendium-hero-ruins.webp',
      'assets/exiles-compendium-mark.svg',...'chaos divine essence exalted fragment gem omen rune'.split(' ').map(x =>'assets/market-art/'+x+'.webp'),
      'assets/market-art/scrap.webp','scripts/poe-ninja-relay.cjs','private-captured-history.json']) put(p);
    const collection = await run(url => response(one(url)));
    const input = path.join(tmp,'automatic.json');
    fs.writeFileSync(input,JSON.stringify(publicSnapshot(collection,cfg.attribution)));
    const revision = '1234567890abcdef1234567890abcdef12345678';
    const sample = path.join(tmp,'sample');
    stage({src,destination:sample,revision,cfg:config({}),marketFile:input});
    const shipped = fs.readFileSync(path.join(sample,'index.html'),'utf8');
    assert.match(shipped,/content="1234567890ab"/);
    assert.match(shipped,/compendium-market-feed" content="disabled"/);
    for (const p of ['market','scripts','assets/market-art/scrap.webp','bundled-market-v1.json','private-captured-history.json']) {
      assert.equal(fs.existsSync(path.join(sample,p)),false,p);
    }
    const allowed = path.join(tmp,'authorized');
    stage({src,destination:allowed,revision,cfg,marketFile:input});
    assert.match(fs.readFileSync(path.join(allowed,'index.html'),'utf8'),/compendium-market-feed" content="enabled"/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(allowed,'market/automatic-v1.json'),'utf8')).views.length,3);
    put('bundled-market-v1.json',JSON.stringify({...seed,source:'poe.ninja'}));
    assert.throws(() => stage({src,destination:path.join(tmp,'reject'),revision,cfg:config({}),marketFile:input}),/fictional/);
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
});
