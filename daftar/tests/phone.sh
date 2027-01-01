#!/bin/bash
# Runs in the build with one Android emulator ready: Java tests on the device, then the test app driven like a person would.
set -euo pipefail
cd "$(dirname "$0")/.."
# When the emulator itself has died, a mark is left so the build can try again with a new one.
trap 'code=$?; if [ $code -ne 0 ] && ! timeout 20 adb shell true >/dev/null 2>&1; then touch lost-phone; fi' EXIT
adb wait-for-device
for name in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global "$name" 0; done
# A slow emulator sometimes says that its own home screen does not respond; that window must not stand over the app.
adb shell settings put global hide_error_dialogs 1; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
gradle --no-daemon connectedDebugAndroidTest assembleBeside assembleRelease
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
# The released first app, where the build could still fetch it: this one must find it on the phone.
if [ -s /tmp/first.apk ]; then adb install -r /tmp/first.apk || echo "the first app could not be installed"; fi
code=0
node tests/phone.test.cjs || code=1
SHOTS="${SHOTS:-/tmp/phone-shots}/move" node tests/phone-move.test.cjs || code=1
# The released app under its own name, signed with the test key only for this.
TOOLS=$(ls -d "${ANDROID_HOME:-/usr/local/lib/android/sdk}"/build-tools/* | sort -V | tail -1)
"$TOOLS/apksigner" sign --ks app/test.keystore --ks-pass pass:android --out /tmp/beside.apk app/build/outputs/apk/beside/app-beside-unsigned.apk
adb install -r /tmp/beside.apk
SHOTS="${SHOTS:-/tmp/phone-shots}/beside" node tests/beside.test.cjs || code=1
# The update itself: the released first app and this one, both signed here with the test key, one put over the other.
if [ -s /tmp/first.apk ]; then
  "$TOOLS/apksigner" sign --ks app/test.keystore --ks-pass pass:android --out /tmp/first-t.apk /tmp/first.apk
  "$TOOLS/apksigner" sign --ks app/test.keystore --ks-pass pass:android --out /tmp/update-t.apk app/build/outputs/apk/release/app-release-unsigned.apk
  SHOTS="${SHOTS:-/tmp/phone-shots}/update" node tests/update.test.cjs /tmp/first-t.apk /tmp/update-t.apk || code=1
fi
exit $code
