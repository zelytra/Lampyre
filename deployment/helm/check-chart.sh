#!/usr/bin/env bash
# Renders the chart and reads the manifests back: `helm lint` says that it renders, not what.
set -euo pipefail
cd "$(dirname "$0")"

helm lint --strict lampyre
rendered=$(helm template lampyre lampyre --set image.tag=abc123)

failed=0
expect() {
  local what=$1 count=$2 pattern=$3 found
  found=$(grep -cE -- "$pattern" <<<"$rendered" || true)
  if [ "$found" -ne "$count" ]; then
    echo "FAIL $what: expected $count, found $found"
    failed=1
  else
    echo "ok   $what"
  fi
}

expect 'both images carry the deployed commit' 2 'image: "ghcr.io/zelytra/lampyre-(backend|webapp):abc123"'
expect 'no pod runs as root' 2 'runAsNonRoot: true'
expect 'no container can write to its image' 2 'readOnlyRootFilesystem: true'
expect 'the game server is never doubled during an update' 1 'strategy: \{ type: Recreate \}'
expect 'the games are kept on a volume' 1 'claimName: lampyre-games'
expect 'that volume is asked for' 1 'kind: PersistentVolumeClaim'
expect 'the game server writes them there' 1 'name: LAMPYRE_SAVE, value: /data/games.json'
expect 'staging is not indexed' 1 'X-Robots-Tag "noindex'
expect 'health is not public' 0 'path: /health$'
expect 'the staging domain is served' 1 'host: "not.subterra.zelytra.fr"'
exit "$failed"
