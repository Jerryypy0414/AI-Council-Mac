#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .work/vistas Resources/Vistas
if [[ $# == 0 ]]; then set -- orbit sakura oak nocturne alpine riviera garden; fi
render_vista() {
  local log=".work/vistas/$1-$2.log"
  COUNCIL_ROOM="$1" COUNCIL_VISTA="$2" COUNCIL_SAMPLES="$3" nice -n 12 \
    "${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b -t 6 --factory-startup --python-exit-code 1 --python Tools/room.py > "$log" 2>&1 || { tail -20 "$log"; exit 1; }
  grep -E '^Time:|^Saved:' "$log"
}
for scene in "$@"; do
  case "$scene" in
    orbit|sakura|riviera|alpine|nocturne|oak) render_vista "$scene" mask 8;;
    garden) for season in spring summer autumn winter; do render_vista sakura "$season" 24; done;;
    *) exit 2;;
  esac
done
