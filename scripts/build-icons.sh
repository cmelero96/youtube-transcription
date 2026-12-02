#!/usr/bin/env bash
# Renders assets/icon-master.svg into the PNG sizes that Chrome needs.
# Requires ImageMagick 7 (`magick`).
set -euo pipefail
cd "$(dirname "$0")/.."

command -v magick >/dev/null || { echo "ImageMagick (magick) is not installed." >&2; exit 1; }

mkdir -p src/icons
for size in 16 32 48 128; do
  magick -background none -density 384 assets/icon-master.svg -resize "${size}x${size}" "src/icons/icon${size}.png"
  echo "src/icons/icon${size}.png"
done
