
Act as a senior mobile/full-stack engineer and product designer. Plan Storywatch, a bilingual mobile app for self-guided architecture and history walks, starting with one Budapest neighbourhood.

First inspect the VS Code workspace. If there is an existing plan or codebase, update your recommendations around what already exists and identify what changes. If the workspace is empty, propose a greenfield setup. In this session, do not edit files, install dependencies, implement features, create cloud resources, or make commits. Return a practical Markdown plan.

## Stack and product constraints

- Prefer React, Vite, JavaScript, npm, and Capacitor for Android and iOS. Use MapLibre GL JS for the map unless you identify a concrete blocker.
- Keep walks, stop content, route geometry, and preferences on the device. No account is required. Recommend one MVP persistence approach and explain it.
- Treat map rendering, basemap styles/tiles, and pedestrian routing as separate concerns.
- A Cloudflare Worker is an option for later provider calls and secrets. D1 is optional for a future shared catalogue. Do not introduce Supabase.
- Use device text-to-speech. Do not generate or store audio files.
- Do not build a separate authoring app. Start with portable JSON files drafted manually or with an assistant, reviewed before import. Consider an in-app editor only after the workflow has been tested.

## Appearance: Dark is the first-launch default

- Settings → Appearance offers Dark, Light, and System. If no preference exists, select Dark even if the device is in light mode. System follows the OS only when the user explicitly selects it.
- Save the selected preference locally. Store the preference separately from the resolved theme so System remains System when the OS changes. Restore it early enough to avoid a flash of the wrong theme on launch.
- Keep appearance independent of the EN / HU language selector.
- Use shared semantic theme tokens for background, surface, text, secondary text, action, route, selected stop, focus, and borders. Do not scatter hex codes through components.
- Light palette: background #F6F1E7, surface #FFFCF6, main text #252B2B, secondary text #586463, action and route #185B5A, selected stop #A44531.
- Dark palette: background #181D1C, surface #252D2B, main text #F5EFE4, action and route #63C7BE, selected stop #F08B72. Propose and verify dark-mode secondary text, focus, and border colors. Use dark foreground text or icons on bright teal and light terracotta fills where appropriate.
- Use distinct light and dark map styles. Keep the basemap quieter than the route, and the selected stop easy to find. Give the route a contrasting casing where needed. Keep the location dot distinct from route and stop colors.
- Switching appearance must preserve the camera, route geometry, selected stop, and any open stop or overview panel. Explicitly plan for MapLibre style changes: how application overlays are restored and how you avoid camera resets or duplicate layers.
- Do not rely on color alone for selected states or stop categories. Check actual text/icon contrasts and test the map on a phone in daylight and after dusk.
- If mockups are in the workspace, use the dark map with the open stop card as the primary reference and the light mockups as secondary references. Do not infer navigation geometry or historical claims from the images.

## Core screens and workflows

1. Walk preview and map
   - Storywatch header, EN / HU control, and access to Settings.
   - Map with a clear route, numbered category pictograms, and optional current location and recenter control.
   - Route summary with title, distance, walking time, time at stops, and stop count. Include a stop list as an alternative to tapping the map.
   - A visible `About this walk / A séta története` button beside `Start walk`. Keep the overview reachable after the walk starts.
   - Ask for location only when needed. Denying permission must not block the walk.

2. Stop detail and overview
   - Tapping a pin opens a bottom sheet without losing map context: stop name, `What to look for`, `Why it matters`, tappable original source links, `Listen / Meghallgatás`, and a stop-playback control.
   - The walk overview explains what connects the route, the documented architecture styles and visible details, and the people or changes that shaped the area. Give it its own sources and Listen control.
   - Support English and Hungarian UI and story content. Let walkers switch the story language without changing the UI language. Label missing translations and use the voice matching the text actually displayed. Handle missing voices gracefully and test offline speech on real devices.

3. Import and save
   - Validate versioned JSON, show errors by field and stop number, preview the walk, and then save it locally. Preserve supplied valid route geometry. If no geometry is supplied and routing is unavailable, show the ordered stops without implying a straight line is a pedestrian route.
   - Keep walks as ordered relationships to reusable stops internally, even if portable JSON embeds the full stop records. Define stable IDs, duplicate matching, reimport behavior, and how local edits are preserved.
   - Offer `Add these stops to my suggestions` at import. Saving a one-off walk should not silently add all its stops to future routes.
   - Keep imported authored overviews. Generated overviews should be based on the finalized route and marked stale or regenerated when the route changes.

4. Plan a walk — after import works
   - Let the user pick an area/start pin, time or distance budget, and loop or point-to-point; optionally choose a theme.
   - Prefer eligible reviewed stops. Select stops and calculate actual pedestrian legs. Include visit time and the return leg for loops. If the budget cannot be met, explain the trade-off rather than filling the walk with irrelevant stops.

5. Discover new stops — later milestone
   - Start with Hungarian and English Wikipedia Geosearch. Add Wikidata matching where useful, and consider Budapest-specific enrichment from Hungaricana using verified access and reuse rules. Prefer supported APIs over scraping.
   - Deduplicate and rank candidates, check routing feasibility, then draft both language versions from retrieved evidence. Only link to sources actually retrieved and supporting the content. Keep discoveries as drafts until accepted.
   - If using an LLM, keep secrets server-side, treat source pages/imported content as data rather than instructions, validate structured output, and do not send private walks or live GPS by default.

## Deliverables

Return:
1. Workspace findings, assumptions, and blocking decisions.
2. Recommended architecture, including how theme preference, UI tokens, map styles, and overlays fit together.
3. Screen and state plan, including offline use, missing translations or voices, invalid import, and missing basemap or routing.
4. Versioned JSON contract and a small sample with two illustrative bilingual stops, source fields, optional GeoJSON, and a bilingual overview. Mark sample content as illustrative rather than inventing Budapest facts.
5. Ordered implementation milestones: dark-first map shell; imported bilingual walk with local persistence and TTS; reusable stops and route planning; then online research. Explain what is out of scope at each step.
6. Acceptance tests, including first launch on a light-system device, appearance persistence after restart, explicit System behavior, theme switching with a stop open, and offline text versus offline maps and speech.
7. Recommended folders or files, dependencies to verify, and one small first coding task with a clear definition of done.


## Portable library, backups, and data migration

Storywatch must be local-first and must not trap user-created content on
one device. I want to be able to save a backup in a folder such as
`Storywatch/` on a USB drive, transfer it to another device, and get my
saved walks, reusable stops, edits, and preferences back. No account or
cloud service should be required.

### User workflow

- Keep the active library in local app storage. Storywatch should launch
  and open saved walks without a USB drive or internet connection.
- Add Settings → Data & backups with `Export full backup` and
  `Restore from backup`.
- Use the platform's file picker or save/share flow. Allow removable
  storage when the operating system exposes it. Verify the Android and
  iOS flows separately; do not assume the same USB path or permission
  model on both platforms.
- On a fresh installation, let the user choose a backup file and restore
  it once. From then on, load the restored library normally at launch,
  even after the drive is unplugged.
- A user-chosen `Storywatch/` folder is a place to keep backup files,
  not a required runtime folder. Opening and editing a library directly
  from an external folder is out of scope for the first release.

### Backup format and migration

- Define a portable, versioned full-library JSON backup separate from
  the single-walk JSON format. A single walk is for sharing; a full
  backup is for moving or recovering the library.
- Include a format identifier, a backup schema version, and an export
  timestamp. Keep the backup version independent of the app release
  version and the internal storage schema.
- Preserve stable IDs and relationships, walk order, route geometry,
  reusable-stop eligibility, review status, local edits, bilingual
  stop text and walk overviews, citations, and user preferences such
  as appearance and language. Preserve `System` as a preference if
  selected, not the appearance it happened to resolve to at export.
- Exclude secrets, device-specific permissions, caches, audio files,
  and basemap tiles. Export through the storage layer rather than
  copying a raw database file.
- Plan explicit migration steps for supported older backup versions.
  Reject an unsupported newer version with a clear message without
  changing any local data.

### Restore safety and acceptance tests

- Parse, migrate, and validate the entire backup before modifying the
  active library. Validate relationships as well as fields: for
  example, every stop ID referenced by a walk must exist in the backup.
- Show a restore preview with the export date, walk and stop counts,
  and whether existing data would be replaced. Support clean restore
  into an empty library first. If replacement is supported, require
  explicit confirmation and make the operation all-or-nothing. Defer
  merging to a later milestone.
- Test exporting on one device, restoring on a fresh installation,
  unplugging the drive, and restarting offline. Confirm that two
  walks still share the same stop, local edits survive, route geometry
  and bilingual content are preserved, and preferences are restored.
- Test that an invalid or unsupported backup leaves the existing
  library intact. When a new backup schema version is introduced,
  keep an older fixture and test that it still restores correctly.

Place backup and restore in the local persistence milestone, not the
first map-screen implementation. Explain the storage boundaries that
make future export and migration possible, but do not build backup or
external-folder support as part of the map prototype.



prompt 2
Implement only the first Storywatch UI milestone: a dark-first map preview with one working stop-description panel and a persistent appearance setting. Read the existing project plan and inspect the workspace before making changes. Use existing conventions. If the project is genuinely empty, scaffold the smallest React + Vite + JavaScript + npm app needed for this slice.

## Build this screen

- Header: `Storywatch`, `EN / HU`, and an obvious route to Appearance settings. Keep the language and appearance controls separate.
- Main area: a quiet map with one preloaded demo route, around five numbered stops, and a visually distinct selected pin. Use a fixed local fixture with route geometry; no routing API. If the workspace contains the mockups, match their layout and visual hierarchy. The fixture is a UI demo, not a navigation-ready walk.
- Default bottom panel: walk title, short subtitle, distance, estimated duration, stop count, `About this walk`, and `Start walk`.
- Tapping a pin opens a stop detail panel above the map with stop number, category, title, `What to look for`, `Why it matters`, source link, and close control. Returning from the detail restores the previous map view. Use sample English and Hungarian strings for the implemented screen and card.
- `About this walk` opens a short fixture overview. `Start walk` may enter a simple in-walk preview state; do not build turn-by-turn navigation. Do not show a working-looking Listen button unless real playback is implemented; speech is a later milestone.
- Use MapLibre with suitable light and dark styles if a permitted development basemap is configured. If no basemap is configured, keep the demo runnable with a clearly labelled local schematic fallback behind the same map interface. Do not silently add a paid provider or a key to the frontend.

## Appearance behavior

- With no saved setting, render Dark on first paint even when the OS is light.
- Expose Dark, Light, and System. Save the choice locally. When System is active, react to OS appearance changes. Do not let OS changes override an explicit Dark or Light selection.
- Use CSS custom properties with semantic names.
  - Dark: #181D1C background, #252D2B surface, #F5EFE4 text, #63C7BE action/route, #F08B72 selected pin.
  - Light: #F6F1E7 background, #FFFCF6 surface, #252B2B text, #586463 secondary text, #185B5A action/route, #A44531 selected pin.
- In dark mode, put dark ink on the bright teal button and light terracotta pin. Keep links underlined and selected states distinguishable without color alone.
- Switch both UI and map appearance without resetting camera position, zoom, route, selected stop, or open panel. When using MapLibre style changes, restore custom sources/layers safely after the new style is ready. Test repeated switches so overlays do not disappear or duplicate.

## Verify and stop

- No saved preference + light OS → Dark.
- Select Light and reload → Light.
- Select System and change OS preference → theme updates; switch back to explicit Dark → OS changes no longer override it.
- Open a stop and change theme → same stop remains open, at the same map position, with the route visible.
- Switch EN / HU → fixture text changes, appearance stays unchanged.
- Confirm the fixture runs without a routing account, research API, LLM key, or live GPS.
- Run the available build and tests. Report the changed files, commands run, results, and anything that still needs a real-device or configured-basemap check. Do not claim checks you did not run.

