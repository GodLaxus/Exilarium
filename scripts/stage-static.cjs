'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {normalize: normalizeItemArt} = require('./sync-economy-item-icons.cjs');
const {stampPagesMetadata, socialImage} = require('./pages-metadata.cjs');

const assets = ['exiles-compendium-hero-ruins.webp', 'exiles-compendium-mark.svg',
  ...['chaos', 'divine', 'essence', 'exalted', 'fragment', 'gem', 'omen', 'rune'].map(x => 'market-art/' + x + '.webp')];
const workspaceAssets = ['trade-workspace.css','trade-workspace.js'];
const buildWorkspaceAssets = ['build-workspace.css','build-workspace.js','exiles-compendium-logo.png'];
const slotAssets = ['slot-artwork.css','slot-artwork.js',
  ...['main-hand','off-hand','helmet','body-armour','gloves','boots','amulet','ring-1','ring-2','belt','life-flask','mana-flask','charm-1','charm-2','charm-3'].map(name=>'slots/'+name+'.webp')];
const workspaceMarker = '<!-- OPTIONAL_TRADE_WORKSPACE_REVIEW -->';
const prefillAsset = 'assets/trade-link-prefill.js';
const prefillTag = '<script src="./'+prefillAsset+'"></script>';
const upgradeAssets = ['upgrade-core.js','upgrade-session.js','upgrade-ui.js','upgrade-ui.css'];
function stageStatic({src, destination, revision, market, feedName, repository}) {
  if (market && !['automatic-v1.json', 'ggg-currency-v1.json'].includes(feedName)) throw Error('Invalid feed path.');
  const out = path.resolve(destination);
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64}|local-unpublished)$/.test(revision)) throw Error('Invalid revision.');
  if (fs.existsSync(out)) throw Error('Use a fresh staging directory; existing output is left untouched.');
  const regular = name => {
    const file = path.join(src, name);
    if (!fs.lstatSync(file).isFile()) throw Error('Only regular release files may be published.');
    return file;
  };
  const html = fs.readFileSync(regular('index.html'), 'utf8');
  const withPrefill = html.includes(prefillTag);
  if (withPrefill && html.split(prefillTag).length !== 2) throw Error('Ambiguous Trade prefill module.');
  const seed = JSON.parse(fs.readFileSync(regular('bundled-market-v1.json'), 'utf8'));
  // This starter bundle must never contain a real captured view. Allowed public observations
  // are staged separately through the gate, making the same HTML safe for either artifact.
  const inline = html.match(/^const bundledMarket=Object\.freeze\((.*)\);$/m)?.[1];
  const fictional = x => x?.schema === 'exiles-compendium-bundled-market-v1' &&
    Object.keys(x).sort().join(',') === 'league,schema,source,views' &&
    typeof x.league === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} .’'_-]{0,79}$/u.test(x.league) &&
    x.source === 'fictional' && Array.isArray(x.views) && x.views.length === 0;
  if (!fictional(seed) || !inline || !fictional(JSON.parse(inline))) throw Error('Ship only the fictional starter bundle.');
  const marker = '<meta name="compendium-revision" content="local-unpublished">';
  if (html.split(marker).length !== 2) throw Error('Missing or ambiguous revision marker.');
  // Standalone review data must never ride along in a Pages artifact.
  const preview = html.match(/<meta name="compendium-economy-review" content="([^"]+)">/g) || [];
  const previewData = html.match(/<script type="application\/json" id="compendiumEconomyReview">[\s\S]*?<\/script>/g) || [];
  if ((preview.length || previewData.length) && (preview.length !== 1 || preview[0] !== '<meta name="compendium-economy-review" content="disabled">' ||
      previewData.length !== 1 || previewData[0] !== '<script type="application/json" id="compendiumEconomyReview">{}</script>')) {
    throw Error('Refusing to stage HTML with a non-empty or enabled local review fixture.');
  }
  const itemArt=[...html.matchAll(/<script id="economyItemArt" type="application\/json">([^<]*)<\/script>/g)];
  if (itemArt.length>1) throw Error('Refusing to stage ambiguous Economy artwork.');
  try { if (itemArt.length) normalizeItemArt(JSON.parse(itemArt[0][1])); }
  catch { throw Error('Refusing to publish a private or invalid item artwork cache.'); }
  const feedMarker = '<meta name="compendium-market-feed" content="disabled">';
  if (html.split(feedMarker).length !== 2) throw Error('Missing or ambiguous closed-feed marker.');
  const short = revision === 'local-unpublished' ? revision : revision.slice(0, 12);
  const relayDeclaration = /^const prefOnRelay=.*;$/m;
  if (html.includes('/api/poe-ninja/') && !relayDeclaration.test(html)) throw Error('Missing Pages relay gate.');
  const mountWorkspace = html.includes(workspaceMarker) && workspaceAssets.every(name => fs.existsSync(path.join(src, 'assets', name)));
  const workspaceMarkup = '<link rel="stylesheet" href="assets/trade-workspace.css"><script src="assets/trade-workspace.js"></script>';
  const mountBuild = mountWorkspace && buildWorkspaceAssets.every(name => fs.existsSync(path.join(src, 'assets', name)));
  const mountSlotArt = mountBuild && slotAssets.every(name => fs.existsSync(path.join(src,'assets',name)));
  const slotMarkup = '<link rel="stylesheet" href="assets/slot-artwork.css"><script src="assets/slot-artwork.js"></script>';
  const buildMarkup = (mountSlotArt ? slotMarkup : '') +
    '<link rel="stylesheet" href="assets/build-workspace.css"><script src="assets/build-workspace.js"></script>';
  const hostedHtml = stampPagesMetadata(html.replace(relayDeclaration, 'const prefOnRelay=()=>false;')
    .replace('<html lang="en">', mountBuild ? '<html lang="en" data-build-workspace="true">' : '<html lang="en">')
    .replace(workspaceMarker, mountWorkspace ? workspaceMarkup + (mountBuild ? buildMarkup : '') : '')
    .replace('<!-- OPTIONAL_TRADE_LINK_REVIEW -->', ''), repository);
  const temporary = fs.mkdtempSync(path.join(path.dirname(out), '.pages-'));
  const copy = name => {
    const from = regular(name), to = path.join(temporary, name);
    fs.mkdirSync(path.dirname(to), {recursive: true});
    fs.copyFileSync(from, to);
  };
  try {
    const stamped = marker.replace('local-unpublished', short);
    const releaseHtml = hostedHtml.replace(marker, stamped).replace(feedMarker, market ? feedMarker.replace('disabled', 'enabled') : feedMarker);
    fs.writeFileSync(path.join(temporary, 'index.html'), releaseHtml);
    fs.writeFileSync(path.join(temporary, '.nojekyll'), '');
    const hasUpgrade = upgradeAssets.some(name => html.includes('assets/' + name));
    const publicAssets = [...assets, ...(hasUpgrade ? upgradeAssets : []), ...(mountWorkspace ? workspaceAssets : []), ...(mountBuild ? buildWorkspaceAssets : []), ...(mountSlotArt ? slotAssets : []), ...(withPrefill ? ['trade-link-prefill.js'] : [])];
    for (const file of ['LICENSE', 'NOTICE.md', 'manifest.webmanifest', ...publicAssets.map(x => 'assets/' + x)]) copy(file);
    if (repository) {
      // Reuse the reviewed root share card without duplicating the source asset.
      const card = path.join(__dirname, '..', 'social-preview.png');
      const cardStat = fs.lstatSync(card);
      if (!cardStat.isFile() || cardStat.size > 1_000_000) throw Error('Invalid Pages share card.');
      fs.copyFileSync(card, path.join(temporary, socialImage));
    }
    if (market) {
      fs.mkdirSync(path.join(temporary, 'market'));
      fs.writeFileSync(path.join(temporary, 'market', feedName), JSON.stringify(market) + '\n');
    }
    fs.renameSync(temporary, out);
  } catch (e) {
    fs.rmSync(temporary, {force: true, recursive: true});
    throw e;
  }
  return {revision: short, market: !!market};
}
module.exports = {stageStatic};
