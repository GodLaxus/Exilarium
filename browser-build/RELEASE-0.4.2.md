# 0.4.2-alpha · Build 0042.03 — development notes

**HOLD.** These are development notes, not a public release announcement.

- Wallet-first Preferences, with native-currency balances, the converter, and a local profile picker. Budget, manual rates, build controls, and backup tools start collapsed.
- Explicit Save profile action for new profiles or renames. Existing data remains isolated per profile.
- Optional, cached PoE Ninja exchange snapshot via localhost. Live prices are opt-in; standalone manual rates and native-currency trades do not depend on the launcher.
- Profile schema v3, recovery safeguards, locked hero, horizontal navigation, green/bronze shortcut palette, stat-query IDs, cap semantics, and Undo stay intact.

Local browser tests covered full restart, isolated legacy backup import, corrupt-data recovery, profile changes, manual fallback, native budgets, and the trade handoff. See [TEST-RESULTS.txt](TEST-RESULTS.txt) and [AUDIT.md](AUDIT.md) for scope and evidence. The original unusual modifier-reset investigation and public distribution review remain outstanding. No 0.4.3-alpha or 0.5.0-alpha gate is lifted.
