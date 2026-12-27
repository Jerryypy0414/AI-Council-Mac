#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .work/rooms Resources/Rooms
mode="${1:-preview}"
shift || true
if [[ $# == 0 ]]; then set -- oak sakura riviera orbit nocturne alpine; fi
for room in "$@"; do
  case "$room" in oak|sakura|riviera|orbit|nocturne|alpine) ;; *) exit 2;; esac
  case "$mode" in
    preview) export COUNCIL_WIDTH=1080 COUNCIL_SAMPLES=4 COUNCIL_IMAGE="$PWD/.work/rooms/$room.jpg" ;;
    render) export COUNCIL_WIDTH=3240 COUNCIL_SAMPLES=24 COUNCIL_IMAGE="${COUNCIL_OUTPUT:-$PWD/Resources/Rooms}/$room.jpg" ;;
    *) exit 2 ;;
  esac
  export COUNCIL_ROOM="$room"
  log=".work/rooms/$room-$mode.log"
  nice -n 10 "${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b -t 6 --factory-startup --python-exit-code 1 --python Tools/room.py > "$log" 2>&1 || { tail -18 "$log"; exit 1; }
  grep -E '^Time:|^Saved:' "$log"
done
