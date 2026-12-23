// The version and web page of StoryWatch are set only in package.json. Everything else follows them.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

export function readPackage(folder = root) {
  return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
}

/** What the app adds to its browser name: Wikimedia and OpenFreeMap ask for a name, a version and a contact. */
export function userAgent({ version, homepage }) {
  return `StoryWatch/${version} (+${homepage})`;
}

/** versionCode of the Android app, as android/app/build.gradle works it out. */
export function versionCode(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!parts) throw new Error(`The version in package.json must look like 1.2.3, not ${version}`);
  const [major, minor, patch] = parts.slice(1).map(Number);
  if (minor > 99 || patch > 99) throw new Error('Minor and patch of the version go up to 99');
  return major * 10000 + minor * 100 + patch;
}

/**
 * Writes the User-Agent of package.json into capacitor.config.json, which cannot read package.json.
 * Returns true when the file had to change.
 */
export function syncUserAgent(folder = root) {
  const file = join(folder, 'capacitor.config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  const wanted = userAgent(readPackage(folder));
  if (config.appendUserAgent === wanted) return false;
  config.appendUserAgent = wanted;
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  return true;
}
