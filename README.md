# Exile's Compendium

**0.4.2-alpha · Build 0042.03 · Pages release on HOLD**
An independent, browser-first Path of Exile 2 companion by **Laxus.Dev**.

## Quick start

Open [browser-build/index.html](browser-build/index.html) in your browser. No install, account, launcher, or game integration is required. This directory is the only player-facing build.

- **Appraisal:** Hover an item in PoE 2 and press `Ctrl+Alt+C`. Switch to the app and paste with `Ctrl+V` or `Shift+Insert`. Prefixes, suffixes, implicits, and any copied tiers appear beside the appraisal on desktop and below it on mobile. Raw text stays collapsed. The app preselects up to two relevant verified rolls; use the inline checkboxes to change them. Rolls marked **Manual** are displayed but not included in the trade query.
- **Find comparables:** **Broad** searches the same item class. **Exact** adds a verified base without changing the selected affix filters and is disabled when the base is ambiguous. The button opens official PoE 2 trade. It does not fetch listings or promise a price; a local estimate requires at least three eligible imported asking prices.
- **Economy:** Without an approved same-origin snapshot, try the clearly fictional sample or open PoE Ninja in a separate tab. An approved GGG Currency Exchange snapshot shows the **Last completed hour**, the league, and the UTC observation window, not live quotes. Stale data is labeled; missing history and incompatible leagues are never filled in. Advanced imports are optional. Viewing or importing market data does not change wallet rates; eligible rates require explicit confirmation before applying.
- **Profiles and backup:** Profiles are stored in this browser, not synced. Use **More → Preferences** to export a backup before switching browser profiles, hosts, ports, or between a local file and a hosted page. A path-only rename on the same HTTPS host does not normally change storage access; verify the existing profile after cutover. Never upload your backup to the repository.
- **About:** The footer shows the version, build, and 12-character Git revision in a Pages-staged build. The source HTML and a local stage with no CI SHA show **local (unpublished)**. A stamped test artifact alone does not mean Pages was deployed.

## Development and release

Run `node scripts/poe-ninja-relay.cjs` from the root and open <http://127.0.0.1:48231/> if you need the optional developer relay. It serves the same `browser-build/` and uses a different browser origin than the hosted release.

Stage a sample-only Pages preview with `node scripts/stage-pages.cjs PATH-THAT-DOES-NOT-EXIST`. See [pre-deploy gates](PRE-DEPLOY.md) and [release verification](VERIFY-0042.03.md). A development branch push does not authorize or trigger the gated Pages publisher.

**Planned after separate approval:** [ExilesCompendium repository](https://github.com/GodLaxus/ExilesCompendium) · [ExilesCompendium Pages](https://godlaxus.github.io/ExilesCompendium/). The [original repository](https://github.com/GodLaxus/Exilarium) and [old Pages path](https://godlaxus.github.io/Exilarium/) are migration references. GitHub redirects repository links, but [not old Pages project URLs](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).

## License and attribution

The project code and documentation are [source-available under ECSAL v1.0](LICENSE), not under an open-source license. See the [third-party notices](NOTICE.md) for GGG, PoE Ninja, runtime artwork references, and separately licensed fonts. No game artwork or real market capture is bundled in the default artifact. GGG does not sponsor or endorse the project.
