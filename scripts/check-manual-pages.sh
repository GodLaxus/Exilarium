#!/usr/bin/env bash
set -eu
root=${1:?Pass the staged Pages directory}
test -f "$root/index.html"
result=0
grep -rIlE --include='*.html' --include='*.js' --include='*.mjs' --include='*.cjs' --include='*.json' --include='*.webmanifest' 'token[[:space:]]*\(|decodeLink|mapFromQuery|prepareTradeLink|openFilteredTrade|quickComparable' "$root" || result=$?
if [ "$result" -eq 0 ] && [ "${TRADE_PREFILL_REVIEW:-NO}" = YES ] &&
   test -f "$root/assets/trade-link-review.js" &&
   grep -qF '<script src="assets/trade-link-review.js"></script>' "$root/index.html"; then
  echo "WARNING: unofficial Trade prefill present; this artifact is for review only." >&2
elif [ "$result" -ne 1 ]; then
  echo "Manual-only Pages guard failed (forbidden match or scan error)." >&2
  exit 1
fi
if ! grep -qxF 'const prefOnRelay=()=>false;' "$root/index.html"; then
  echo "The staged Pages index does not close the developer relay gate." >&2
  exit 1
fi
