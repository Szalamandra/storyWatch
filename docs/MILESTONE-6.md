# Milestone 6: a release

How Milestone 6 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer.

> **Status, 2026-12-23:** Planned, being built.

## Context

Milestones 1 to 5 are built. The next step is a release that other people can install. Your decisions:

- **Channel:** a signed APK that you hand out, from a GitHub Release. Not Google Play, so none of Play's forms.
- **Content:** the stops of the app go out as they are: drafts, visibly marked.
- **Web page:** GitHub Pages of the repo, with the download, how to install, and the privacy note. You publish it; source control stays yours.
- **Map:** OpenFreeMap stays. The schematic and the saved map of a walk already cover an outage.

Until now the app could only be built as a debug APK. Debug and release builds are signed with different keys, so a release cannot be installed over the debug build on your phone without uninstalling it, and **uninstalling deletes the walks**. That is why the first release on your phone goes through a backup (see [M6e](#m6e-docsreleasemd-your-steps)).

## M6a: Development and release side by side

- Debug builds get the app ID `szalamandra.storywatch.dev` and the name `StoryWatch dev`. The release keeps `szalamandra.storywatch`. Your own walks then live in the release app, and `npm run android` and `npm run test:android` never touch them.
- The activity stays `szalamandra.storywatch.MainActivity`, so the scripts start it by its full name.
- `npm run test:android` still refuses to run while a real phone is connected.

## M6b: A signed release build

- **The key.** `npm run release-key` runs Java's `keytool` in your terminal. It asks for a password and a name, and puts the key and a `release.properties` file in `%USERPROFILE%\.storywatch\`, outside the repo. Back the key up: without it no update can be installed, only an uninstall, which deletes walks.
- **`npm run release`** builds the app, signs it with that key and puts it in `release/StoryWatch-<version>.apk`. It stops with a clear message if the key is missing.
- Gradle reads the key only when `release.properties` exists, so debug builds and tests work without it.
- **No shrinking (R8).** The native code is three small classes and Capacitor, which finds its plugins by name; shrinking could break them only in the release, for very little size. The APK is mostly the web files. Without it the device tests on the debug build also cover the release code.
- **One version.** `version` in `package.json` is the only place to change it. Gradle takes `versionName` from it, and `versionCode` = major × 10000 + minor × 100 + patch. The first release is `1.0.0`.

## M6c: What the app says about itself

- **User-Agent:** `StoryWatch/<version> (+<web page>)`. Wikimedia's API policy and OpenFreeMap both ask for an app name and a contact. `npm run release` checks that it matches `package.json`.
- **Settings → About:** the version, a link to the web page, and the software licences. An APK is a binary distribution, so MapLibre GL JS (BSD-3) and the others must come with their notices. `npm run build` writes `licences.txt` from the licence files of the production dependencies, with AndroidX (Apache 2.0) added. The OpenStreetMap, EU-DEM and Wikipedia credits stay as they are.

## M6d: The web page

`site/index.html`, one page in English and Hungarian, in the app's colours with the logo:

- what StoryWatch is;
- the download, a link to the latest GitHub Release;
- how to install: allow "install unknown apps"; Play Protect may warn;
- updates keep your walks, uninstalling deletes them, so export a backup first;
- the privacy note;
- credits and licences.

**The privacy note** says only what the code does:

- no account, no analytics, no ads;
- everything is stored on the phone;
- the position stays in memory and is never stored or sent;
- Wikipedia gets only the point under the pin, rounded to about 10 m, and only after a tap;
- OpenFreeMap serves the map and Wikipedia the articles, so both see the phone's internet address, as any website does;
- backups are files you save yourself.

`.github/workflows/pages.yml` publishes `site/` with GitHub's own Pages actions. You push it and turn Pages on (Settings → Pages → Source: GitHub Actions). On a free account Pages needs a public repo.

## M6e: `docs/RELEASE.md`, your steps

1. Make the key once and back it up, in two places, one of them off the PC.
2. Raise the version in `package.json` and the User-Agent, run the checks, run `npm run release`.
3. Upload the APK to a GitHub Release; the page's download link follows.
4. **The first time on your phone:** in the old debug app, Settings → `Export full backup`, uninstall, install the release, `Restore from backup`. After that, updates install over it and keep the walks.

## Risks, checked during the build

- **Android developer verification:** Google is bringing in a rule that apps installed outside Play on certified phones must come from verified developers, country by country. The current state for Hungary goes into RELEASE.md.
- Whether Capacitor 9 needs more for a release build than a signing config.

## Files

| File | What |
|---|---|
| `android/app/build.gradle`, `android/app/src/debug/res/values/strings.xml` (new) | `.dev` for debug, signing from `release.properties`, the version from `package.json`, no shrinking |
| `scripts/android.js`, `scripts/release.js` (new), `scripts/release-key.js` (new), `package.json` | The debug app ID; the release build and the key |
| `tests/android/device.js`, `tests/android/app.spec.js` | The `.dev` app ID |
| `capacitor.config.json` | The User-Agent |
| `scripts/licences.js` (new) | `licences.txt` |
| `src/components/Settings.jsx`, `src/i18n/strings.js` | About: version, web page, licences |
| `site/index.html` (new), `.github/workflows/pages.yml` (new) | The web page |
| `docs/RELEASE.md` (new), `docs/PLAN.md`, `CLAUDE.md`, `.gitignore`, `.claude/skills/verify-android/SKILL.md` | Docs and rules |

## Checks

- `npm test`: the version code from a version; the User-Agent check; `licences.txt` has every production dependency.
- `npm run test:e2e`: Settings shows the version and opens the licences, in both languages.
- `npm run test:android`: all device tests pass on `szalamandra.storywatch.dev`.
- The release on the emulator, signed with a throw-away test key (never yours): it installs beside the dev app, starts, shows the map or the schematic, reads aloud and saves a backup file, with no crash in the log; `apksigner` accepts it.
- `site/index.html` in Edge, in both themes and 360 px wide.

### Results, 2026-12-23

- `npm test`: 185 passed, among them the new `tests/unit/release.test.js`.
- `npm run test:e2e`: 90 passed, 7 skipped (the live map). New: `tests/e2e/about.spec.js`.
- `npm run release` with a throw-away key: built, signed and checked (app ID, 1.0.0 = 10000, not debuggable, signature).
- On the emulator, installing the release next to the old debug app failed with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, as expected: that is why the first install on the phone goes through a backup.
- After uninstalling that old app, the release installed beside `StoryWatch dev`: version 1.0.0 (10000), not debuggable, no crash. It showed the start panel with the stops of the app and the schematic (the antivirus problem, `net_error -202`), slowly, with 0.3 GB free on the PC. Then the test release was uninstalled and the test-signed APK deleted.
- `npm run test:android` on `szalamandra.storywatch.dev`: 9 passed, 18 timed out. The PC had 0.5 GB of 7.9 GB free and every step took seconds (a page 21 s, a single element 14 s). The app ID works: erasing, starting and finding the app passed. To repeat with Chrome and Edge closed.
- Found on the way, older than this milestone: on Android the map's sprite (its small icons) fails. `throughSavedMap()` makes `saved://https://tiles.openfreemap.org/sprites/…`, and the browser's URL parser reads `https` as a host and drops the colon: `saved://https//tiles…`. To fix in `src/map/offlineMap.js`.

## Phone checklist

- [ ] In the old app: `Export full backup`, and keep the file somewhere off the phone too
- [ ] Uninstall the old app, install `StoryWatch-1.0.0.apk`. Did Android or Play Protect warn? What did it say?
- [ ] `Restore from backup`: your walks, your edits, the checked stops and the settings are back
- [ ] Settings → About: the version, the web page and the licences open
- [ ] `npm run android` now installs `StoryWatch dev` beside it, with its own empty library
- [ ] Later, an update with a higher version installs over the release and keeps everything
