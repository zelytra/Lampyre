#!/usr/bin/env bash
# Builds the models of the game and puts them in the web app: see blender/README.md.
#
#   bash blender/build.sh                  every model
#   bash blender/build.sh explorers        only these
#   bash blender/build.sh pictures         the pictures of the menus, some two minutes
#   bash blender/build.sh explorers --keep also writes blender/out/explorers.blend, to look inside
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
models="$here/../webapp/src/scene/models"
raw=$(mktemp -d)
trap 'rm -rf "$raw"' EXIT

# Blender talks a lot: only what it says of the models is worth reading, unless it fails.
if ! LAMPYRE_RAW="$raw" blender --background --factory-startup --python-exit-code 1 \
  --python "$here/build.py" -- "$@" >"$raw/log" 2>&1; then
  cat "$raw/log" >&2
  exit 1
fi
grep '^model' "$raw/log" || true

transform() { npx --yes @gltf-transform/cli@4.5.1 "$@" >/dev/null; }

mkdir -p "$models"
for picture in "$raw"/*.webp; do
  [ -e "$picture" ] || continue
  cp "$picture" "$models/"
  echo "$(basename "$picture"): $(($(wc -c <"$picture") / 1000)) kB"
done
if [ -d "$raw/pictures" ]; then
  mkdir -p "$models/../../pictures"
  cp "$raw"/pictures/*.webp "$models/../../pictures/"
fi
for file in "$raw"/*.glb; do
  [ -e "$file" ] || continue
  name=$(basename "$file")
  transform resample "$file" "$raw/$name.tmp.glb"
  # Smaller numbers, and no decoder: the site's security policy refuses WebAssembly.
  transform quantize "$raw/$name.tmp.glb" "$models/$name" --quantize-normal 8 --quantize-color 12
  echo "$name: $(($(gzip -9c "$models/$name" | wc -c) / 1000)) kB once compressed"
done
