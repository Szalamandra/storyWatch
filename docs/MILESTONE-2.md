# Milestone 2: Android, library, Listen, backup

How Milestone 2 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer.

> **Status, 2026-12-14:** All four parts are built and checked in a desktop browser and on the emulator (Android 17). Nothing has been checked on a real phone yet: see [Phone checklist](#phone-checklist). The first real walk is a draft and waits for the user's review.

**Learned on the emulator**
- The WebView follows the phone's dark and light setting by itself. No native code is needed for it.
- Hungarian voices are listed but not installed on a fresh phone. `SpeechPlugin` reports that as `installed: false`, and Listen (M2c) must use it.
- A setting changed within seconds of a power cut can be lost. A normal restart, or a power cut a minute later, keeps it.
- On this PC the emulator's WebView rejects some connections to the map server because of the certificate, most likely Avast's HTTPS scanning. The app then shows the schematic map, and `Load street map` works.

- The same certificate problem blocks the online Hungarian voice and voice downloads there. **Hungarian has never been heard from this app**; it needs a real phone.
- Sound in the background works on Android 17 with a foreground service, also in its strictest test mode (`cmd audio set-enable-hardening throw`), although the voice belongs to another app.

**Decisions:** app ID `szalamandra.storywatch`; tests on the emulator, the user checks on a phone later; reading goes on with the screen off and in other apps until another app makes sound.

## M2a: Android app

**Packages:** `@capacitor/core`, `@capacitor/android`, `@capacitor/app` (Back button), dev `@capacitor/cli`. All 9.x.

**Build**
1. `capacitor.config.json` (ID, name `StoryWatch`, `webDir: dist`, dark WebView background). Then `npx cap add android`, which creates `android/`.
2. **Manifest and resources:** cloud backup and device transfer off; only the internet permission; launcher icon and dark launch screen with the StoryWatch logo instead of Capacitor's pictures.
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

**Packages:** `zod`, `idb`, dev `fake-indexeddb`.

| Where | What |
|---|---|
| `src/formats/walk.js` | The walk format. Errors name the stop, language and field; swapped coordinates have their own message. Unknown fields warn, newer versions are refused |
| `npm run check-walk <file>` | The same check without the app. It also checks stops files. With `-- --schema` it writes `docs/walk.schema.json` and `docs/stops.schema.json` |
| `src/library/libraryStore.js` | IndexedDB: `stops`, `walks`, `meta`. A shared stop is stored once. Imported text (`base`) is apart from local edits (`overrides`) |
| `src/library/importPlan.js` | Works out what an import would change. The preview shows this plan and `Save` stores it, so they cannot differ |
| `src/components/Library.jsx`, `Import.jsx` | My walks; errors or preview; `Save`, `Update` or `Save as copy`. Nothing is stored before that |
| `src/i18n/story.js` | Picks the text of a story. A missing translation shows the other language and says so. (It first had a setting for the language of the stories, apart from the app's; that was removed in M5, see the end of `MILESTONE-5.md`.) |
| `src/map/useLocation.js`, `locationMarker.js` | Asks on the first tap. The position is never stored or sent by the app, and GPS rests while the app is in the background |

**Worth knowing**
- The map moves when it gets another walk object, so an unchanged walk must stay the same object (`withOpenWalk` in `useLibrary.js`).
- MapLibre's own location button switches itself off after one refusal and has no Hungarian, so the app has a small one. The dot is a marker, not a layer, so theme switches cannot drop it.
- Deleting a walk also deletes the stops no other walk uses.

**Changing the stops of a walk** (added later, on request; in the `Stops` panel)

| Button | Does |
|---|---|
| `New stop` | Move the map under a fixed pin, or use the location button, then write the text in one language. The stop is a draft without sources |
| `Import stops` | Reads a stops file or the stops of a walk file. You tick which ones, and choose their place in the walk |
| `Choose from my walks` | Reuses a stop of another walk. Shown only if there is one |
| `Change order or remove` | Shows arrows and `Remove` under every stop. Each tap is saved at once |
| `Remove` | Takes a stop out of the walk. A stop no other walk uses is deleted. A walk keeps at least one stop |

- `src/library/walkStops.js` works out the change, and `saveImport()` stores it, as for an import.
- The sample walk is part of the app and cannot be changed. The panel says so.
- Importing the walk's file again keeps the added stops (`addedStopIds`). A stop of the file that you removed comes back.
- The route line does not change. If it misses a stop by more than 75 m, the walk says so. Real routes to added stops come with M3.
- While you write a new stop on a phone, the form takes the whole height. With the keyboard open, half the screen is not enough.
- `Edit text` at the end of a stop opens its texts in both languages. A language is complete or empty, as in a walk file. `Back to the original text` undoes edits of an imported language; a translation you added has no original.
- Edits are stored in `overrides`, only the texts that differ. So importing the file again cannot undo them, and the preview says that they stay. The order works the same way with `ownOrder`.
- After a new order, the route line still follows the old one, and the walk says so.
- Not built: changing the place, kind, minutes or sources of a saved stop.

**Left for M3:** the `Add to my suggestions` tick (the field is already stored), merging possible duplicates, and a screen that shows your text beside a changed imported text. The rule that a reimport keeps your edits is built and tested.

**First real walk:** `content/drafts/kv-tunnel-to-vermezo.json`, from the Tunnel to Vérmező, 4 stops, all `draft`. It is not built into the app; import it.

---

## M2c: Listen

| Where | What |
|---|---|
| `src/speech/` | Splits text into sentences, chooses the voice, starts and stops. `browserSpeech.js` is the desktop version |
| `SpeechPlugin.java` | Voices, reading, audio focus. Another app's sound or a call ends reading; a short notification sound does not |
| `ReadingService.java` | The foreground service that Android requires for sound in the background, and its notification with `Stop`. Runs only while reading |

- The voice matches the language of the **text shown**: installed first, then online and labelled. Never an English voice for Hungarian. Without a voice, Listen is off and says why. `Install voices` appears whenever no installed voice fits.
- All sentences go to Android at once, so reading does not need the web page.
- Reading ends on Stop, on closing the card, and on changing stop, walk or story language. A theme change does not end it.

---

## M2d: Backup and restore

| Where | What |
|---|---|
| `src/formats/backup.js` | The format in `docs/PLAN.md` section 5. Also checks that every stop of a walk is there and that the counts match |
| `libraryStore.restore()` | Replaces everything in one transaction. Then the app starts again, behind the loading page |
| `src/library/safetyCopy.js` | A private second copy, updated after every change. If the library is empty at start but the copy has walks, the app offers them |
| `src/components/Backup.jsx` | `Data and backups` in Settings |

- Preferences live in `localStorage`, outside the transaction. So they are stored with the library as `newPreferences` and applied at the next start. A crash in between cannot lose them.
- Deleting all walks yourself empties the safety copy too, so the app does not offer them then.
- The safety copy goes when the app is uninstalled. Only an exported backup survives that.
- Before changing the format, read the skill `change-backup-format`. `tests/fixtures/backup-v1.json` must always restore.

---

## Phone checklist

**Put the app on the phone**
1. On the phone: Settings → About phone → tap `Build number` seven times. Then Settings → Developer options → switch on `USB debugging`. Names differ a little between makers.
2. Close the emulator. Connect the phone by USB and accept the question on its screen.
3. In a VS Code terminal run `npm run android`. Running it again later updates the app and keeps your walks. Uninstalling deletes them.
4. Copy `content/drafts/kv-tunnel-to-vermezo.json` to the phone's `Download` folder. In the app: `My walks` → `Import a walk`.

`npm run test:android` erases the app's data. It refuses to run while a real phone is connected.

**At home**
- [ ] The map appears, and text and buttons are a good size
- [ ] English is read aloud, also in airplane mode
- [ ] Hungarian is read aloud. If Listen mentions an online voice, use `Install voices` and try again in airplane mode
- [ ] Reading goes on with the screen off and in another app. It stops for a video and a phone call, but not for a short message sound
- [ ] Export a backup to a USB drive or a cloud folder. Uninstall, install, restore, disconnect the drive, restart

**Outside**
- [ ] Map, pins and route are readable in sunlight and after dark
- [ ] Buttons are easy to tap while walking
- [ ] The location dot is in the right place, and battery use is acceptable
- [ ] Reading goes on for several minutes with the phone in a pocket

- [ ] Add a stop where you stand: `Stops` → `New stop` → location button → `Put it here`. The pin is at the right place, and the keyboard does not cover the field you write in

**Facts to check along the draft walk**
- [ ] Stop 1: where to stand safely to see the tunnel's west gate, its terrace and the iron railing
- [ ] Stop 2: the Déryné statue is there and has a guitar. The district is planning to renovate Horváth-kert, perhaps by spring 2027, so paths may be closed
- [ ] Stop 3: the statue niches, the doorway with columns and the copper tower roof can be seen from the street
- [ ] Stop 4: what can be seen from Attila út, and the coffin-shaped memorial at the northern end of Vérmező
- [ ] The church's enlargement: the parish says 1940, others 1943 or 1944. The text names the disagreement. The Metropolitan Library's article may settle it, but could only be opened by a person: https://cimlap.blog.hu/posztok/fovarosi/2022/10/30/a_templom_amit_eltoltak

---

## Verification

Each part ends with `npm test`, `npm run test:e2e`, `npm run build`, the `verify-app` skill, `npm run test:android`, and a look at the screenshots. Location is faked with `adb emu geo fix`, offline with airplane mode.

**The emulator cannot prove** daylight legibility, touch feel, the voices on your phone, GPS while walking, USB drives, or older Android versions. They are on the phone checklist.

**Risks**

| Risk | Answer |
|---|---|
| Emulator too slow with 8 GB | Free memory first; otherwise phone over USB |
| Map fails in the emulator's WebView | Try the emulator's other graphics modes, then judge on a phone before changing code |
| Some phone makers stop apps in the background | Only the phone can show it; on the checklist |
| Google Play asks for reasons for location and background sound, and may require its new location button for apps targeting Android 17 | Check before a store release, not now |

**Sources:** [Emulator acceleration](https://developer.android.com/studio/run/emulator-acceleration) · [Capacitor 9](https://capacitorjs.com/docs/updating/9-0) · [System bars](https://capacitorjs.com/docs/apis/system-bars) · [App plugin](https://capacitorjs.com/docs/apis/app) · [Android speech](https://developer.android.com/reference/android/speech/tts/TextToSpeech) · [Community speech plugin issues](https://github.com/capacitor-community/text-to-speech/issues) · [Capgo speech](https://github.com/Cap-go/capacitor-speech-synthesis) · [Capacitor storage](https://capacitorjs.com/docs/guides/storage)
