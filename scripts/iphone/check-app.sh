#!/usr/bin/env bash
# Checks a built App.app, on macOS: that it is Command, for iPhone only, from
# iOS 27, in portrait, with the radar icon and the web code, its page carrying
# the content security policy, no service worker or manifest, Capacitor's
# logging off, and Capacitor leaving notifications to our own Swift.
#
#   scripts/iphone/check-app.sh path/to/App.app
set -euo pipefail

app=$1
failed=0

# same WHAT EXPECTED ACTUAL
same() {
  if [[ "$2" == "$3" ]]; then
    echo "ok: $1 is $3"
  else
    echo "::error::$1 should be '$2' but is '$3'"
    failed=1
  fi
}
info() { plutil -extract "$1" raw -o - "$app/Info.plist" 2>/dev/null || echo none; }
has() { [[ -e "$app/$1" ]] && echo present || echo absent; }
in_page() { grep -qF "$1" "$app/public/index.html" 2>/dev/null && echo present || echo absent; }
# The bundle ID it should have: appId in the repo's capacitor.config.json.
bundle_id=$(plutil -extract appId raw -o - "$(dirname "$0")/../../capacitor.config.json")
shell() { plutil -extract "$1" raw -o - "$app/capacitor.config.json" 2>/dev/null || echo none; }

same 'the name' Command "$(info CFBundleDisplayName)"
same 'the bundle ID' "$bundle_id" "$(info CFBundleIdentifier)"
same 'the minimum iOS' 27.0 "$(info MinimumOSVersion)"
same 'the number of device families' 1 "$(info UIDeviceFamily)"
same 'the device family (1 is iPhone)' 1 "$(info UIDeviceFamily.0)"
same 'the number of orientations' 1 "$(info UISupportedInterfaceOrientations)"
same 'the orientation' UIInterfaceOrientationPortrait "$(info UISupportedInterfaceOrientations.0)"
same 'the icon' AppIcon "$(info CFBundleIcons.CFBundlePrimaryIcon.CFBundleIconName)"
same 'the compiled icons and colours' present "$(has Assets.car)"
same 'the launch screen' LaunchScreen "$(info UILaunchStoryboardName)"
same 'the page' present "$(has public/index.html)"
same "the page's content security policy" present "$(in_page '<meta http-equiv="Content-Security-Policy"')"
same 'the shell configuration' present "$(has capacitor.config.json)"
same "Capacitor's logging" none "$(shell loggingBehavior)"
same "Capacitor's own notification handling (ours is Push.swift)" false "$(shell ios.handleApplicationNotifications)"
same 'the service worker' absent "$(has public/sw.js)"
same 'the web app manifest' absent "$(has public/manifest.webmanifest)"
exit "$failed"
