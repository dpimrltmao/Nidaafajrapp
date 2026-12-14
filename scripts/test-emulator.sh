#!/usr/bin/env bash
# For a new CI emulator only. Never install a debug build over a tester's Play installation.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$(adb get-serialno)" == emulator-* ]]
adb shell getprop | grep -E "\[ro\.(boot|kernel)\.qemu\]..\[1\]"
app=com.nidaa.fajr
apk=android/app/build/outputs/apk/debug/app-debug.apk
runner=$app.test/androidx.test.runner.AndroidJUnitRunner
trap 'adb logcat -d -s NidaaAlarm AndroidRuntime' EXIT
run_tests() {
    adb shell am instrument -w -e disposableEmulator true "$@" "$runner" | tee device-tests.txt
    grep -Eq '^OK \([0-9]+ tests?\)' device-tests.txt
}
grant_permissions() {
    adb shell appops set "$app" SCHEDULE_EXACT_ALARM allow
    adb shell appops set "$app" USE_FULL_SCREEN_INTENT allow
    adb shell pm grant "$app" android.permission.POST_NOTIFICATIONS
    adb shell pm grant "$app" android.permission.ACCESS_COARSE_LOCATION
}

echo "Fresh install, approximate location, scheduling and audio"
adb install "$apk"
adb install android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
grant_permissions
adb shell appops set "$app" android:mock_location allow
adb shell cmd location set-location-enabled true
run_tests -e notClass "$app.UpgradeRecoveryTest"

echo "Upgrade rehearsal from the Alpha source with a legacy GPS label and voice"
adb uninstall "$app"
adb install "qa-baseline/$apk"
grant_permissions
run_tests -e class "$app.UpgradeRecoveryTest" -e phase seed
adb install -r "$apk"
sleep 5
run_tests -e class "$app.UpgradeRecoveryTest" -e phase upgrade

echo "Reboot recovery before reopening the app"
adb reboot
sleep 5
timeout 120 adb wait-for-device
timeout 120 bash -c 'until adb shell getprop sys.boot_completed | grep -q 1; do sleep 2; done'
sleep 15
run_tests -e class "$app.UpgradeRecoveryTest" -e phase reboot

echo "Screen off and keyguard locked, full-screen access granted"
adb shell locksettings set-disabled false
adb shell settings put secure lock_screen_lock_after_timeout 0
adb shell input keyevent KEYCODE_SLEEP
sleep 4
run_tests -e class "$app.FastFajrPlaybackTest" -e locked true
