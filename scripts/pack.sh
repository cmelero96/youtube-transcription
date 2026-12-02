#!/usr/bin/env bash
# Zips the contents of src/ for upload to the Chrome Web Store.
# The zip name carries the version from src/manifest.json.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./src/manifest.json').version")
mkdir -p dist
zip_path="dist/youtube-transcription-${version}.zip"
rm -f "$zip_path"

if command -v zip >/dev/null; then
  (cd src && zip -qr "../$zip_path" . -x '.*')
else
  # Windows: the built-in bsdtar writes a zip with forward slashes, which the
  # Chrome Web Store needs. PowerShell's Compress-Archive writes backslashes.
  (cd src && /c/Windows/System32/tar.exe -a -c -f "../$zip_path" *)
fi
echo "$zip_path"
