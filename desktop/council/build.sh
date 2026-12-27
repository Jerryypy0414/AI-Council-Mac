#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
target="${1:-build}"
case "$target" in
  build|install|portable) title="AI Council"; identifier=local.aicouncil.mac;;
  check) title="Council Check"; identifier=local.aicouncil.mac.check;;
  *) echo "Usage: ./build.sh [build|install|check|portable]" >&2; exit 2;;
esac
if [[ "$(uname -s)" != Darwin || "$(uname -m)" != arm64 ]]; then
  echo "Build AI Council on Apple silicon using a native arm64 terminal." >&2
  exit 2
fi
mkdir -p .work
if [[ ! -x ../../ui/node_modules/.bin/vite ]]; then (cd ../../ui && npm ci --ignore-scripts --no-fund --no-audit); fi
node Tools/icon.cjs
iconutil -c icns .work/Council.iconset -o .work/Council.icns
(cd ../../ui && node_modules/.bin/vite build --config vite.council.ts)
app="$PWD/.work/$title.app"
if [[ "$target" == portable ]]; then
  mkdir -p "$PWD/../../dist"
  archive="$PWD/../../dist/AI-Council-macOS-arm64.zip"
  staging="$(mktemp -d "$PWD/.work/portable-XXXXXX")"
  app="$staging/$title.app"
fi
contents="$app/Contents"
mkdir -p "$contents"/{MacOS,Resources/Site}
cp Resources/Info.plist "$contents/"
if [[ "$target" == check ]]; then
  plutil -replace CFBundleIdentifier -string "$identifier" "$contents/Info.plist"
  for k in CFBundleExecutable CFBundleName CFBundleDisplayName; do plutil -replace "$k" -string "$title" "$contents/Info.plist"; done
fi
cp .work/Council.icns Resources/{deepseek.yml,ConnectQwen.command} ../../LICENSE "$contents/Resources/"
cp Resources/index.html .work/Site/{council.js,council.css} "$contents/Resources/Site/"
mkdir -p "$contents/Resources/Site/rooms"
cp Resources/Rooms/{oak,sakura,riviera,alpine,nocturne,orbit}.jpg "$contents/Resources/Site/rooms/"
mkdir -p "$contents/Resources/Site/vistas"
cp Resources/Vistas/{oak,sakura,riviera,alpine,nocturne,orbit}.png Resources/Vistas/sakura-{spring,summer,autumn,winter}.jpg "$contents/Resources/Site/vistas/"
node Tools/licenses.cjs > "$contents/Resources/Notices.txt"
# A published artifact must always be compiled from this checkout. Local
# builds can reuse a binary until the source tree or build flags change.
binary=".work/AI-Council-arm64"
if [[ "$target" == portable || ! -x "$binary" || "build.sh" -nt "$binary" || -n "$(find Sources -name '*.swift' -newer "$binary" -print -quit)" ]]; then
  swiftc -O -swift-version 5 -module-name Council -target arm64-apple-macosx14.0 Sources/*.swift -o "$binary"
fi
cp "$binary" "$contents/MacOS/$title"
[[ "$(lipo -archs "$contents/MacOS/$title")" == arm64 ]]
codesign --force --sign - "$app"
codesign --verify --strict --deep "$app"
if [[ "$target" == portable ]]; then
  python3 Tools/release.py "$app" "$staging/distribution.zip"
  mv -f "$staging/distribution.zip" "$archive"
  (cd "$(dirname "$archive")" && shasum -a 256 "$(basename "$archive")" > SHA256SUMS.txt)
  # Only the temporary app assembled in the fresh staging directory is removed.
  if [[ "$staging" == "$PWD"/.work/portable-* && "$app" == "$staging/$title.app" ]]; then
    rm -rf "$app"
    rmdir "$staging"
  fi
  echo "$archive"
  exit 0
fi
if [[ "$target" == install ]]; then
  dest="$HOME/Applications/$title.app"
  mkdir -p "$HOME/Applications"
  if [[ -e "$dest" ]]; then
    if [[ -L "$dest" || "$(plutil -extract CFBundleIdentifier raw "$dest/Contents/Info.plist")" != "$identifier" ]]; then
      echo "Another app already uses this name." >&2; exit 1
    fi
    if pgrep -f "^$dest/Contents/MacOS/$title( |$)" >/dev/null; then echo "Quit AI Council before installing." >&2; exit 1; fi
  fi
  stage="$(mktemp -d "$HOME/Applications/.council-XXXXXXXX")"
  cp -cR "$app" "$stage/$title.app" || ditto "$app" "$stage/$title.app"
  codesign --verify --deep --strict "$stage/$title.app"
  if [[ -e "$dest" ]]; then mv "$dest" "$stage/Previous.app"; fi
  if ! mv "$stage/$title.app" "$dest"; then
    if [[ -e "$stage/Previous.app" ]]; then mv "$stage/Previous.app" "$dest"; fi
    exit 1
  fi
  if [[ -d "$stage/Previous.app" ]]; then
    mv "$stage/Previous.app" ".work/Previous-$(date +%s).app"
  fi
  rmdir "$stage"
  app="$dest"
fi
"$app/Contents/MacOS/$title" --check-installation
echo "$app"
