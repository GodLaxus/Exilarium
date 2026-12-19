# Build 0042.03 · GGG release gate and Pages verification

**HOLD.** An explicitly authorized push to a development branch is source
publication only. Do not push to the Pages publishing branch, merge to the
default branch, rename the repository, change Pages settings, set gate
variables, dispatch a deployment, or start data collection without separate
authorization. Verify the existing Pages source before any cutover.

## Data and authorization

- One release source: **browser-build/**. The planned Pages URL after
  an authorized rename remains https://godlaxus.github.io/ExilesCompendium/.
  Keep the HTTPS browser origin and legacy storage keys. GitHub Pages does
  not automatically redirect the old project URL. Use GitHub Actions as the
  publishing source only at the authorized cutover, and update the outbound
  links/bookmarks separately. Official guidance: https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository.
- The default-branch workflow uses the [official public GGG Currency Exchange
  API](https://www.pathofexile.com/developer/docs/reference#currencyexchange)
  for one configured PoE 2 league. The app reads one replaceable same-origin
  snapshot at `market/ggg-currency-v1.json`. A failed, empty, or unchanged
  response does not advance the displayed observation.
- Reuse reference for the bounded cache: the [3.29.0 changelog](https://www.pathofexile.com/developer/docs/changelog)
  directs consumers to the public cached CDN, and
  [Developer Docs: Websites and web apps](https://www.pathofexile.com/developer/docs)
  encourage reducing requests through caching. This is a project interpretation
  for noncommercial display of derived hourly rates with limited rolling history,
  not a claim of endorsement, unrestricted redistribution, or a permission
  letter from GGG. Do not publish raw digests or accumulate a permanent public
  archive. The Economy footer includes GGG's recommended non-affiliation notice.
- **PAGES_DEPLOY_AUTHORIZED=YES** permits a one-time manual Pages dispatch;
  set it back to `NO` after verification. **MARKET_SCHEDULE_ENABLED=YES**
  separately permits the hourly scheduled snapshot refresh and Pages deploy.
  Both paths require **GGG_DATA_PUBLICATION_APPROVED=YES**,
  **GGG_DATA_REUSE_REFERENCE**, **GGG_DATA_ATTRIBUTION**, and **GGG_DATA_CONTACT**
  before collecting or publishing market data. Set the reference to the two
  Developer Docs URLs above, the attribution to Grinding Gear Games Currency
  Exchange, and the contact to a monitored project address or HTTPS contact page.
  **POE2_MARKET_LEAGUE** selects one league (default Conquerors of Wraeclast);
  **GGG_USER_AGENT_ID** is an optional descriptive identifier.
- With permissions unset, staging is sample-only, does not call the
  provider, and cannot deploy. When authorized, Pages reads an approved
  snapshot from its own origin only. There is no PoE Ninja data collection
  in the scheduled Pages path. It remains an outbound link for unique-item
  information and market browsing.

## Verify before cutover

1. **Desktop and 390px, fresh profile:** Open Economy. With no GGG data
   enabled, the fictional sample action and PoE Ninja link work without
   a network request to either provider. On the GGG fixture, verify
   **Last completed hour**, the exact league and UTC timestamp, direct pair
   rates and top chart where present. Missing history stays marked; a
   Chaos/Divine-only hour shows the pair without an Exalted wallet rate.
2. **Existing profiles and consent:** On the same origin verify v3
   equipment, wallet and saved lists survive. View rates, change leagues and
   cancel confirmation; none should modify the wallet. Apply only fresh
   same-league rates after confirmation; old manual data remains readable.
3. **Failure and freshness:** Simulate unchanged/304, a delayed empty digest,
   HTTP 429 with Retry-After, oversized/malformed data, and a different
   league. Keep last-good data and observation timestamps, use backoff, and
   do not apply stale/mismatched data. A staging run must emit no provider
   snapshot unless explicitly enabled and validated.
4. **Appraisal smoke:** After a permitted deployment, use an in-game
   Ctrl+Alt+C followed by Ctrl+V or Shift+Insert, then verify Broad versus
   confirmed Exact on actual official trade. No helper or background paste.
5. **Authorized URL cutover only:** Rename the repo to ExilesCompendium, verify
   the deployment output URL, relative paths, About SHA, same-origin saved
   profiles, and update old bookmarks. Do not assume an old-path redirect.

## Tests
From the root, run `node scripts/stage-pages.cjs PATH-THAT-DOES-NOT-EXIST`.
Inspect the allowlisted output: no provider JSON, relay, collectors, tests,
credentials or profile exports. With a CI commit SHA, verify exactly 12 hex
characters under About. Without a SHA, verify **local (unpublished)**.
Check that manifest/assets and approved snapshot paths resolve beneath the
project subpath, not the host root.

See [VERIFY-0042.03.md](VERIFY-0042.03.md) for the checks. Tests use mocked
data; they do not authorize or perform deployment.

## Hourly Economy review branch

This preview does not authorize merge, rename, deployment or market-data
publication. The standalone review HTML, synthetic fixture builder and
loopback preview server are not Pages files. The public artifact must reject
embedded review data and keeps its original real-feed gate. Verify real mode
via an approved same-origin fixture without changing production settings.
Confirm league and local observation time, one-hour and stale states, exact
24-hour comparisons, no activity comparison between incompatible quote
currencies, and an explicit empty state for absent directly observed pairs.
