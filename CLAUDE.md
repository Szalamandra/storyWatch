# Storywatch

Bilingual (English and Hungarian) app for self-guided architecture and history walks, starting with Krisztinaváros in Budapest. Local-first: no account, no required server.

React, Vite, plain JavaScript, npm, MapLibre GL JS 6, Capacitor 9 for Android. The full plan, the JSON formats and the milestones are in [docs/PLAN.md](docs/PLAN.md). Milestone 2 has its own file, [docs/MILESTONE-2.md](docs/MILESTONE-2.md), which is newer where they differ. Read the relevant section before starting a milestone, and do not build ahead of it.

**Status:** Milestone 1 is done. M2a (Android app) is done on the emulator. Next is M2b (import and library), after the user has tried M2a. See the status in `docs/MILESTONE-2.md`.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Local app |
| `npm test` | Unit tests. Use this, not `npx vitest`, which finds no tests when the folder is opened as `d:\` |
| `npm run test:e2e` | Browser tests on a production build, in the installed Edge, with a fake map server |
| `npm run build` | Production build in `dist/` |
| `npm run emulator` | Starts the virtual phone in the only graphics mode that works on this PC |
| `npm run android` | Builds, installs and starts the app on the running emulator or phone. Needs `JAVA_HOME` and `ANDROID_HOME` |
| `npm run test:android` | Device tests. **Erases the app's data on that device** |

After a map or theme change, use the `verify-app` skill. The fake map server cannot show everything the real one does. After an Android change, use `verify-android`.

## Rules that are easy to break

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

**Theme**
- Colours live only in `src/theme/tokens.css`. The map reads them through `readMapTokens()`. The launch screen needs two copies of the dark background: `capacitor.config.json` and `android/app/src/main/res/values/colors.xml`.
- Dark is the default on first launch, even on a light device. Store the preference (`dark`, `light`, `system`), never the resolved theme.
- The script in `index.html` repeats the rules in `src/theme/appearance.js` so the first paint is right. Change both together.
- The loading page is in `index.html`, so it shows before the app code runs. `App.jsx` hides it when the map is drawn, or after 5 seconds, and shows it again for `Load street map`. It and the logo stay dark in Light, because the drawings have cream parts.
- `src/assets/*.png` are the original drawings. The app uses the small copies: `logo.webp` and `loading.webp` there, `public/favicon.png`, and under `android/app/src/main/res/` `mipmap-xxxhdpi/ic_launcher_foreground.webp` and `drawable-nodpi/launch_logo.webp`. If a drawing changes, make them again.
- Selected states need shape, size or text as well as colour.

**Map**
- `MapView` creates one map and keeps it mounted. Panels and settings open over it.
- Route layers are added only in `composeStyle()`. Do not call `map.addLayer` or `map.addSource`: a theme switch would drop them.
- The route goes just below the street names. OpenFreeMap's dark style has labels below its roads, so "before the first label" hides the route.
- Keep the map attribution visible.

**Content**
- Never invent facts about Budapest. Sample content stays marked as sample and links to `example.org`.
- A source link must have been opened and must support the text it is attached to.
- Every interface text exists in both languages in `src/i18n/strings.js`.

**Android**
- The app ID is `szalamandra.storywatch` and never changes.
- Only `src/platform/android.js` talks to Capacitor. In a browser its functions do nothing.
- Back closes the top layer and never ends a walk.
- Native code is two small classes next to `MainActivity.java`. Read the comments before changing `FilesPlugin`: both the `"wt"` mode and keeping the text out of the call prevent data loss.
- Do not edit generated files: `capacitor.build.gradle`, `capacitor.settings.gradle`, `assets/public`.

**Not in this project:** Supabase, API keys in the frontend, paid providers added without asking, audio files, a separate authoring app.

Do not show a control, such as Listen, before it works.
