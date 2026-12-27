#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
if [[ $# -gt 0 ]]; then cd "$1"; else cd "$here/../../../dist"; fi
shasum -a 256 -c SHA256SUMS.txt
work="$(mktemp -d)"
cleanup_portable_test() {
  if [[ -d "$work" && -f "$work/.test-owned" ]]; then rm -rf "$work"; fi
}
trap cleanup_portable_test EXIT
touch "$work/.test-owned"
ditto -xk AI-Council-macOS-arm64.zip "$work/测试 Mac"
app="$work/测试 Mac/AI Council.app"
exe="$app/Contents/MacOS/AI Council"
codesign --verify --deep --strict --verbose=2 "$app"
[[ "$(lipo -archs "$exe")" == arm64 ]]
"$exe" --check-installation
swiftc -swift-version 5 -parse-as-library "$here/WebKitBoot.swift" -o "$work/BootTest"
"$work/BootTest" "$app/Contents/Resources/Site"
