# Storywatch

Bilingual (English and Hungarian) app for self-guided architecture and history walks, starting with Krisztinaváros in Budapest. Local-first: no account, no required server.

React, Vite, plain JavaScript, npm, MapLibre GL JS 6. Capacitor for Android comes in Milestone 2. The full plan, the JSON formats and the milestones are in [docs/PLAN.md](docs/PLAN.md). Read the relevant section before starting a milestone, and do not build ahead of it.

**Status:** Milestone 1 is done (browser map preview with sample content). Next is M2a, the Android shell.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Local app |
| `npm test` | Unit tests. Use this, not `npx vitest`, which finds no tests when the folder is opened as `d:\` |
| `npm run test:e2e` | Browser tests on a production build, in the installed Edge, with a fake map server |
| `npm run build` | Production build in `dist/` |

After a map or theme change, use the `verify-app` skill. The fake map server cannot show everything the real one does.

## Rules that are easy to break

**Theme**
- Colours live only in `src/theme/tokens.css`. The map reads them through `readMapTokens()`.
- Dark is the default on first launch, even on a light device. Store the preference (`dark`, `light`, `system`), never the resolved theme.
- The script in `index.html` repeats the rules in `src/theme/appearance.js` so the first paint is right. Change both together.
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

**Not in this project:** Supabase, API keys in the frontend, paid providers added without asking, audio files, a separate authoring app.

Do not show a control, such as Listen, before it works.
