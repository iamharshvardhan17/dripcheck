#!/usr/bin/env bash
# Builds the iPhone app, opens it in a simulator and takes a picture of every screen. Needs a Mac.
#   tests/app/iphone.sh <folder for the results>
set -euo pipefail
OUT="$1"
APP_ID=com.capsulspace.app
mkdir -p "$OUT"

xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath build/ios CODE_SIGNING_ALLOWED=NO build > "$OUT/build.log" 2>&1 \
  || { grep -E "error:|fatal|FAILED" "$OUT/build.log" | sort -u | head -30; exit 1; }
echo "Built"

DEVICE=$(xcrun simctl list devices available --json | python3 -c '
import json, sys
phones = [d for os, ds in sorted(json.load(sys.stdin)["devices"].items()) if "iOS" in os for d in ds if d["name"].startswith("iPhone")]
best = [d for d in phones if d["name"] in ("iPhone 17", "iPhone 17 Pro", "iPhone 16")] or phones
print(best[-1]["udid"], best[-1]["name"])')
echo "$DEVICE"
ID=${DEVICE%% *}
xcrun simctl boot "$ID" || true
xcrun simctl bootstatus "$ID" -b > /dev/null
xcrun simctl status_bar "$ID" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 || true
xcrun simctl install "$ID" build/ios/Build/Products/Debug-iphonesimulator/App.app

shot() { xcrun simctl io "$ID" screenshot "$OUT/$1.png" > /dev/null 2>&1; echo "picture: $1"; }
xcrun simctl launch "$ID" "$APP_ID"
sleep 12; shot 01-home
n=2
for screen in 'wardrobe' 'outfit' 'outfit?mode=build' 'history' 'account' 'wardrobe?add=1'; do
  xcrun simctl openurl "$ID" "$APP_ID://open/$screen"
  sleep 5
  shot "0$n-$(echo "$screen" | tr -c 'a-z0-9\n' '-')"
  n=$((n + 1))
done
xcrun simctl ui "$ID" appearance dark; sleep 2; shot 08-dark-phone; xcrun simctl ui "$ID" appearance light

# Still running, so nothing crashed
xcrun simctl spawn "$ID" launchctl list | grep "$APP_ID" | tee "$OUT/running.txt"
xcrun simctl spawn "$ID" log show --last 3m --style compact --predicate 'process == "App"' 2>/dev/null | grep -iE "⚡️|error" | tail -60 > "$OUT/log.txt" || true
