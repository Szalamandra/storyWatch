import { adb, buildApp, checkSetup, installApp } from '../../scripts/android.js';

// The e2e mode lets the tests look at the map. `npm run android` installs the normal build again.
export default async function install() {
  checkSetup();
  // These tests erase the app's data. On a real phone that would be someone's walks.
  const devices = [...adb('devices').toString().matchAll(/^(\S+)\s+device$/gm)].map(([, name]) => name);
  if (!devices.every((name) => name.startsWith('emulator-'))) {
    throw new Error('A real phone is connected. These tests erase the saved walks, so they run only on the emulator. Unplug the phone and try again.');
  }
  if (!process.env.SKIP_BUILD) await buildApp('e2e');
  installApp();
}
