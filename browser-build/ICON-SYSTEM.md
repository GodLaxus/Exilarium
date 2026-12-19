# Exile's Compendium icon system

## Component

The standalone page uses a small local sprite generated from `assets/icons.json`.
The plain-JavaScript equivalent of the UI component is:

```js
Icon({ name: 'weapon', size: 24, variant: 'outline' })
Icon({ name: 'divine', size: 32, variant: 'art', priority: true })
```

Supported sizes are 16, 20, 24, and 32 CSS pixels. The typed registry includes
outline, solid, duotone, and framed artwork variants. Unknown names use the
fragment symbol. The component returns decorative, nonfocusable markup;
the surrounding control supplies an accessible label. Use the existing
icon identifiers for navigation, dashboard cards and slots instead of
adding an inline SVG. The brand emblem and data charts are not UI glyphs.

Each symbol uses a 24×24 grid and a 1.65 px rounded stroke. Compact navigation
renders at 16 px with 44×44 px or larger controls. Desktop shows full captions
and a separate Planned pill; the scrollable mobile bar uses short captions
and keeps Planned in the accessible name. Focus and active treatments are
visible without changing navigation semantics.

## Snapshot artwork first

Reference ingestion lives in `scripts/art-reference.cjs`, shared by the
launcher and by the generated standalone page. It accepts documented
`icon` or `image` fields on PoE Ninja market rows or metadata. Exact stable
currency identity and exact item name plus known base avoid category-art
mismatches. Conflicting primary images do not get guessed. The loader
accepts only HTTPS paths below `assets.poe.ninja/poe2/items/` or
`web.poecdn.com/gen/image/`, with a known raster extension, no URL
credentials, query, fragment, or unknown hosts. Requests use no referrer.
A normal cross-origin image element does not need an API CORS grant;
network denial, CSP/CORP/CORS-like blocking, invalid files, and offline
mode are handled as failures.

A bounded local cache stores URL references and public item identity only.
It does not cache game-image files, modify v3 data, or poll a market endpoint.
The three core URLs in currency-art-references.json are compiled into
standalone HTML as defaults. No pricing request or metadata file fetch runs
on first visit. Manual art-only imports can override them without touching
prices, timestamps, or wallet data. A full market snapshot can also supply
matching provider artwork.

No game art is downloaded by the build or included in the archive. The
only checked-in binaries are the original Compendium fallbacks and brand
assets. Keep the [Fan Content & Third-Party Art Notice](NOTICE.md) with
the runtime references.

## Regenerate and verify

- `python3 scripts/build-icons.py` embeds the sprite and the three core WebPs.
- `python3 scripts/build-icons.py --check` detects stale generated HTML.
- Optional `--rebuild-art` regenerates original 64px WebPs using Pillow and
  Playwright Chromium. Set `CHROMIUM_PATH` if using a custom browser binary.
- `npm run lint`, `npm run build`, and `npm test` cover compatibility,
  responsive navigation, and the icon/asset smoke test.
- Optional `COMPENDIUM_ICON_SCREENSHOTS=/path/to/output` with
  `python3 scripts/icons-browser.py` captures the four 390px review views.

No game automation, external font request, profile schema change, or new
production deployment is part of this change. Third-party image requests
occur only when loaded snapshot metadata supplies an allowed image reference.
