# GGG Currency Exchange · data source rules · 0042.03 HOLD

The checked-in starter is fictional and the automatic market feed is off.
The authorized collector reads GGG's documented public PoE 2 Currency
Exchange API in CI. It normalizes only direct pair observations for one
configured league and only Exalted, Chaos and Divine Orbs; the collector
uses aggregate reported totals, not the live exchange, listings, or a
guessed midpoint. **Quote units per base unit = quote-side traded volume
divided by base-side traded volume** for the observed completed hour.
A missing direct pair is never triangulated. A direct Chaos/Divine pair can
be shown without enough data to create a wallet conversion to Exalted.
Last-good data can be stale; acquisition attempts do not become prices or
new history dates.

The staged market/ggg-currency-v1.json is served on the app's own origin.
Public Pages does not request provider prices directly. The existing Economy layout
renders completed UTC hour and league, the observed pair-volume ratio, and only
actual historical points and comparable changes. No current-hour price,
last individual fill, inferred cross-rate or interpolated value is presented
as an observation. Viewing stays separate from applying wallet rates, which
requires a fresh complete pair set, matching league and explicit confirmation.
An explicit user import remains separate from an automatic snapshot; no stale
or other-league rates are used to fill gaps. The fictional sample and PoE
Ninja link stay available. Unique-item prices are not collected by the Pages
workflow. Backward storage keys and retired currency reads remain intact.
