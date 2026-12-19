# Exilarium

**Know your gear. Master your build.**

A free, browser-based Path of Exile 2 companion for gear appraisal, planning upgrades, and trading more deliberately. Developed by **Laxus.Dev** (credited as **Dev_Laxus** in the license).

> **Development preview: 0.4.2-alpha · Build 0042.03 · HOLD.** This update does not advance the version or release the next roadmap milestone.

## Try it

Open `index.html` in your browser. No install or account is needed for the standalone app.

- **Quick appraisal and My build:** Paste item text, compare upgrades, and track equipment across two weapon sets. Character profiles stay separate.
- **Build checkup and crafting:** Review defenses, resource sustain, protected stats, and crafting options.
- **Search Optimizer and Market intelligence:** Generate filters for the official trade site and compare manually imported listings. Record purchases and sales separately in the Trade Ledger.
- **Preferences & backup:** Edit your wallet, switch between saved profiles, and use the converter. Budget rules, manual rates, build priorities, and backup tools are tucked away until needed.

### Quick appraisal shortcut

Hover the item in PoE 2 and press **Ctrl+Alt+C**. Switch to Exilarium and press **Ctrl+V** or **Shift+Insert**. A valid item paste replaces the last item and appraises it immediately; there is no clipboard-read permission or global game hotkey. Dedicated gear and crafting item boxes still accept their own input.

Click **Find comparables** to open official trade. **Any [item class]** is the default; choose **Exact base** to narrow to a confirmed base when supported. The preview shows the class/base, rarity, league, and selected stats. Up to two verified stat filters start selected; toggle them under **Prefixes, suffixes & tiers**. Unknown Magic bases and unverified stat IDs are not guessed. Exilarium doesn't fetch listings in the background; importing listings is optional if you want a local estimate.

### Update without losing profiles

Before switching to a new copy or the local launcher, open your old app and export all profiles from **Preferences & backup → Advanced / Backup**. Older builds may call this section **Data backup & migration**. In the new copy, use **Import backup or 2.x ledger**. A full backup replaces the profiles in the open copy after confirmation; verify your items and settings before deleting anything. Keep backups private.

### Optional PoE Ninja rates

The standalone app works with saved or manual rates. Missing rates do not block native Exalted, Chaos, or Divine searches. Equivalent trade pricing still uses the official trade site's conversion.

To preview PoE Ninja rates, extract the complete source folder and have **Node.js 22+** installed:

1. On Windows, run `Start Exilarium Live.cmd`. On any platform, you can run `node scripts/poe-ninja-relay.cjs` from the repository root.
2. Open `http://127.0.0.1:48231/`, then go to **Preferences & backup → Refresh live rates (PoE Ninja)**.
3. If a request fails, use the last saved rates or open **Manual rate override**.

The launcher only runs on your computer. GitHub Pages does not run it. The public [PoE Ninja Economy API](https://poe.ninja/docs/api) is contacted only when you click refresh; the request includes the league, not your profile or inventory. The timestamp tells you when the snapshot was fetched, not when every underlying price changed. See [the audit](AUDIT.md) for browser CORS and data-source limits.

## Development

Plain HTML, CSS, and JavaScript. Nothing reads game memory, injects into the game, monitors the clipboard in the background, or automates trades. Exilarium is unofficial and not affiliated with Grinding Gear Games. Estimates are advisory.

```sh
npm run lint
npm run build
npm run test:unit
python -m pip install playwright==1.52.0
python -m playwright install chromium
npm test
```

See [deployment notes](DEPLOYMENT.md), [test results](TEST-RESULTS.txt), and the [development notes](RELEASE-0.4.2.md). The 0.4.3-alpha redesign and 0.5.0-alpha Economy Intelligence milestone remain gated. The rate button is a scoped preview, not a completed Economy Intelligence release.

## License

[Exilarium Source-Available License (ESAL) v1.0](LICENSE). Free for personal and non-commercial use subject to its terms. Commercial use and redistribution are governed by the license; this is source-available, not an unrestricted open-source license. The current display name, Laxus.Dev, does not change the copyright holder, license terms, or permissions granted under prior releases. Third-party services and content remain subject to their own terms.
