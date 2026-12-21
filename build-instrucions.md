# Building the StoryWatch APK yourself

This file explains how to turn the source code into an `.apk` you can put on an Android phone, with no help from Claude. The commands are for PowerShell in VS Code, in the project folder (`d:\projektek\storyWatch\storyWatch`).

**The short version**, with a phone or emulator running and `JAVA_HOME` and `ANDROID_HOME` set:

```powershell
npm install
npm run android
```

That builds the app, installs it and starts it. The APK itself ends up here:

```
android\app\build\outputs\apk\debug\app-debug.apk
```

Everything below is the detail, and what to do when it goes wrong.

---

## 1. How the build works

StoryWatch is a web app (React + Vite) that Capacitor wraps in an Android shell. A build is three steps, and `npm run android` does all of them:

| Step | Command | What happens |
|---|---|---|
| 1 | `npx vite build --mode production` | Builds the web app into `dist/` |
| 2 | `npx cap sync android` | Copies `dist/` and the Capacitor settings into the Android project (`android/app/src/main/assets/public`, generated, never edit it) |
| 3 | `.\gradlew.bat assembleDebug --no-daemon` (run inside `android\`) | Gradle builds the APK |

`--no-daemon` is deliberate: Gradle gives its memory back when it finishes, which this 8 GB PC needs.

The app's identity, which never changes: app ID `szalamandra.storywatch`, name `StoryWatch`, version `0.1.0` (version code `1`), lowest Android version 8.0 (API 26).

---

## 2. What you need (one time)

| Tool | Needed version | On this PC |
|---|---|---|
| Node.js + npm | Node 24 or newer (Capacitor 9) | Node 26.13 |
| JDK | A recent one. Android Studio's own works | `D:\progik\androidcuccook\androidStudio\jbr` (OpenJDK 25) |
| Android SDK | Platform **37** (the app compiles against API 37), Platform-Tools (`adb`), Build-Tools | `C:\Users\Szalamandra\AppData\Local\Android\Sdk` |
| Gradle | Nothing to install. The wrapper in `android\` downloads Gradle 9.8.2 the first time (a big download) | |
| Internet | The first build downloads Gradle and the Android libraries. Later builds can work offline | |

Install the SDK pieces with **Android Studio → Settings → Languages & Frameworks → Android SDK**: tick *API 37* (shown as `android-37.0` in the SDK folder) under SDK Platforms, and *Android SDK Build-Tools*, *Platform-Tools* and *Emulator* under SDK Tools. If Gradle complains about licences, accept them once:

```powershell
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" --licenses
```

(This needs the *Command-line Tools* package from the same SDK Tools tab.)

### The two variables

`npm run android` and the helper scripts need these two **user** environment variables (Windows → Start → "Edit environment variables for your account"):

| Variable | Value on this PC |
|---|---|
| `JAVA_HOME` | `D:\progik\androidcuccook\androidStudio\jbr` |
| `ANDROID_HOME` | `C:\Users\Szalamandra\AppData\Local\Android\Sdk` |

Programs that were already open do not see a new variable: **restart VS Code** after setting them. To check:

```powershell
echo $env:JAVA_HOME
echo $env:ANDROID_HOME
& "$env:JAVA_HOME\bin\java.exe" -version
& "$env:ANDROID_HOME\platform-tools\adb.exe" version
```

Gradle finds the SDK through `ANDROID_HOME`. If you would rather not use the variable for Gradle, create `android\local.properties` with `sdk.dir=C\:\\Users\\Szalamandra\\AppData\\Local\\Android\\Sdk` (that file is ignored by git).

### First time in a fresh copy of the project

```powershell
npm install
```

The catalogue (`public\catalogue\`), the walking paths (`public\paths\`) and the addresses (`public\addresses\`) are already in the project. You do **not** need `npm run build-paths` (it downloads about 130 MB). Run `npm run build-catalogue` only if you changed a file in `content\drafts\` and want the change in the app.

---

## 3. Build the debug APK

A *debug* APK is the normal one for trying the app yourself. Gradle signs it automatically with a debug key it makes on your PC.

### A. With a phone or emulator connected (the usual way)

```powershell
npm run android
```

It checks the setup, builds, installs with `adb install -r` (keeps the app's data) and starts the app. It stops with a message if `JAVA_HOME` / `ANDROID_HOME` are missing, or if no device, or both a phone **and** an emulator, are connected.

### B. Build the APK only, no device needed

```powershell
node -e "import('./scripts/android.js').then(m => m.buildApp())"
```

This runs the same three steps as `npm run android` but skips the install. Use it instead of calling `gradlew` by hand, because it also handles the antivirus certificate problem (see section 6).

### C. By hand, step by step

```powershell
npx vite build --mode production
npx cap sync android
cd android
.\gradlew.bat assembleDebug --no-daemon --console=plain
cd ..
```

If Gradle cannot download anything and shows a certificate error, use B instead.

The first build takes several minutes. Later ones are faster. When it says `BUILD SUCCESSFUL`, the APK is at `android\app\build\outputs\apk\debug\app-debug.apk` (about 8 MB).

---

## 4. Put the APK on a phone

### Over USB (best)

1. On the phone: **Settings → About phone**, tap *Build number* 7 times to unlock Developer options. Then **Developer options → USB debugging** on.
2. Plug the phone in and accept the "Allow USB debugging?" question on the phone.
3. Check that it is seen: `& "$env:ANDROID_HOME\platform-tools\adb.exe" devices` should list it as `device`.
4. `npm run android`, or only install the APK you already built:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
```

### By copying the file

Copy `app-debug.apk` to the phone (USB cable, cloud drive, e-mail to yourself), open it in the phone's file manager and allow *Install unknown apps* for that file manager when Android asks.

The phone needs Android 8.0 or newer and an up-to-date *Android System WebView* (the map needs WebGL2).

### Same app ID, different signature

Android refuses to install over an app signed with a **different key** ("App not installed" / `INSTALL_FAILED_UPDATE_INCOMPATIBLE`). The only way is to uninstall first, and **uninstalling erases the walks on the phone**. So before switching between, say, a debug build and a release build, or a build made on another computer: open the app → **Settings → Data and backups → Export full backup**, and keep that file outside the phone. Restore it afterwards with *Restore from backup*.

---

## 5. The emulator (a virtual phone)

```powershell
npm run emulator
```

Wait for `Ready`, then about a minute more, then `npm run android`.

Start it **with this command**, not from Android Studio's Device Manager or the VS Code extension: in the automatic graphics mode it crashed as soon as the app opened on this PC. The script starts it in `swangle` mode (drawn by the processor: slower, but it works). Close Chrome and Android Studio first, the emulator needs the memory. The virtual phone here is `Medium_Phone_API_37.0`.

Stop it when you are done: `& "$env:ANDROID_HOME\platform-tools\adb.exe" emu kill`

> **Careful: `npm run test:android` erases the app's data on the device.** It is for testing, not for building. It refuses to run if a real phone is connected. Do not work around that.

---

## 6. A release APK (to give to other people)

> **Not tried in this project yet.** Everything in section 3 to 5 is how the project is built and tested every day. The release build has been set up by Capacitor's template (`minifyEnabled true` in `android\app\build.gradle`) but nobody has built or run it here. Treat the steps below as the standard Android way, and test the result on the emulator and a phone before you hand it to anyone.

A release APK is not signed by Gradle here, so you sign it yourself. The key is yours for good: if you lose it or change it, nobody can update the app from an older install without uninstalling.

### 6.1 Make a key (once)

Put it **outside** the project folder (for example `D:\keys\`). The project's `android\.gitignore` does *not* ignore `.jks` files, so a key inside the folder could end up in git.

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore D:\keys\storywatch-release.jks -alias storywatch -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password and a few details. **Write the password down and back the `.jks` file up in two places.**

### 6.2 Raise the version

In `android\app\build.gradle`, under `defaultConfig`: `versionCode` must go up by one for every release you give out (`1`, `2`, `3` …). `versionName` is the text people see (`"0.1.0"`; the same number is in `package.json`). Android will not install an APK with a *lower* `versionCode` over a newer one.

### 6.3 Build, align, sign

```powershell
npx vite build --mode production
npx cap sync android
cd android
.\gradlew.bat assembleRelease --no-daemon --console=plain
cd ..

$tools = "$env:ANDROID_HOME\build-tools\36.0.0"      # use the version you have: ls $env:ANDROID_HOME\build-tools
$out   = "android\app\build\outputs\apk\release"

& "$tools\zipalign.exe" -p -f 4 "$out\app-release-unsigned.apk" "$out\StoryWatch-aligned.apk"
& "$tools\apksigner.bat" sign --ks D:\keys\storywatch-release.jks --ks-key-alias storywatch --out "$out\StoryWatch.apk" "$out\StoryWatch-aligned.apk"
& "$tools\apksigner.bat" verify --verbose "$out\StoryWatch.apk"
```

`apksigner sign` asks for the key's password. The finished file is `android\app\build\outputs\apk\release\StoryWatch.apk`.

If `assembleRelease` stops with a certificate error (the antivirus problem in section 7), run the debug build of section 3B once, which makes `android\.gradle\truststore`, and then tell Gradle to use it before running `assembleRelease`:

```powershell
$env:GRADLE_OPTS = "-Djavax.net.ssl.trustStore=" + ((Resolve-Path android\.gradle\truststore).Path -replace '\\','/')
```

Android Studio can also do this with a window: **Build → Generate Signed App Bundle / APK…**

### 6.4 Test it before sharing

Install `StoryWatch.apk` on the emulator or a phone (uninstall the debug build first, see "Same app ID, different signature" above), and try everything that talks to Android itself:

- the **Listen** button reads aloud, also with the screen off;
- **Save / Export a backup** and **Import a walk** from a file work;
- the location button asks for permission and shows the position;
- the map, and a walk with its route, show up.

The code that calls Android (`SpeechPlugin`, `FilesPlugin`, `ReadingService` in `android\app\src\main\java\szalamandra\storywatch\`) is found by Capacitor while the app runs. A release build shrinks and renames code (R8), which can break exactly that kind of thing. If one of those buttons works in the debug APK but does nothing in the release APK, that is the cause. The fix is a keep rule in `android\app\proguard-rules.pro`, or temporarily setting `minifyEnabled false` for the release build.

### Not covered here

- **Google Play.** It wants an `.aab` (`.\gradlew.bat bundleRelease`), a store listing, and reasons for the location and background-sound permissions. See the table of open points in `docs\MILESTONE-2.md`. The map tiles come from OpenFreeMap, which has no uptime guarantee: `docs\PLAN.md` lists that as a decision before any public release.
- **iPhone.** Android only.

---

## 7. When something goes wrong

| Message or problem | What to do |
|---|---|
| `ANDROID_HOME is not set to an existing folder` (or `JAVA_HOME`) | Set the user variable (section 2), then **restart VS Code**. Or set it for one command: `$env:JAVA_HOME = "D:\progik\androidcuccook\androidStudio\jbr"` |
| `No running emulator or connected phone` | `npm run emulator` and wait for `Ready`, or plug the phone in and check `adb devices` |
| `Both a phone and an emulator are connected` | Unplug the phone, or stop the emulator: `adb emu kill` |
| Phone shows as `unauthorized` in `adb devices` | Unlock the phone and accept the USB debugging question. If it does not appear: Developer options → *Revoke USB debugging authorisations*, plug in again |
| Certificate error from Gradle (`PKIX path building failed`) | Avast (or similar) re-signs HTTPS traffic; Windows trusts it, Java does not. `npm run android` and the `buildApp()` command in section 3B handle it by making a copy of Java's list with that one certificate added (`android\.gradle\truststore`). Never turn certificate checks off |
| `ENOTEMPTY` or `EPERM` from Capacitor (`cap sync`) | A program is holding a folder inside `android\`. The project is on an exFAT drive, where that blocks deleting. Close Android Studio and anything else that has `android\` or `dist\` open, and try again |
| `SDK location not found` | `ANDROID_HOME` is missing for Gradle. Set it, or create `android\local.properties` (section 2) |
| `Failed to find Platform SDK with path: platforms;android-37` / licence not accepted | Install *API 37* in the SDK Manager (SDK Platforms tab), and run `sdkmanager --licenses` |
| Build runs out of memory, PC freezes | Close Chrome and Android Studio. Keep `--no-daemon`. Gradle's own limit is in `android\gradle.properties` (`org.gradle.jvmargs=-Xmx1536m`) |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` / `INSTALL_FAILED_VERSION_DOWNGRADE` | A build with another signature or a higher version code is installed. Export a backup, uninstall, install again (section 4) |
| The map shows only a schematic street drawing although online | On the emulator: the antivirus is re-signing the connection. Tap *Load street map* in the app |
| Emulator stops or does nothing | Read `storywatch-emulator.log` in your temp folder (`%TEMP%`). After a crash it can also be waiting for an answer in a crash-report window |
| Changes to the app do not show up on the phone | You installed an old APK. Run all three build steps again (the Vite build is step 1, it is easy to skip when building by hand) |

---

## 8. Do not

- Edit the generated files: `android\app\capacitor.build.gradle`, `android\capacitor.settings.gradle`, `android\app\src\main\assets\public`.
- Change the app ID `szalamandra.storywatch`: it would be a different app, with none of the data.
- Put the signing key (`.jks`) or its password in the project folder or in git.
- Run `npm run test:android` on a phone with walks you want to keep.
