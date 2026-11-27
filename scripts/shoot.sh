#!/usr/bin/env bash
# Screenshot pages with headless Firefox into .review/ (desktop 1440 and mobile 390).
# usage: scripts/shoot.sh [suffix] [paths...]   e.g. scripts/shoot.sh live / /404.html
# Requires the review server: python3 scripts/review_server.py 4399 &
# suffix "static" shows the static fallbacks (as with prefers-reduced-motion).
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p .review
SUFFIX=${1:-live}
shift || true
PAGES=("$@")
[ ${#PAGES[@]} -eq 0 ] && PAGES=(/ /404.html)
for pth in "${PAGES[@]}"; do
  name=$(echo "$pth" | sed 's#^/##; s#/$##; s#[/.]#_#g'); [ -z "$name" ] && name=home
  url="http://localhost:4399/__review${pth}"; [ "$SUFFIX" = "static" ] && url="http://localhost:4399/__review${pth}?nosketch"
  for size in 1440,${H_DESK:-6400} 390,${H_MOB:-9000}; do
    w=${size%,*}
    out=".review/${name}-${w}-${SUFFIX}.png"
    prof=$(mktemp -d)
    timeout 60 firefox --headless --no-remote --profile "$prof" --window-size="$size" --screenshot "$PWD/$out" "$url" >/dev/null 2>&1
    rm -rf "$prof"
    echo "$out"
  done
done
