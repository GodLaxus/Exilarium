'use strict';
const {market, rates, LEAGUE, pos} = require('../browser-build/scripts/market-snapshot.cjs');
const CATEGORIES = ['Currency', 'Runes', 'UniqueWeapons'];
const STATE_SCHEMA = 'exiles-compendium-publisher-state-v1';
const PUBLIC_SCHEMA = 'exiles-compendium-automatic-market-v1';
const VIEW_SCHEMA = 'exilarium-poe-ninja-market-v1';
const PROVIDER = 'poe.ninja';
const CAP = 4 * 1024 * 1024;
const HOUR = 3_600_000;
const safe = (s, size) => typeof s === 'string' && s.trim().length > 0 && s.length <= size && !/[\x00-\x1f\x7f]/.test(s);
const iso = ms => new Date(ms).toISOString();
const etag = s => safe(s, 180) && /^(?:W\/)?"[^"]*"$/.test(s) ? s : null;

function config(env) {
  const league = env.POE2_MARKET_LEAGUE || 'Conquerors of Wraeclast';
  if (!LEAGUE.test(league)) throw Error('Invalid configured PoE 2 league.');
  const allowed = env.PAGES_DEPLOY_AUTHORIZED === 'YES' && env.MARKET_DATA_REUSE_APPROVED === 'YES'
    && safe(env.MARKET_DATA_REUSE_REFERENCE, 200) && safe(env.MARKET_DATA_ATTRIBUTION, 200)
    && safe(env.MARKET_DATA_CONTACT, 140) && /^[\x20-\x7e]+$/.test(env.MARKET_DATA_CONTACT)
    && /^(?:mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(env.MARKET_DATA_CONTACT);
  return {league, allowed, attribution: allowed ? env.MARKET_DATA_ATTRIBUTION : '',
    agent: allowed ? 'Exiles-Compendium/0042.03 (' + env.MARKET_DATA_CONTACT + ')' : ''};
}
function isView(v, league, category) {
  const time = Date.parse(v?.fetchedAt), next = Date.parse(v?.refreshAfter);
  return v?.schema === VIEW_SCHEMA && v.league === league && v.category === category
    && CATEGORIES.includes(category) && Number.isFinite(time) && Number.isFinite(next)
    && next >= time && v.kind === (category === 'UniqueWeapons' ? 'stash' : 'exchange')
    && typeof v.primary === 'string' && /^[a-z0-9-]{1,50}$/.test(v.primary)
    && Array.isArray(v.rows) && v.rows.length >= 1 && v.rows.length <= 27
    && v.rows.every(r => r && typeof r.id === 'string' && typeof r.name === 'string' &&
      typeof r.variant === 'string' && typeof r.pair === 'string' && Array.isArray(r.samples) &&
      r.samples.length <= 64 && (r.price === null || pos(r.price)))
    && (category !== 'Currency' || (v.rates?.schema === 'exilarium-poe-ninja-v1'
      && v.rates.league === league && v.rates.fetchedAt === v.fetchedAt
      && pos(v.rates.chaosRate) && pos(v.rates.divineRate)));
}
function blank(league) {
  return {schema: STATE_SCHEMA, league, backoffUntil: 0, lastAttemptAt: null, entries: {}};
}
function validatePrior(prior, league) {
  if (!prior) return blank(league);
  if (prior.schema !== STATE_SCHEMA || !LEAGUE.test(prior.league || '') ||
    !prior.entries || typeof prior.entries !== 'object' || !Number.isFinite(prior.backoffUntil) ||
    Object.entries(prior.entries).some(([category, entry]) => !isView(entry?.view, prior.league, category) ||
      (entry.etag !== null && !etag(entry.etag)))) throw Error('Stored publisher state is invalid; refusing to replace it.');
  // A deliberate league change begins a new series; old quotes are never a fallback for another league.
  return prior.league === league ? JSON.parse(JSON.stringify(prior)) : blank(league);
}
function captureTime(headers, now) {
  // Date or Age records the capture, not the workflow publication time.
  const given = Date.parse(headers.get('date') || '');
  if (Number.isFinite(given) && given <= now + 60_000) return Math.min(given, now);
  const age = headers.get('age');
  return age && /^\d+$/.test(age) && Number(age) < 60 * 60 * 24 * 30 ? now - Number(age) * 1000 : now;
}
function retryAfter(headers, now) {
  const s = headers.get('retry-after')?.trim();
  const value = s && /^\d+$/.test(s) ? Number(s) * 1000 : Date.parse(s || '') - now;
  return Number.isFinite(value) ? Math.max(60_000, Math.min(value, Number.MAX_SAFE_INTEGER - now)) : 2 * HOUR;
}
async function readJson(response) {
  if (Number(response.headers.get('content-length')) > CAP || !response.body) throw Error('Oversized or missing response.');
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > CAP) throw Error('Oversized response.');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function normalize(raw, league, category, at) {
  const data = market(raw, league, category, at);
  if (!data.rows.some(r => pos(r.price))) throw Error('Provider supplied no usable quotes.');
  const sorted = data.rows.sort((a, b) => (b.activity ?? -1) - (a.activity ?? -1));
  const rows = sorted.slice(0, 24);
  if (category === 'Currency') for (const id of ['exalted', 'chaos', 'divine']) {
    const row = sorted.find(r => r.id === id);
    if (row && !rows.includes(row)) rows.push(row);
  }
  // Publish normalized facts only, not original response blobs or remote image URLs.
  const cleaned = rows.map(({icon, ...row}) => row);
  const {icons, rows: oldRows, refs, ...rest} = data;
  const currency = category === 'Currency' ? rates(raw, league, at) : null;
  if (currency) delete currency.icons;
  const view = {...rest, refs: Object.fromEntries(Object.entries(refs).filter(([key]) =>
    ['exalted', 'chaos', 'divine', data.primary].includes(key))), rows: cleaned, fetchedAt: iso(at),
    refreshAfter: iso(at + 3 * HOUR), stale: false, warning: '', ...(currency ? {rates: currency} : {})};
  if (!isView(view, league, category)) throw Error('Invalid normalized snapshot.');
  return view;
}
function stablePayload(view) {
  const {fetchedAt, refreshAfter, stale, warning, rates: rateData, ...rest} = view;
  return JSON.stringify([rest, rateData?.chaosRate, rateData?.divineRate]);
}
function publicSnapshot(state, attribution) {
  return {schema: PUBLIC_SCHEMA, provider: PROVIDER, league: state.league, attribution,
    views: CATEGORIES.map(c => state.entries[c]?.view).filter(Boolean), status: {lastAttemptAt: state.lastAttemptAt}};
}
async function collect({cfg, prior, fetcher, clock = Date.now, pause = ms => new Promise(r => setTimeout(r, ms))}) {
  // Compatibility fixture only. The retired provider has no network CLI.
  if (typeof fetcher !== 'function') throw Error('An explicit fixture fetcher is required.');
  if (!cfg.allowed) throw Error('Public deployment and market reuse gates are not cleared.');
  const state = validatePrior(prior, cfg.league);
  state.lastAttemptAt = iso(clock());
  function mark(category, warning) {
    const prior = state.entries[category];
    if (prior) prior.view = {...prior.view, stale: true, warning};
  }
  if (clock() < state.backoffUntil) {
    for (const category of CATEGORIES) mark(category, 'Provider requested a pause; showing the last good capture.');
    return state;
  }
  state.backoffUntil = 0;
  for (const [i, category] of CATEGORIES.entries()) {
    if (i) await pause(1_500);  // serial requests; at most three, never concurrent
    const former = state.entries[category];
    const endpoint = category === 'UniqueWeapons' ? 'stash/current/item/overview' : 'exchange/current/overview';
    const url = new URL('https://poe.ninja/poe2/api/economy/' + endpoint);
    url.searchParams.set('league', cfg.league);
    url.searchParams.set('type', category);
    const headers = {accept: 'application/json', 'user-agent': cfg.agent};
    if (former?.etag) headers['if-none-match'] = former.etag;
    try {
      const r = await fetcher(url, {method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(15_000)});
      if (r.status === 429 || (r.status === 503 && r.headers.get('retry-after'))) {
        state.backoffUntil = clock() + retryAfter(r.headers, clock());
        for (const blocked of CATEGORIES.slice(i)) mark(blocked, 'Provider requested a pause; showing the last good capture.');
        break;
      }
      if (r.status === 304 && former) {
        // Revalidation clears a transient failure notice but does not create a new observation.
        former.view = {...former.view, stale: false, warning: ''};
        continue;
      }
      if (!r.ok) throw Error('Provider returned a failed response.');
      const at = captureTime(r.headers, clock());
      const view = normalize(await readJson(r), cfg.league, category, at);
      if (former && (at <= Date.parse(former.view.fetchedAt) || stablePayload(view) === stablePayload(former.view))) {
        if (at >= Date.parse(former.view.fetchedAt)) former.etag = etag(r.headers.get('etag')) || former.etag;
        former.view = {...former.view, stale: false, warning: ''};
        continue;
      }
      state.entries[category] = {etag: etag(r.headers.get('etag')), view};
    } catch {
      mark(category, 'Update unavailable; showing the last good capture.');
    }
  }
  return state;
}
module.exports = {config, collect, publicSnapshot, isView, CATEGORIES, PUBLIC_SCHEMA};
