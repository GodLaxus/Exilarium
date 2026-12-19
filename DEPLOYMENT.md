# Development deployment — 0.4.2-alpha · Build 0042.03

**HOLD.** Review on a development branch. Do not tag, publish a release, merge a deployment branch, or turn on public live pricing as part of this update.

## Run locally

- Standalone: open `index.html` directly. Profile data stays in browser storage. Manual currency rates and pasted snapshots are supported.
- Optional PoE Ninja preview: with Node.js 22+, run `node scripts/poe-ninja-relay.cjs` or double-click `Start Exilarium Live.cmd` on Windows. Open `http://127.0.0.1:48231/` and click **Refresh live rates (PoE Ninja)**. No request is made at startup.
- Switching between a file and the launcher changes browser storage origin. Export from the old copy, then import through **Preferences & backup → Advanced / Backup**. Keep backups outside the repository and verify the new profile before changing the old copy.

The launcher binds to IPv4 loopback, serves a fixed same-origin currency endpoint, and is not a production service. GitHub Pages can serve the standalone HTML but cannot run the launcher. A public deployment of live pricing is outside this preview; review provider terms, app identification, caching, and staging before changing that gate. See [AUDIT.md](AUDIT.md).

## Verification

```sh
npm run lint
npm run build
npm run test:unit
python -m pip install playwright==1.52.0
python -m playwright install chromium
npm test
```

Use a disposable browser profile to smoke-test backup restore, native-budget searches, and rate refresh. Automated tests stub external pricing; never upload live profile backups, private trade records, browser cookies, credentials, or local output. Retain the [ESAL license](LICENSE) and attribution in source and distributions.
