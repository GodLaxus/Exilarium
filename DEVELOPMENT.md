# Development guide

The public application is at [godlaxus.github.io/Exiles-Compendium/](https://godlaxus.github.io/Exiles-Compendium/). For player instructions, see the [README](README.md).

## Local build

Download or clone the repository and open `browser-build/index.html`. To run the local build checks from the repository root:

```sh
npm --prefix browser-build run build
npm --prefix browser-build test
```

See [browser-build/README.md](browser-build/README.md) for test prerequisites. The deployed build shows its version and 12-character Git revision in the footer; unstamped builds are labeled local.

## Development and release

Run `node browser-build/scripts/poe-ninja-relay.cjs` from the root and open <http://127.0.0.1:48231/> if you need the optional developer relay. It serves the same `browser-build/` and uses a different browser origin than the hosted release.

Stage a sample-only Pages preview with `node scripts/stage-pages.cjs PATH-THAT-DOES-NOT-EXIST`. See [pre-deploy gates](PRE-DEPLOY.md) and [release verification](VERIFY-0042.03.md). A development branch push does not authorize or trigger the gated Pages publisher.

For migration history and release safeguards, see the [Pages cutover notes](PAGES-CUTOVER-0042.03.md). Historical candidate URLs in those notes are not the current public address.

## Local hourly Economy review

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


## Economy item artwork review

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
