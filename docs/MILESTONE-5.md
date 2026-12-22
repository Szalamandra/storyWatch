# Milestone 5: Discover

How Milestone 5 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer.

> **Status, 2026-12-17:** Built and checked in a desktop browser (unit and browser tests, and one real search of Wikipedia). Areas came after, the same day: see [Areas](#areas). Not yet on a real phone: see [Phone checklist](#phone-checklist).

## Context

Discover finds places with a Wikipedia article around a point you choose, so you can turn them into draft stops in a few taps, outside or at home.

You chose **no AI for now**. The app takes from Wikipedia only what is a fact there: the name, the place, the Wikidata ID and the article as the source. You write the two texts of the stop. For a place you want me to write, `Copy the details` gives you its names, links and coordinates to send me. There is no server, no key and no cost. AI can be a later step (M5b).

## How it works

1. **My walks → `Discover places`**, next to `Plan a walk`. It shows only when the map can be shown.
2. **Where should I look?** Move the map under the pin, as for a planner's start, and tap `Look here`.
3. **The list**, nearest first, and the same places as small round dashed pins with a magnifier on the map. The map shows the whole area once the answer is there.
   - `Distance from the point`: 250 m, 500 m (first) or 1 km. Changing it sends nothing (see below).
   - A line such as `53 places on Wikipedia within 500 m, and 8 of them may already be stops`.
   - Each row: the name in the story language where the article exists in it, Wikipedia's short description, the distance.
   - `You have this stop`: one of your stops has the same Wikidata ID.
   - `Maybe already a stop`: a stop of yours or of the app within 30 m has a similar name (section 4 of [PLAN.md](PLAN.md)). The app only says so; it never merges.
4. **One place** (from its row or its pin): its names in both languages, the description, the distance, the note above, the articles, `Copy the details` and `Make a stop`. A place you already have has no `Make a stop`.
5. **The form**: the title of the article in the language you write in, which you can change; `What to look for` and `Why it matters`, both needed; the kind of place, the minutes there, and `Use in planned walks`, unticked. The stop also gets the place, the Wikidata ID (`externalIds.wikidata`), the article(s) as sources with `supports: ['title']` and today's date, and `reviewStatus: 'draft'`.
6. **Save** puts it in your library as a stop in no walk, like `Add for planning`. Its card opens; it shows beside every walk, dashed, and in Places. `Add to this walk` works from its card.
7. **Back and Escape** go one step back: form → place → list → the walk. From `Look elsewhere`, Back returns to the list.

When something is missing, the list says so:

- Neither Wikipedia answered within 15 seconds: `Wikipedia could not be reached…` and `Try again`.
- One did not answer: its articles are missing, with `Try again`.
- Where articles are dense, one answer ends before 1 km: `There are so many articles here that Wikipedia gave them only up to about … m`.

## Rules

- Discover is the only place the app goes online for content. Wikipedia gets **only the point under the pin, rounded to about 10 m, and the radius**:
  - only after `Look here` or `Try again` is tapped;
  - never the live position, a stop or a walk. If you put the pin on your own position with the location button, that point is what you chose, and it is still rounded.
- **Never copy article text into a stop.** Only the title, the coordinates and the Wikidata ID are taken, with the article as the source of the title. The short description is shown, never stored.
- Stops from Discover are drafts. Only you mark them as checked, and only your tap sets `Use in planned walks`.
- Places stays offline.
- `externalIds.wikidata` was already in the stop format. The only new stored field is a walk's `area` (see [Areas](#areas)), optional, so walk files, backups and the database keep their versions.

## How Wikipedia is asked

`src/discover/wikipedia.js`, without React, so it is tested on its own.

- One request each to `hu.wikipedia.org` and `en.wikipedia.org`: `generator=geosearch` around the point, 1 km, at most 100 pages, with the coordinates, the Wikidata ID, the short description, the link to the other language and the article address. `origin=*` makes it an anonymous request allowed from any page; no extra headers, so the browser sends no preflight. On Android the WebView already adds `StoryWatch` to its User-Agent (`capacitor.config.json`).
- **One answer for every radius.** Wikipedia gives the nearest places first, so the places within 250 m or 500 m are all in the 1 km answer. Checked on the real Wikipedia around Krisztina tér: in Hungarian, 11 places within 250 m and 45 within 500 m, the same from a direct search and from the 1 km answer; in English the same for both.
- **Dense areas.** Around Krisztina tér the Hungarian Wikipedia has more than 100 articles within 1 km: the 100 nearest reach about 780 m (50 reached 540 m). The answer is about 73 KB. `lookAround()` gives `reach`, how far the answer is complete, and the list says so when the radius is larger.
- **Limits.** Wikipedia answered "too many requests" (429) after about ten quick requests from this PC. The app sends two per tap, so a person should not meet it; if one does, the note and `Try again` appear.
- The two languages are joined by Wikidata ID. A page without one keeps its own (`hu123`).
- Articles about areas also have a point. They are listed apart: see [Areas](#areas).

## Areas

Articles about a whole area, such as `Krisztinaváros`, `Budapest I. kerülete` or a county, also have a point, but you cannot stand in front of them. They are no stops, but good background for a walk. You accepted Wikipedia's licence, CC BY-SA 4.0, so the app may copy the **opening** of such an article, with a credit.

**Which articles are areas.** Wikipedia's coordinates have a type (`coprop=type`). An article is an area when either language types it `city`, `country`, `state`, `adm1st`, `adm2nd` or `adm3rd`. Checked within 1 km of Krisztina tér: the Hungarian Wikipedia types Krisztinaváros, Budapest I. kerülete, Budai Várnegyed, Naphegy and Buda as `city`; the English one types Krisztinaváros as `landmark`, "Bridges of Budapest" as `city`, and the county none. So English alone would miss most, and a wrong type moves an article only to the other list; nothing is hidden.

**In Discover:**

- The list counts and shows only places. Under it, `Areas around here`, nearest first, with no pins: an area's point is only its middle.
- An area's card shows `The area`: its opening, asked from Wikipedia with **only the article's title** when the card opens, and a credit line such as "From the Wikipedia article *Krisztinaváros*. Text under *CC BY-SA 4.0*.", both links. `Copy the details` stays; there is no `Make a stop`.

**In a planned walk** (the panel after `Find a walk`), `About the area`:

1. The hint says that only the start is sent, and `Look on Wikipedia` asks for the articles around the start, the same way as `Look here` (rounded to about 10 m, 1 km). Nothing is asked before the tap.
2. The area articles within 1 km, at most 6, as buttons. The chosen one is filled and has a tick.
3. Its opening and the credit line, with `Leave out`.
4. `Save walk` stores it as the walk's `area`. `Another walk`, `Previous walk` and leaving out stops keep the choice; another start (more than about 10 m away) asks again.
5. The saved walk has `About this walk` with `The area`: the `Draft` notice, the text and the credit line. Listen reads it when there is no overview.

**What is kept.** Whole paragraphs of the opening (`exintro`, `explaintext`) while the total stays within 700 characters, always at least the first; a sentence is never cut. `shortened` lists the languages where paragraphs were left out, and the credit says so. A first paragraph over 5,000 characters is not taken. Openings around Krisztina tér are short: Krisztinaváros 298 characters in Hungarian and 645 in English (two paragraphs), Naphegy 303. An opening read once is kept while the app runs, so a card opened again asks nothing.

**Stored:** `area` on a walk of the library, `{ text: { hu?, en? }, sources: [{ id, title: 'Wikipedia: …', url, language, accessedOn }], shortened: [...], licence: 'CC BY-SA 4.0' }` (`areaText` in `walk.js`). Backups carry it; it is a new optional field, so the backup version stays 3 and an older app restores the walk without it. Walk files cannot carry it.

## Files

| File | Work |
|---|---|
| `src/discover/wikipedia.js` (new) | The request, reading and joining the answers, `reach`, the radius filter, `You have` and `Maybe`, the stop, the copied text |
| `src/components/Discover.jsx` (new) | The list, one place, the form |
| `src/app/App.jsx`, `src/app/walkState.js` | Panels `discoverPlace`, `discover`, `found` and `foundStop`; the search, its pins and area; saving |
| `src/map/MapView.jsx`, `src/components/StopPin.jsx`, `src/app/app.css` | `FoundPin` and `FoundMark`; the `area` prop, fitted once when it changes; `is-always` for pins that show at every zoom |
| `src/map/walkMath.js`, `src/library/plannedWalk.js` | `boxAround()`, now shared with `reachBox()` |
| `src/components/Library.jsx` | `Discover places` |
| `src/i18n/strings.js` | The texts in both languages |
| `src/components/AreaText.jsx` (new), `src/components/PlannedWalk.jsx`, `src/components/panels.jsx` | Areas: the opening and its credit, `About the area`, `The area` under `About this walk` |
| `src/formats/walk.js`, `src/formats/backup.js`, `src/library/plannedWalk.js` | `areaText`; `area` on a walk of the library and in backups |
| `tests/unit/discover.test.js`, `tests/unit/planned.test.js`, `tests/e2e/discover.spec.js` (new) | Made-up Wikipedia answers in the real shape |

## Checks

- `npm test`: the request holds only the point and the radius; reading and joining the languages; pages without a place are left out; nearest first; one language failing; `reach` of a full answer; the radius filter; `You have` by Wikidata ID, `Maybe` by a similar name within 30 m and not at 40 m; the stop passes the stop check with its source and Wikidata ID; a backup with such a stop restores; the copied text; Back through the panels.
- `npm run test:e2e`, new `tests/e2e/discover.spec.js`, with Wikipedia answered by the test:
  - no request before `Look here`, and the request carries only the point under the pin and the radius, also with the location on and the map dragged away from it;
  - the list, the count line, the pins, another radius without a request, `Maybe` and `You have`;
  - a card from the list and from a pin; the links; `Copy the details`;
  - `Make a stop`: the title from the article, the check, saving, its card with the Wikipedia sources, the dashed draft pin; looking again says `You have this stop`;
  - without internet, and with one Wikipedia missing; `Try again`;
  - Back and Escape step by step, the form keeping its text;
  - Hungarian.
- Areas, in `npm test`: a type in either language makes an area; the paragraph rule and `shortened`; the opening's sources, licence and date, asked once; a planned walk keeps its area through changes and a backup. In `npm run test:e2e`: the areas section without pins or `Make a stop`, the opening and the credit links, asked with only the title, and not again; in the planner no request before `Look on Wikipedia`, only the start sent, choose, `Leave out`, choose again, a changed walk keeps it, saved, `About this walk` → `The area`, after a reload and in Hungarian; without internet and `Try again`; another start asks again.
- The real Wikipedia from this PC, in Edge on the dev server, around Krisztina tér: two requests per search and none before `Look here`; 53 places within 500 m, 8 maybe already stops (among them the Krisztina tér school and the Krisztinaváros church, which the app has); screenshots in English (dark, 390 × 844), Hungarian (dark, 360 × 640) and wide (light, 1200 × 760). In the wide one the Hungarian Wikipedia did not answer (429 after my many test requests), and the note showed.
- Areas on the real Wikipedia, in Edge on the dev server, one page: a walk planned from Krisztina tér, no request before `Look on Wikipedia`, then two with only the rounded start; six areas offered (Krisztinaváros, Castle Quarter (Budapest), Buda, Naphegy, Várkerület, Inner City (Budapest)); choosing Krisztinaváros sent only its title, two requests; saved, `About this walk` → `The area` in English and Hungarian with the credit. In Discover, 45 places within 500 m and 3 areas apart; the Krisztinaváros card asked nothing more. Six requests in all. Screenshots in English (dark, 390 × 844), Hungarian (dark, 360 × 640) and wide (light, 1200 × 760); with made-up answers also the chosen area button in both themes.
- Not checked: the emulator cannot reach Wikipedia, because the PC's antivirus re-signs its connections, as with the map tiles.

## Phone checklist

Put the app on the phone as in [Milestone 2](MILESTONE-2.md#phone-checklist). The checklists of Milestones 2 to 4 are still open.

- [ ] My walks → `Discover places`: the pin and `Look here`. Nothing is asked before the tap
- [ ] Around Krisztina tér: the list and the round dashed pins. Can you tell them from stops, in both themes and in daylight?
- [ ] Change the distance: the list and the map follow at once, without waiting
- [ ] Open a place from its row and from its pin. Both article links open in the browser, and Back returns to the app
- [ ] `Copy the details`, then paste them into a message: names, links and coordinates on separate lines
- [ ] `Make a stop`, write the two texts, save: its card opens, `Draft`, the Wikipedia sources. Its pin shows beside the walk and in Places
- [ ] Look again at the same place: `You have this stop`
- [ ] Airplane mode, `Look here`: the message and `Try again`. Turn it off and tap `Try again`
- [ ] The Back button: form → place → list → the walk, never ending a walk
- [ ] With the location on, the location button while choosing: the pin goes to your position. Is that what you expect?
- [ ] Around Krisztina tér, `Areas around here` under the list: open `Krisztinaváros`. The opening, and the two links of the credit line open in the browser
- [ ] Plan a walk from Krisztina tér, `Look on Wikipedia`, choose an area, save. `About this walk` → `The area`, in both languages, and Listen reads it
- [ ] Is the chosen area button easy to tell from the others, in both themes and in daylight?

# After the first phone check

The user tried the app on the phone and asked for five changes. Nothing new is stored, so the backup and file formats stay as they were.

## What changed

1. **Address under a stop's title.** A small line under the title: the street and number, `near …` when the app knows only a house close by, and the distance once the position is known (`Krisztina tér 4, 350 m away`). A stop of the app takes its address from `places.json`. Any other stop gets the nearest house within 60 m from the address list that comes with the app, read once, the first time it is needed. Nothing goes online, and the position is never asked for here.
2. **Tap to read on.** While Listen reads, a tap on a sentence or a heading starts the reading again from there. A tap on a ! or i sign, or on a link, only opens it, as before. A hint under the button says so while reading. On Android the native reader already ends the old reading when a new one starts, so nothing native changed.
3. **No sample walk.** With no walk open, a start panel offers `My walks`, `Plan a walk` and `Find a place`, over the stops of the app around Krisztina tér. My walks no longer lists the sample. The made-up sample file is a test file now: `tests/fixtures/sampleWalk.json`.
4. **The map credit folds.** It shows when the map appears, then folds into its ⓘ 5 seconds after the map is drawn, or at the first touch of the map. After that only the ⓘ opens it. OpenStreetMap's attribution guidelines allow this (1.5.2). Settings keeps the full credits.
5. **A description of planned walks.** `The walk`, in the planner and under `About this walk` of a saved planned walk: length, time with the stops, climb, districts, start and end, the kinds of stops, the styles named in What to look for, and how many stops are drafts. Only facts the app has. It is worked out when shown, so it follows changes to the stops. `The area` follows it if one was chosen.

## Files

| File | What |
|---|---|
| `src/library/stopAddress.js` (new) | The address of a stop, from the places of the app or the nearest house |
| `src/formats/address.js`, `scripts/places.js` | `nearestHouse()` and `readAllHouses()` moved here from `scripts/places.js`, for the app and `build-catalogue` |
| `src/library/walkDescription.js` (new) | `describeWalk()` and `useWalkDescription()` |
| `src/speech/sentences.js`, `src/speech/useReader.js`, `src/components/Listen.jsx` | Sentences of a story, reading from a part, the hint |
| `src/components/panels.jsx` | `NoWalk`, the address line, `readingOf()` and the tappable passages, `The walk` in About this walk |
| `src/components/PlannedWalk.jsx` | `The walk` in the planner |
| `src/map/attribution.js` (new), `src/map/MapView.jsx` | The folding credit |
| `src/library/useLibrary.js`, `src/app/App.jsx`, `src/components/Library.jsx`, `src/map/walkMath.js` | No sample walk; the map around Krisztina tér with no walk |
| `src/i18n/strings.js` | The new texts in both languages |

## Checks

- `npm test`: 158 passed. New: sentences joined give the text again and brackets are not cut; descriptions in English and Hungarian, a loop and a one-way walk; the address of a place of the app, of a near house, and none beyond 60 m; the map with no walk.
- `npm run build-catalogue` after moving the address code: 116 places, 106 with an address, `places.json` unchanged.
- `npm run test:e2e`: `openApp()` imports the made-up sample through My walks, so the older tests keep their five pins. New tests: the start panel and no sample in My walks; the address line on a stop of the app and on an own stop near a house, and the distance only after the location button; a tap on a sentence or a heading while reading starts the voice there, a tap on a ! sign does not, and the hint shows only while reading; the credit folds after 5 seconds and at the first touch, and the ⓘ opens it again; `The walk` in the planner, following a left-out stop, and in About this walk after saving. All pass.
- The real map (`LIVE_BASEMAP=1`), with screenshots: the start panel, the folded and the opened credit, a stop with `Krisztina tér 4` in both themes, Hungarian at 360 × 640, and a wide window. At 360 × 640 the first version showed no stops of the app: the box around Krisztina tér was fitted below zoom 14. It now shrinks on a small screen to what fits at zoom 14.
- The device tests (`tests/android/`) are updated the same way, with a new start-panel test and a tap on a sentence while reading.

## Phone checklist

- [ ] First start, or after deleting every walk: the start panel and the dashed pins of the app around Krisztina tér
- [ ] My walks has no sample. Open a walk of the app, then delete it: the start panel comes back
- [ ] Open a stop of the app: its street and number under the title, small. One with `near …`
- [ ] Turn on the location, then open a stop: the distance after the address. Does it change as you walk?
- [ ] A stop you made in Discover: `near …` the closest house, or only the distance
- [ ] Listen, then tap a sentence lower down: the voice starts again from there, and the notification stays. Tap a heading too
- [ ] While reading, tap a ! sign: its note opens, and the reading goes on
- [ ] Is a tap on a sentence easy to hit, and does a scroll of the card ever start the reading by mistake?
- [ ] The map credit: open at the start, folded into the ⓘ after 5 seconds. The ⓘ opens it again. Readable in daylight?
- [ ] Plan a walk: `The walk` above the stops. Leave out a stop: the description follows
- [ ] Save it, then `About this walk`: `The walk`, in English and in Hungarian, and Listen reads it

# Neighbourhood texts for planned walks

The user asked for useful information in a planned walk's description, such as typical architecture and history, mixed when the walk covers more areas. Chosen by the user: one block per neighbourhood; history, architecture and what to look out for, without people; Wikipedia only where the app has no text of its own.

## What changed

1. **Area texts.** A planned walk shows a block for up to three of its areas, those with the most stops, in walking order: in the planner below the stops, and in `About this walk` after `The walk`, where Listen reads them too. They have the ! and i signs of stops, one list of sources, and a draft line while a text is not checked.
2. **`Areas:` in `The walk`** names all the areas of the walk, also those without a block.
3. **Wikipedia in the planner** is offered only when no area of the walk has a text. A walk saved earlier with a Wikipedia text keeps it, after the blocks.
4. **The guide**, `content/areas.json`: 12 areas of Buda, all drafts. The stops in Pest, in Kelenföld, Őrmező and Albertfalva, the Chain Bridge, the Millenáris and the Pál-völgyi cave are in no area yet.

Nothing new is stored: the texts are chosen when shown. The walk and backup formats are unchanged.

## Files

| File | What |
|---|---|
| `content/areas.json` (new) | The guide; the app reads the copy in `public/catalogue/` |
| `src/formats/areas.js` (new) | Its format and check |
| `src/library/areas.js` (new) | Reads it, and chooses the areas of a walk |
| `src/library/walkDescription.js` | `Areas:`; the areas come before the rest of the description, which waits for the address list |
| `src/components/panels.jsx`, `src/components/PlannedWalk.jsx`, `src/app/App.jsx` | The blocks, Listen, and when Wikipedia is offered |
| `scripts/build-catalogue.js`, `scripts/catalogue.js`, `scripts/check-walk.js` | Check and copy the guide, list the stops in no area. A draft may not be called `styles` or `areas` |
| `tests/unit/areas.test.js`, `tests/e2e/areas.spec.js` (new) | Tests |

## Checks

- `npm test`: 168 passed.
- `npm run test:e2e`: 84 passed, 7 skipped (the real-map ones).
- The real map (`LIVE_BASEMAP=1`), with screenshots: a walk in one area in Hungarian at 360 × 640 in Dark, and one across three areas in a wide window in Light, in the planner and in About this walk.
- Not run: the device tests. Nothing native changed.

## Phone checklist

- [ ] Plan a walk around Krisztina tér: below the stops, the text on Krisztinaváros, with its draft line and sources
- [ ] Plan one across the Castle and Tabán: one block for each area, in walking order. Leave out every stop of one area: its block goes
- [ ] Is it readable in the street, or too long?
- [ ] Save it, then `About this walk`, in English and in Hungarian. Listen reads the areas, in the right voice
- [ ] Tap a ! sign and an i sign in an area text
- [ ] Airplane mode: the area texts still show
- [ ] A walk in Pest: no area text, and the planner offers Wikipedia as before
- [ ] An older saved walk with a Wikipedia text still shows it

# Time at each stop

The user wanted to choose how long the times count at each stop, instead of each stop's own minutes only.

## What changed

1. **Settings, `Time at each stop`**, with an icon for each: `As the stop says` (the stop's own `visitMinutes`, the default, as before), `No time`, `Reading time` (about as long as the voice takes to read the card: its words at 150 a minute in English, 110 in Hungarian, rounded up) and `Set minutes`, which opens a slider of 1 to 20 minutes under it.
2. **It changes** `At stops` and the walk's time in the walk summary, the stop list, `The walk` description, and the planner's budget and figures. A planned walk shown when the choice changes keeps its stops until the next `Plan`.

The choice is kept on the device in `storywatch.stopTime`, like the theme. Backups and walk files do not change, and the `Minutes at this stop` fields stay.

## Files

| File | What |
|---|---|
| `src/library/stopTime.js` (new) | The choice, the reading time, and copies of stops with the chosen minutes |
| `src/app/App.jsx`, `src/components/PlanWalk.jsx` | Apply it to the shown walk, the planned walk and the planner's stops |
| `src/components/Settings.jsx`, `src/components/icons.jsx`, `src/app/app.css`, `src/i18n/strings.js` | The choices, their icons and the slider |
| `tests/unit/stopTime.test.js`, `tests/e2e/stopTime.spec.js` (new) | Tests |

## Phone checklist

- [ ] Settings, `Time at each stop`: the four choices with their icons, readable in Dark and Light
- [ ] `Set minutes`: the slider opens under it and is easy to move with a finger; `At stops` of a walk follows
- [ ] `No time` and `Reading time`: `At stops` changes; is the reading time about right when Listen reads a stop?
- [ ] Plan a walk with `Set minutes` at 15: fewer stops fit than with `No time`
- [ ] Close and open the app again: the choice is kept

# Language in Settings

Settings had only `Language of the stories`, so choosing English there changed the stops but not the menus: the menu language was only in the EN and HU buttons of the header. The user asked to remove `Language of the stories`, which made no sense.

## What changed

1. **Settings, `Language`** (`Nyelv`), English or Magyar: the same choice as the header buttons, kept in `storywatch.uiLanguage` as before. The header buttons stay.
2. **`Language of the stories` is gone.** The stories follow the language of the app. A story that is missing in it still shows in the other language and says so. `storywatch.storyLanguage` is no longer read; a value left on a device is ignored.
3. **Backups** (still version 3, see section 5 of `PLAN.md`): `preferences.storyLanguage` stays, because older apps and older backups need it. New backups always write `same-as-ui`, and a restore ignores the value. The backup samples are unchanged and restore as before.

## Files

| File | What |
|---|---|
| `src/components/Settings.jsx`, `src/app/App.jsx`, `src/i18n/strings.js` | The `Language` choice; the story choice and its texts removed |
| `src/i18n/story.js`, `src/library/preferences.js` | No more loading or saving of the story language; backups write `same-as-ui` |
| `tests/e2e/library.spec.js` | Tests |

## Phone checklist

- [ ] Settings, `Language`: choosing English or Magyar changes the menus and the stops at once, and the globe of the header ticks the same one
- [ ] Settings has no `Language of the stories`
- [ ] A backup made before this change restores, and the language stays as it was

# Language globe in the header

The user asked for a small language sign in the main window instead of the EN and HU buttons, which opens English or Hungarian.

## What changed

1. **A globe** in the header, before Places and Settings, replaces the EN and HU buttons. Its name for screen readers says the current language (`Language: English`, `Nyelv: Magyar`).
2. **A tap opens a small menu under it**: `English` and `Magyar`, each in its own language. The chosen one has a tick and is bold. A tap on the other changes the app at once and closes the menu. The choice is the same as in Settings and is kept as before.
3. **Closing**: a tap outside the menu, Escape or Back closes it, and nothing else. The menu is a non-modal `<dialog>`, so the Back handler of `App.jsx` closes it like any open window.
4. The header has one button fewer, so the name has more room on narrow phones.

## Files

| File | What |
|---|---|
| `src/components/Header.jsx`, `src/components/icons.jsx`, `src/app/app.css` | The globe, its menu and their look |
| `src/components/Settings.jsx` | A comment |
| `tests/e2e/helpers.js` (`chooseLanguage`), `tests/e2e/*.spec.js`, `tests/android/*.spec.js` | The tests choose the language through the globe; a new test for the menu |

## Phone checklist

- [ ] The globe is easy to see in Dark and Light, and the header fits in one line
- [ ] A tap on it opens English and Magyar under it, over the map; the current one is ticked
- [ ] Choosing the other changes the menus and the stops at once
- [ ] Back closes the menu and nothing else; a tap on the map closes it too