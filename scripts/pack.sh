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
  # Git Bash on Windows has no zip; PowerShell does.
  powershell.exe -NoProfile -Command "Compress-Archive -Path 'src/*' -DestinationPath '$zip_path'"
fi
echo "$zip_path"
