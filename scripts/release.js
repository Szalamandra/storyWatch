// Builds the release of StoryWatch, signed with your key, into release/StoryWatch-<version>.apk.
//   npm run release
// The key comes from npm run release-key. Change the version only in package.json.
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { RELEASE_APP_ID, buildApp } from './android.js';
import { readPackage, versionCode } from './appInfo.js';

const root = join(import.meta.dirname, '..');
const BUILT = join(root, 'android/app/build/outputs/apk/release/app-release.apk');

/** The same file that android/app/build.gradle reads. */
export const keyPropertiesFile = () =>
  process.env.STORYWATCH_RELEASE_PROPERTIES ?? join(homedir(), '.storywatch', 'release.properties');

/** The newest build tools of the Android SDK, for apksigner and aapt2. */
function buildTool(name) {
  const folder = join(process.env.ANDROID_HOME, 'build-tools');
  const newest = readdirSync(folder).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  const tool = join(folder, newest, process.platform === 'win32' && name === 'apksigner' ? 'apksigner.bat' : name);
  if (!existsSync(tool) && !existsSync(`${tool}.exe`)) throw new Error(`${name} is missing from ${join(folder, newest)}.`);
  return tool;
}

/** Checks the built APK: the app ID, the version, and a valid signature. Returns what apksigner says about the key. */
export function checkApk(apk, { version }) {
  const badging = execFileSync(buildTool('aapt2'), ['dump', 'badging', apk], { encoding: 'utf8' });
  const head = /package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/.exec(badging);
  if (!head) throw new Error('aapt2 could not read the APK.');
  const [, id, code, name] = head;
  if (id !== RELEASE_APP_ID) throw new Error(`The APK is ${id}, not ${RELEASE_APP_ID}.`);
  if (name !== version || Number(code) !== versionCode(version)) {
    throw new Error(`The APK has version ${name} (${code}), but package.json says ${version} (${versionCode(version)}).`);
  }
  if (/application-debuggable/.test(badging)) throw new Error('The APK can be debugged; that is a debug build.');
  // One command line, because Windows runs apksigner.bat only through its shell.
  return execSync(`"${buildTool('apksigner')}" verify --print-certs "${apk}"`, { encoding: 'utf8' });
}

if (import.meta.main) {
  try {
    for (const name of ['ANDROID_HOME', 'JAVA_HOME']) {
      if (!process.env[name] || !existsSync(process.env[name])) {
        throw new Error(`${name} is not set to an existing folder. If you just set it, restart VS Code.`);
      }
    }
    if (!existsSync(keyPropertiesFile())) {
      throw new Error(`There is no release key: ${keyPropertiesFile()} is missing. Make it once with: npm run release-key`);
    }
    const { version } = readPackage();
    versionCode(version); // Stops here if the version cannot be used.

    await buildApp('production', 'assembleRelease');
    if (!existsSync(BUILT)) throw new Error(`Gradle made no signed APK at ${BUILT}. Is the key in release.properties right?`);
    const signer = checkApk(BUILT, { version });

    mkdirSync(join(root, 'release'), { recursive: true });
    const target = join(root, 'release', `StoryWatch-${version}.apk`);
    copyFileSync(BUILT, target);
    console.log(`\n${signer.trim()}\n\nThe release is ${target}`);
    console.log('Upload it to a GitHub Release. Steps: docs/RELEASE.md');
  } catch (error) {
    console.error(`\n${error.message}`);
    process.exit(1);
  }
}
