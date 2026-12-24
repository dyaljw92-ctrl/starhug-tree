#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build/modules
temp=$(mktemp -d "$PWD/.build/gestures.XXXXXX")
trap 'rm -rf "$temp"' EXIT
# Replace the monotonic clock with a controlled clock for synthetic hand poses.
sed 's/var clock: Double {ProcessInfo.processInfo.systemUptime}/var clock: Double = 20/' bridge/Engine.swift > "$temp/Engine.swift"
xcrun swiftc -module-cache-path "$PWD/.build/modules" -target "$(uname -m)-apple-macos12.0" \
  bridge/Hand.swift "$temp/Engine.swift" tests/main.swift -o "$temp/gestures"
"$temp/gestures"
node tests/album.cjs
