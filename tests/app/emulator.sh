#!/usr/bin/env bash
# Starts an Android phone without a window, on a Linux machine with KVM.
#   tests/app/emulator.sh "system-images;android-35;google_apis;x86_64"
set -euo pipefail
IMAGE="$1"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
export ANDROID_AVD_HOME="$HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"

yes 2>/dev/null | sdkmanager --licenses >/dev/null || true
sdkmanager emulator platform-tools "$IMAGE" >/dev/null
echo no | avdmanager create avd --force --name phone --package "$IMAGE" --device pixel_7 >/dev/null
printf 'hw.keyboard=no\nhw.camera.back=emulated\nhw.camera.front=none\ndisk.dataPartition.size=4G\n' >> "$ANDROID_AVD_HOME/phone.avd/config.ini"

nohup emulator -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics \
  -gpu swiftshader_indirect -memory 4096 -cores 4 -camera-back emulated > emulator.log 2>&1 &

timeout 300 adb wait-for-device
timeout 600 bash -c 'until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 2; done'
sleep 10 # the home screen settles
adb shell getprop ro.build.fingerprint
