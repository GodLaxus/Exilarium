# Find My Next Upgrade

## Current public workflow

1. Open [Exiles Compendium](https://godlaxus.github.io/Exiles-Compendium/) and select a slot in **Home / My Build**. Add your item using **Paste Equipped Item** if the slot is empty.
2. Set a **Slot cap (Ex)** if that slot has its own spending limit. A blank slot cap uses the global budget when set.
3. Select **Find upgrades**. The selected equipped item and active weapon set seed the filters. Review the suggested criteria, especially the base, property ranges, and cap.
4. Use **Copy filters** and open official PoE 2 Trade. The plain official link does not apply filters or fetch listings. Enter those criteria on Trade.
5. Use the comparison and shortlist controls where available. Saving a candidate is not the same as equipping it.

**Find upgrades** can seed Trade filters for equipment beyond rings and amulets. Richer candidate comparison and protections depend on the slot and the recorded stats; do not assume full support for every archetype. Use uncapped resistances for a cap check, and verify attributes, mana sustain, and unexpected losses in game.

## Verification

- Select a weapon slot and switch Set I / Set II. The correct weapon should populate the draft without replacing the other set.
- Verify that a slot cap wins over the global budget and that a blank cap falls back to the global setting.
- Only supported constraints appear in **Copy filters**. Unmapped rolls stay visible for manual review. An official Trade result count is entered by the user, not fetched by the app.
- Reload in a test profile to check equipment and budget persistence. Export a backup before testing imports on a profile you care about.

The [Trade query notes](TRADE-QUERY-CONTRACT.md) describe historical wire-format research. The shipped Pages build is manual handoff only. No automatic search, account access, or equip action is part of this workflow.
