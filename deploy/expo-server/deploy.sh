#!/usr/bin/env bash
# Serves one commit of the app from the Expo server (deploy/expo-server/README.md).
#
#   it-tools-expo-deploy [ref]     ref defaults to green; a branch, a tag or a commit
#
# Installed as /usr/local/sbin/it-tools-expo-deploy and run as root on the server. It
# fetches the repo's mirror, unpacks the commit into a release folder of its own,
# installs the app's dependencies there, points `current` at it and restarts the
# server. Then it asks the server for the iOS bundle, the way Expo Go does, which builds
# it before a phone asks and proves the commit bundles. If the server has not answered,
# or the bundle fails, `current` goes back to the release before, so a deploy that fails
# leaves the old app serving.

set -euo pipefail

ROOT=/opt/it-tools-expo
MIRROR=$ROOT/repo.git
RELEASES=$ROOT/releases
CURRENT=$ROOT/current
KEEP=3
SERVER=http://127.0.0.1:8081
STATUS_WAIT_S=60
BUNDLE_WAIT_S=600

as_app() { runuser -u it-tools -- "$@"; }
say() { printf 'it-tools-expo-deploy: %s\n' "$*"; }

if [[ $(id -u) -ne 0 ]]; then
  say "run as root"
  exit 1
fi

# One deploy at a time: the timer deploys, and one run by hand waits for it.
exec 9>/run/lock/it-tools-expo-deploy.lock
if ! flock -n 9; then
  say "waiting for the deploy already running"
  flock 9
fi

ref=${1:-green}

as_app git --git-dir="$MIRROR" fetch --quiet --prune
sha=$(as_app git --git-dir="$MIRROR" rev-parse --verify --quiet "$ref^{commit}") || {
  say "no commit named $ref"
  exit 1
}
release=$RELEASES/$sha
# -e, not -f: on the first deploy `current` doesn't exist yet, and -f would name it
# anyway, as if it were a release to go back to.
previous=$(readlink -e "$CURRENT" 2>/dev/null || true)

if [[ $previous == "$release" ]]; then
  say "$sha is already serving"
  exit 0
fi

if [[ ! -d $release ]]; then
  say "building $sha"
  partial=$release.partial
  rm -rf "$partial"
  as_app mkdir -p "$partial"
  as_app git --git-dir="$MIRROR" archive "$sha" | as_app tar -x -C "$partial"
  (
    cd "$partial"
    as_app npm ci --no-audit --no-fund
  )
  mv "$partial" "$release"
fi

point_at() {
  ln -sfn "$1" "$CURRENT.next"
  mv -T "$CURRENT.next" "$CURRENT"
  systemctl restart it-tools-expo
}

running() {
  local waited=0
  until [[ $(curl --silent --max-time 2 "$SERVER/status" || true) == "packager-status:running" ]]; do
    if ((waited >= STATUS_WAIT_S)); then return 1; fi
    sleep 2
    waited=$((waited + 2))
  done
}

# The bundle Expo Go would load: the manifest's launch asset, asked for on loopback,
# since the manifest names the server's LAN address.
bundle_url() {
  curl --silent --fail --max-time 30 \
    -H 'expo-platform: ios' -H 'accept: application/expo+json,application/json' \
    "$SERVER/" |
    node -e '
      let body = "";
      process.stdin.on("data", (d) => (body += d)).on("end", () => {
        const url = new URL(JSON.parse(body).launchAsset.url);
        url.protocol = "http:";
        url.host = new URL(process.argv[1]).host;
        process.stdout.write(url.href);
      });
    ' "$SERVER"
}

bundle() {
  local url
  url=$(bundle_url) || {
    say "the server gave no iOS manifest"
    return 1
  }
  say "building the iOS bundle"
  curl --silent --fail --max-time "$BUNDLE_WAIT_S" --output /dev/null "$url" || {
    say "the iOS bundle failed"
    return 1
  }
}

serves() { running && bundle; }

say "serving $sha"
point_at "$release"
if ! serves; then
  say "$sha is not serving the app"
  journalctl -u it-tools-expo --since "-10min" --no-pager | tail -n 40
  if [[ -n $previous && -d $previous ]]; then
    say "going back to $(basename "$previous")"
    point_at "$previous"
    serves || say "the release before is not serving either"
  fi
  exit 1
fi

# Keep the newest few releases for going back by hand, never the one serving.
serving=$(readlink -f "$CURRENT")
mapfile -t old < <(
  find "$RELEASES" -mindepth 1 -maxdepth 1 -type d ! -name '*.partial' -printf '%T@ %p\n' |
    sort -rn | cut -d' ' -f2- | tail -n +$((KEEP + 1))
)
for dir in "${old[@]}"; do
  [[ $dir == "$serving" ]] || rm -rf "$dir"
done

say "done: $sha"
