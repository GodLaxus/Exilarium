# Exiles Compendium · 0042.03 / 0.4.2-alpha · HOLD

> Historical HOLD-era test record. The workspace later shipped as [56fedb4](https://github.com/GodLaxus/Exiles-Compendium/commit/56fedb4) with [passing checks](https://github.com/GodLaxus/Exiles-Compendium/actions/runs/50610974861) and a [successful Pages deploy](https://github.com/GodLaxus/Exiles-Compendium/actions/runs/50611244996).

## Passed
- browser-build/scripts/check.py and integrity.cjs.
- Root Node suite: pages-market.test.cjs, ggg-market.test.cjs,
  and stage-ggg-pages.test.cjs (16 tests). Fixtures check direct traded-volume
  ratios, no cross-league data, missing pairs, no timestamp advance on 304,
  failed/unchanged/empty responses, Retry-After/exponential delays, request
  bounds, and gated staging of normalized Currency data only.
- economy-sample-browser.py with Chromium at 1360px and 390px. Tests cover
  no provider calls, closed-feed fictional sample, approved same-origin GGG
  view with “Last completed hour,” league isolation, stale last-good/empty
  handling, no change to observation times, manual source isolation, exact
  wallet consent, third-pair-only observation without Exalted conversion,
  rejection of direct manual requests to the GGG endpoint, and legacy profile
  preservation on the simulated old/new Pages paths.
- Actual local staging of the HOLD artifact with a sample SHA stamped About;
  no automatic feed file or developer scripts in the artifact. Shell syntax
  and the fail-closed CI gate checked offline.

## Not performed
No real GGG collection or PoE Ninja item scraping, no GitHub publish,
no URL rename, and no real in-game smoke test. Publish only after separate
deploy and GGG reuse/attribution approvals documented in PRE-DEPLOY.md.
Direct quote method: observed quote-side total divided by observed
base-side total in the same completed hour; no inferred timestamp or pair.

## Appraisal simplification
Quick Appraisal no longer shows an empty pricing card or a sale verdict without
eligible prices. Find comparables stays beside Broad/Exact. A clearly labeled
median asking price appears after the search controls only when at least three
eligible imported asks support it. Optional imports and diagnostics remain.
Tested at 1360px and 390px with the Foe Slicer copy and zero, two, and three
fixture listings. No live trade page or market data was requested.

## Visible affix review
Prefixes, suffixes, implicits and reported tiers are directly visible
alongside the appraisal at desktop widths and stack below the appraisal on
390px. Verified roll toggles and manual markers are next to the rolls. On the
Rapture Choker copy, Spell Damage and Intelligence are selected by default;
the life implicit, flat Energy Shield and increased Evasion remain manual.
Exact only adds the confirmed base; it does not touch the affix filters.
Raw copied text remains collapsed. The app's checks and storage integrity
passed. quick-appraisal-browser.py passed at 1360px, 1080px, and 390px,
including Rapture Choker and an ambiguous magic base. Trade URLs were
decoded locally; no live request, push or deployment was performed.

## Review-branch verification
- Requested static and Node checks passed: `check.py`, `integrity.cjs`,
  `poe-ninja-market.test.cjs`, `poe-ninja-relay.test.cjs`, and the 16 tests
  across `pages-market.test.cjs`, `ggg-market.test.cjs`, and
  `stage-ggg-pages.test.cjs`.
- Requested Chromium runs passed: Quick Appraisal, Economy sample and
  Economy history at 1360px and 390px; rebrand at 320–1440px. Checks include
  inline affixes, verified/manual rolls, ambiguous base, old profile
  recovery, chart fallback and wallet consent.
- A live user smoke check before this branch push yielded 3,608 broad
  amulet matches and 235 results for the Exact Crimson Amulet base. It
  supports base narrowing, not unselected affix matching or price accuracy.
  Repeat with the actual deployed build after cutover.
- `node scripts/stage-pages.cjs <fresh-directory>` exercises the same GGG
  stager as CI. With gates closed, the artifact contains 15 allowlisted
  browser files, no provider snapshot, developer scripts or player exports.
  A simulated CI SHA staged its first 12 characters; local staging left
  the revision unpublished. No collection, Pages deploy or repo rename is
  part of this source update.

## Hourly Economy local review

- Strictly read-only local smoke against the documented
  `/api/currency-exchange/poe2/<hour>` path. Actual loopback browser received
  HTTP 200 with three core rates and 1,566 normalized direct observations
  for Conquerors of Wraeclast, from the hour ending 04:00 UTC on
  2026-12-19. No prices or provider snapshots were written to the repo or
  review artifacts. A fresh local review uses a one-hour cold start and
  keeps subsequent observations in memory only.
- The source/preview tests cover zero-click display, an isolated fictional
  fallback, same-league/direct quotes only, range/volume validation,
  one-hour spread bars and missing-history copy, exact 24-hour deltas,
  converter swap/pin, row-to-chart actions, and markets that are absent from
  a selected quote unit. Existing profile, wallet approval and Appraisal
  behavior remain unchanged. The desktop and mobile previews were checked
  without loading external artwork to exercise the existing art fallbacks.
- The fictional HTML review is excluded from production staging even if
  the preview flag is manually turned off after data is embedded. Sample-only
  staging includes no provider JSON, test fixtures, or developer scripts.
  Only the approved future same-origin path can read a normalized real file.
- No source push, default-branch merge, Pages deployment, or provider-data
  publishing was performed. The optional legacy developer relay is separate
  from the hourly GGG display; it is not used to populate this preview.
