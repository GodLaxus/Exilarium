# Trade query scope and wire review

> Historical wire-format review. The public build uses **Copy filters** plus a plain official Trade link. It does not generate or send an undocumented Trade query.

The browser builds a URL locally. It does not search, scrape, access accounts, or send Trade API calls. The official site opens only from the corresponding user action. This work verified emitted URLs offline (unpacked JSON); it did not verify their result sets against a signed-in Trade session.

## What is available

- Existing league, item category/base/name (as applicable), rarity, corruption, required-level range, minimum/maximum native price or equivalent budget, and weapon properties use the existing application constraints and URL wire format. Existing currency behavior is retained, including its pending official-site confirmation. The app’s fixed listing availability status is not a user-configurable seller filter.
- Supplemental Equipment ranges use the existing property allowlist: elemental DPS, evasion, energy shield, armour, block chance. Category limits still apply. If a verified property already has a bound, the two ranges intersect and count once; contradictory bounds stop that URL from opening.
- Named AND stat groups and the legacy default AND group compose existing recognized modifier IDs. Unknown, ambiguous, blank, disabled, or incompatible rows do not count as outgoing filters. An outbound constraint count is for status, exact base/name (when present), each set property/other filter, and each transmitted stat. A range’s two bounds and the group heading are not counted as separate filters. It is **not** a result count.
- Additional filter names are inventoried as pending, not approximated: seller status/account/group, listed time, sale type, gold fee, Collapse Listings by Account; Damage, Damage per Second, Reload Time, Runic Ward, Spirit, Augmentable Sockets, Total Augment Sockets; Item Level and Item Quality, numeric attribute requirements, endgame filters and remaining item types, among others. A manually noted quantity or non-verified field never becomes a wire constraint simply because the UI displays it.

## OR and Count wire review

The [GGG Developer APIs](https://www.pathofexile.com/developer/docs/reference) do not document the Trade query wire. The [Available Resources rules](https://www.pathofexile.com/developer/docs) also prohibit reverse-engineering undocumented internal endpoints. Do not bypass sign-in, open internal endpoints, or inspect internal request payloads to source this feature.

Stock builds mark OR and Count pending and omit them with an explicit reason. They are **not** converted to AND. Repository fixtures use synthetic evidence to test how a later reviewed release would work. Before enabling:
1. Use the official site normally and retain a browser-exposed official share link with the exact user-visible query. If it only contains an opaque identifier, leave the modes disabled. Use only the official UI or a permissioned GGG artifact and verify actual matching and nonmatching results.
2. Verify separately that OR uses `{type:"count",value:{min:1},filters:[...]}` with no default maximum, and Count uses `{type:"count",value:{min,max},filters:[...]}` (include only requested bounds). If the official artifact disagrees, revise the contract and tests rather than enabling either assumption. Distinct signed-in fixture reviews should cover a minimum-only, maximum-only (including zero, if supported), and two-sided Count; include multiple groups and verify cross-group composition.
3. Add optional `reviewedGroupWire` to the input of [the trade registry tool](TRADE-STATS-REVIEW.md). This is a map of separately reviewed `or` and/or `count` to `{provenance:"official-trade-ui",reference:"public-safe review reference"}`. The exported runtime registry holds the attestation, not the source link, credentials, or item details. The maintainer, not the compiler, verifies that the supporting examples establish both shape and meaning. Review and audit a generated candidate before shipping.

An OR or Count group is sent only when it's enabled by reviewed metadata and every row is a verified active constraint. If a row cannot be sent, its entire group is omitted rather than changing its membership or match meaning. With no usable Count bounds, the group is kept local.

## Contracts and tests

`browser-build/types/trade-query.d.ts` documents draft inputs, field readiness, serialized group unions, and query plan output. This is a contract only; it does not add a build step or runtime dependency to the single-file app. `f.statGroups` links group IDs to optional `r.group` on stat rows; uncluttered existing drafts omit both. Supplemental ranges are `f.extraBounds[fieldKey]={min,max}`; absence is distinct from zero.

```sh
node --test scripts/trade-query-contract.test.cjs scripts/trade-engine.test.cjs scripts/trade-stats.test.cjs
```

## Appraisal handoff

The editable Trade draft prepopulates the current item's supported properties and opens the pertinent checkbox sections. The copied required level seeds the editable maximum. Explicit Appraisal price bounds are preserved; otherwise an asking price in a known currency on the copied listing may seed the cap. No wallet cap is applied. A new unpriced paste in Trade discards the preceding item's price bounds. Unmapped modifiers have a copy action but are not serialized.
