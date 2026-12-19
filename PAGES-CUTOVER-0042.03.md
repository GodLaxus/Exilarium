# Build 0042.03: Sample-only Pages cutover

- Keep the existing repository slug and public address
  https://godlaxus.github.io/Exilarium/. The app name remains Exile's Compendium.
- Rollback reference: old public source `GodLaxus/Exilarium:main /` at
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
