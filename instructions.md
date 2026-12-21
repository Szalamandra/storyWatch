"$ANDROID_HOME/emulator/emulator.exe" -avd Medium_Phone_API_37.0 -no-snapshot-save -no-boot-anim > "$TEMP/claude-emulator.log" 2>&1




npm run test:android
--> this erases the storywatch data, good for testinghow it feels for the first run


npm run android



 run npm run emulator, 
 wait for "Ready" and about a minute more, then
  run npm run android
  . Don't start the virtual phone from the VS Code extension or Android Studio: in its default graphics mode it crashed as soon as the app opene






# ADDING NEW STOPS INTO THE CATALOUGE    /--> this instructions can be added to any ai as rules
Put the JSON files in content/drafts/.
Run npm run build-catalogue. It builds the valid files into public/catalogue/ and updates places.json and StoryWatch-places.md. It also tells you which files it left out and why, so read that output.
Every stop needs its place. Tell this to any AI that writes stops for you:
- "address" with the postcode, such as "1111 Budapest, Budafoki út 35". Always, if there is a house number.
- "location" only with exact coordinates from a source that was opened. Never rounded ones like 19.036, 47.483: they are up to 100 m off or more.
- If only the street or square is known: "address": "1013 Döbrentei tér" and no "location". The app puts the pin in the middle and shows a small green ? sign.
- A bridge, statue, funicular or lookout: exact "location", and "place": { "en": "over the Danube, between ...", "hu": "..." }. If the point is only a guess, also "guess": true.
- No remark about the map pin in the story text: the voice would read it.
Run npm run check-walk <file> first if you want to check a file before building.
Rebuild the app (npm run build or npm run android). The catalogue is part of the app, so a phone only gets the new stops after you install the new build.
