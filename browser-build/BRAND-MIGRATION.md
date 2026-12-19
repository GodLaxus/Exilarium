# Rebrand and compatibility

**Exiles Compendium** (Laxus.Dev) is the display name; **exiles-compendium**
is the repository and URL slug. The manual cutover targets
https://godlaxus.github.io/exiles-compendium/. Before the rename, the CI
artifact still identifies the existing repository path. A path-only change on
the same HTTPS origin should preserve browser profiles; verify and export a
backup first. The previous Exilarium Pages URL will not automatically redirect.
See [the cutover checklist](https://github.com/GodLaxus/exiles-compendium/blob/main/PAGES-CUTOVER-0042.03.md#repository-rename-checklist).

## Intentional legacy names

| Where | What remains and why |
|---|---|
| `index.html` and compatibility tests under `scripts/` | The `lootlens3` profile store, `lens1*` migration reads, `exilarium-dashboard-preview-v1`, and `exilarium:0.4.1-alpha:rates` stay unchanged so saved profiles, watchlists, and exchange-rate snapshots remain accessible. |
| `index.html`, `scripts/poe-ninja-*.cjs`, and related tests | Existing `exilarium-rates-v1`, `exilarium-build-v1`, and `exilarium-poe-ninja-*-v1` formats are compatibility contracts, not public branding. The GGG adapter also uses the existing renderer envelope internally, while the official hosted snapshot and Actions cache identifiers stay unchanged. If present in the local Economy preview, its `exilarium-ninja-market-preview-v1` cache key is also retained. |
| `scripts/poe-ninja-relay.cjs`, `scripts/preferences-browser.py`, and `.gitignore` | Legacy environment variables are accepted as fallbacks; newly documented variables use `EXILES_COMPENDIUM_*`. Older local artifact names remain ignored so user backups are not accidentally committed. |
| `LICENSE`, `TEST-RESULTS*.txt`, and Git history | The old name/ESAL acronym identify historical records and prior permissions. Existing commits and historical test transcripts were not rewritten. |

The license's displayed copyright notice now reads **Copyright © 2026 Exiles Compendium**; Laxus.Dev remains credited as creator. ECSAL v1.0 retains the source-available terms and does not revoke earlier grants. [Third-party notices](NOTICE.md) remain separate.
