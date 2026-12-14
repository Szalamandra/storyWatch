---
name: verify-app
description: Check that StoryWatch really works after a change to the map, theme, layout or panels. Runs the tests and build, checks the real street map in both themes, and looks at the screenshots. Use before saying such a change is done.
---

# Verify StoryWatch

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

1. Run `npm test`, `npm run test:e2e` and `npm run build`.
2. Run the check against the real OpenFreeMap server. It opens a stop, switches theme five times, compares the camera and route, and writes to `screenshots/`.
   - Bash: `LIVE_BASEMAP=1 npx playwright test live`
   - PowerShell: `$env:LIVE_BASEMAP=1; npx playwright test live; Remove-Item Env:LIVE_BASEMAP`
3. Open `dark-summary`, `dark-stop`, `light-summary`, `light-stop` and `light-settings` in `screenshots/` and look at them. Passing tests are not enough: the route was once hidden under the roads while every test passed. Check that:
   - the whole route is visible and stands out from the streets
   - street names are readable
   - the selected pin is obvious by shape and size, and the panel does not cover it
   - the attribution is visible and matches the theme
4. If layout or text changed, also look at Hungarian at 360 × 640 and at a wide window (1200 × 760).

## Report

Say which commands ran and their results. List separately what was not checked. These always need a phone, never claim them from a browser: daylight and dusk legibility, WebGL2 in the Android WebView, speech, GPS, file pickers and USB.

If the live check fails because the map server is unreachable, say so. Do not count the fake-server tests as a replacement.
