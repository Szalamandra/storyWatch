import { buildApp, checkSetup, installApp } from '../../scripts/android.js';

// The e2e mode lets the tests look at the map. `npm run android` installs the normal build again.
export default async function install() {
  checkSetup();
  if (!process.env.SKIP_BUILD) await buildApp('e2e');
  installApp();
}
