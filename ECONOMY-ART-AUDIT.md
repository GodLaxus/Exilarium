# Economy item artwork audit

> Historical artwork audit from before the public Economy rollout. For today’s data and art provenance, see [Third-party notices](NOTICE.md) and the [development guide](DEVELOPMENT.md).

**Build 0042.03 · local artwork review · Pages and market publishing on HOLD**

## What changed
`ItemIcon` now serves the Economy unit buttons, both items in each hero pair,
converter selections/search results and pins, chart active-series pills,
legend and graph-inspector readout, every row in Top Traded, advanced market
rows and statistics, and the saved-rate/watchlist and legacy converter panels.
Only an exact manifest ID, alias, or unambiguous trusted name may match.
Responsive 16–32px images use `object-fit: contain`; no medallion or SVG
currency silhouette is substituted. Non-Economy art retains its existing
behavior. Failed images are removed if no verified source for that same item
remains. A local review shows and logs “Missing artwork”; hosted pages leave
the item name, rate and actions usable without an image.

All 14 listed review items have checked, decoded PoE 2 artwork: 11 signed
GGG CDN references, 2 exact PoE2DB image references, and 1 art-only PoE Ninja
reference. The fictional rate fixture uses real item names, including
Concentrated Liquid Fear rather than the retired Distilled Fear label.
No prices or charts were requested from those art hosts. GGG's
[terms](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy)
do not establish redistribution permission for this project; the source ZIP,
portable review file and staged release contain URLs, not vendor game-art
binaries. The opt-in personal cache downloads those exact images on the
reviewer's own machine and is not suitable for committing or redistributing.

## Gaps
- **Default dashboard fixture:** no missing artwork for the preview items.
- **Legacy opt-in demo only:** `demo-chaos-orb`, `demo-rune` and `demo-dagger`
  are fictional labels without exact art. They show the local missing-art
  indicator, not an arbitrary similar item. The obsolete key
  `distilled-fear` and ambiguous `liquid-fear` are not aliases.
- **Official identity coverage, newest audited hour:** for Conquerors of
  Wraeclast, hour ending **2026-12-19 05:00 UTC**, 12 of 663 observed
  distinct eligible IDs matched the curated manifest and 651 did not. This
  means the preview is covered, not the full exchange catalog. The separate
  `Economy-Unmapped-Item-IDs.csv` lists every unmatched ID in that hour
  (identifiers only; no values, rankings, quantities or snapshot). Examples
  include `Metadata/Items/Currency/CurrencyAddSkillGemSocket3`,
  `Metadata/Items/Currency/CurrencyCorruptedEssenceAbyss`, and
  `Metadata/Items/Currency/CurrencyCorruptedEssenceBreach`. More verified
  artwork sources are needed before claiming full feed coverage.

## Validation
- The real-asset personal cache fetched 14/14 assets with HTTP 200 and
  verified MIME type and image signature. Chromium decoded 36 Economy
  dashboard images at both 1440px and 390px. Every tested retained
  `<img>` satisfies `complete && naturalWidth > 0`. No generic item
  artwork or unexpected missing indicators appeared in the default sample.
- 1360px and 390px: verified All, Currency, Runes, Omens, Essences,
  Fragments & cores, Gems, Catalysts and Distilled Emotions separately. The
  intentional failed-URL and unknown-ID browser fixtures check that failed
  images are removed, no fallback medallion is inserted, lookalike names
  cannot override a conflicting ID, and remote requests omit the referrer.
- Sample-only staging contains no raw official artwork, copied personal
  cache, developer scripts, or provider snapshot. No push, merge,
  GitHub Pages deployment, or market-data publication was performed.

## Files changed
- `.github/workflows/check.yml`
- `.gitignore`
- `ECONOMY-ART-AUDIT.md`
- `NOTICE.md`
- `README.md`
- `browser-build/NOTICE.md`
- `browser-build/economy-item-icons.json`
- `browser-build/index.html`
- `browser-build/package.json`
- `browser-build/scripts/check.py`
- `browser-build/scripts/economy-item-art-browser.py`
- `browser-build/scripts/icons-browser.py`
- `browser-build/scripts/interactions.cjs`
- `browser-build/scripts/real-art-browser.py`
- `scripts/build-hourly-preview.cjs`
- `scripts/cache-economy-art-preview.cjs`
- `scripts/economy-item-icons.test.cjs`
- `scripts/stage-static.cjs`
- `scripts/sync-economy-item-icons.cjs`
