# Exilarium

**Know your gear. Master your build.**

Exilarium is a free, browser-based Path of Exile 2 companion by **Laxus.Dev**. Appraise gear, plan upgrades around your budget, and open filtered searches on the official trade site.

[Open Exilarium](https://godlaxus.github.io/Exilarium/)

**Current build:** 0.4.2-alpha · Build 0042.03. The standalone preview is live; the next release milestones remain on hold.

## Quick start

1. Open the [web app](https://godlaxus.github.io/Exilarium/), or download the repository and open `index.html` locally. No account or installation is required for the standalone app.
2. In Path of Exile 2, hover an item and press **Ctrl+Alt+C**. Switch to the Exilarium page and press **Ctrl+V** (or **Shift+Insert** where supported). Pasting one supported English item opens **Quick appraisal** and replaces the previous result automatically. To try it without opening the game, select the **Quick appraisal** tab and choose **Try sample item**.
3. Click **Find comparables** to open official trade in a new tab. Searches start broad within the item class when supported. Choose **Exact base** when you want to match a confirmed base. Review the search preview or adjust the included stats under **Prefixes, suffixes & tiers**.

Quick Appraisal runs entirely in the browser with no helper, global hotkey, or clipboard-read permission. Copy and paste are separate manual steps. Exilarium does not fetch trade listings in the background; import suitable comparable listings manually for a local estimate.

## What you can do

- **My build and Build checkup:** Save equipment and two weapon sets per character, compare upgrades, and review defenses, sustain, and protected stats.
- **Search optimizer and Market intelligence:** Create official trade filters, refine them using actual match counts, and analyze listings you import.
- **Crafting assistant and Trade ledger:** Review crafting options and track purchases and sales.
- **Preferences & backup:** Manage character profiles, currency balances, budget rules, build priorities, and JSON backups.

## Profiles and backups

Profiles are stored in your browser, not in an Exilarium account. Data does not automatically follow you between the hosted app, a local file, the local launcher, or another browser profile.

Before switching, export from the old copy under **Preferences & backup → Advanced / Backup** (called **Data backup & migration** in some older builds). In the new copy, choose **Import backup or 2.x ledger**. Restoring a full backup replaces profiles in the destination after confirmation. Verify the restored data before removing your old copy, and keep backup files private.

## Optional PoE Ninja currency rates

The standalone app works with saved or manual rates. Missing rates do not block Exalted-only, Chaos-only, or Divine-only trade searches. Equivalent pricing on official trade uses that site's conversion.

Live rates are an opt-in local preview. GitHub Pages serves the standalone app and cannot run the local relay.

1. Extract the full source folder and install Node.js 22 or newer.
2. Run `Start Exilarium Live.cmd` on Windows, or run `node scripts/poe-ninja-relay.cjs` from the repository root.
3. Open `http://127.0.0.1:48231/` and choose **Refresh live rates (PoE Ninja)** in **Preferences & backup**.

The relay requests the [PoE Ninja Economy API](https://poe.ninja/docs/api) only on refresh and does not send your profile or inventory. The timestamp shows when Exilarium fetched the snapshot. If the refresh fails, use the last saved rates or **Manual rate override**. See the [audit notes](AUDIT.md) for data-source and browser limitations.

## Development

The standalone app uses plain HTML, CSS, and JavaScript. It does not read game memory, inject code into the game, or automate trades. Exilarium is unofficial and is not affiliated with Grinding Gear Games. Appraisals and recommendations are advisory.

Run the checks from the repository root with Node.js and Python 3 installed:

```sh
npm run lint
npm run build
python3 -m pip install playwright==1.52.0
python3 -m playwright install chromium
npm test
```

See [test results](TEST-RESULTS.txt) and [0.4.2-alpha development notes](RELEASE-0.4.2.md). Report bugs in [GitHub Issues](https://github.com/GodLaxus/Exilarium/issues). Include the build number and steps to reproduce, but do not attach private profile backups.

## License

Copyright © 2026 **Laxus.Dev**. Exilarium is distributed under the [Exilarium Source-Available License (ESAL) v1.0](LICENSE).

Personal, educational, and non-commercial use is permitted subject to the license. Redistribution has conditions, and commercial uses described in the license require prior written permission. This is a source-available license, not an open-source license. Third-party services and content remain subject to their own terms.
