# Milestone 3: planning a walk

How Milestone 3 is built. The whole project is in [PLAN.md](PLAN.md); where the two differ, this file is newer.

> **Status, 2026-12-15:** The app parts (M3a to M3d) are built and checked in a desktop browser and on the emulator. Nothing has been checked on a real phone yet: see [Phone checklist](#phone-checklist). The new stops wait for your marks in `content/candidates.md`. What turned out differently from this plan is in [As built](#as-built).

## Context

Milestones 1 and 2 are built. You can import walks, add, edit and reorder stops, listen, and back everything up. Two things are missing:

1. **After you change the stops, the line on the map is wrong.** The app only says so.
2. **The app cannot make a walk for you.** "I have 60 minutes and start here" is what Milestone 3 was always meant to answer.

A planner also needs stops to choose from. Today there are 4 real ones, all drafts. So writing more stops is part of this milestone.

**Your decisions**

| Question | Answer |
|---|---|
| More stops | I research, you choose, I write, you check |
| What the planner may use | Stops you marked as checked. Drafts only if you switch them on |
| Area with known paths | All of Budapest |
| Extra | Street map without internet |

**Not included:** saving a walk as a file, time to the next stop, turn-by-turn directions, merging double stops, online research inside the app (Milestone 4), iOS, a store release, Git.

## What I measured (trial outside the project)

| Question | Result |
|---|---|
| Are routes good? | Your draft walk: 1059 m calculated, 1038 m in the file |
| Is it fast? | About 15 ms per route on this PC. Not measured on a phone |
| Size, Krisztinaváros and around | 302 km of paths, 0.1 MB zipped |
| Size, all Budapest | About 22 times the map points, so roughly 2.3 MB zipped (calculated, not built) |
| Do hills matter? | Yes. Déli to the Castle: 15 min by distance, about 20 with the climb |
| Can steps be avoided? | Yes. Tunnel to Castle: 644 m with steps, 1223 m without |
| Offline map of one walk | 19 map tiles, 4.3 MB. About 1 to 2 MB without the far-away zoom levels |

Everything is free, works without a key, and calculates on the phone. No position is sent anywhere.

---

## M3a: More stops, and "checked"

**Content**
1. I research about 25 places in Krisztinaváros, Naphegy, Tabán, the Castle and Víziváros, and write `content/candidates.md`: the place, why it is interesting, what you can see from the street, and links I really opened.
2. You mark the ones you like. I go on building meanwhile.
3. I write them in both languages with the `draft-walk` skill, as stops files in `content/drafts/`, 4 to 5 at a time. You import them with `Import stops`.

**In the app**

| New | Behaviour |
|---|---|
| `Mark as checked` on a stop | Only you can set it, and you can undo it. The `Draft` label goes away |
| `Use in planned walks` on a stop | Switched on when you mark a stop as checked. You can change it |
| The same as a tick at import | Off by default, so a one-off walk does not fill your planner |

- If a newer file changes the text of a checked stop, it becomes a draft again, and the import preview says so. Your own edits do not undo the mark.
- Stored as `overrides.reviewStatus` and the existing `suggested` field. `planImport()` and `compareStop()` in `src/library/importPlan.js` handle the rule.

## M3b: Real routes

**What you will see:** add, move or remove a stop, and the line, distance and time are right again. A walk without a route gets a button `Calculate the route`. With a new route, the two "route does not fit" messages disappear.

| File | Work |
|---|---|
| `scripts/build-paths.js` (new), `npm run build-paths` | Run by me, not by the app. Gets paths from OpenStreetMap in small requests with pauses, adds heights, leaves out private ways, writes squares of about 2 km |
| `public/paths/` (new) | The squares, with date and licence text. The app loads only the squares it needs |
| `src/routing/network.js`, `route.js` (new) | Loads squares, finds the nearest path to a stop, finds the best way. Prefers footpaths over big roads, with a choice to avoid steps |
| `src/routing/worker.js` (new) | Calculates in the background, so the app stays smooth |
| `src/routing/withRoute.js` (new) | Adds the route to a change before `saveImport()` stores both together. Used for import, add, move and remove |
| `src/library/library.js`, `src/map/walkMath.js` | `showWalk()` uses the calculated route only while it fits the order of the stops. Walking time gets 1 extra minute per 10 m of climb |

- The route from the file stays stored. The calculated one is kept apart as `ownRoute`, as with edited texts.
- If a stop is more than 100 m from any path, or outside Budapest, the app names the stop and draws no line. It never joins stops with a straight line.
- Settings get `About the map data`: OpenStreetMap, its licence, the date, and a note that closed gates or building works may be missing.

## M3c: Plan a walk

`Plan a walk` is a new button in `My walks`.

```
Plan a walk
Start            [ Choose on the map ]     (the location button works here too)
I have           ( Time )  ( Distance )    30  45  [60]  90  120 min
                 [ Loop, back to the start ]  [ One way ]
Kinds of place   [x] Houses [x] Churches [x] Public [x] Squares [x] Monuments
[ ] Avoid steps
[ ] Also use drafts (12)
8 stops to choose from                      [ Find a walk ]
```

**Result, on the map before anything is saved**
- Numbered pins, the real line, and the total: walking, climb, time at the stops.
- `5 of 8 stops fit in 60 minutes.` The others are listed with what they would cost, for example `+14 min`, and `Add anyway`. Every chosen stop has `Leave out`.
- If nothing fits, it says what would help: more time, a nearer start, or drafts. It never fills up with stops you did not ask for.
- `Save walk`, with a title you can change. It then works like any other walk.

| File | Work |
|---|---|
| `src/routing/planWalk.js` (new) | Plain function: stops, start, budget → chosen order, total, left out and why. Most stops first, then the shortest way. Exact for up to 12 stops, a fast approximation above that, tested against the exact one |
| `src/components/PlanWalk.jsx`, `PlannedWalk.jsx` (new) | The form and the result |
| `src/app/App.jsx`, `walkState.js` | New panels. The start uses the same pin as `New stop` (`ChoosePlace`). `MapView` shows the planned walk like any other |

- The budget includes the time at the stops, the way from the start, and the way back for a loop.
- The start is saved with the walk, so it must be a place you confirmed with `Put it here`. Your live position is still never stored.
- A planned walk has no `About this walk`, because nobody has written that text, and the app must not invent one. The button is hidden.

## M3d: Street map without internet

In `About this walk` (and as a tick when saving a planned walk): `Save the map for offline use`, with the size, progress, and `Remove`.

| File | Work |
|---|---|
| `src/map/offlineMap.js` (new) | Downloads the map around a walk in both themes, with fonts and icons, into the browser's file cache, apart from the library. Not part of backups |
| `src/map/basemap.js`, `MapView.jsx` | Uses saved map parts first, then the internet. Without either, the simple drawing as today |
| `capacitor.config.json` | Adds `StoryWatch` to the app's browser name. The map provider requires this. It names the app, not you |

- OpenFreeMap's rules, which I read: at most 3,000 tiles and 50 MB per download, at most 4 at once, started by the user. One walk is far below this. All Budapest would be over 50 MB, so it is per walk.
- A normal browser cannot send that name, so the button exists only in the Android app.
- **Trial first:** whether MapLibre can read saved tiles in the Android WebView. If not, I tell you before building the rest.

---

## Stored data and backups

Following the skill `change-backup-format`:
- **Backup version 2.** A planned walk has no overview, which version 1 requires. New optional fields: `ownRoute` and `start` on a walk, `reviewStatus` in a stop's `overrides`.
- Version 1 backups still restore: `UPGRADES[1]`, the untouched `backup-v1.json`, and a new `tests/fixtures/backup-v2.json`.
- An older app refuses a version 2 file with a clear message. The formats of walk and stops files do not change.

## Order and checks

1. Research the list of places, and hand it to you
2. M3b routes, then `Mark as checked`
3. M3c planner, tested with made-up stops and with your real ones
4. M3d offline map
5. Write the stops you chose, in between

I work through without stopping and send a short report after each part. The plan is saved as `docs/MILESTONE-3.md`, and `CLAUDE.md`, `docs/PLAN.md` and the skills are updated.

**Tests**
- **Unit:** best way on a small made-up network, with and without steps, squares joined without gaps, the planner against the exact answer, loop includes the way back, impossible budget explained, checked mark lost after a changed import, both backup versions.
- **Real data:** the draft walk stays within 10% of its file route. Climbs on steps are compared with the number of steps in OpenStreetMap, because my trial counted a little too much there.
- **Browser and emulator:** plan, change, save, restart in airplane mode, saved map shows, location never sent or stored. Screenshots in both themes and languages, and at 360 × 640. Commands: `npm test`, `npm run test:e2e`, the live map test, `npm run test:android`.

**Only your phone can show:** speed of planning, whether the routes feel right on foot, whether the times match your pace. I add these to the phone checklist. Milestone 2 is also still unchecked there. It is worth doing at least the walk outside before M3c.

## Risks

| Risk | Answer |
|---|---|
| Too few checked stops | The planner says so and offers drafts |
| A path is missing or closed | Date and note in the app. The data can be refreshed with one command |
| The public map data server is busy (it was twice today) | Small requests with growing pauses. Only needed when the data is refreshed |
| Slow on an older phone | Background calculation, only nearby squares, at most 40 stops compared |
| Licence | The path data stays under OpenStreetMap's open licence (ODbL), with credit and licence text in the app. The licence of the height data is checked before it is used; without it, times ignore climbs and say so |

---

## M3e: Addresses instead of coordinates

Added on request, 2026-12-15. In a walk or stops file, a stop may give `"address": "1016 Budapest, Tigris utca 42"` instead of `location`. The rules are in [PLAN.md section 4](PLAN.md#an-address-instead-of-coordinates).

- The list comes with the app: `public/addresses/`, made from the same OpenStreetMap download as the paths. 125,225 addresses on 5,006 streets inside Budapest, 2.1 MB (0.7 MB zipped). Addresses outside the city border and on multipolygon buildings (2,542) are left out.
- Online services did not fit: [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) allows 1 request per second and asks apps for their own server, and [Google's terms](https://maps.google.com/help/terms_maps/) forbid copying its content.
- Not every house has its number in OpenStreetMap. Then the import says `not found`, and coordinates are needed.
- Files: `src/formats/address.js`, `src/formats/placeAddresses.js`, `src/library/addressList.js`, `scripts/addresses.js`, `scripts/osm.js`.

## As built

**Different from the plan**

| Plan | As built, and why |
|---|---|
| Paths from OpenStreetMap in small requests | Both public servers were overloaded. The paths now come from one file of all Budapest by BBBike (about 130 MB). Only the city border is still asked from the OpenStreetMap server |
| Save the map in `About this walk`, and as a tick when saving a planned walk | In the `Stops` panel of every walk, because a planned walk has no `About this walk`. No tick when saving: you save the map afterwards, from `Stops` |
| Trial of saved maps in the Android app first | Built first, tried after. It worked on the first try, so nothing had to change |
| Climbs on steps counted a little too much | The real data counts too little: on 245 flights of steps, 0.63 of the height that their steps give. Times on steep steps are a little short |
| The start saved with the walk | Stored as `start: {coordinates, avoidSteps}`, so a new route keeps your choice about steps |
| Offline map of one walk | Zoom levels 12 to 14, 400 m around the walk, both themes |

**Measured**

| What | Result |
|---|---|
| Path data | 140 squares, 5.0 MB (1.8 MB when sent zipped), state of 2026-12-13 |
| Your draft walk | 1061 m calculated, 1038 m in the file |
| Tunnel to the Castle | 645 m with steps, 1222 m without |
| One route on this PC | 20 to 115 ms |
| Planning 3 stops on the emulator | 528 to 822 ms. Not measured on a phone |

**Checks run:** `npm test` (92 pass), `npm run test:e2e` (50 pass, in two parts), `npm run build`, the live street map test, screenshots in both themes and languages and at 360 × 640, and `npm run test:android` with the new device test: plan, save, save the map, restart in airplane mode, street map shows. On the emulator, 24 of 25 device tests passed in the full run. The one that failed, a source link opening in the browser, has not changed since Milestone 2 and passed when run alone.

## Phone checklist

Put the app on the phone as in [Milestone 2](MILESTONE-2.md#phone-checklist). Milestone 2's own checklist is still open, and the walk outside is worth doing first.

**At home**
- [ ] `My walks` → `Plan a walk`: the answer comes within a few seconds, with drafts switched on
- [ ] Mark a stop as checked, and take the mark back. The `Draft` label goes and comes back
- [ ] Open a walk → `Stops` → `Save the map`. Then airplane mode, close the app fully, open it: the street map shows around that walk
- [ ] Settings → `About the map data` shows the date and the credits

**Outside**
- [ ] A planned walk: the line follows paths you can really walk, and no gate or building site blocks it
- [ ] `Avoid steps` really avoids them
- [ ] The walking times match your pace. Note how many minutes you needed against what the app said
- [ ] The saved street map is enough to find the way with mobile data switched off

**Sources opened:** [OpenFreeMap terms](https://openfreemap.org/tos/) · [OpenStreetMap attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) · [OpenStreetMap licence questions](https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ)
