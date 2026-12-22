# Milestone 4: stops on the map, stops in the app, a livelier planner

How Milestone 4 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer. The research milestone that was called M4 (Discover) is now M5.

> **Status, 2026-12-15:** Built and checked in a desktop browser (unit and browser tests). Not yet on a real phone: see [Phone checklist](#phone-checklist).
>
> **2026-12-16:** M4d added: the Places screen, and disagreeing sources shown in italics. Then M4e: streets, a filter and `Nearest to me` in Places, and parks as a kind of their own (backup version 3). Checked in a desktop browser only.

## Context

You had four ideas:

1. A stop you remove from a walk should stay on the map, just not in the route.
2. Stops should come with the app. When you look at a part of the map, you can add its stops and pick in the planner. Drafts, and anything that is not certain, look fainter than checked stops.
3. After planning, `Another walk`, as a random mix.
4. Edit a planned walk afterwards. The length stays in the planner form, but it is remembered.

**Two rules changed, by your decision:**

| Before | Now |
|---|---|
| Real walks are files in `content/drafts/`, not part of the app | The valid files in `content/drafts/` are built into the app by `npm run build-catalogue` |
| Drafts are imported by you | Drafts ship with the app, marked as not checked. Only you mark a stop as checked |

## M4a: Stops stay

- **Removing a stop from a walk keeps it** in the library (`planRemoveStop`). Only a made-up stop goes, if no other walk has it.
- **Deleting a walk** keeps its stops. An unticked box, `Also delete its N stops that no other walk uses`, deletes them too (`planDelete(…, { withStops })`). A made-up walk always takes its own stops with it.
- **The map shows your other stops**, those not in the open walk: smaller pins without a number, from zoom 14 (`CLOSE_ZOOM` in `MapView.jsx`). They also show beside the sample walk, which is how a new person finds them. Made-up stops never show beside a walk.
- **A tap on such a pin** opens its card (panel `other`):
  - `Add to this walk`, with the place in the walk. Not for the sample or a made-up walk.
  - `Use in planned walks` and `Mark as checked`, as on any stop.
  - `Delete this stop`, for a stop that no walk has (`planDeleteStop`).
- **Storage:** the database and the backup already allowed a stop in no walk. No version changed. A test proves such a backup restores. An older app restores those stops and does not show them.

## M4b: Stops that come with the app

- **The command:** `npm run build-catalogue` reads every file in `content/drafts/` with the code of the import (`scripts/readContent.js`, shared with `check-walk`): `readWalk` or `readStops`, then addresses to coordinates.
  - It writes `public/catalogue/`: `index.json` (each file's name, kind, walk ID and title, area box, number of stops and of checked stops) and one file per walk or stops file, with coordinates only.
  - It leaves out a file that is not valid, a made-up file, and a file with a stop whose ID another file uses for other content, and says why. Today that is `kv-greguss-4-stops.json`, until it has coordinates.
  - Like `public/paths/`, the folder is made only by the command.
- **Reading:** `useCatalogue()` reads the index at the start, and a file only when its area comes into view.
- **On the map:** stops of the app that are not in your library show like your other stops.
  - A checked stop has a full outline.
  - A draft is lighter, with a dashed outline. Its label says `Draft`, and its card says that the facts are not checked. Shape and text, not only colour.
  - A stop already in your library shows once, with your edits.
- **Adding:**
  - A stop's card has `Add for planning`.
  - The planner form, once the start is chosen, says `The app has 9 more stops within reach of the start` with `Add them for planning`. "Within reach" is as the crow flies, there and back for a loop, with the time at the stop. The files of the app's stops in that area are read for it (`reachBox()`), wherever the map is: before, only the files whose area the map had shown were counted.
  - Both tap-only actions add the stops to your library and switch on `Use in planned walks`. The plan is the same kind as an import (`compareStop`), so IDs, reimport and edits follow the usual rules.
  - **Changed from the plan:** the offer was first a bar over the map. It covered pins, and in the walk panel it made the panel grow after the map had fitted the walk. It is in the planner form instead, where you pick from those stops next anyway.
- **Walks in the app:** `My walks` lists the walks of the app that are not in your library. Choosing one opens the usual import preview.

## M4c: The planner

- **Remembered choices:** length, way, kinds of place, `Avoid steps` and `Also use drafts` are kept on the device (`storywatch.planSettings`, `src/library/planSettings.js`), like the theme. The start is not kept. Backups do not carry them.
- **`Another walk`** (`randomOne()` in `src/routing/planWalk.js`):
  - The candidates are tried in a shuffled order and put in where they cost least, while the walk fits. Then the order is made as short as it gets, and a second round tries again.
  - It never goes over the length.
  - It makes 16 mixes and keeps the new one with the most stops. A single mix could start with a far stop and use up the walk with it: on the real paths around Krisztinaváros, 60 minutes from one start, single mixes had 1 to 5 stops where the best walk had 6; the fullest of 16 had 4 to 6.
  - It avoids every set of stops shown since the form was sent. If no mix is new, it says `No other walk fits these settings`.
  - The random numbers come from a seed made in the app (`seededRandom`), so tests can repeat a walk.
- **`Previous walk`** goes back through the walks of this planning.
- **Pins in the result:** the stops left out show as pins at every zoom. A tap leads to their row, with `Add anyway`. A tap on a chosen pin leads to its row, with `Leave out`.
- **Editing later:** a saved planned walk is a normal walk. Add stops from the pins beside it or the Stops panel. The route is calculated again after every change, as before.

## M4d: Places, and disagreements in italics

You asked for a table of contents with a search, reachable from the menu, searching mainly by address, in a file of its own. And for disagreements in the texts to be written one way and kept.

- **Opening it:** a magnifier in the header, left of Settings (`Find a place`). It is hidden while you plan a walk, choose a place, or make or edit a stop, because opening a stop then would break that step. Back and Escape close it.
  - **The header on phones:** with one more button, the line did not fit 360 px. The buttons now have no gap between them (each has room inside), and up to 400 px the name is a little smaller. The small logo now hides below 360 px instead of below 346 px.
- **The list:** every stop of the app, by district (`District XII`, `XII. kerület`), then street and house number. Each row: the title, the address, and `Draft`. Your own stops that the app does not have come last, under `Your own stops`, without an address. A stop in your library shows with your edited title.
- **The data:** `npm run build-catalogue` also writes `public/catalogue/places.json` (`scripts/places.js`), so the screen does not read every catalogue file:
  - The address is the one the draft gives. Otherwise it is the nearest house of `public/addresses/` within 60 m, shown as `near Attila út 12`.
  - The district comes from the postcode (1123 → XII). Without one, from the nearest house with a postcode within 150 m, or else from all houses within 600 m, if they agree.
  - Today: 79 stops, 75 with an address, 27 of them only "near" one.
- **Searching** (`src/library/places.js`, `src/components/Places.jsx`):
  - Without accents or capitals, with the short forms of the address list (`u.` is `utca`). Every word typed must start a word of a title, in any language, or of the address.
  - `XII. kerület`, `12. ker.` or `District XII` keep only that district.
  - An address with a house number is looked up in the address list of the app (`readAddress()`, `findAddress()`), and the stops within 600 m are listed with their distance. Nothing is sent online.
- **Opening a stop:** the screen closes. A stop of the open walk opens as usual. Any other stop opens as a stop beside the walk, after its catalogue file is read (`useCatalogue().load(name)`). The map then zooms in to at least 15, so its pin shows.
- **Disagreements:** a story gives the stronger source's value first, and the other in brackets that start with `or` or `vagy`: `527 m (or 529 m)`. The app shows only the stronger value, with a small ! sign after it whose note gives the other value (`src/components/uncertain.js`); the voice reads both, as written. The rule is in the `draft-walk` skill. All drafts were rewritten this way, and the values that had been left out were put back after checking each one in its source again. Since 18 December 2026 a fact that only one source gives is followed by `(to be checked)` or `(ellenőrizendő)`. The app shows a small ! sign instead of those words; a tap, or a pointer resting on it, shows a note that says only one source gives it. The voice leaves the check words out.

## M4e: Streets, a filter, the nearest first, and parks

You asked for more work on Places: street names, a filter, the nearest places first, and parks as a kind of their own.

- **Street names** (`lookUpTyped()` in `src/library/places.js`):
  - **Suggestions:** from 3 letters on, a search without a house number suggests up to 5 streets of the address list whose names start with it, each with its districts (`Attila út, Districts I, XII`). A tap puts the name in the field.
  - **Unfinished words:** the last word is not read as a short form until a space or a dot follows it, so `Attila u` still finds `Attila út`. The word search works the same way.
  - **A whole street name:** lists the stops on that street by house number (`On and near Attila út`), then those within 80 m of one of its houses, with their distance.
  - **Repeats and memory:** the matching names and addresses below no longer repeat what is listed above. The last 3 files of the address list stay in memory while typing.
  - **Limit:** a street is suggested only by the start of its name: `Gellért` does not suggest `Szent Gellért tér`, but the word search still finds the stops there.
- **Filter:**
  - Tick boxes as in the planner: the six kinds, then `Drafts` and `Checked`. What is unticked is hidden from the list, the search and the nearest.
  - While anything is unticked, a line says `12 of 79 places`. The filter resets when Places closes.
- **Nearest to me:**
  - The tap turns the position on, as the location button does, but the map does not move. The list is then ordered by distance, with `N m away`, and the button reads `By district`.
  - While the position is coming: `Finding where you are…`. If it is not allowed or not found, the location messages show in Places too.
  - The position stays in memory, and the dot stays on the map until the location button turns it off (`turnOn()` in `useLocation`).
- **Parks:**
  - The new category `park` has the tree pictogram. `square` now means a square and has a fountain.
  - The four real squares were all parks and are `park` now: Horváth-kert, Vérmező, Tabán park and Feneketlen-tó. The sample walk's small park is too.
  - Stops already in the library stay `square` until their file is imported again.
  - The planner's choices saved before parks existed get parks where they had squares (`offered` in `storywatch.planSettings`).
  - Backups are version 3 (see section 5 of [PLAN.md](PLAN.md)). Walk and stops files stay version 1.

## Files

| File | Work |
|---|---|
| `scripts/build-catalogue.js`, `scripts/catalogue.js`, `scripts/readContent.js` | The command, its testable part, the reading shared with `check-walk` |
| `src/library/catalogue.js`, `src/library/useCatalogue.js` | Loading, stops beside a walk, the plans for adding |
| `src/library/walkStops.js`, `src/library/library.js`, `src/library/libraryStore.js` | Removing keeps; deleting with the choice; a plan without a walk |
| `src/library/planSettings.js`, `src/library/plannedWalk.js` | Remembered choices; stops within reach |
| `src/routing/planWalk.js`, `src/routing/tasks.js` | `randomOne`, `seededRandom`, `seed` and `avoid` in the task |
| `src/map/MapView.jsx`, `src/components/StopPin.jsx`, `src/app/app.css` | `OtherPin`, `other-host`, the zoom class `is-close` |
| `src/components/panels.jsx`, `Library.jsx`, `PlanWalk.jsx`, `PlannedWalk.jsx`, `src/app/App.jsx`, `walkState.js` | Card, delete choice, walks in the app, the offer near the start, Another and Previous |
| `scripts/places.js`, `src/library/places.js`, `src/components/Places.jsx`, `Header.jsx`, `icons.jsx` | M4d: the list of places, the search, the screen and its button |
| `scripts/places-list.js` | `StoryWatch-places.md`, the same places as tables with contents, written by `build-catalogue` for checking. The app does not use it |
| `scripts/styles-list.js` | `StoryWatch-styles.md`: the style notes, the stops and areas that name each style, and style words in the stops that no note covers yet (from a fixed list), written by `build-catalogue` for writing missing notes. The app does not use it |
| `src/components/uncertain.js` | M4d: the ! signs after a disagreement or a fact to be checked, and their notes |
| `src/library/places.js`, `src/components/Places.jsx`, `src/map/useLocation.js`, `src/formats/address.js` | M4e: streets, the filter, the nearest first; `plainKey()` and `districtOf()` |
| `src/formats/walk.js`, `src/formats/backup.js`, `src/components/icons.jsx`, `src/library/planSettings.js`, `tests/fixtures/backup-v3.json` | M4e: parks, backup version 3 |

## Checks

- `npm test`: removing keeps; the delete choice; deleting a stop; a backup with a stop in no walk; the catalogue build (valid, broken, made up, clash, address); stops beside a walk; `randomOne` fits and varies; the remembered choices; stops within reach.
- `npm run test:e2e`, new `tests/e2e/beside.spec.js` with a made-up catalogue: pins and their draft look, the card, adding for planning, the offer near the start, walks in the app, removing and adding back, deleting with both choices, Another and Previous, remembered choices.
- The start-up helper of the browser tests now waits up to 15 seconds for the first page: a fresh browser on this PC took 6 seconds to load the app's code.
- M4d: `tests/unit/places.test.js` (the brackets, districts, the nearest house, the build of the list, edited titles and own stops, the search, an address typed in) and `tests/e2e/places.spec.js` (the list, a title and an address search, a stop far from the map opening with its pin, the ! signs and their notes, the button hidden while planning).
- M4e: unit tests for street suggestions and the street section, unfinished words, the filter, the order by distance, parks in the planner's saved choices, the version 3 backup and every backup sample restoring; browser tests for a suggested street, the filter, `Nearest to me` with a made-up position, and a park pin. On the emulator, `npx playwright test -c tests/android backup` passed with backup version 3.
- The planner's offer: a unit test that `reachBox()` holds every stop within reach, and a browser test with a file of stops out of the map's view but within reach. From Krisztina tér with 60 minutes, the real catalogue gave 40 stops before the fix and 61 after.
- A walk's view leaves room for the whole dock, notices included, up to 62% of the map; on a short map the top margin gives way first (`overviewPadding()`). A browser test plans a walk with the `Schematic map` notice at 411 × 914, 360 × 640 and 640 × 360: every pin stands between the header and the dock. It failed before the fix (a pin 44 px under the dock at 411 × 914). On a small phone with a long panel the walk gets a small part of the map, so its pins can overlap until you zoom in.

## Phone checklist

Put the app on the phone as in [Milestone 2](MILESTONE-2.md#phone-checklist). The checklists of Milestones 2 and 3 are still open.

- [ ] Zoom in on Krisztinaváros: the stops of the app show, lighter and dashed. Zoomed out, they go
- [ ] Tap one: the card says it comes with the app and is a draft. `Add for planning` works
- [ ] `Plan a walk`, choose a start: the offer of the app's stops near the start appears. Add them, switch on drafts, find a walk
- [ ] `Another walk` gives another mix, `Previous walk` goes back. A tap on a left-out pin shows its row
- [ ] Close the app fully and open the planner: the length and the other choices are as you left them, the start is not
- [ ] Remove a stop from a walk: its pin stays. Add it back from its card
- [ ] Delete a walk, once with its stops kept and once with them deleted
- [ ] In both themes and in daylight: can you tell a draft pin from a checked one?
- [ ] M4d: the magnifier in the header opens `Places`. The header fits in one line. Type a street and house number: the stops around it are listed. Open one far from the map: its card and pin show. Back closes the screen
- [ ] M4d: open a stop whose text says `(or …)`, such as the Erzsébet lookout (529 m, or 527 m): the stronger value shows with a ! sign after it, a tap on the sign shows the other value, and Listen reads both, with `or`
- [ ] M4d: open a stop with a fact that only one source gives, such as Normafa (the tree fell on 19 June 1927): a ! sign shows instead of the words `to be checked`, its note says only one source gives it, and Listen leaves the words out
- [ ] M4e: in `Places`, type `Attila` and tap the suggested street: the stops along it are listed. The keyboard stays open
- [ ] M4e: tap `Nearest to me`: Android asks for the location only now (if not allowed yet), and the nearest places come first. Close Places: the dot is on the map, and the location button turns it off
- [ ] M4e: `Filter`, untick a kind: the line says how many of all are shown. Close and open Places again: everything is ticked
- [ ] M4e: Vérmező and Feneketlen-tó show the tree; after importing their files again, if they were imported before
