# Exiles Compendium

**0.4.2-alpha · Build 0042.03**
An independent, browser-first Path of Exile 2 companion by **Laxus.Dev**.

## Quick start

Open [browser-build/index.html](browser-build/index.html) in your browser. No install, account, launcher, or game integration is required. This directory is the only player-facing build.

- **Appraisal:** Hover an item in PoE 2 and press `Ctrl+Alt+C`. Switch to the app and paste with `Ctrl+V` or `Shift+Insert`. Prefixes, suffixes, implicits, and any copied tiers appear beside the appraisal on desktop and below it on mobile. Raw text stays collapsed. The app preselects up to two relevant verified rolls; use the inline checkboxes to change them. Rolls marked **Manual** are displayed but not included in the trade query.
- **Find comparables:** **Broad** searches the same item class. **Exact** adds a verified base without changing the selected affix filters and is disabled when the base is ambiguous. The button opens official PoE 2 trade. It does not fetch listings or promise a price; a local estimate requires at least three eligible imported asking prices.
- **Economy:** Without an approved same-origin snapshot, try the clearly fictional sample or open PoE Ninja in a separate tab. An approved GGG Currency Exchange snapshot shows the **Last completed hour**, the league, and the UTC observation window, not live quotes. Stale data is labeled; missing history and incompatible leagues are never filled in. Advanced imports are optional. Viewing or importing market data does not change wallet rates; eligible rates require explicit confirmation before applying.
- **Profiles and backup:** Profiles are stored in this browser, not synced. Use **More → Preferences** to export a backup before switching browser profiles, hosts, ports, or between a local file and a hosted page. A path-only rename on the same HTTPS host does not normally change storage access; verify the existing profile after cutover. Never upload your backup to the repository.
- **About:** The footer shows the version, build, and 12-character Git revision in a Pages-staged build. The source HTML and a local stage with no CI SHA show **local (unpublished)**. A stamped test artifact alone does not mean Pages was deployed.

## Development and release

Run `node browser-build/scripts/poe-ninja-relay.cjs` from the root and open <http://127.0.0.1:48231/> if you need the optional developer relay. It serves the same `browser-build/` and uses a different browser origin than the hosted release.

Stage a sample-only Pages preview with `node scripts/stage-pages.cjs PATH-THAT-DOES-NOT-EXIST`. See [pre-deploy gates](PRE-DEPLOY.md) and [release verification](VERIFY-0042.03.md). A development branch push does not authorize or trigger the gated Pages publisher.

**Repository and Pages:** The cutover target is [GodLaxus/exiles-compendium](https://github.com/GodLaxus/exiles-compendium) at [godlaxus.github.io/exiles-compendium/](https://godlaxus.github.io/exiles-compendium/). Before the manual repository rename, use the [previous Pages address](https://godlaxus.github.io/Exilarium/). [Cutover and verification steps](PAGES-CUTOVER-0042.03.md#repository-rename-checklist) explain how to preserve the hourly GGG refresh and verify the new address. GitHub does not redirect the old Pages project URL.

## License and attribution

The project code and documentation are [source-available under ECSAL v1.0](LICENSE), not under an open-source license. See the [third-party notices](NOTICE.md) for GGG, PoE Ninja, runtime artwork references, and separately licensed fonts. No game artwork or real market capture is bundled in the default artifact. GGG does not sponsor or endorse the project.

### Local hourly Economy review

- Open the Economy tab to see the dashboard without a separate load click.
  The normal source and Pages staging remain closed to market data unless the
  existing release and reuse gates are explicitly opened. When no eligible
  snapshot is available, the dashboard clearly labels its fictional example.
- To produce a portable **fictional** review file with populated charts:
  `node scripts/build-hourly-preview.cjs Economy-Review.html`, then open the
  HTML and select **Economy**. The preview does not write wallet rates or
  market history to your profile.
- To review **official hourly data locally**, run
  `node scripts/serve-hourly-local.cjs --official`, open
  <http://127.0.0.1:48232/>, then select **Economy**. The optional server binds
  only to loopback, stores the snapshot and history in memory for the session,
  and uses the configured `POE2_MARKET_LEAGUE` (default: Conquerors of
  Wraeclast). It only calls the documented GGG hourly endpoint and never
  enables production or deploys. If no completed hour is available, the
  labeled fictional example remains available. Stop the server with Ctrl+C.
- A rate is the amount of quote currency traded divided by the amount of the
  asset traded in the same directly observed pair. Treat low-volume quotes
  as volatile. Missing pairs, volumes, spreads, or history remain missing.
  These are completed exchanges, not open offers, and not gear valuations.
  Gear still links to official trade. PoE Ninja data is not downloaded or
  republished by this hourly path.


### Economy item artwork review

The Economy surfaces share a single exact-item artwork component. Its
manifest is `browser-build/economy-item-icons.json`; run
`node scripts/sync-economy-item-icons.cjs` after editing reference entries.
The standalone HTML embeds only the references and needs Internet access for
uncached artwork. Offline personal review can use:

```powershell
node scripts/cache-economy-art-preview.cjs --personal-cache economy-art-offline
```

Open `economy-art-offline/Economy-Offline-Review.html` and select Economy.
This downloads only verified image references for your own local review,
not market data. Do not commit or redistribute the resulting cache.
The public staging script rejects private art paths and embedded artwork.

### Trade filter review

Only filters with known IDs and compatible final item properties are sent to Trade. The Open filtered trade button counts the actual outbound constraints. Unsupported rolls are marked **Manual only** in **Not sent to Trade**, with a copy action. Appraisal reports eligible asking-price evidence separately from the generated link, and wallet conversions use saved profile rates rather than live Economy snapshots by default.

See [Trade stat registry review](TRADE-STATS-REVIEW.md) for patch-specific evidence, coverage limits and the offline verification commands.

In Appraisal, **Buyout price**, **Min** and **Max** can be set before **Find comparables**. Both bounds can be left blank. Exalted Orb Equivalent uses the Trade site’s equivalent pricing; native currency modes only match listings in that currency. These bounds do not change the wallet or valuation.

The Trade tab exposes the same price bounds. The offline review currently offers Exalted Orb Equivalent and individual Exalted, Chaos, and Divine Orb modes. Other official Trade options are not yet verified for link serialization and are not presented as functional choices.

### Trade builder sections

In **Appraisal**, paste one copied item and click **Edit filters in Trade**, or paste directly while in **Trade**. The editor prefills supported item values and opens their sections. Its required-level maximum starts from the copied item rather than your wallet or character profile; edit or clear it for alternatives. An explicitly chosen Appraisal price carries over, or a copied listing's asking price can prefill Max. An unpriced new item does not inherit another item's cap. Price and requirement bounds are editable in Trade before opening the link.

Check the section name to reveal its fields. Closing it keeps entered filters active, with an active count in the header. In **Stat Filters**, add an AND group or, for rings, load the life, mana regeneration, all elemental resistance, and cold resistance examples. The exact count beside **Open filtered trade** is the number of transmitted constraints, not the number of matches.

The browser app uses small framework-free rendering components and a TypeScript query declaration, so local ZIPs still open directly without installing React, Node, or a build environment. The [Trade query contract](TRADE-QUERY-CONTRACT.md) lists tested fields, unverified fields, and the evidence required before adding new mappings.
