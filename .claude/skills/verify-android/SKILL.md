---
name: verify-android
description: Build Storywatch for Android, install it on the emulator or a connected phone, run the device tests and look at the screenshots. Use after a change to android/, src/platform/, the Back button, system bars, speech, files, or before saying an Android change is done.
---

# Verify Storywatch on Android

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

The tests erase the app's data on the device. If a real phone is connected, ask first.

1. Free memory. This PC has 8 GB. Ask the user to close Chrome and Android Studio; do not close their programs yourself.
2. Start the emulator in the background if `adb devices` is empty:
   `"$ANDROID_HOME/emulator/emulator" -avd Medium_Phone_API_37.0 -no-snapshot-save`
   Wait until `adb shell getprop sys.boot_completed` prints `1`. If it stops with a hypervisor message, Windows Hypervisor Platform is off or Windows was not restarted after turning it on.
3. Run `npm run test:android`. Set `SKIP_BUILD=1` to repeat it without rebuilding.
4. Look at every `screenshots/android-*.png`. Check the clock and battery icons against the header, the gesture bar against the panel, and the route against the streets.
5. Run `npm run android` to put the normal build back. The test build exposes the map to the tests.
6. Stop the emulator if you started it: `adb emu kill`.

## If something fails

- **`JAVA_HOME` or `ANDROID_HOME` not set:** they are user variables. Programs that were already open do not see them. Restart VS Code, or set them for the one command.
- **Certificate error from Gradle:** see `trustStoreForScannedHttps()` in `scripts/android.js`. Never turn certificate checks off.
- **`ENOTEMPTY` or `EPERM` from Capacitor:** a program is holding folders in `android/`. The project is on an exFAT drive, where that blocks deleting. The dev server already ignores `android/`.

## Report

Say what ran and its results. The emulator never proves daylight legibility, touch feel, the voices on a real phone, GPS while walking, USB drives or older Android versions. List those as open.
