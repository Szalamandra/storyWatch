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
