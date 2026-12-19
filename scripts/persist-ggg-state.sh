#!/usr/bin/env bash
# Runs on GitHub Actions only after both affirmative gates. Writes the one
# allowlisted branch; it never writes the code branch or checks state files out.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != 'true' || -z "${COMPENDIUM_DEFAULT_BRANCH_REF:-}" || "${GITHUB_REF:-}" != "$COMPENDIUM_DEFAULT_BRANCH_REF" ]]; then
  echo 'GGG state persistence is restricted to the default-branch Actions workflow.' >&2
  exit 1
fi
node -e 'if (!require("./scripts/ggg-market.cjs").config(process.env).allowed) process.exit(1)'
: "${RUNNER_TEMP:?}"
ref=refs/heads/compendium-ggg-state
temp="$(mktemp -d "$RUNNER_TEMP/market-state.XXXXXX")"
trap 'rm -rf "$temp"' EXIT
base=''
rc=0
git ls-remote --exit-code origin "$ref" >"$temp/remote" || rc=$?
case "$rc" in
  0)
    git fetch --no-tags origin "$ref"
    base="$(git rev-parse FETCH_HEAD)"
    git show "$base:ggg-state-v1.json" >"$temp/prior.json"
    ;;
  2) ;;
  *) echo 'Unable to read prior market state; refusing to overwrite it.' >&2; exit "$rc";;
esac
node scripts/ggg-market.cjs "$temp/prior.json" "$temp/state.json" "$temp/public.json"
blob="$(git hash-object -w "$temp/state.json")"
tree="$(printf '100644 blob %s\tggg-state-v1.json\n' "$blob" | git mktree)"
if [[ -z "$base" ]] || [[ "$(git rev-parse "$base^{tree}")" != "$tree" ]]; then
  export GIT_AUTHOR_NAME='Compendium Market Publisher' GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
  export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
  parents=()
  if [[ -n "$base" ]]; then parents=(-p "$base"); fi
  commit="$(git commit-tree "$tree" "${parents[@]}" -m 'Update normalized GGG Currency Exchange state')"
  git push origin "$commit:$ref"
fi
mv "$temp/public.json" "$RUNNER_TEMP/compendium-ggg-public.json"
