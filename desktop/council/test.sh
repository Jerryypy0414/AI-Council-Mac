#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .work
tmp="$(mktemp -d "$PWD/.work/test-XXXXXX")"
python3 -u Tests/http_fixture.py > "$tmp/http.log" 2>&1 &
server=$!
cleanup_contract_tests() {
  kill "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
  rm -f "$tmp/http.log"
  rmdir "$tmp"
}
trap cleanup_contract_tests EXIT
swiftc -swift-version 5 -typecheck Sources/*.swift
common=(Sources/{Accounts,Agents,ClientDirectory,ClientProfile,AgentProtocol,OpenCodeLink,Bridge,Store,Transport,Standby,Models}.swift)
swiftc -swift-version 5 "${common[@]}" Tests/Integration.swift Tests/AgentClients.swift Tests/OpenCodeLinkTests.swift -o .work/Integration
swiftc -swift-version 5 "${common[@]}" Tests/ConnectionHost.swift -o .work/ConnectionHost
url="$(head -1 "$tmp/http.log" | cut -d' ' -f1)"
[[ "$url" == http://127.0.0.1:* ]]
.work/Integration "$url"
cd ../../ui
npm run typecheck
COUNCIL_TEST_URL="$url" npm test
cd ../desktop/council
