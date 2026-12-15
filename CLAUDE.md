# StoryWatch

The name is written `StoryWatch` in every text people see. File formats, storage keys, the database, the app ID and `package.json` keep the lower-case `storywatch`: changing them would lose people's data.

Bilingual (English and Hungarian) app for self-guided architecture and history walks, starting with Krisztinaváros in Budapest. Local-first: no account, no required server.

React, Vite, plain JavaScript, npm, MapLibre GL JS 6, Capacitor 9 for Android. The full plan, the JSON formats and the milestones are in [docs/PLAN.md](docs/PLAN.md). Milestones 2 and 3 have their own files, [docs/MILESTONE-2.md](docs/MILESTONE-2.md) and [docs/MILESTONE-3.md](docs/MILESTONE-3.md), which are newer where they differ. Read the relevant section before starting a milestone, and do not build ahead of it.

**Status:** Milestones 1, 2 and 3 are built in the app. The new stops of Milestone 3 wait for the user's choice in `content/candidates.md`. All three are checked on the emulator only; the user goes through the phone checklists in the milestone files.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Local app |
| `npm test` | Unit tests. Use this, not `npx vitest`, which finds no tests when the folder is opened as `d:\` |
| `npm run test:e2e` | Browser tests on a production build, in the installed Edge, with a fake map server |
| `npm run build` | Production build in `dist/` |
| `npm run emulator` | Starts the virtual phone in the only graphics mode that works on this PC |
| `npm run android` | Builds, installs and starts the app on the running emulator or phone. Needs `JAVA_HOME` and `ANDROID_HOME` |
| `npm run test:android` | Device tests. **Erases the app's data**, so it refuses to run with a real phone connected. Keep it that way |
| `npm run check-walk <file>` | Checks a walk file or a stops file with the same code as the import |
| `npm run build-paths` | Makes `public/paths/` and `public/addresses/` again from OpenStreetMap: about 130 MB download, a few minutes. Only to refresh the data. `-- --only addresses` keeps the paths |

After a map or theme change, use the `verify-app` skill. The fake map server cannot show everything the real one does. After an Android change, use `verify-android`. Before changing what is stored or backed up, use `change-backup-format`.

## Rules that are easy to break

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

**Theme**
- Colours live only in `src/theme/tokens.css`. The map reads them through `readMapTokens()`. The launch screen needs two copies of the dark background: `capacitor.config.json` and `android/app/src/main/res/values/colors.xml`.
- Dark is the default on first launch, even on a light device. Store the preference (`dark`, `light`, `system`), never the resolved theme.
- The script in `index.html` repeats the rules in `src/theme/appearance.js` so the first paint is right. Change both together.
- The loading page is in `index.html`, so it shows before the app code runs. `App.jsx` hides it when the map is drawn, or after 5 seconds, and shows it again for `Load street map`. It and the logo stay dark in Light, because the drawings have cream parts.
- `src/assets/*.png` are the original drawings. The app uses the small copies: `logo.webp` and `loading.webp` there, `public/favicon.png`, and under `android/app/src/main/res/` `mipmap-xxxhdpi/ic_launcher_foreground.webp` and `drawable-nodpi/launch_logo.webp`. If a drawing changes, make them again. In `loading.webp` the W of the name was made a capital; the original drawing still says Storywatch.
- Selected states need shape, size or text as well as colour.

**Map**
- `MapView` creates one map and keeps it mounted. Panels and settings open over it.
- Route layers are added only in `composeStyle()`. Do not call `map.addLayer` or `map.addSource`: a theme switch would drop them.
- The route goes just below the street names. OpenFreeMap's dark style has labels below its roads, so "before the first label" hides the route.
- Keep the map attribution visible.
- A saved map (`offlineMap.js`) is only for the Android app: OpenFreeMap allows downloads only from an app that names itself (`appendUserAgent`), started by the person, at most 3,000 tiles and 50 MB, 4 requests at once.

**Routes and planning**
- Everything is calculated on the device, from `public/paths/`. Never send a position or a stop to a routing service.
- `public/paths/` and `public/addresses/` are made by `npm run build-paths`, never by hand. Their licence texts must stay: OpenStreetMap (ODbL) and the EU-DEM credit. Settings shows the same.
- A stop in a file may give `address` instead of `location`. `placeAddresses()` finds the coordinates after `readWalk()` / `readStops()`, from the list that comes with the app; nothing is asked online. Only coordinates are stored.
- The route of a walk file stays in `route`. A calculated one goes to `ownRoute`, with the stop order it was made for; `showWalk()` uses it only while that order fits. Never join stops with a straight line.
- A planned walk has no overview, so it has no `About this walk`. Its start is a place chosen on the map, never the live position.

**Library**
- Only `src/library/libraryStore.js` touches IndexedDB, and each change is one transaction.
- The import preview and `Save` use the same plan from `planImport()`. Do not work out the changes a second time. Adding, moving, removing and editing stops make such a plan too (`walkStops.js`).
- A later import of the walk file must keep what was changed in the app: added stops (`addedStopIds`), the order (`ownOrder`) and edited texts (`overrides`). Never write an edit into `base`.
- The built-in sample walk cannot be changed.
- `Mark as checked` (`overrides.reviewStatus`) and `Use in planned walks` (`suggested`) are set only by a tap of the person, never from a file.
- Stories may lack a language. Read them only through `pickText()`, and set `lang` to the language it returns.
- The position stays in memory. Never store or send it, and never ask for it before the location button is tapped.

**Listen**
- The voice follows the language of the text shown. Never an English voice for Hungarian.
- Reading goes on in the background and ends when another app makes sound. That needs `ReadingService`, started while the app is visible.

**Content**
- Never invent facts about Budapest. Sample content stays marked as sample and links to `example.org`.
- Real walks are files in `content/drafts/`, not part of the app. Only the user marks a stop as reviewed.
- A source link must have been opened and must support the text it is attached to.
- Every interface text exists in both languages in `src/i18n/strings.js`.

**Android**
- The app ID is `szalamandra.storywatch` and never changes.
- Only `src/platform/android.js` talks to Capacitor. In a browser its functions do nothing.
- Back closes the top layer and never ends a walk.
- Native code is three small classes next to `MainActivity.java`. Read the comments before changing `FilesPlugin`: both the `"wt"` mode and keeping the text out of the call prevent data loss.
- Do not edit generated files: `capacitor.build.gradle`, `capacitor.settings.gradle`, `assets/public`.

**Not in this project:** Supabase, API keys in the frontend, paid providers added without asking, audio files, a separate authoring app.

Do not show a control, such as Listen, before it works.
