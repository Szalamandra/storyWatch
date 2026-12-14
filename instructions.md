"$ANDROID_HOME/emulator/emulator.exe" -avd Medium_Phone_API_37.0 -no-snapshot-save -no-boot-anim > "$TEMP/claude-emulator.log" 2>&1




npm run test:android
--> this erases the storywatch data, good for testinghow it feels for the first run


npm run android



 run npm run emulator, 
 wait for "Ready" and about a minute more, then
  run npm run android
  . Don't start the virtual phone from the VS Code extension or Android Studio: in its default graphics mode it crashed as soon as the app opene

