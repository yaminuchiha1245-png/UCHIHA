#!/bin/bash
# Runs in the build with one Android emulator ready: Java tests on the device, then the test app driven like a person would.
set -euo pipefail
cd "$(dirname "$0")/.."
# When the emulator itself has died, a mark is left so the build can try again with a new one.
trap 'code=$?; if [ $code -ne 0 ] && ! timeout 20 adb shell true >/dev/null 2>&1; then touch lost-phone; fi' EXIT
adb wait-for-device
for name in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global "$name" 0; done
gradle --no-daemon connectedDebugAndroidTest
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
node tests/phone.test.cjs
