#!/usr/bin/env bash
set -eu
root=${1:?Pass the staged Pages directory}
source=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
test -f "$root/index.html"
module=assets/trade-link-prefill.js
marker='<script src="./assets/trade-link-prefill.js"></script>'
if [[ -f "$root/$module" ]]; then
  # Only this checked-in module may encode links. Both boolean values are valid.
  cmp -s "$root/$module" "$source/browser-build/$module"
  grep -qF "$marker" "$root/index.html"
  grep -Eqx 'const ENABLE_PREFILL_URLS = (true|false);' "$root/$module"
  grep -Fxq 'if (!ENABLE_PREFILL_URLS) return;' "$root/$module"
elif grep -qF "$marker" "$root/index.html"; then
  echo "Missing guarded Trade prefill module." >&2
  exit 1
fi
result=0
grep -rIlE --include='*.html' --include='*.js' --include='*.mjs' --include='*.cjs' --include='*.json' --include='*.webmanifest' --exclude=trade-link-prefill.js 'token[[:space:]]*\(|decodeLink|mapFromQuery|prepareTradeLink|openFilteredTrade|quickComparable' "$root" || result=$?
if [ "$result" -ne 1 ] || [ "$(find "$root" -type f -name trade-link-prefill.js ! -path "$root/$module" | wc -l)" -ne 0 ]; then
  echo "Pages guard failed (unapproved encoder or scan error)." >&2
  exit 1
fi
if ! grep -qxF 'const prefOnRelay=()=>false;' "$root/index.html"; then
  echo "The staged Pages index does not close the developer relay gate." >&2
  exit 1
fi
