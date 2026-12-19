# 0.4.1-alpha audit candidate — December 18, 2026

## Scope and outcome

Based on the previous 0.4.0-alpha verified package, not a replacement app. This release candidate corrects local logic and data labeling; **do not mark the visual/live-trade release gates complete yet**.

| Check | Result | Evidence |
|---|---|---|
| HTML IDs/navigation and script syntax | PASS | 207 unique static IDs, 12 navigation targets |
| Portable single-file build | PASS | Same inline architecture; no new runtime dependencies |
| Domain unit/regression groups | PASS | 20 groups in scripts/unit.cjs |
| Actual form handler regression groups | PASS | 6 groups in scripts/interactions.cjs, using form-control doubles |
| Existing equipment SVG definitions | PASS (source comparison) | No change to equipment watermark definitions, slot order, or set switching |
| Original storage keys and schema | PASS (source + synthetic fixture) | lootlens3, schema 3, exilarium-dashboard-preview-v1 retained |
| Desktop/mobile rendering and keyboard focus | NOT RUN | Chromium executable missing; install blocked by 403; remote local preview refused connection |
| Real browser persistence/reload and full navigation | NOT RUN | Browser smoke test included; run in CI or locally |
| Official live trade URL acceptance and exact server filter field IDs | NOT VERIFIED | Local gzip/JSON roundtrip passed; no remote automated calls |
| Authentic currency art and current league rates | PENDING | No licensed/authenticated art bundle or fresh independently verified snapshot available |

## Currency identity audit

The prior dashboard used mockup crops by array index, with fictional price/trend fixtures. These images and hidden values have been removed, not swapped around blindly. Name and rate are now tied to stable identifiers. Existing watchlist indices 0–2 retain their meanings; Exalted was appended at index 3.

| Currency | Identifier | Value shown | Art |
|---|---|---|---|
| Divine Orb | divine / Div | saved divineRate (Ex per orb) or unavailable | text marker |
| Chaos Orb | chaos / Ch | saved chaosRate (Ex per orb) or unavailable | text marker |
| Armourer's Scrap | scrap / AS | unavailable (no rate field) | text marker |
| Exalted Orb | exalted / Ex | 1 Ex, explicitly reference unit, not a quote | text marker |
| Gold (wallet only) | gold | owned gold/fee, no Ex conversion | text label |

Names cross-checked against [PoE2 Wiki currency icon catalog](https://www.poe2wiki.net/wiki/Category:Currency_item_icons), [Divine Orb](https://www.poe2wiki.net/wiki/Divine_Orb), [Exalted Orb](https://www.poe2wiki.net/wiki/Exalted_Orb), [Chaos Orb](https://www.poe2wiki.net/wiki/Chaos_Orb), and [Armourer's Scrap](https://www.poe2wiki.net/wiki/Armourer%27s_Scrap). Wiki images are not treated as automatically redistributable. GGG's [Developer Docs and third-party policy](https://www.pathofexile.com/developer/docs/index) describe restrictions on commercial use of GGG IP and undocumented endpoints. Keep authentic icons pending provenance/usage review; do not infer artwork from a generated mockup. No live rate integration, provider agreement or claim of GGG certification is made.

## Optimizer changes

- Blank/default search instead of guessed dagger stats for a new profile. Existing saved filters are retained.
- Upgrades start from current displayed weapon pDPS rather than estimated 20% quality; comparison ranges keep their prior estimated quality-normalized behavior.
- Suggestions only modify one eligible visible minimum (or lower an unlocked cap), honor locked fields and profile-protected stats, skip unchanged bounds, and never increase budget automatically. Unsupported protections remain manual checks; no promise that a trade query covers all character-level constraints.
- Learned modifier rows are conservatively locked by default for upgrades. Unknown modifier sources are not assumed to be explicit.
- Paste filter import accepts clearly labeled, direction-correct numeric bounds only. Locked/protected fields, unsupported fields and ambiguous values are skipped; categories and rarity must be set manually.
- Range/count validation, stale-suggestion rejection, undo protection after manual edits, and history labels/count attribution improved. The result count must be observed by the player on official trade, not fabricated.
- Gzip/base64url query encoding tested locally. The real official frontend may change its query format or IDs; confirm every filter, currency equivalent and level cap on official trade before using it.

## Other data controls

- Zero/nonfinite/malformed buyout prices rejected rather than valued as valid asks.
- Built-in exact examples (including outer whitespace/CRLF variations) cannot become a real appraisal or market comparison just by re-running the analysis. Saved data is not mass-deleted.
- Manual vs user-imported snapshot rates carry explicit unverified labels; change only wallet amounts/limits and provenance stays intact. A failed save does not remove import provenance. Editing a rate/date makes it manual. Impossible/future observation dates rejected.
- Trade ledger remains user-recorded confirmed transactions with historical conversion at entry; market values are estimated asking prices, not confirmed trade prices.
- All old storage keys and primary profile fields retained. Optional history label/note fields are backward-compatible. No core schema migration.
- Responsive containment amended for narrow panels, currency rows, wrap of links/labels. Full layout verification still pending.

## Release gate / how to reproduce

Run `npm run lint`, `npm run build`, and `npm run test:unit`. For real browser checks install Playwright/Chromium as documented in README and run `npm test`. The smoke suite uses a synthetic 0.4.0 profile fixture, checks saved data, rates, example boundaries, optimizer interactions and all 12 tabs at 1440, 1070, 1024, 768, 390 and 320px; review the rendered pages yourself, especially at mobile widths. No live requests to the trade website are made in the automated tests.

Before publishing/advertising, manually open a dagger upgrade query and a ring comparison on official trade; confirm category, rarity, range, max required level, max equivalent price and modifier sources; record match counts and compare the expected direction after one suggestion. Confirm protected Darkness/sustain/resists and attribute requirements with manually reviewed listings. Validate real icon permission and provider source before enabling artwork, live rates, trends or volume. Existing Campaign Companion / Build Library / connected roadmap gates remain in place.

## Navigation hotfix — 0.4.1-alpha (same milestone)

Reported issue: the Economy tab and entire nav strip expanded vertically across the viewport because the dashboard switched the former sidebar to a horizontal flex row without clearing its desktop viewport-height constraints. The row's default cross-axis stretch enlarged its buttons.

- Retired the legacy sidebar and wrapper viewport-height rules; header/nav/layout now have natural heights.
- Navigation remains a single flex row with centered, nonstretching, content-sized tab pills.
- Navigation width is limited to its container; excess items scroll within the nav only. Main follows it in normal flow.
- Existing banner, palette, typography, equipment artwork, navigation IDs, and all JavaScript and storage schemas are unchanged. Added only the main-navigation landmark label to markup.
- Structural check now guards compact nav declarations and rejects old viewport-height constraints. Added browser geometry assertions for the nav, active tab, main gap and overflow on all 12 views at six viewport widths.
- Browser execution still pending until Chromium is available. This is a source-level correction and automated test addition, not a claim of verified live rendering. No milestone or roadmap version advanced.


## Navigation refinement and illustrative currency art restoration (same milestone)

The horizontal navigation is now expressed in a single readable scoped block with a thin native scrollbar, compact nonstretching pills, distinct hover/focus/active states and reduced-motion support. The prior viewport-height correction remains intact. Three original mockup illustrations were restored with stable currency IDs: the Exalted-like crop is assigned to Exalted, the Chaos crop to Chaos, and the scrap crop to Armourer's Scrap. Divine has a distinct original geometric placeholder (not copied from the game). Art is explicitly illustrative in the UI, not independently verified game artwork. No fictional market values were restored. Images are embedded in the single file; no external requests. All four identifiers, rates and existing watchlist indices remain unchanged. Authentic game icon use remains a separate permission/provenance gate. No roadmap or version advanced.

## Scoped navigation and market preview patch (0.4.1-alpha)

- Legacy nav CSS is explicitly scoped to `nav:not(.top-nav)`; horizontal layout is scoped to `#nav.top-nav`. Both legacy `.active` and new `.is-active` are synchronized, with `aria-current` and visible focus.
- The original equipment and currency art definitions remain unchanged. No authentic artwork or real market-rate verification is claimed.
- Economy manual input, normalized JSON/CSV import, per-profile versioned cache, converter and optional one-shot fetch were added. Wallet schema and keys remain intact; optional Scrap is a preview-only rate. Failed requests do not overwrite rates.
- Lint/build passed: 224 unique static IDs and 12 navigation targets. All 33 local test groups passed (20 domain, 7 form-handler, 6 snapshot/fetch groups). Browser suite expanded but could not launch because Chromium is missing; no live external feed, trade server acceptance, or deployed-origin persistence verified.
- See [DEPLOYMENT.md](DEPLOYMENT.md) for the exact format, local Git commands and acceptance checklist. This remains 0.4.1-alpha, not 0.5 economy integration.

## Banner hotfix (same 0.4.1-alpha milestone)
- Isolated the original embedded artwork in a decorative image with a 140–260px responsive viewport, centered `object-fit: cover` and a layered gradient. Moved existing profile/wallet/appraisal controls into a normal-flow row below the scene. No change to image bytes, logo, state, JavaScript, or currency/equipment artwork.
- The source JPEG is 830 × 190 and contains a visible seam from earlier artwork assembly; CSS preserves aspect ratio but does not repair the original raster.
- Added a CSS guard and browser assertions for banner height, image fit, successful image load, and containment of branding at six viewport widths. Lint/build and all 33 local test groups passed; browser remains pending.

## Seamless hero artwork replacement (0.4.1-alpha)
- Replaced the old split composite JPEG with a generated background-only 2172 × 724 Gothic ruins panorama, encoded as embedded WebP at its full native dimensions. Visual inspection of the source artwork found no seam, stray Q, emblem, buttons or lettering. The original PNG composition was not cropped.
- All original non-banner embedded images, original inline SVG emblem, and all application JavaScript remain byte-identical. The subtitle is now real DOM text rather than a CSS pseudo-element. Control IDs and handlers remain intact.
- The artwork viewport uses `height: clamp(140px, 18vw, 240px)`, centered cover and layered dark vignette. Controls overlay the lower art on wide screens (1200px and above); at narrower sizes the controls remain in normal document flow under the banner to avoid clipping. The image box uses explicit 100% width/height; no auto-height collision. Cover preserves aspect ratio and crops vertically or horizontally when viewport and art proportions differ.
- Build/lint and 33 automated domain and handler groups pass. Added smoke tests for 3440, 2560, 1920, 1440, 1200, 1070, 1024, 768, 390 and 320px. Geometry, image loading, label containment and no page-wide overflow remain pending browser execution (installed wrapper lacks Chromium executable); no live visual verification claimed.

## 0.4.1-alpha optimizer and storage integrity audit

Scope: locked header/banner and navigation unchanged byte-for-byte, including all static markup and CSS; no new provider integrations or roadmap changes.

| Finding | Correction |
|---|---|
| Nonfinite, negative, malformed or hidden weapon bounds could be omitted | Query validation rejects invalid fields; empty means no bound, zero retained, fractional required level rejected, compare upper bounds supported |
| Duplicate equipment/stat rows could overwrite or alter criteria | Duplicate enabled IDs rejected; unsupported sources/pseudo rows fail closed |
| Unmarked ordinary modifier lines assumed explicit; fractured source selected after prefix | Unmarked lines manual; fractured precedence corrected. Bundled IDs only for advanced explicit modifiers. Learned implicit/fractured IDs require user-confirmed exact single-mod search. Negative and multi-number mapping labels excluded |
| Saved/parsed block chance keyed differently from filter | Map `blockChance` to existing `block` candidate filter; Runic Ward manual pending verified ID |
| Existing Ex cap relied on unspecified trade-site equivalent | Optional `fpriceCurrency` select (equivalent/Exalted/Chaos/Divine). Native cap derived from current saved rate and rounded down; unknown rate rejects. Equivalent explicitly not local exchange conversion. Official acceptance still pending |
| Direct input edits or stale recommendation could weaken profile protection | Block protected minimum reductions; re-evaluate protections before apply; explicit category reset confirmation when leaving protected item filters; unknown/unsupported baseline requirements shown manually |
| Paste could partially parse malformed, negative, duplicate or mixed bounds | Exact grammar; duplicate or ambiguous rows skipped; comparison lower/upper and upper-only accepted; query validation before applying |
| Invalid storage fell back to new profile and startup saved over original | Strict schema-3 guard before render and write; original raw preserved, temporary safe profile, explicit valid replacement only; same-key concurrent edits blocked |
| Weak backup/ledger validation could drop or coerce records before save | Validate whole root and ledger batch, reject duplicates/mixed formats, commit before changing displayed state; quota and cancellation leave original unchanged |
| Watchlist and rate cache could be malformed or overwritten | Validate root and entries, own keys, valid indices, provenance, rate/date constraints; invalid original cache retained |

Data contract remains schema 3, existing keys `lootlens3`, `exilarium-dashboard-preview-v1` and `exilarium:0.4.1-alpha:rates`. Optional optimizer preference `priceCurrency` and derived `priceRate` extend existing filter objects without changing the schema number; old objects default to equivalent. No required migration. All valid legacy fixtures roundtrip losslessly. Strict validation intentionally rejects malformed records rather than silently removing them; use recovery export for the original data. The app does not merge concurrent tabs; reload or export session before saving. Optional rate cache and watchlist are not in schema-3 backups.

Public technical reference checked: [PoE2-butler trade shape notes](https://github.com/dominee/PoE2-butler/blob/main/docs/trade_deeplinks.md), [PathOfBuilding-PoE2 trade-query community notes](https://deepwiki.com/saustudio/PathOfBuilding-PoE2/7.2-trade-query-system). These are third-party examples, not official API guarantees. Local encoder tests validate gzip/JSON and schema checks only; no request was sent to trade servers. Actual acceptance of category/stat IDs, native price currency options, equivalent conversion and match counts remains a manual release gate. No new feeds or endpoint calls were added.

Test summary: 20 domain, 11 handler, 6 mocked rate/fetch, 11 optimizer/storage and 3 backup-handler groups = 51 passing. Build/lint pass (224 static IDs / 12 nav targets; dynamically generated price currency select has unique ID). Browser tests now include corrupt-key recovery; browser executable still unavailable. No actual live browser or official trade verification claimed.

## Real-item acceptance pass 1 — 0.4.1-alpha

Two actual advanced item copies were supplied, with screenshots confirming the appraisal pDPS values. Both are now reproducible fixtures.

| Stat | Vortex Bite (Phantom Kris) | Foe Slicer (Cinquedea) |
|---|---:|---:|
| Physical DPS | 154.44 | 204.75 |
| Elemental DPS | 0 | 61.25 |
| Total weapon DPS | 154.44 | 266.00 |
| Crit | 16.80% | 15.00% |
| APS | 1.98 | 1.75 |
| Required level / item level | 49 / 49 | 61 / 82 |
| Required Dex / Int | 57 / 40 | 44 / 31 |
| Darkness | +7 | — |
| Mana per enemy killed | — | 27 |

Finding: the parser detected additional Impale extraction but the manual-filter list only included lines with digits, so this qualitative modifier was missing. Fixed by carrying unsupported advanced modifier lines into manual verification and retaining the Impale flag even on a saved summary. No guessed trade ID, no new market feed, and no visual changes.

Added three real copied-item fixture regression groups: both parsing/query paths, manual constraint retention, six local encoded currency-cap query roundtrips (synthetic wallet values, not current rates) and protected swap losses. 54 local groups passed. The screenshots demonstrate appraisal, not live trade URL acceptance; the user still needs to set actual character level, gear and current budget, open generated trade links and compare official filters. Armour/jewellery/shield acceptance and browser/mobile recovery remain pending. No version bump.

## Real-item acceptance pass 2 — setup guard
User screenshot shows Vortex Bite upgrade search prefilled at 154.44 pDPS, 16.8% crit and 1.98 APS with locked maximum level 1 and locked budget 0 Ex. These two restrictive caps explain a plausible zero-result search; live site query interpretation has not been independently confirmed. Added a contextual warning updated on cap edits, confirmation before opening/copying a restricted search, and paused zero-result relaxation when setup blockers exist. No cap, lock, schema, hero or navigation changes. Three new regression groups verify the real-item setup case, recommendation guard and actual launch confirmation path; 57 local groups passed.

## Real-item acceptance pass 3 — omit invalid automatic defaults
Feedback: warnings alone are not sufficient when the generated search applies stale level 1 or price 0. Updated new drafts to omit unconfirmed default level 1, inherited levels below the baseline's required level, and inherited zero/unknown spendable budgets. Existing saved/manual caps are not silently rewritten. Omitted caps are explained and require explicit confirmation to open/copy; without a cap, suitability and affordability must be checked manually. Required level is never substituted for item level or made a minimum. A derived level-67-required, item-level-80 test confirms that level 60 is omitted, while entered character levels 67 and 75 produce the correct maximum. Intentionally omitted caps do not obstruct zero-result optimization. 59 local test groups passed, with no new keys or schema changes. Browser and official trade acceptance remain pending.

## Real-item acceptance pass 4 — trade launch fallback
User reports Open filtered trade failing with blank required level and budget. The previous native confirm dialog could suppress launch if the host/browser blocked dialogs; exact user-browser cause is not independently verified. Removed dialog dependence from the launch and copy paths. Blank caps remain omitted and are explained by the inline note. Generate a validated native link before attempting window.open, retain it on blocked/throwing popup, and report input validation errors beside the controls. Explicit restrictive caps require a deliberate direct-link click. No query encoding, filter semantics, storage, hero, palette or navigation changes. Regression coverage now includes zero/low caps, uncapped direct launch, popup exceptions, clipboard path and invalid input. 60 local groups pass; live browser and official trade acceptance remain pending.

## Real-item acceptance pass 5 — 4,912 matched
User reports the generated Vortex Bite trade link opened official trade and returned 4,912 matched (100 displayed). This is user-observed acceptance of that specific link, not independent verification of every query, filter, or league. Added a clear return-to-refinement action, manual number/header parsing, count status, one-step guidance, reopen control and shortlist handoff. Very broad upgrade searches can tighten an unlocked pDPS lower bound by a practical larger step: 154.44 → 200 at 4,912 matches, target 30–150. No predicted result count, no auto-query, no changed locks/requirements/budget, and no state schema changes. Added tests for header/number ambiguity, exact one-field apply/reopen, stale count and locks, plus a three-listing excerpt with seller identifiers omitted. The excerpt distinguishes Rage Barb's listed 159.39 from current tooltip-derived 132.66 pDPS (consistent with 20% quality normalization) and checks the level/Darkness risks of Empyrean Razor. 64 local groups pass; follow-up count, other official query categories and browser viewport checks still pending.


## Slot-to-trade handoff — 0.4.1-alpha
**Scope:** plain HTML/CSS/JS; hero, banner artwork, horizontal navigation, version and schema v3 unchanged. No market network integration. Existing optimizer algorithms and manual observed-count flow remain.
**Findings corrected:** exact base/rarity not retained by upgrade drafts; known elemental/defensive properties needed category-specific checking; explicit slot zero and current buyout conversion needed unambiguous handling; invalid league/path or numeric values could cause an error without actionable manual fallback; draft validation and committed state needed separation. Source slot and baseline were not obvious after navigation.
**Implementation:** T.make, propertyAllowed, currencyDraft, leaguePath and fieldError; prepareSearch and gearFindUpgrades; in-memory source/reset snapshot; readFilters preflight without committing invalid criteria; inline aria-invalid and explicit unfiltered official link / unvalidated draft copy. Conservative exclusion of uncertain property IDs and surfaced socket/attribute checks. Existing supported stat IDs are retained, not claimed newly verified. Exact base is a deliberate initial restriction and may be cleared.
**Tests:** 72 offline groups (20 core, 23 interaction, 6 rate preview, 11 integrity, 3 backup, 9 real-item fixtures). New cases include save Vortex Bite and find upgrades with synthetic level 67/20 Ex/10 Ex per Chaos; decode link and verify Phantom Kris, rare, pDPS 154.44, crit 16.8%, APS 1.98, lvl max 67, Chaos max 2; reset, unsaved slot zero, set II, incompatible properties, unsupported pseudo, invalid league/category/rarity, lower protected minima, invalid numeric and missing rate fallback. No live trade request or purchase performed. Real browser smoke test expanded but blocked: Playwright Chromium executable absent and system wrapper points at missing chromium binary. Previous official result counts are historical manual observations, not confirmation of this revised exact-base query.
**Release gate:** browser interaction/viewport smoke, manually inspect official decoded filters and counts (clear base for broad searches), test one armour/jewellery and each native currency, verify storage recovery on actual deployed origin. Keep at current alpha; roadmap unchanged.

## 0.4.2-alpha targeted follow-up
User live acceptance: 274 matched, 30 supplied inspected against inclusive life 140, cold 30%, mana regeneration 50%. Not independently live-verified.
- Handler regression: locked cold/mana/level/budget unchanged; life 140 → 161; exact snapshot restored by Undo; repeated identical consecutive observations deduplicated. Optional observedSearches field retains up to 100 observations within schema v3; undo retains observations. Existing transition history retained.
- Added local amulet base recognition, flat ES modifier sum, explicit-vs-recorded-sum UI disclosure, manual review for allocated/granted/reduced-prefix effects and crafting. Ordinary listing text does not establish modifier sources; no combined IDs added.
- Native buyout floor remains six decimal places; zero distinct from unset. Existing wallet-rate refresh on reading criteria retained; saved currency/rate fields tested by roundtrip. Official trade equivalent rates remain external and unverified.
- Six abbreviated amulet listing fixtures and one reconstructed unique charm fixture (not original advanced copy). No live requests made. Browser smoke blocked by missing Playwright browser executable; rendered UI and live trade acceptance remain pending. Version and roadmap unchanged.

## EXI-015 / EXI-016 — reload persistence patch (0.4.2-alpha, HOLD)
Live report: Skull Scarab search reverted from 140/30/50, locked cold/mana, level 70, budget 5, unrestricted base and observations 3/12 to imported defaults after F5. Root cause of that particular browser session is not established. Source inspection confirms ordinary filter input previously invalidated suggestions without committing edits; startup always navigated home. Existing storage validation and raw-byte recovery are retained.

- Valid numeric/text/select/lock edits now commit through the existing v3 storage session; invalid drafts retain the last saved state. Zero and blank remain distinct. Category changes save after confirmation. Target range and strategy edits persist. Catalog browsing does not trigger filter writes.
- Completed observed-count changes (blur/change or parsed paste) commit history without requiring another suggestion; repeated identical observations still deduplicate. Partial typing is not recorded as a market observation.
- Optional root `lastTab` restores a known navigation target, otherwise home. Navigation renders saved filters; explicitly starting a new equipment search or resetting imported filters still replaces criteria intentionally. Existing schema-3 data and storage key unchanged; corrupt raw bytes remain protected by the existing session guard. No new recovery mechanism or schema migration.
- Fresh VM restart tests exercise production storage, filter-edit and navigation functions with form-control doubles; verify customized filters/locks, base, observations, zero/unset, active tab and corrupt raw preservation. A separate actual browser reload test is included but blocked by environment policy (ERR_BLOCKED_BY_ADMINISTRATOR on localhost). The full UI boot and real F5 behavior remain unverified. No live market requests.
- Release remains HOLD pending standalone browser acceptance and cross-currency verification. Export a backup before replacing the file; use the same file path/origin for F5 tests. The in-memory imported-reset handoff is not newly persisted by this patch.

## Native budget maintenance — EXI-017/018/019/020 (HOLD)
Native optimizer budgets now use selected currency units; new equipment drafts use Exalted (wallet/slot limits are Ex-denominated). Native price option identifiers are provisional until official trade confirms them. Native searches do not require a wallet rate. Equivalent is opt-in for new drafts and delegates actual conversion to trade; as explicitly requested, a positive local Chaos reference is required for a capped Equivalent search (it is not transmitted or used to compute the cap). Invalid input produces actionable guidance and retains the existing draft. Currency changes require confirmation and clear the cap, retaining previous amount/currency metadata. Legacy v3 active searches are migrated lazily without changing schema: original Ex-denominated amount, currency and rate are retained in metadata, and legacy Chaos/Divine caps require explicit review before launch; historical snapshots retain original semantics. Zero and unset remain distinct. Draft upper bounds use a suffix rather than duplicate Maximum. Existing stat IDs, AND group and history code retained. Offline VM and form-double tests are not real browser tests. Browser restart attempt blocked by missing Playwright browser executable. Official trade acceptance, unexpected modifier reset root cause, and native wire options remain open. No live market API calls made. Version remains 0.4.2-alpha HOLD.

### Build 0042.03 identification and live acceptance update
Creator display attribution changed to Laxus.Dev; footer and browser title identify Native Budget build. No storage schema or search logic changes. User-supplied official results: Chaos 51 at cap 3, Divine 60 at cap 1, Exalted 4 at cap 5; no reported wrong-currency or over-cap listings. EXI-018 actionable guidance confirmed by user. Legacy migration unknown; restart on older persistence filename inconclusive. Correct-build restart, isolated migration and original modifier-reset investigation remain open. EXI-021 build identification implemented; EXI-022 stable deployment filename recommended, EXI-023 portability pending. HOLD remains.

## Build 0042.03 — Preferences & backup cleanup (HOLD)

**Scope.** Same 0.4.2-alpha / Build 0042.03; no roadmap or release gate changed. Four Preferences cards, responsive two-column layout, native disclosures, and per-card saves. Supporting sharing, provenance, import-rate and local-only disclosures remain accessible. CSS is scoped to #prefs; hero markup, artwork, navigation, and copy/paste and F9 shortcut styles are unmodified.

**Controls.** Priority weights default to a collapsed non-ignored count and top priorities. The panel contains all 31 weights, a search, Hide ignored, Show all, and a Mechanics / niche filter for Maximum Darkness, Shade limit and Shade damage %. Filtering changes visibility only, preserves focused edits, and does not change values. Keyboard sliders expose numeric and verbal tier text. Stat protection defaults to a collapsed count and Protected only chip view. Both lists scroll within the card when expanded. Save buttons show separate dirty states; saving the wallet does not discard an unfinished build edit. A failed build save rolls back the in-memory saved fields without discarding the form draft.

**Data and trade.** No storage keys, schema/validation/import or recovery contracts, trade queries, modifier IDs, trade automation, currency semantics, AND grouping or optimizer undo were changed. No live market API calls. Tested against a synthetic schema-v3 profile in a clean browser rather than a real player profile. Legacy Chaos cap import retained 24 in Ex-denominated Equivalent, retained 12 Ex/Chaos as legacy metadata, and blocked link generation until review. An explicit switch to native Chaos cleared the cap rather than reinterpreting it. Required level, stat minimum, locks, manual warning and observed search history survived. Zero and unset remained distinct.

**Status.** Legacy backup migration and full same-file restart verified in isolated Chromium. This is not release approval. The original unexpected modifier-reset investigation and any remaining audit or policy sign-offs stay open. 0.4.3-alpha and 0.5.0-alpha remain gated.

### Character profile picker and Save follow-up (same build, HOLD)
Preferences now contains a Saved profiles picker synchronized with the existing
header picker. The Character profiles form defaults to New blank profile; Rename
selected profile is an explicit alternative. Save profile or Enter commits the
typed name and shows a result in the same card. A blank/whitespace-only name
does not save. Creating a profile leaves previous profiles untouched, and renaming
retains the selected profile's records and identity. Failed writes roll back
in-memory changes and leave the entered name available for retry. Delete remains
separate, requires confirmation naming the selected profile, and keeps the final
profile protected. No changes to backup format, storage keys, hero, navigation,
shortcut palettes, budget handling, trade code or rollout gates.

## Build 0042.03 — Wallet-first Preferences and opt-in PoE Ninja rates (HOLD)

**Default view.** Wallet shows only owned Exalted, Chaos, Divine and optional Gold fields, with the converter and wallet estimate alongside on desktop. Budget rules & limits hides the spending limit, reserve, warning threshold and observation date without changing any defaults or saved values. Manual rate override hides the two exchange-rate inputs. The active profile picker stays visible; add/rename/delete are one disclosure deeper. Build priorities keeps the active/protected count visible with archetype, evidence, preset tools, Customize weights and Protect stats nested inside. The existing low-glare slider tokens are unchanged. Advanced / Backup holds backup/legacy migration, sharing and source metadata, plus the Local-only design disclosure. Existing per-card dirty indicators remain.

**Explicit policy change.** The prior zero-external-API rule now has an opt-in exception for public PoE Ninja currency pricing via the optional local launcher. No startup calls, polling, automated trade, builds/profile APIs, credentials, or uploads of player data. Refresh sends only the entered league and the constant category Currency. This is an indicative currency-exchange snapshot, not an official trade-site conversion rate. It does not change client-side Path of Exile trade logic or any rollout gate.

**API/CORS.** PoE Ninja’s [API reference](https://poe.ninja/docs/api) documents `GET /poe2/api/economy/exchange/current/overview?league={league}&type=Currency` and recommends a cached backend for app clients. The Conquerors of Wraeclast endpoint returned HTTP 200 on 2026-12-18, but its response to an Origin:null probe did not contain an Access-Control-Allow-Origin header. A file URL therefore cannot read it directly in a normal CORS-enforcing browser. The optional dependency-free Node launcher binds only to 127.0.0.1, serves the same HTML and fixed endpoint on one origin, rejects cross-origin requests, bounds response size/time, respects upstream cache and ETags, and backs off on 429. It is not an open proxy and exposes no public hosting. Public distribution remains on HOLD; confirm provider terms/contact attribution and production cache/concurrency arrangements before changing that status.

**Normalization and fallback.** Uses the common primaryValue units to divide Chaos and Divine by Exalted; no assumption that Exalted is the response base. Shows PoE Ninja, the league, and when the snapshot was retrieved; no underlying market-update timestamp is promised. On 429, network/CORS blocks, malformed payload or failed local writes, retain the last saved rates and offer manual override. A refresh saves rates only; unsaved inventory or spending-limit edits are retained in the form, not committed. Mid-fetch profile, league and manual edits invalidate the result. No schema-v3 format or key changed; the wallet continues to use its existing feed provenance, while provider/league/fetch time are optional metadata in the existing local rates cache. Backups still include the numeric rates but not the separate rate cache. The launcher origin starts with its own browser storage; manually export/import before switching if the user wants to copy data. Native Exalted/Chaos/Divine trade searches still work with zero/unavailable rates; Equivalent retains its existing trade-site behavior.

**Status.** Exile's Compendium remains 0.4.2-alpha · Build 0042.03 · HOLD. No 0.4.3 or 0.5 launch.

### Historical Quick Appraisal keyboard follow-up (superseded)
F9 remains a focused-page shortcut; Alt+Shift+J and the header button use the
same one-time read. Empty, invalid, unavailable and denied clipboard cases open
the item box with an inline Ctrl+V fallback. The app checks copied text before
replacing the input and ignores stale reads after a manual edit, profile change
or leaving the appraisal view. No clipboard polling, Windows overlay, game
injection, market integration change, or profile schema change. Browser shortcuts
reserved by the OS or browser cannot be overridden when they are not delivered
to the page. The original F9 handler worked in control Chromium with a focused
page and approved clipboard access; that does not establish the user's original
failure mode on Windows.

### Paste-first Quick Appraisal and direct comparable searches (HOLD)
Quick Appraisal now consumes a genuine page paste event containing one parseable
English game item. That replaces the previous item and appraises immediately,
without calling Clipboard API read methods. Normal text, partial/non-item input
and multi-item blocks keep the browser's usual paste behavior. Dedicated Gear
and Crafting item inputs retain their own paste purpose. The header action opens
the appraisal view and replaces the old shortcut label with Ctrl+V.

Find comparables now opens the official trade results with a normal link and no
intermediate optimizer click. Its query uses the pasted item's category rather
than the chosen equipment comparison slot. It retains the independent comparison
mode: approved stat bounds in an AND group, exact known base and rarity (and
unique name where appropriate), with no wallet or required-level cap. A copied
Magic display name is not automatically treated as the base; resolve a known
same-class base when possible and omit the type constraint when unconfirmed.
No live listing API, scraping, background autofetch, or optimizer/profile schema
changes. Optional listing import still supplies in-app pricing estimates.

### Broad and exact comparable searches (HOLD)
Quick Appraisal defaults to the pasted item's class and omits `type`. Exact base
includes the same category plus a confirmed `type`; exact mode is unavailable for
unconfirmed one-line Magic names. Charms retain the verified exact-base-only
fallback because the existing query builder has no verified broad charm class.
Base matching does not implicitly lock a Unique item name. Neither mode inherits
the equipment comparison slot, budget cap, or level cap.

The preview beside Find comparables lists the active mode, rarity, league and
selected verified stat filters. Each new appraisal starts with up to two relevant
available filters, weighted by a conservative per-stat preset plus the current
build preferences. This is not a claim about which mod has the highest market
value. Affix-level checkboxes apply only to supported source-qualified rolls; other
supported metrics have separate controls. Unsupported modifier IDs remain manual.
Changes update both links immediately without leaving the page, resetting
disclosures, or replacing the saved optimizer draft. Search selections reset on a
different pasted item. Raw item text collapses after a successful appraisal, while
the character line identifies the active profile, archetype and character level.
No storage/schema, trade API, or deployment changes.

### Browser-only Appraisal header cleanup (HOLD)
Removed the redundant hero-header shortcut and its click handler. The Quick
appraisal navigation tab, sample, normal page paste, manual edit, and Find
comparables remain. No global game hotkey, native helper, or browser clipboard-read
permission. Hero art, profile controls, wallet summary, navigation, storage, and
trade-link behavior remain unchanged. The optional currency-rate relay is unrelated
to Quick Appraisal; it is not needed for item paste.

### Rebrand (HOLD)
The project name and logo were updated without migrating or renaming persisted
keys, changing version gates, or replacing the locked hero art. See
[rebrand compatibility notes](BRAND-MIGRATION.md).

## Economy data integrity follow-up · 0042.03 / HOLD

See [ECONOMY-DATA-AUDIT.md](ECONOMY-DATA-AUDIT.md) for the ingest-to-render
audit, dropped fields, validated inputs, and remaining build differences.
The bundled first-visit artwork references contain no rates, timestamps,
history, or game image binaries. An artwork-only import does not write any
market snapshot or wallet data. The optional live relay remains local;
static Pages can render supplied snapshots without contacting PoE Ninja's API.
