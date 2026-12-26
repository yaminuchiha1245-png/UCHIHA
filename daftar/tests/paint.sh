#!/bin/bash
# One emulator, one way of painting: how much of each page on the glass is not what the page holds. FLAGS go to the phone's web engine.
set -euo pipefail
cd "$(dirname "$0")/.."
adb wait-for-device
if [ -n "${FLAGS:-}" ]; then adb shell "echo '_ $FLAGS' > /data/local/tmp/webview-command-line && chmod 644 /data/local/tmp/webview-command-line && cat /data/local/tmp/webview-command-line"; fi
gradle --no-daemon -q assembleDebug
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
node tests/paint.cjs
