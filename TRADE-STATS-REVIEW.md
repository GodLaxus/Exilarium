# PoE 2 Trade stat registry review

> Maintainer reference for reviewed stat mappings, not a claim that every listed or experimental mode is supported in production. The public [Trade & Appraisal workflow](README.md#trade--appraisal-turn-copied-item-text-into-a-search-draft) is manual handoff only.

This is a maintainer-only, offline tool. It does not fetch trade data, use a browser or API credentials, write to profiles, publish to Pages, or change the app's storage schema. No new game stat IDs have been verified by the tool or included as a result of this audit.

## Official source and limits

GGG's [API Reference](https://www.pathofexile.com/developer/docs/reference) and [PoE 2 Data Exports](https://www.pathofexile.com/developer/docs/data) do not list a supported Trade stats catalog. GGG's [Available Resources policy](https://www.pathofexile.com/developer/docs) prohibits reverse-engineering undocumented resources. Do not build a scraper or automatic fetcher for the trade website's internal requests. Make a small, curated review on [official PoE 2 Trade](https://www.pathofexile.com/trade2) in the normal UI, or use a separately authorized GGG export. Do not add production network traffic to CI or ship a provider export without checking its reuse terms.

## Evidence and input

Create a local review JSON with:
- `schema`: `compendium-trade-stat-review-v1`; `realm`: `poe2`; `locale`: `en`.
- `version`: registry version, separate from game's `patch` (e.g. three numeric components and the game patch's published suffix, if present); `reviewedAt`: UTC date `YYYY-MM-DD`.
- `officialCatalog`: each row has `id`, `source` (exact ID prefix), `label` (exact English Trade label), `kind` (`numeric`, `option`, `presence`, or `unknown`), `options` (empty except for `option`; each option is `{id,label}`), `provenance` (`official-trade-ui` or `authorized-ggg-export`), and `reference` (public-safe evidence reference).
- `reviewedAliases`: optional input list (set `[]` if empty). Each row has `id`, `source` (`explicit`, `implicit` or `fractured`), exact trade `category` (e.g. `weapon.dagger`, never a wildcard), `template` (one `#` numeric placeholder, keep meaningful leading `+` or `-`), `label`, `semantics` (`local`, `global`, or `not-applicable`), and a separate `reference` for the in-game-to-Trade semantics. Multiple values, fixed digits in displayed text, unsupported source, and unlabeled local/global ambiguity are not automatically mapped.

In the normal Trade UI, select one stat on the exact category. Record the ID only if you can confirm it with a first-party artifact, such as a saved single-filter link containing the query. If the link only exposes an opaque ID, leave the row unverified; do not scrape, probe, or invent an ID. Separately compare source and local/global meaning from advanced copied text and known matching/nonmatching items on actual Trade results. Test the original numeric bounds and option choice if applicable. An identical display string across classes, sources, or local/global modifiers proves nothing about a mapping. If the same template cannot be distinguished within one category and source, do not add an alias. Option, multi-value, special, and uncertain rows can remain chooser-only or manual.

The tool checks structure and conflicting entries, not authenticity of human-entered evidence. Only include verified records, review the resulting diff, and use public-safe ticket/document references rather than private notes, credentials, inventory data, or character details; the registry is included in HTML.

## Commands

```sh
node --test scripts/trade-stats.test.cjs
node scripts/trade-stats.cjs audit local-review.json browser-build/index.html
node scripts/trade-stats.cjs build local-review.json candidate-registry.json
node scripts/trade-stats.cjs check local-review.json candidate-registry.json
node scripts/trade-stats.cjs stamp candidate-registry.json browser-build/index.html candidate.html
```

`audit` checks which legacy `T.mods` IDs appear in **this input**, whether the input identifies them as numeric, and whether separate semantic evidence exists for specific categories in the reviewed list. It deliberately does not assert legacy regex or source correctness. An absent row is not proof that GGG removed a filter. `build` emits deterministic `compendium-trade-stat-registry-v1` JSON; `stamp` writes a separate HTML candidate at the unique `officialRegistry` marker only. Neither command overwrites an existing file. Inspect the candidate diff, review intentional additions/removals and verify the official Trade links before replacing any production HTML through the usual review.

## Review-branch coverage

The current browser build retains 15 previously bundled explicit mappings and compatible final equipment properties. Its new registry is intentionally empty until there is patch-specific evidence; the engine tests stamp a synthetic registry into a temporary test copy only. It tests explicit and implicit rolls, local versus global meaning, signed numeric thresholds, a verified option, and excluded legacy/unmapped rows. In the current shipped build, local attack-speed and critical-chance affixes and Shade Limit remain manual until reviewed separately. Final weapon crit chance and attacks per second remain available but do not stand in for those affixes. The bundled allowlist should be re-audited patch by patch rather than treated as a complete live stat database.

For an unsupported roll, capture advanced item text, the game patch, item class, and whether the intended trade filter is weapon-local, global, or an aggregate. Review that one stat through the normal official Trade UI before supplying it as evidence. Existing profile-saved mapping candidates are retained as notes but do not establish verified IDs or flow into new searches. The button count is derived from the serialized query and includes availability, category, base/name, caps, final stats, and enabled modifier conditions; an unbounded draft modifier isn't counted.
