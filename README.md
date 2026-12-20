# Exiles Compendium

<img src="browser-build/assets/exiles-compendium-logo.png" alt="Exiles Compendium's gold and emerald compass-and-book emblem" width="96">

**Appraise gear. Plan upgrades. Check the currency market.**

[**Open Exiles Compendium**](https://godlaxus.github.io/Exiles-Compendium/) · **0.4.2-alpha** · Free, browser-based, no app account or installation

An unofficial Path of Exile 2 companion by **Laxus.Dev**. Your builds, budgets, and drafts stay in your browser. The app does not log into your account or interact with the game client.

## See it in action

### My Build: set a budget and find your next upgrade

![My Build showing the equipment grid, Set I and Set II switches, selected equipment, and Find upgrades](my-build-preview.webp)

Save equipment by slot, switch weapon sets, and set a global budget or a cap for one slot. **Find upgrades** starts a Trade draft from the selected item. Use **Paste Equipped Item** to add gear without overwriting another slot.

### Trade & Appraisal: turn copied item text into a search draft

![Trade & Appraisal showing parsed affixes and tiers beside comparison settings](appraisal-preview.webp)

Choose **Try sample item**, or hover an item in PoE 2, press **Ctrl+Alt+C**, then paste here with **Ctrl+V** or **Shift+Insert**. Review affix tiers, pick the verified rolls you want, then choose **Broad** for the item class or **Exact base** when the base is confirmed. **Not sent to Trade** lists constraints the app cannot map.

Select **Copy filters**, open [official PoE 2 Trade](https://www.pathofexile.com/trade2/), and enter the criteria there. The official link does **not** apply filters automatically. Exiles Compendium does not fetch gear listings or guarantee an asking or sale price.

### Currency: view your wallet and convert amounts

![Currency showing local wallet holdings and a conversion estimate](currency-preview.webp)

Record currency balances locally and check equivalent values using the rates in your profile. This is a planning tool, not an account balance or an exchange order. Review the rate source before relying on a conversion.

### Economy Tracker: compare completed-hour currency rates

![Economy Tracker showing headline currency pairs, a rate converter, and a price history chart](economy-preview.webp)

The hosted build uses completed-hour aggregates derived from [Grinding Gear Games’ official Currency Exchange API](https://www.pathofexile.com/developer/docs/reference#currencyexchange). These are completed currency trades, not live quotes, open offers, or gear valuations. The dashboard labels the league, timestamp, and data source; stale and fictional sample data are identified separately. Applying rates to a saved wallet requires confirmation.

*Equipment and wallet previews use demo data. The Economy image shows a historical GGG completed hour: 20 Dec 2026, 05:00–06:00 UTC. It is not a live quote.*

## Backups and local use

- **Preferences & backup** exports a JSON copy of your browser profile. Keep it private and export it before moving to a different browser or switching between the hosted and local builds.
- To run locally, download or clone the repository and open `browser-build/index.html`. Keep its `assets/` directory beside it. See the [development guide](DEVELOPMENT.md) for testing, optional previews, and publishing safeguards.

## License and attribution

The code and documentation are **source-available**, not open source, under the [Exiles Compendium Source-Available License v1.0](LICENSE). The project emblem and branding have separate reuse limits under that license. See [third-party notices](NOTICE.md) for game art, data, trademarks, and font attribution.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
