# StoryWatch

The name is written `StoryWatch` in every text people see. File formats, storage keys, the database, the app ID and `package.json` keep the lower-case `storywatch`: changing them would lose people's data.

Bilingual (English and Hungarian) app for self-guided architecture and history walks, starting with Krisztinaváros in Budapest. Local-first: no account, no required server.

React, Vite, plain JavaScript, npm, MapLibre GL JS 6, Capacitor 9 for Android. The full plan, the JSON formats and the milestones are in [docs/PLAN.md](docs/PLAN.md). Milestones 2 to 6 have their own files, [docs/MILESTONE-2.md](docs/MILESTONE-2.md) to [docs/MILESTONE-6.md](docs/MILESTONE-6.md), which are newer where they differ. The user's release steps are in [docs/RELEASE.md](docs/RELEASE.md). Read the relevant section before starting a milestone, and do not build ahead of it.

**Status:** Milestones 1 to 5 are built in the app. Milestone 6 (a release: a signed APK from GitHub, a web page on GitHub Pages) is being built. Milestone 5 (Discover) is without AI, by the user's choice; AI writing would be a later step. The stops of `content/candidates.md` are written; all are drafts until the user checks them. Milestones 1 to 3 are checked on the emulator only, Milestones 4 and 5 in the browser; the user goes through the phone checklists in the milestone files. The changes after the first phone check are at the end of `docs/MILESTONE-5.md`.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Local app |
| `npm test` | Unit tests. Use this, not `npx vitest`, which finds no tests when the folder is opened as `d:\` |
| `npm run test:e2e` | Browser tests on a production build, in the installed Edge, with a fake map server |
| `npm run build` | Production build in `dist/` |
| `npm run emulator` | Starts the virtual phone in the only graphics mode that works on this PC |
| `npm run android` | Builds, installs and starts the debug app, `StoryWatch dev`, on the running emulator or phone. Needs `JAVA_HOME` and `ANDROID_HOME` |
| `npm run release` | Builds the signed release into `release/StoryWatch-<version>.apk` and checks it. Needs the user's key |
| `npm run release-key` | Makes the release key, once, in `%USERPROFILE%\.storywatch\`. Only the user runs it: it asks for a password |
| `npm run test:android` | Device tests. **Erases the app's data**, so it refuses to run with a real phone connected. Keep it that way |
| `npm run check-walk <file>` | Checks a walk file or a stops file with the same code as the import |
| `npm run build-catalogue` | Builds the valid files of `content/drafts/` into `public/catalogue/`, the stops and walks that come with the app, and `places.json`, the list of the Places screen. Also writes `StoryWatch-places.md`, the same places as tables with contents, for the user or another AI to look for missing places, and `StoryWatch-styles.md`, the style notes with the stops and areas that name them and the style words that no note covers yet, for writing missing notes; never edit either by hand. Also checks `content/styles.json` and `content/areas.json` and writes them to `public/catalogue/`, and lists the stops that are in no area. Says which files it left out and why |
| `npm run build-paths` | Makes `public/paths/` and `public/addresses/` again from OpenStreetMap: about 130 MB download, a few minutes. Only to refresh the data. `-- --only addresses` keeps the paths |

After a map or theme change, use the `verify-app` skill. The fake map server cannot show everything the real one does. After an Android change, use `verify-android`. Before changing what is stored or backed up, use `change-backup-format`.

## Rules that are easy to break

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

**Theme**
- Colours live only in `src/theme/tokens.css`. The map reads them through `readMapTokens()`. The launch screen needs two copies of the dark background: `capacitor.config.json` and `android/app/src/main/res/values/colors.xml`.
- Dark is the default on first launch, even on a light device. Store the preference (`dark`, `light`, `system`), never the resolved theme.
- The script in `index.html` repeats the rules in `src/theme/appearance.js` so the first paint is right. Change both together.
- The loading page is in `index.html`, so it shows before the app code runs. `App.jsx` hides it when the map is drawn, or after 5 seconds, and shows it again for `Load street map`. It and the logo stay dark in Light, because the drawings have cream parts.
- `src/assets/*.png` are the original drawings. The app uses the small copies: `logo.webp` and `loading.webp` there, `public/favicon.png` (the web page copies these two with `scripts/site.js`), and under `android/app/src/main/res/` `mipmap-xxxhdpi/ic_launcher_foreground.webp` and `drawable-nodpi/launch_logo.webp`. If a drawing changes, make them again. In `loading.webp` the W of the name was made a capital; the original drawing still says Storywatch.
- Selected states need shape, size or text as well as colour.

**Map**
- `MapView` creates one map and keeps it mounted. Panels and settings open over it.
- Route layers are added only in `composeStyle()`. Do not call `map.addLayer` or `map.addSource`: a theme switch would drop them.
- The route goes just below the street names. OpenFreeMap's dark style has labels below its roads, so "before the first label" hides the route.
- The map credit (`src/map/attribution.js`) shows when the map first appears, then folds into its ⓘ 5 seconds after the map is drawn or at the first touch of the map, as OpenStreetMap's attribution guidelines allow (1.5.2). After that only the ⓘ opens it. Never remove the credit or its ⓘ. Settings keeps the full credits.
- A saved map (`offlineMap.js`) is only for the Android app: OpenFreeMap allows downloads only from an app that names itself (`appendUserAgent`), started by the person, at most 3,000 tiles and 50 MB, 4 requests at once.

**Routes and planning**
- Everything is calculated on the device, from `public/paths/`. Never send a position or a stop to a routing service.
- `public/paths/` and `public/addresses/` are made by `npm run build-paths`, never by hand. Their licence texts must stay: OpenStreetMap (ODbL) and the EU-DEM credit. Settings shows the same.
- A stop in a file may give `address` instead of `location`. `placeAddresses()` finds the coordinates after `readWalk()` / `readStops()`, from the list that comes with the app; nothing is asked online. Only coordinates are stored.
- The planner's choices (not the start) are kept in `storywatch.planSettings`, like the theme. Backups do not carry them.
- `Time at each stop` in Settings (`src/library/stopTime.js`, kept in `storywatch.stopTime`, not in backups): the stop's own `visitMinutes` (the default), none, reading time, or 1 to 20 minutes. `App.jsx` applies it only to copies of the stops for the panels with times and the planner; the stops in files and the library keep their own `visitMinutes`.
- The route of a walk file stays in `route`. A calculated one goes to `ownRoute`, with the stop order it was made for; `showWalk()` uses it only while that order fits. Never join stops with a straight line.
- A planned walk has no overview. Its `About this walk`, and the planner, show `The walk`: a description the app puts together from the stops (`src/library/walkDescription.js`), with only facts the app has: length, time, climb, districts, areas, start and end, kinds of stops, styles named, drafts. The area texts come with it, for up to three areas of the walk (`src/library/areas.js`). Both are worked out when shown, never stored. `The area` from Wikipedia follows if the person added one; the planner offers it only when no area of the walk has a text. The start is a place chosen on the map, never the live position.

**Library**
- Only `src/library/libraryStore.js` touches IndexedDB, and each change is one transaction.
- The import preview and `Save` use the same plan from `planImport()`. Do not work out the changes a second time. Adding, moving, removing and editing stops make such a plan too (`walkStops.js`).
- A later import of the walk file must keep what was changed in the app: added stops (`addedStopIds`), the order (`ownOrder`) and edited texts (`overrides`). Never write an edit into `base`.
- There is no built-in sample walk. With no walk open, the start panel (`NoWalk` in `panels.jsx`) offers `My walks`, `Plan a walk` and `Find a place`, over the stops of the app. The made-up sample walk is only a test file, `tests/fixtures/sampleWalk.json`.
- A stop's card shows its street and number under the title (`src/library/stopAddress.js`): from `places.json` for a stop of the app (its own address, else its `place` in words, such as "over the Danube", else the nearest house), otherwise the nearest house within 60 m of `public/addresses/`, as `near …`. It is worked out when shown, never stored. The distance is added only when the position is already known.
- Removing a stop from a walk keeps it in the library and on the map; deleting a walk keeps its stops unless the person ticks otherwise. Only made-up stops go when no walk has them, and they never show beside a walk.
- The Places screen (`src/components/Places.jsx`, behind the magnifier in the header) lists every stop of the app by district and street from `public/catalogue/places.json`, and finds typed streets and addresses in `public/addresses/`. It never searches online. Its button hides during the steps that opening a stop would break.
- Stops of the app (`public/catalogue/`) are not in the library until the person adds one: with `Add to this walk`, `Add for planning`, `Add them for planning` or a walk of the app through the import preview. Adding uses the same plans as an import.
- `Mark as checked` (`overrides.reviewStatus`) and `Use in planned walks` (`suggested`) are set only by a tap of the person, never from a file.
- Stories may lack a language. Read them only through `pickText()`, and set `lang` to the language it returns.
- The position stays in memory. Never store or send it, and never ask for it before the location button or `Nearest to me` in Places is tapped.

**Discover**
- `src/discover/wikipedia.js` is the only place the app goes online for content. Wikipedia gets only the point under the pin, rounded to about 10 m, and the radius, and only after `Look here` or `Try again` is tapped. `Look on Wikipedia` in a planned walk sends the planner's start the same way. Opening an area, in Discover or in the planner, sends only the article's title. Never the live position, a stop or a walk. Another radius is chosen from the same answer, without a request.
- Never copy article text into a stop: only the title, the coordinates and the Wikidata ID, with the article as the source of the title. The short description is shown, never stored.
- The only text copied from Wikipedia is the opening of an area article (its coordinates typed `city`, `adm1st`… in either language), into a planned walk's `area`, chosen by the person. Whole paragraphs up to 700 characters, never a cut sentence. Wherever it shows, the credit line names the article, says `shortened` when paragraphs were left out, and links the licence, CC BY-SA 4.0. Areas have no pin and no `Make a stop`.
- A stop from Discover is a draft in no walk. `Use in planned walks` is only ticked by the person. `You have this stop` and `Maybe already a stop` are only said, never merged.

**Listen**
- The voice follows the language of the text shown. Never an English voice for Hungarian.
- Reading goes on in the background and ends when another app makes sound. That needs `ReadingService`, started while the app is visible.
- While reading, a tap on a sentence or a heading reads on from there. The shown sentences and the spoken parts both come from `readingOf()` in `panels.jsx`, so they stay in step. A tap on a ! or i sign or a link only does what it did before.

**Content**
- Never invent facts about Budapest. Sample content stays marked as sample and links to `example.org`.
- Real walks are files in `content/drafts/`. `npm run build-catalogue` builds the valid ones into the app, as drafts until checked; `public/catalogue/` is made only by that command. Only the user marks a stop as reviewed, in the app.
- Drafts must look different from checked stops: a lighter pin with a dashed outline, and `Draft` in its label and card.
- A source link must have been opened and must support the text it is attached to.
- When sources disagree, the story gives both: the stronger source's value first, then the other in brackets starting with `or` / `vagy`, such as `527 m (or 529 m)`. The app shows only the stronger value, with a small ! sign after it; the other value is in the sign's note (`src/components/uncertain.js`). The voice reads both, with the `or` / `vagy`. Never leave a fact out because sources disagree.
- An uncertain fact, such as a date that only one opened source gives, is written with `(to be checked)` / `(ellenőrizendő)` right after it. The app shows a small ! sign instead of those words, and the voice leaves them out. Never leave it out for being uncertain. Details of both in the `draft-walk` skill.
- A tap on a ! sign, or a pointer resting on it, shows a note that says the issue: only one source, or the other source's value.
- Every stop has an `address`, or exact coordinates and `place`, its place in words. Only when the exact place cannot be found does the pin go to the middle of the street or square, or to the likeliest point: then a small green ? sign after the address says that it is a guess, in its note. The guess is only in `places.json`, so the import in the app refuses such a stop. Never write about the pin in a story. The rules are in the `draft-walk` skill.
- Style notes: `content/styles.json` is a short guide to the architectural styles that stops name, with what to look for on such a building. The app finds the names by itself in `What to look for` and in the area texts only (`src/library/styles.js`): the first mention of a style in the passage is in italics with an i sign, whose note gives the style's text and sources. Nothing is marked in the stop texts. The voice does not read the notes. The style texts follow the same source rules as stops, stay `draft` until the user checks them in chat, and never mention a building. Details in the `draft-walk` skill.
- Area guide: `content/areas.json` has a short text on each neighbourhood: its history, typical architecture and what to look out for, with the stops of the app that are in it. A stop is in one area at most; a stop the person made counts to the area of the nearest listed stop within 300 m. The texts follow the same source rules as stops and stay `draft` until the user checks them in chat. Put every new stop into its area. Details in the `draft-walk` skill.
- Every interface text exists in both languages in `src/i18n/strings.js`.
- `external-ai-prompt-generation.md` (new stops and style notes) and `external-ai-prompt-walks.md` (a whole walk, for `Import a walk`) are prompts for an outside AI, used with `StoryWatch-places.md` and `StoryWatch-styles.md`. They repeat the rules of the `draft-walk` skill and the formats of section 4 of `docs/PLAN.md`, and quote app labels: change them together. Their examples stay SAMPLE with `example.org`.

**Android**
- The app ID is `szalamandra.storywatch` and never changes. Debug builds add `.dev` (`StoryWatch dev`), so they sit beside the release with their own data. Scripts and device tests use the `.dev` app.
- The version and web page are set only in `package.json` (`version`, `homepage`). Gradle, the User-Agent in `capacitor.config.json` (`scripts/appInfo.js` writes it), Settings → About and the web page follow them.
- The release key never enters the repo or a chat, and is never replaced. For a test release use a throw-away key in the scratchpad, through `STORYWATCH_RELEASE_PROPERTIES`.
- Release builds are not shrunk (R8 off): Capacitor finds the plugins by name.
- `licences.txt` (Settings → About) is made by the Vite build from the production dependencies (`scripts/licences.js`). A new Android library outside Apache 2.0 needs its own entry there.
- Only `src/platform/android.js` talks to Capacitor. In a browser its functions do nothing.
- Back closes the top layer and never ends a walk.
- Native code is three small classes next to `MainActivity.java`. Read the comments before changing `FilesPlugin`: both the `"wt"` mode and keeping the text out of the call prevent data loss.
- Do not edit generated files: `capacitor.build.gradle`, `capacitor.settings.gradle`, `assets/public`.

**Not in this project:** Supabase, API keys in the frontend, paid providers added without asking, audio files, a separate authoring app.

Do not show a control, such as Listen, before it works.
