# Milestone 4: stops on the map, stops in the app, a livelier planner

How Milestone 4 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer. The research milestone that was called M4 (Discover) is now M5.

> **Status, 2026-12-15:** Built and checked in a desktop browser (unit and browser tests). Not yet on a real phone: see [Phone checklist](#phone-checklist).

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
  - The planner form, once the start is chosen, says `The app has 9 more stops within reach of the start` with `Add them for planning`. "Within reach" is as the crow flies, there and back for a loop, with the time at the stop.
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

## Checks

- `npm test`: removing keeps; the delete choice; deleting a stop; a backup with a stop in no walk; the catalogue build (valid, broken, made up, clash, address); stops beside a walk; `randomOne` fits and varies; the remembered choices; stops within reach.
- `npm run test:e2e`, new `tests/e2e/beside.spec.js` with a made-up catalogue: pins and their draft look, the card, adding for planning, the offer near the start, walks in the app, removing and adding back, deleting with both choices, Another and Previous, remembered choices.
- The start-up helper of the browser tests now waits up to 15 seconds for the first page: a fresh browser on this PC took 6 seconds to load the app's code.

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
