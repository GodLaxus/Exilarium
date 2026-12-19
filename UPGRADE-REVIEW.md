# Find My Next Upgrade · review build

## v1 release notes

- **Rings and amulets:** Upgrade mode lives inside Appraisal. Compare a replacement without overwriting the equipped item; check resistance, attribute, and item mana-regeneration constraints. Armor and weapons continue to use normal Appraisal and are next for Upgrade mode.
- **Verified on signed-in official PoE 2 Trade:** Broad Ring (Mind Spiral) and Exact Solar Amulet (Morbid Idol), in Conquerors of Wraeclast. Both displayed **Exalted Orb, Min blank, Max 40** and two separate AND groups. Ring: at least 42% increased mana regeneration and 100–180 maximum life. Amulet: at least 54% increased mana regeneration and 80–180 maximum life. Both returned listings.
- **Verified in Exiles Compendium:** Edited stat bounds and disabled groups survived the Appraisal ↔ Trade round trip. The shortlist retained the exact original Trade URL after reload and backup restore; older backups without a shortlist imported cleanly. After a fresh reload, the sample left the real profile and saved shortlist unchanged.
- Only verified constraints go into the outgoing query. This review does not certify other item archetypes, unverified official fields, or unverified stat group types.

## Try the browser build
1. Open `browser-build/index.html` in its extracted folder. Keep the `assets/` folder alongside it. This is a separate review build, not a Pages deployment.
2. Select **Try sample** for a no-write demo. Or choose **Compare an upgrade**, select **Ring 1**, **Ring 2**, or **Amulet**, and paste your equipped item with Ctrl+V after copying it in game with Ctrl+Alt+C.
3. Set **Max buyout** to 40 and select **Exalted Orb**. Expand the protections you need, then select **Edit all filters**. All controls are still the ordinary Trade editor; controls without verified mappings remain excluded.
4. Use **Copy search link** (or open the official search), then return via **Back to upgrade comparison**. Paste a candidate. Use **Save candidate** to save that exact query and URL. Selecting a candidate never edits your equipped gear.
5. In **More → Preferences → Advanced / Backup**, export a JSON backup. Shortlists travel with the corresponding profile. Previous backups load without a shortlist.

## Live acceptance
Offline tests assert the outbound query and saved URL. To check official Trade itself, use an ordinary signed-in browser:
- Select Broad and then Exact on a copied ring and amulet. On official Trade, confirm category, Exact base (only when selected), Max 40 Exalted (Min blank), and enabled verified stat filters. An unverified group stays excluded.
- Edit a bound in Trade, return to Upgrade mode, and confirm the saved or generated cap reflects the intended filter change.
- Paste a candidate, check the deltas or missing-data notice, save it, reload, and reopen the original URL. Save an export before using backup restore on a browser profile you care about.

## Limits
- Upgrade comparisons cover rings and amulets. Other items use normal Appraisal.
- Enter **uncapped** resistance totals for the actual equipped setup. Missing modifier contributions, requirements, trade prices, or equivalent-price conversions are not inferred. Mana regeneration is a measurable item stat, not a guarantee of sustain.
- Trade uses the existing verified mappings. The comparison engine cannot add IDs. No background Trade requests, account access, live market collection, or automatic equip actions.
- The review branch builds on the prior universal Trade review patch. This branch and bundle do not merge or deploy it.

## Manual handoff (follow-up review)
- **Copy filters** exports readable active filters, grouped by Type, Equipment, Requirements, Trade / Price, Miscellaneous, and stat group. Use the plain official Trade link and enter the filters there. A cap of 40 Exalted appears as **Max 40**, never as a minimum. Disabled stat groups stay in the draft but are not copied.
- The default is off. The experimental toggle is shared across Trade and Upgrade mode and resets on reload. The off path neither generates nor decodes unofficial URLs. Manual shortlist entries save the filter draft with no URL; existing backups still load and previously saved experimental URLs remain hidden until opt-in.
- This experimental format is undocumented. Local testing isn't authorization from GGG; see their [developer policy](https://www.pathofexile.com/developer/docs#available-resources) and [Terms of Use](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy). Do not treat the review build as a public release approval.
