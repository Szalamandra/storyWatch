# StoryWatch: project plan, and first milestone

> **Status, 2026-12-13:** Milestone 1 is built and checked in a desktop browser. Milestone 2 is built and checked on the emulator, not yet on a real phone; its details and changes to this plan are in [MILESTONE-2.md](MILESTONE-2.md).

## Context

`planning_prompts.md` holds two prompts: (1) plan the whole app, (2) build only the first UI milestone. This file answers prompt 1 and specifies prompt 2 precisely enough to build.

**What approval covers:** save this plan as `docs/PLAN.md`, build **Milestone 1 only** (section 8), and add `CLAUDE.md` and two project skills (section 8a). Nothing from Milestones 2–4, no cloud resources, no commits unless you ask.

---

## 1. Findings, assumptions, decisions

**Workspace:** greenfield. It has only `planning_prompts.md` and `.claude/settings.json`. No code, mockups or commits; the GitHub remote is empty.

| Finding | Effect |
|---|---|
| Node 26.13, npm 12.2 | Fine for Vite 8, Vitest 5 and Capacitor 9 (needs Node 24+) |
| Android Studio 2026.2.3 with SDK 37 and an API 37 emulator | Meets Capacitor 9's minimum (2026.1.4) |
| 8 GB RAM; 64 GB free on C:, 564 GB on D: | Test on your phone over USB. An emulator would be slow. Put the SDK on D: |
| Avast re-signs HTTPS traffic. Windows trusts its certificate; Git and Java use their own lists and reject it | Git: `git config --global http.sslBackend schannel`. Java: `scripts/android.js` handles it. Do not turn off certificate checks |
| Microsoft Edge is present | Browser tests can use it, with no browser download |

**Your decisions:** area is **Krisztinaváros and surroundings**; basemap is **OpenFreeMap with local schematic fallback**; devices are **Android phone only** (iOS kept compatible, reported as unverified).

**Assumptions:** phone has Android 8+ and an up-to-date WebView with WebGL2 (MapLibre 6 requires it). First-launch language is Hungarian on a Hungarian device, otherwise English. The area is hilly (Naphegy, steps), so walking time cannot come from distance alone once real routing arrives.

**Nothing blocks M1.** Decide later:

| Decision | Needed by |
|---|---|
| Who researches and reviews the first real walk | M2b |
| Release basemap: OpenFreeMap has no uptime guarantee | Before public release |
| LLM provider and budget; Hungaricana permission | M5 |

---

## 2. Architecture

```
React UI ── app state (panel, selected stop, walk mode, languages)
   ├─ theme/     preference → resolved theme → CSS tokens
   ├─ map/       one MapLibre instance; basemap + overlays composed into one style
   ├─ library/   repository API → IndexedDB        (M2)
   ├─ formats/   walk JSON, backup JSON, migrations (M2)
   ├─ speech/    device text-to-speech             (M2)
   └─ routing/   pedestrian legs                   (M3)
Cloudflare Worker: M5 only, for research and LLM secrets. D1: not needed. Supabase: not used.
```

**Three separate map concerns.** Rendering is MapLibre. The basemap is a provider returning a style for a theme. Routing is a function returning legs. Replacing one does not touch the others.

### Theme

1. **Preference** is `dark | light | system`, default `dark`, stored locally. **Resolved theme** is `dark | light`, always derived and never stored.
2. A small inline script in `index.html` reads the preference and sets `<html data-theme>` before any CSS or app code. This prevents the wrong-theme flash.
3. `tokens.css` is the only file with UI colours. Components use semantic names. The map reads the same tokens after `data-theme` is set.
4. The OS listener only acts when the preference is `system`.
5. On Android, system bar icons follow the resolved theme. The launch screen and the loading page are always dark.

**Tokens, with calculated WCAG contrast (background / surface):**

| Token | Dark | Ratio | Light | Ratio |
|---|---|---|---|---|
| text | `#F5EFE4` | 14.9 / 12.3 | `#252B2B` | 12.8 / 14.1 |
| secondary text | **`#A9B4B0`** (proposed) | 8.0 / 6.6 | `#586463` | 5.5 / 6.0 |
| action, route | `#63C7BE` | 8.5 / 7.0 | `#185B5A` | 7.0 / 7.6 |
| selected stop | `#F08B72` | 7.0 / 5.8 | `#A44531` | 5.4 / 5.9 |
| control border | **`#7A8985`** (proposed) | 4.7 / 3.9 | `#76827E` (proposed) | 3.5 / 3.9 |
| focus ring | **`#FFD166`** (proposed) | 11.8 / 9.8 | `#1F4FBF` (proposed) | 6.4 / 7.0 |
| location dot (M2) | `#8AB4FF` (proposed) | 8.2 / – | `#1A66D9` (proposed) | 4.7 / – |
| label on action / selected fill | ink `#181D1C` | 8.5 / 7.0 | paper `#FFFCF6` | 7.6 / 5.9 |

The numbers show three places where colour alone fails:
- **Route and selected pin** have nearly equal brightness (1.2–1.3). The selected pin is therefore also larger, ringed and a different shape.
- **The focus ring on a teal button** has only 1.4 contrast in dark mode. The ring gets a background-coloured gap.
- **The location dot and route** are also close. The dot gets a white ring and halo, and no number.

### Switching the map theme safely

Checked against MapLibre 6.22 source: `setStyle` moves the camera only if it was never set *and* the new style defines one.

- `composeStyle(basemap, route, tokens)` is a pure function returning one complete style with our `sw-route-casing` and `sw-route` layers already in it, just below the street names. (Not below the *first* label: OpenFreeMap's dark style has labels under its roads, which hid the route.) It also applies our quiet street, building, park and label colours to both street maps. Every switch calls `setStyle` with that full result.
- Overlays are rebuilt from app state, never copied from the old style. They cannot vanish or duplicate, and no `style.load` timing code is needed.
- Both OpenFreeMap styles share the same tile source and icons, so MapLibre should apply only the differences, without a blank flash.
- The camera is set explicitly at start, and any `center`/`zoom` is stripped from basemap styles.
- Pins are real HTML buttons in MapLibre markers. They survive style changes, follow CSS tokens, and work with keyboard and screen readers.
- The map mounts once. Settings and panels open over it.
- Both styles are fetched at start. If you toggle quickly, only the latest request is applied.

### Persistence: IndexedDB through a repository

**Recommended:** IndexedDB (small `idb` wrapper) behind `libraryStore`. It behaves the same in browser, tests and Android, and one transaction can replace the whole library, which safe restore needs. No component touches it directly.

**Known weakness:** Capacitor's docs warn the OS may evict IndexedDB, at least on iOS; Android can mark it persistent. So the app requests persistent storage, keeps an automatic safety copy in its private folder (same serializer as backup), and offers recovery if the library is unexpectedly empty. If device tests still show loss, SQLite goes behind the same API.

Stores: `stops`, `walks` (ordered stop IDs, not copies), `meta`.

---

## 3. Screens and states

| Screen | Content | From |
|---|---|---|
| Walk preview / map | Header, language (a globe since Milestone 5), Settings; map; summary; `About this walk`; `Start walk` | M1 |
| Stop detail, overview | Bottom sheet over the map | M1 |
| Settings | Appearance | M1 |
| Stop list, location and recenter, story language, Listen | Added to the screens above | M2 |
| Library, Import (validate → preview → save), Data & backups | | M2 |
| Plan a walk / Discover | | M3 / M5 |
| Stops beside the walk, stops that come with the app, Another walk | | M4 |

**State:** `panel` = `summary | stop(id) | overview`; `walkMode` = `preview | walking`. Opening a stop saves the camera and closing restores it. Moving between stops keeps the first saved camera. Android Back closes the top layer (M2).

| Situation | Behaviour |
|---|---|
| Offline | Saved text, route, pins, list and settings all work. Basemap falls back to the labelled schematic. Speech works only if an offline voice is installed |
| Basemap fails | `Schematic map – not for navigation` label and Retry. Route and pins stay |
| No WebGL2 | Message plus the list of stops |
| No route geometry | Numbered pins and list, `No walking route available`, no line drawn, no distance claimed |
| Missing translation | Shows the other language with a label, e.g. `Magyar szöveg – no English version yet` |
| Missing voice | Listen is disabled with the reason and a link to install voices. Never reads Hungarian with an English voice |
| Invalid import | Nothing saved. Errors read like `Stop 3 → Hungarian title: missing` |
| Location denied | Walk continues; recenter explains how to enable it. Asked only on tapping the location button |

---

## 4. Walk JSON contract, version 1

Rules:
- Coordinates are GeoJSON order, **[longitude, latitude]**. Swapped values get a specific error.
- At least one language is required per text; the other may be missing.
- Text is plain, never HTML. Source links must be `http(s)`.
- Distance is computed from geometry, not trusted from the file.
- Unknown fields produce a warning; an unsupported `schemaVersion` is rejected.
- Zod validates, and also generates the JSON Schema you can hand to an assistant when drafting.

```json
{
  "format": "storywatch.walk",
  "schemaVersion": 1,
  "illustrative": true,
  "walk": {
    "id": "sample-krisztina-walk",
    "title": { "en": "Sample walk", "hu": "Mintaséta" },
    "subtitle": { "en": "Illustrative content only", "hu": "Csak szemléltető tartalom" },
    "shape": "point-to-point",
    "overview": {
      "origin": "authored",
      "text": {
        "en": {
          "connection": "SAMPLE: what links these stops.",
          "styles": "SAMPLE: styles and visible details.",
          "people": "SAMPLE: people and changes."
        },
        "hu": {
          "connection": "MINTA: mi köti össze a megállókat.",
          "styles": "MINTA: stílusok és látható részletek.",
          "people": "MINTA: emberek és változások."
        }
      },
      "sources": [
        { "id": "ov1", "title": "Placeholder source", "url": "https://example.org/overview", "language": "en", "accessedOn": "2026-12-13" }
      ]
    },
    "route": {
      "origin": "authored",
      "geometry": { "type": "LineString", "coordinates": [[19.0290, 47.4990], [19.0301, 47.4982], [19.0312, 47.4975]] }
    },
    "stops": [
      {
        "id": "sample-stop-corner-house",
        "category": "residential",
        "location": { "type": "Point", "coordinates": [19.0290, 47.4990] },
        "visitMinutes": 5,
        "reviewStatus": "draft",
        "externalIds": { "wikidata": null },
        "story": {
          "en": { "title": "Sample corner house", "whatToLookFor": "SAMPLE: a visible detail.", "whyItMatters": "SAMPLE: why it matters." },
          "hu": { "title": "Minta sarokház", "whatToLookFor": "MINTA: egy látható részlet.", "whyItMatters": "MINTA: miért fontos." }
        },
        "sources": [
          { "id": "s1", "title": "Placeholder source", "url": "https://example.org/stop-1", "language": "en", "accessedOn": "2026-12-13", "supports": ["whatToLookFor", "whyItMatters"] }
        ]
      },
      {
        "id": "sample-stop-small-square",
        "category": "square",
        "location": { "type": "Point", "coordinates": [19.0312, 47.4975] },
        "visitMinutes": 4,
        "reviewStatus": "draft",
        "story": {
          "en": { "title": "Sample small square", "whatToLookFor": "SAMPLE: a visible detail.", "whyItMatters": "SAMPLE: why it matters." },
          "hu": { "title": "Minta kis tér", "whatToLookFor": "MINTA: egy látható részlet.", "whyItMatters": "MINTA: miért fontos." }
        },
        "sources": [
          { "id": "s2", "title": "Placeholder source", "url": "https://example.org/stop-2", "language": "hu", "accessedOn": "2026-12-13", "supports": ["whyItMatters"] }
        ]
      }
    ]
  }
}
```

### A file with only stops

For adding stops to a walk you already have. Each stop is the same as in a walk file. `docs/stops.schema.json` is the schema.

```json
{ "format": "storywatch.stops", "schemaVersion": 1, "illustrative": false, "stops": [] }
```

`Import stops` also accepts a walk file and then offers its stops. Made-up stops are refused in a real walk.

### An address instead of coordinates

In a walk file or a stops file, a stop may give `"address": "1016 Budapest, Tigris utca 42"` instead of `location`. The postcode and the town are optional; `u.`, `krt.` and missing accents are understood. The app finds the address in a list that comes with it (`public/addresses/`, made from OpenStreetMap by `npm run build-paths`), puts the pin in the middle of the building, and says so in the import preview. A house written in OpenStreetMap as `42-46` is found for 42, 44 and 46. If the address is not found, or the street is in several districts and there is no postcode, the preview names the stop and nothing is saved. If a stop has both, the coordinates are used and the address only checks them (a warning above 100 m). Only coordinates are stored, so the library and backups do not change. `npm run check-walk` does the same.

Three more things work only for the stops that come with the app (`npm run build-catalogue`), because they are kept in the list of places, `places.json`, and never in the library or a backup:

- **`address` without a house number**, such as `"1013 Döbrentei tér"`. With `location` it is only shown. Without `location`, or when the house is not in the list, the pin goes to the middle of the street (a house of it) or of the square, and `places.json` marks it `"guess": "street"`. The import in the app refuses such a stop.
- **`place`**, `{ "en": "…", "hu": "…" }`: where a stop without a street is, such as "over the Danube, between …". Shown when there is no address of its own.
- **`guess: true`**: the coordinates in the file are a guess (`"guess": "place"` in the list).

A guess shows as a small green ? sign after the address, and its note says so.

A stop's `category` is `residential`, `church`, `public`, `square`, `park` or `monument`. `park` came in M4, with backup version 3; before, parks were `square`. In files, `"category": "house"` is another name for `residential` (shown as Residential building); the app stores `residential`. `"location": null` counts as a missing location.

### IDs, duplicates, reimport, edits

- **IDs** are permanent. Files use readable slugs; the app uses UUIDs for anything it creates.
- **Same ID** means the same stop. **Same Wikidata ID**, or a similar name within about 30 m, means *possible* duplicate: the app asks and never merges by itself.
- **Local edits** are stored separately from imported text (`base` + `overrides` per field and language). Reimport updates `base` and keeps your edits. If both changed, yours stays and the preview says so.
- **Reimporting a walk** offers Update or Save as copy. An identical file reports "no changes". Updating a shared stop says which other walks use it. Stops you added yourself (`addedStopIds` in the saved walk and in a backup) stay at their place. If you changed the order of the file's stops (`ownOrder`), your order stays too.
- **`Use these stops in planned walks`** is an unticked import choice (stored as `suggested`). It is never read from the file. The planner uses drafts among them only if asked to. Built in M3, see [MILESTONE-3.md](MILESTONE-3.md). `Add for planning` and `Add them for planning` (M4) set it too, only by a tap.
- **A stop in no walk** stays in the library: removing it from a walk keeps it, and deleting a walk keeps its stops unless asked otherwise. It shows on the map beside the walk. Made-up stops go when no walk has them. See [MILESTONE-4.md](MILESTONE-4.md).
- **`Mark as checked`** is stored as `overrides.reviewStatus`. Only a tap of the person sets it. A file with a new text for the stop takes it away again; the person's own edits do not.
- **Generated overviews** store a key made from the ordered stop IDs. If the route changes, they show as out of date. Authored overviews are never overwritten.

### The style guide

`content/styles.json` explains the architectural styles that stops name. `npm run build-catalogue` checks it and writes `public/catalogue/styles.json`; the app reads it once and keeps it. If it is missing or broken, stops show without style notes. It is not imported, stored or backed up.

```json
{
  "format": "storywatch.styles",
  "schemaVersion": 1,
  "styles": [
    {
      "id": "baroque",
      "reviewStatus": "draft",
      "names": { "en": ["Baroque", "neo-Baroque"], "hu": ["barokk*", "neobarokk*"] },
      "text": {
        "en": { "title": "Baroque", "whatToLookFor": "…" },
        "hu": { "title": "Barokk", "whatToLookFor": "…" }
      },
      "sources": [{ "id": "s1", "title": "…", "url": "https://…", "language": "en", "accessedOn": "2026-12-18", "supports": ["whatToLookFor"] }]
    }
  ]
}
```

A name matches whole words, whatever the capitals; one ending in `*` may go on with letters, for Hungarian endings. Longer names are tried first. The first mention of each style in a stop's `What to look for` is shown in italics with an i sign, whose note gives the style's title, text and sources, and `Draft` while it is one. A name that two styles give is a warning.

### The area guide

`content/areas.json` has a short text on each neighbourhood, for planned walks. `npm run build-catalogue` checks it and writes `public/catalogue/areas.json`; the app reads it once and keeps it. If it is missing or broken, a planned walk shows without area texts. It is not imported, stored or backed up.

```json
{
  "format": "storywatch.areas",
  "schemaVersion": 1,
  "areas": [
    {
      "id": "taban",
      "reviewStatus": "draft",
      "stops": ["…"],
      "text": {
        "en": { "title": "Tabán", "history": "…", "architecture": "…", "lookOutFor": "…" },
        "hu": { "title": "Tabán", "history": "…", "architecture": "…", "lookOutFor": "…" }
      },
      "sources": [{ "id": "s1", "title": "…", "url": "https://…", "language": "hu", "accessedOn": "2026-12-21", "supports": ["history"] }]
    }
  ]
}
```

- `stops` are IDs of stops of the app. A stop in two areas is a problem; an unknown ID, and a stop of the app in no area, are only said by `build-catalogue`.
- Each passage has at most 600 characters. `lookOutFor` may be left out, in both languages or in neither.
- A walk's areas are named in walking order. The three with the most stops show their text; if equal, the earlier one. A stop the person made counts to the area of the nearest listed stop within 300 m, or to none.

---

## 5. Backup and restore (built in M2d, version 2 in M3, version 3 in M4)

Separate format: one walk is for sharing, a backup is for moving the whole library.

```json
{
  "format": "storywatch.library-backup",
  "backupVersion": 3,
  "exportedAt": "2026-12-13T18:00:00Z",
  "appVersion": "informational only",
  "counts": { "walks": 2, "stops": 9 },
  "library": { "stops": [], "walks": [] },
  "preferences": { "appearance": "system", "uiLanguage": "hu", "storyLanguage": "same-as-ui" }
}
```

- **Three independent versions:** backup format, internal database, app release.
- **Version 2** (M3) allows walks without an overview: a walk planned in the app has none. New optional fields: `start` and `ownRoute` on a walk, `reviewStatus` in a stop's `overrides`. A version 1 backup is read as version 2 unchanged. An app that only knows version 1 refuses a version 2 file with "made for a newer version". Walk and stops files are still version 1.
- **Version 3** (M4) allows the category `park`; parks were `square` before. Nothing else changed, so version 1 and 2 backups are read unchanged. An app that only knows version 2 refuses a version 3 file with "made for a newer version" instead of failing on the unknown category. Walk and stops files stay version 1: an older app refuses one with a park and names the category. Samples of every version are in `tests/fixtures/backup-v*.json`, and the tests restore each.
- **`area`** (M5, still version 3): a walk may have `area`, the opening of a Wikipedia article about its area, chosen for a planned walk (`areaText` in `walk.js`: the text in one or both languages, one or two sources, the languages that were shortened, and the licence `CC BY-SA 4.0`). It is an optional field, so the version stays 3: every older backup is read unchanged, and an older app restores the walk without it. Walk files cannot carry it.
- **`storyLanguage`** (still version 3): the app has no separate language for the stories any more; they follow the language of the app. The field stays in `preferences`, because older apps and older backups need it: new backups always write `same-as-ui`, and a restore ignores the value. Nothing else changed, so the version stays 3 and every sample is read as before.
- **Included:** stops with `base`, `overrides`, review status, suggestion flag and sources; walks with stop order, geometry, calculated route, start, overviews and area; preferences (`system` stays `system`). **Excluded:** secrets, permissions, caches, audio, tiles, the path data of the app, the live position.
- **Restore order:** read → check format and version → migrate in memory (`v1→v2→…`) → validate fields *and* relationships → preview (date, counts, what is replaced) → confirm → replace everything in one transaction. Failure at any step leaves the library untouched. Preferences are written in the same transaction and applied afterwards.
- A newer, unsupported version is rejected with a clear message. Merging is deferred.

**File access on Android:**
- **Open:** the standard file input, which should open Android's system picker. Verify on the phone.
- **Save:** I found no published plugin confirmed to open Android's real "Save as" dialog. `@capgo/capacitor-file-sharer` saves straight to public folders such as Downloads, and the Capawesome picker only opens files. A small local class around `ACTION_CREATE_DOCUMENT` does it (`FilesPlugin.java`). It needs no storage permission.
- **USB:** Android documents external volumes in this picker but does not name USB drives, so test with your own phone and drive.
- **iOS:** share sheet → Save to Files. Unverified until a Mac and iPhone exist.

---

## 6. Milestones

| | Delivers | Out of scope |
|---|---|---|
| **M1 Dark-first map preview** (browser) | Section 8 | Capacitor, import, database, speech, GPS, routing, backup |
| **M2a Android shell** | Android Studio, Capacitor 9, M1 on your phone, daylight and dusk check. Short trials of speech, file open, Save as | Store release, iOS |
| **M2b Import and library** | Walk JSON, validation, preview, saving, stop list, story language, location | Separate authoring app |
| **M2c Listen** | Device speech, voice matching, stop control | Audio files |
| **M2d Backup and restore** | Section 5 | Merge, live use of an external folder |
| **M3 Reusable stops and planning** | Suggestions, real pedestrian legs, time/distance budget, loop or point-to-point | Research, LLM |
| **M4 Stops on the map** | Stops beside the walk, stops that come with the app (`npm run build-catalogue`), remembered planner choices, Another walk. See [MILESTONE-4.md](MILESTONE-4.md) | Research in the app, a catalogue online |
| **M5 Discover** | Wikipedia search, Wikidata matching, drafts with sources, without AI. See [MILESTONE-5.md](MILESTONE-5.md) | AI writing (a later M5b), automatic publishing, shared catalogue |
| **M6 A release** | A signed APK from a GitHub Release, a debug app beside it, version and licences in Settings, a web page with the privacy note. See [MILESTONE-6.md](MILESTONE-6.md) | Google Play, iOS, a checked-only catalogue |

**M2c notes.** Split long text into sentences (Android limits input length). Choose the voice from the language shown. Stop speech on closing the card, changing stop, walk or story language, but not on theme change. Reading goes on when the app is left (changed in M2). The plugin's `localService` flag hints that a voice is offline; only an airplane-mode test proves it.

**M3 routing.** Built for all of Budapest, see [MILESTONE-3.md](MILESTONE-3.md). The first idea was: a small walking network for Krisztinaváros extracted from OpenStreetMap and bundled in the app. It works offline, needs no key or Worker, sends no location anywhere, and lets us penalise or avoid steps. Use an online provider only for other areas. The planner includes visit time and the loop's return leg. If the budget is too small it says so, e.g. "3 of 5 stops fit in 60 minutes", and does not add filler.

**Offline map.** OpenFreeMap's terms allow user-started downloads up to 3,000 tiles and 50 MB, with limits on parallel requests and a required app identifier. A neighbourhood should fit easily. Schedule after M2d.

**M5 notes.** Built without AI and without a Worker: the app asks Wikipedia itself, see [MILESTONE-5.md](MILESTONE-5.md). The rest of this note is for an AI step later. Wikipedia Geosearch allows up to 10 km radius and 500 results. Hungaricana's FAQ blocked my automated read; a search excerpt says commercial use is forbidden, so link to it only until you have confirmed terms. The Worker holds keys, treats fetched pages as data, validates output, links only to pages actually retrieved, and receives no private walks or live GPS. Everything stays a draft until accepted.

---

## 7. Acceptance tests

| # | Test | When |
|---|---|---|
| 1 | No saved setting + light OS → Dark on first paint, even with app JavaScript blocked | M1 |
| 2 | Choose Light, reload → Light | M1; phone restart M2a |
| 3 | System follows OS changes; explicit Dark then ignores them; stored value stays `system` | M1 |
| 4 | Stop open + 10 theme switches → same stop, same camera, exactly one route and casing layer | M1 |
| 5 | EN/HU changes text, not appearance | M1 |
| 6 | Map server blocked → labelled schematic, route and pins usable | M1 |
| 7 | No routing, LLM, research or GPS requests | M1 |
| 8 | Daylight and after-dusk legibility on the phone | M2a |
| 9 | Broken file → errors by field and stop number, nothing saved | M2b |
| 10 | Two walks share one stop; a local edit survives reimport | M2b |
| 11 | Airplane mode, tested separately: text works / map is schematic / speech with and without an offline Hungarian voice | M2b–c |
| 12 | Export to USB → clean install → restore → unplug → restart offline: shared stop, edits, geometry, both languages and preferences intact | M2d |
| 13 | Corrupt, newer-version or broken-reference backup → library unchanged; failure mid-restore also leaves it unchanged | M2d |
| 14 | Every old backup version keeps a fixture that still restores | Each new version |
| 15 | Loop budget includes return leg and visits; impossible budget is explained | M3 |

---

## 8. First coding task: Milestone 1

**Packages:** `react`, `react-dom`, `maplibre-gl` (6.x). Dev: `vite`, `@vitejs/plugin-react`, `vitest`, `@playwright/test` using installed Edge. Nothing else.

```
docs/PLAN.md
index.html                     early theme script
package.json  vite.config.js  playwright.config.js  .gitignore  .env.example
src/main.jsx
src/app/App.jsx                layout and reducer: panel, stop, walk mode
src/theme/tokens.css           all UI colours
src/theme/appearance.js        load, save, resolve, OS listener
src/i18n/strings.js            EN/HU interface text
src/map/MapView.jsx            single map instance, pins, camera save/restore
src/map/composeStyle.js        basemap + route + tokens → one style (pure)
src/map/basemap.js             OpenFreeMap loader, timeout, fallback
src/map/schematicStyle.js      local light/dark schematic
src/components/                Header, WalkSummary, StopDetail, Overview, Settings, StopPin
tests/fixtures/sampleWalk.json same shape as section 4, five stops (was src/fixtures/demoWalk.json; only for tests since the first phone check)
tests/unit/  tests/e2e/
```

**Build order**
1. Save the plan and scaffold by hand. The folder is not empty, so a generator might disturb existing files.
2. Tokens, early theme script, appearance module and unit tests.
3. Demo fixture: five pins and a hand-drawn line around Krisztinaváros, placed against the basemap. Everything is marked as sample, with `example.org` links. Distance is calculated from the line.
4. Map with schematic first, then OpenFreeMap behind `VITE_BASEMAP` (`openfreemap` default, or `schematic`). Use MapLibre 6's documented Vite worker setup. Keep map attribution visible above the sheet.
5. Header, summary, stop detail, overview, settings, and a simple in-walk preview (`Stop 1 of 5`, next, previous, end).
6. Browser tests, then a visual check in both themes at phone size.
7. `CLAUDE.md` and the two skills (section 8a).

**Details to hold to**
- No Listen button, location button or import entry; none would work yet.
- The panel scrolls inside itself, and the selected pin stays visible above it.
- Touch targets at least 48 px, underlined links, focus moves into a panel and back to its pin, reduced motion respected.
- A visible `Demo – not for navigation` label.

**Verification**
- `npm run test` (theme resolution, style composition), `npm run test:e2e` (tests 1–7, schematic mode for repeatability), `npm run build`.
- One live check with real OpenFreeMap tiles, including repeated theme switches, since automated tests use the schematic.
- `npm run dev` for your own look.

**Done when** tests 1–7 pass, the build succeeds, screenshots of both themes with a stop open have been checked, and I have reported changed files, commands, results, and what still needs your phone.

### 8a. CLAUDE.md and skills

Written after the M1 code works, so every command and path in them has been run.

**`CLAUDE.md`** (short, loaded in every session): what the app is and the current milestone; commands; the rules that are easy to break:
- Colours only in `tokens.css`; Dark is the first-launch default; store the preference, never the resolved theme.
- Overlays go through `composeStyle`; never add layers to the map directly; never remount the map.
- No Supabase, keys in the frontend, audio files or paid providers.
- No invented Budapest facts; sample content stays marked as sample.
- Every interface text exists in English and Hungarian.
- Details live in `docs/PLAN.md`, which it links to instead of repeating.

**Two skills in `.claude/skills/`:**

| Skill | Use | Why now |
|---|---|---|
| `draft-walk` | Draft or review a bilingual walk JSON: the section 4 contract, sources actually opened and supporting each claim, Hungarian and English checked against each other, always saved as `draft` | You can start researching Krisztinaváros while the app is being built. It checks the file with `npm run check-walk` |
| `verify-app` | Run tests and build, start the app, switch themes with a stop open, take screenshots in both themes, report only what was actually checked | Needed after every map or theme change |

Added since: `verify-android` (M2a) and `change-backup-format` (M2d).

---

## 9. Versions and risks to check

| Item | Seen 2026-12-13 | Check |
|---|---|---|
| `maplibre-gl` | 6.22.0 | Worker setup in the production build (M1); WebGL2 on your phone (M2a) |
| Capacitor core, Android | 9.2.0 | Android Studio 2026.1.4+, Android 8+ |
| `idb` / `zod` | 8.0.4 / 4.6.7 | M2b |
| OpenFreeMap Dark style | Available, but absent from its Quick Start; upstream abandoned | Keep our own copy if it changes |
| Android automatic cloud backup | Set explicitly in M2a | Recommend off, so walks are not copied to a Google account unnoticed |

**Sources:** [MapLibre v6 migration](https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/) · [MapLibre setup](https://maplibre.org/maplibre-gl-js/docs/) · [Capacitor environment](https://capacitorjs.com/docs/getting-started/environment-setup) · [Capacitor 9 update](https://capacitorjs.com/docs/updating/9-0) · [Capacitor storage](https://capacitorjs.com/docs/guides/storage) · [Capacitor Preferences](https://capacitorjs.com/docs/apis/preferences) · [OpenFreeMap](https://openfreemap.org/) · [OpenFreeMap terms](https://openfreemap.org/tos/) · [Android documents](https://developer.android.com/training/data-storage/shared/documents-files) · [WebKit storage](https://webkit.org/blog/14403/updates-to-storage-policy/) · [Wikipedia GeoData](https://www.mediawiki.org/wiki/Extension:GeoData) · [Hungaricana FAQ](https://www.hungaricana.hu/en/faq) (search excerpt only)
