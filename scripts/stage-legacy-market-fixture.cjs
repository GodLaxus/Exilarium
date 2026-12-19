'use strict';
// Test-only adapter for the retired PoE Ninja publication format.
const fs = require('node:fs');
const {isView, CATEGORIES, PUBLIC_SCHEMA} = require('./pages-market.cjs');
const {stageStatic} = require('./stage-static.cjs');

function stage({src, destination, revision, cfg, marketFile}) {
  let market = null;
  if (cfg.allowed && marketFile && fs.existsSync(marketFile)) {
    const body = JSON.parse(fs.readFileSync(marketFile, 'utf8'));
    if (body.schema !== PUBLIC_SCHEMA || body.provider !== 'poe.ninja' ||
      body.league !== cfg.league || body.attribution !== cfg.attribution ||
      !Array.isArray(body.views) || body.views.length > CATEGORIES.length ||
      new Set(body.views.map(v => v?.category)).size !== body.views.length ||
      body.views.some(v => !isView(v, cfg.league, v?.category))) {
      throw Error('Refusing to publish an invalid scheduled snapshot.');
    }
    if (body.views.length) market = body;
  }
  return stageStatic({src, destination, revision, market, feedName:'automatic-v1.json'});
}
module.exports = {stage};
