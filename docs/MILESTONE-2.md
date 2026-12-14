# Milestone 2: Android, library, Listen, backup

How Milestone 2 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer.

> **Status, 2026-12-14:** M2a is done and checked on the emulator (Android 17, WebView 145): all 13 device tests pass, and the screenshots were looked at. It waits for the user to try it. M2b, M2c and M2d have not started. Nothing has been checked on a real phone.

**Learned on the emulator**
- The WebView follows the phone's dark and light setting by itself. No native code is needed for it.
- Hungarian voices are listed but not installed on a fresh phone. `SpeechPlugin` reports that as `installed: false`, and Listen (M2c) must use it.
- A setting changed within seconds of a power cut can be lost. A normal restart, or a power cut a minute later, keeps it.
- On this PC the emulator's WebView rejects some connections to the map server because of the certificate, most likely Avast's HTTPS scanning. The app then shows the schematic map, and `Load street map` works.

**Decisions:** app ID `szalamandra.storywatch`; tests on the emulator only for now; a pause after M2a.

## M2a: Android app

**Packages:** `@capacitor/core`, `@capacitor/android`, `@capacitor/app` (Back button), dev `@capacitor/cli`. All 9.x.

**Build**
1. `capacitor.config.json` (ID, name `Storywatch`, `webDir: dist`, dark WebView background). Then `npx cap add android`, which creates `android/`.
2. **Manifest and resources:** cloud backup and device transfer off; only the internet permission; launcher icon as a vector drawn from `public/favicon.svg`; plain dark launch screen instead of Capacitor's picture.
   - The launch screen is always dark, even if you chose Light. That needs no extra plugin, and dark users never see a light flash.
3. **`src/platform/android.js`**, the only file that talks to Capacitor:
   - System bar icons follow the resolved theme. Called from the layout effect in `useAppearance()` (`src/theme/appearance.js`).
   - Back closes Settings, then the open panel, then minimises the app. It never ends a walk. Wired in `src/app/App.jsx`.
4. **Check on the emulator:** edges and cut-outs (`env(safe-area-inset-*)` is already in `app.css`), source links opening in the browser, and whether `System` follows the phone live. If Android does not pass that change to the WebView, forward it from `MainActivity`.
5. **Two small native classes** in `android/app/src/main/java/szalamandra/storywatch/`, tried from a test script only. No buttons appear for them yet.

| Class | Does | Why not a published plugin |
|---|---|---|
| `SpeechPlugin.java` | List voices (offline or not, installed or not), speak, stop, report end/stop/error, open voice installation | The community plugin's Capacitor 9 support is an open issue. Capgo's works on 9 but does not say if a voice is installed, reports nothing on stop, and has no install link |
| `FilesPlugin.java` | Android's "Save as" dialog; write and read one private safety copy | `capacitor-save-as` (0.2.0) loads the data the same way, but does not shorten the old file when overwriting, which could corrupt a backup |

   The manifest also needs a `<queries>` entry for `TTS_SERVICE`; without it Android 11+ hides the voices.

**Scripts:** `npm run android` (build, install, start) and `npm run test:android` (`tests/android/`, Playwright's Android support on the emulator).

**Dropped from the old plan:** Capacitor Preferences. `localStorage` gives the right first paint, and the safety copy in M2d covers loss.

**Done when**
- App starts on the emulator with the street map, so WebGL2 works there
- Dark on first start; Light survives force-stop and emulator restart; System follows `adb shell cmd uimode night yes|no`
- Ten theme switches with a stop open keep stop, camera and one route
- Back works in every state; English and Hungarian fit the screen; airplane mode shows the schematic map
- Speech, file open and Save as each work once from the test script
- Screenshots in both themes checked
- `CLAUDE.md`, `docs/PLAN.md` updated; new skill `verify-android`

---

## M2b: Import and library

**Packages:** `zod`, `idb`, dev `fake-indexeddb`. Location uses the browser's own API; Capacitor already connects it to Android's permission, so no plugin.

| Area | Work |
|---|---|
| `src/formats/walk.js` | Zod schema for the contract in `docs/PLAN.md` section 4. Errors name the stop, language and field in both languages. Detects swapped coordinates. Unknown fields warn; newer versions are rejected |
| `scripts/check-walk.js` | `npm run check-walk file.json`, also used by the `draft-walk` skill. Writes the JSON Schema to `docs/` |
| `src/library/` | `libraryStore`: IndexedDB stores `stops`, `walks`, `meta`. Shared stops stored once, imported text (`base`) apart from local edits (`overrides`) |
| Import | Choose file → errors or preview (stops, languages, sources, new/update/identical, possible duplicates) → Save or Save as copy. Nothing is stored before Save |
| Library | Panel with your walks and the sample walk (always labelled as sample). Open and delete |
| Stops and stories | Stop list panel; story language setting (same as app, English, Hungarian); labelled fallback for a missing translation |
| Location | Button asks for permission on first tap; dot with accuracy ring; recenter; stops when the app is in the background. Position is never stored or sent by the app |

**Existing code to change**
- `src/map/MapView.jsx` assumes one fixed walk. Pins, route and view must change with the walk while the single map stays mounted.
- `composeStyle()` (`src/map/composeStyle.js`), `walkTotals()` and `walkBounds()` (`src/map/walkMath.js`) must accept a walk without route geometry: no line, no distance.
- `walkReducer` (`src/app/walkState.js`) gains the new panels. `App.jsx` takes the walk from the library instead of importing the sample.
- The location dot is a marker like the pins, not a map layer, so theme switches cannot drop it.

**Moved later, because nothing would use it yet**
- The `Add to my suggestions` tick goes to M3 with the planner. The field is stored now so backups do not change.
- The screen for conflicting local edits waits for an editor. The rule itself (a reimport keeps your edits) is built and tested now.

**Done when:** a broken file lists its errors and saves nothing; two walks share one stop; a local edit survives reimport; denied location leaves the walk usable; the library survives an app restart and works in airplane mode.

---

## M2c: Listen

- `src/speech/`: split text into sentences, choose a voice, play and stop. In the desktop browser it uses the browser's own speech.
- Voice choice: language of the **text shown**, installed offline voice first, online voice second and labelled. Never an English voice for Hungarian text.
- No suitable voice: Listen is disabled, says why, and offers to install voices.
- Button on stops and on `About this walk`. Stops on closing, changing stop or language, and leaving the app. Continues through a theme change.

**Done when:** unit tests cover voice choice and splitting; on the emulator both languages speak, also in airplane mode once the Hungarian voice is downloaded; without that voice the explanation appears.

---

## M2d: Backup and restore

- `src/formats/backup.js`: the format in `docs/PLAN.md` section 5, reusing the walk schema, with migrations by version and a saved example file for each version.
- Settings gets **Data and backups**: export (Save as) and restore (choose → check → preview with date and counts → confirm → replace).
- Restore replaces everything in one database transaction. Restored preferences are stored in that transaction and applied after it, so a crash in between cannot lose them.
- After each library change the app updates its private safety copy. If the library is unexpectedly empty at start, it offers to recover from it.
- The share-sheet fallback is dropped: Android always has the Save as dialog. iOS will need it later.

**Done when:** export → uninstall → install → restore → restart in airplane mode brings back shared stops, edits, route, both languages and preferences; a corrupt, newer or inconsistent file, or a failure midway, changes nothing; overwriting a longer backup with a shorter one gives a valid file.

---

## Verification

Each part ends with `npm test`, `npm run test:e2e`, `npm run build`, the `verify-app` skill, `npm run test:android`, and a look at the screenshots. Location is faked with `adb emu geo fix`, offline with airplane mode.

**The emulator cannot prove these. They stay open until a real phone is used:**
- Legibility in daylight and after dark, and touch feel
- The voices installed on your phone, and GPS while walking
- Backup to a USB drive (the emulator's SD card stands in)
- Older Android versions; this emulator runs only the newest

**Risks**

| Risk | Answer |
|---|---|
| Emulator too slow with 8 GB | Free memory first; otherwise phone over USB |
| Map fails in the emulator's WebView | Try the emulator's other graphics modes, then judge on a phone before changing code |
| Google Play may require its new location button for apps targeting Android 17 | Check before a store release, not now |

**Sources:** [Emulator acceleration](https://developer.android.com/studio/run/emulator-acceleration) · [Capacitor 9](https://capacitorjs.com/docs/updating/9-0) · [System bars](https://capacitorjs.com/docs/apis/system-bars) · [App plugin](https://capacitorjs.com/docs/apis/app) · [Android speech](https://developer.android.com/reference/android/speech/tts/TextToSpeech) · [Community speech plugin issues](https://github.com/capacitor-community/text-to-speech/issues) · [Capgo speech](https://github.com/Cap-go/capacitor-speech-synthesis) · [Capacitor storage](https://capacitorjs.com/docs/guides/storage)
