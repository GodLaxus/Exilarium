# Build 0042.03: Pages cutover

> Historical migration record, not a deployment instruction. The current public URL is [Exiles Compendium](https://godlaxus.github.io/Exiles-Compendium/).

## Historical sample-only rollout

This record applies to the previous sample-only deployment. **Do not rerun it
against the GGG-backed site.** Use the [repository rename checklist](#repository-rename-checklist)
for the current cutover.

- Keep the existing repository slug and public address
  https://godlaxus.github.io/Exilarium/. The project and Pages kept the same slug for that rollout.
- Historical rollback reference (prior sample-only cutover): old public source `GodLaxus/Exilarium:main /` at
  `509ee0f233f6d898a86c8ab431133973809550f4`. Do not force-push main during
  cutover or rollback.
- This integration preserves history on both sides: `main` and
  `release/0042.03-hold` (`718b4c6`). The conflict resolution retains the
  current maintained app and tests under `browser-build/`, browser-only
  Appraisal, the removed header shortcut, the newer documentation, and
  Laxus.Dev attribution. Use a merge commit, not a squash or rebase, to keep
  `718b4c6` an ancestor of main.
- Verify green checks on the integration branch before changing hosting. Do
  not merge while Pages still points to main's root; this build has no
  root-level entry point. Switch **Settings → Pages → Source** to **GitHub
  Actions**. This can briefly interrupt the public site.
- Leave all provider data and reuse settings unset or off, including
  `GGG_DATA_PUBLICATION_APPROVED`, `GGG_DATA_REUSE_REFERENCE`, and any
  legacy PoE Ninja publication variable. Never set these for this cutover.
  Allow Pages deployment only for the intended sample-only run.
- After the integration PR is merged, first dispatch the Pages workflow on
  **main** with `PAGES_DEPLOY_AUTHORIZED` unset. The collector and deploy
  steps must skip. The staged artifact contains the allowlisted browser
  output, an inline fictional sample, and no provider snapshot or
  private artwork binaries. Set only `PAGES_DEPLOY_AUTHORIZED=YES` for the
  intended **main** dispatch, verify the collector skips again, and unset
  it once deployment succeeds.
- Smoke-test desktop and 390px at the existing URL. Verify the About
  revision is the first 12 hex characters of the deployed main commit,
  all Economy sections render without another click, the sample is marked
  fictional, images decode or fail closed without broken icons, and the
  same-origin profile store is not reset. Do not test wallet mutation on
  an existing player profile. If the cutover fails and cannot be fixed
  promptly, restore a known-good deployment or a rollback branch based
  on the recorded old source without rewriting main.

## Repository rename checklist

The repository rename is a separate manual cutover. A code-only merge keeps
the currently configured Pages site and hourly processing active. Staging
resolves social URLs from the runner repository; app assets, manifest, and the
market snapshot use relative paths. Neither GitHub Pages gate nor the
Currency Exchange source, cache, or approval changes in this PR.

1. **GitHub Settings → General → Repository name.** Before renaming, export a
   profile backup from **More → Preferences** and record the latest successful
   Pages run and completed-hour timestamp. Verify **Settings → Pages → Source**
   is **GitHub Actions**. Rename to `exiles-compendium` only when ready to
   cut over the public address. GitHub [redirects repository links but not
   Pages project URLs](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).
   If the old Pages URL must remain reachable without interruption, defer the
   rename and plan a stable custom domain separately.
2. **Update your local Git remote.** From your clone run
   `git remote set-url origin https://github.com/GodLaxus/exiles-compendium.git`
   and verify with `git fetch origin`.
3. **Verify Pages and the next hourly run.** Check
   [the new site](https://godlaxus.github.io/exiles-compendium/) and
   [Pages workflow](https://github.com/GodLaxus/exiles-compendium/actions/workflows/pages-economy.yml).
   Keep `MARKET_SCHEDULE_ENABLED=YES` and all existing GGG approval settings;
   leave `PAGES_DEPLOY_AUTHORIZED=NO` for the scheduled release. The next
   scheduled run (normally at minute 17 UTC, possibly delayed) should
   collect, stage, and deploy on `main`. Confirm the About revision, GGG
   observation advances, the non-affiliation notice and icons render, and
   the relative manifest and `market/ggg-currency-v1.json` return 200 under
   the new path. Reopen a saved profile on the same HTTPS origin. Update
   bookmarks and the GitHub About website link; the public GGG contact URL
   can also be updated to the renamed project's Issues page. Do not use a
   sample-only dispatch to verify the cutover or override the live feed.

If the new Pages site does not serve immediately, check the scheduled job and
Pages source before changing any gate. Do not assume undoing a rename restores
the previous deployment or that a path change moves browser storage across
hosts.
