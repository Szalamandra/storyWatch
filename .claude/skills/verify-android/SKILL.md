---
name: verify-android
description: Build StoryWatch for Android, install it on the emulator or a connected phone, run the device tests and look at the screenshots. Use after a change to android/, src/platform/, the Back button, system bars, speech, files, or before saying an Android change is done.
---

# Verify StoryWatch on Android

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

The tests erase the app's data on the device. They refuse to run while a real phone is connected; do not work around that.

1. Free memory. This PC has 8 GB. Ask the user to close Chrome and Android Studio; do not close their programs yourself.
2. If `adb devices` is empty, run `npm run emulator` and wait for `Ready`, then another minute. Do not start the emulator in its automatic graphics mode: it crashed here as soon as the app opened.
3. Run `npm run test:android`. Set `SKIP_BUILD=1` to repeat it without rebuilding.
4. Look at every `screenshots/android-*.png`. Check the clock and battery icons against the header, the gesture bar against the panel, and the route against the streets.
   The tests and `npm run android` use the debug app, `szalamandra.storywatch.dev` (`StoryWatch dev`). The release app, `szalamandra.storywatch`, is never touched by them.
5. Run `npm run android` to put the normal build back. The test build exposes the map to the tests.
6. Stop the emulator if you started it: `adb emu kill`.

## A test release

After a change to signing, versions or `scripts/release.js`: make a throw-away key with `makeKey({ folder: <scratchpad>/test-key, password, dname: 'CN=Test' })` from `scripts/release-key.js`, set `STORYWATCH_RELEASE_PROPERTIES` to its `release.properties`, and run `npm run release`. Never use or touch the user's key in `%USERPROFILE%\.storywatch\`. Install the APK on the emulator beside the dev app (`adb install -r`), start it (`am start -n szalamandra.storywatch/.MainActivity`), take a screenshot, check `logcat -b crash`, then uninstall it again: a later release signed with the user's key would not install over it. Delete `release/` afterwards, so no test-signed APK is left to upload.

## If something fails

- **`JAVA_HOME` or `ANDROID_HOME` not set:** they are user variables. Programs that were already open do not see them. Restart VS Code, or set them for the one command.
- **Certificate error from Gradle:** see `trustStoreForScannedHttps()` in `scripts/android.js`. Never turn certificate checks off.
- **`ENOTEMPTY` or `EPERM` from Capacitor:** a program is holding folders in `android/`. The project is on an exFAT drive, where that blocks deleting. The dev server already ignores `android/` and `dist-e2e/`.
- **Emulator stops or does nothing:** read `storywatch-emulator.log` in the temp folder. After a crash it can also wait for an answer in a crash report window.
- **Schematic map although online:** look for `net_error -202` in `adb logcat`. The PC's antivirus is re-signing the connection. The tests press `Load street map` for this reason.
- **An online voice does not speak:** the same antivirus problem. The emulator cannot test Hungarian speech.
- **The page seems always light:** Playwright pretends light mode by default. `openPage()` in `tests/android/device.js` switches that off.
- **Text not found in another app:** Playwright cannot follow a link into another app. Use `findOnScreen()`.

## Report

Say what ran and its results. The emulator never proves daylight legibility, touch feel, the voices on a real phone, GPS while walking, USB drives or older Android versions. List those as open.
