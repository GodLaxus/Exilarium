# Rebrand and compatibility

**Exile’s Compendium** (Laxus.Dev) is the brand; **ExilesCompendium** is the
planned GitHub repository slug. The candidate expects
https://godlaxus.github.io/ExilesCompendium/ after authorized cutover.
The old Exilarium project/site has not been renamed here. The site URL path
change keeps the HTTPS browser origin; verify an existing profile and update
bookmarks. Old GitHub Pages project URLs do not automatically redirect.
See PRE-DEPLOY.md for the cutover checklist.

## Intentional legacy names

| Where | What remains and why |
|---|---|
| `index.html` and compatibility tests under `scripts/` | The `lootlens3` profile store, `lens1*` migration reads, `exilarium-dashboard-preview-v1`, and `exilarium:0.4.1-alpha:rates` stay unchanged so saved profiles, watchlists, and exchange-rate snapshots remain accessible. |
| `index.html`, `scripts/poe-ninja-*.cjs`, and related tests | Existing `exilarium-rates-v1`, `exilarium-build-v1`, and `exilarium-poe-ninja-*-v1` formats are compatibility contracts, not public branding. If present in the local Economy preview, its `exilarium-ninja-market-preview-v1` cache key is also retained. |
| `scripts/poe-ninja-relay.cjs`, `scripts/preferences-browser.py`, and `.gitignore` | Legacy environment variables are accepted as fallbacks; newly documented variables use `EXILES_COMPENDIUM_*`. Older local artifact names remain ignored so user backups are not accidentally committed. |
| `LICENSE`, `TEST-RESULTS*.txt`, and Git history | The old name/ESAL acronym identify historical records and prior permissions. Existing commits and historical test transcripts were not rewritten. |

The license's displayed copyright notice now reads **Copyright © 2026 Exile's Compendium**; Laxus.Dev remains credited as creator. ECSAL v1.0 retains the source-available terms and does not revoke earlier grants. [Third-party notices](NOTICE.md) remain separate.
