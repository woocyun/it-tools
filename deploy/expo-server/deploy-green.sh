#!/usr/bin/env bash
# Serves `green` from the Expo server when it moves (deploy/expo-server/README.md).
# Installed as /usr/local/sbin/it-tools-expo-deploy-green and run every minute by
# it-tools-expo-deploy-green.timer, as root on the server.
#
# CI moves `green` to a commit on main once every job has passed on it. This acts once
# per commit `green` names, deployed or not, so a commit that fails isn't tried again
# every minute. Try a failed commit again with `it-tools-expo-deploy green`.

set -euo pipefail

ROOT=/opt/it-tools-expo
MIRROR=$ROOT/repo.git
CURRENT=$ROOT/current
STATE=${STATE_DIRECTORY:-/var/lib/it-tools-expo-deploy}
LAST=$STATE/last-green
DEPLOY=/usr/local/sbin/it-tools-expo-deploy

as_app() { runuser -u it-tools -- "$@"; }
say() { printf 'it-tools-expo-deploy-green: %s\n' "$*"; }

if [[ $(id -u) -ne 0 ]]; then
  say "run as root"
  exit 1
fi

as_app git --git-dir="$MIRROR" fetch --quiet --prune
sha=$(as_app git --git-dir="$MIRROR" rev-parse --verify --quiet "green^{commit}") || {
  say "no green branch yet"
  exit 0
}

last=$(cat "$LAST" 2>/dev/null || true)
if [[ $sha == "$last" ]]; then
  exit 0
fi

mkdir -p "$STATE"
serving=$(basename "$(readlink -e "$CURRENT" 2>/dev/null || true)")
if [[ $sha == "$serving" ]]; then
  printf '%s\n' "$sha" >"$LAST"
  exit 0
fi

say "green is $sha"
printf '%s\n' "$sha" >"$LAST"
"$DEPLOY" "$sha"
