// Makes the key that signs the release, once. Run it yourself, in a terminal:
//   npm run release-key
// The key and its passwords stay in %USERPROFILE%\.storywatch\, outside the repo.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const KEY_FOLDER = join(homedir(), '.storywatch');
export const KEY_ALIAS = 'storywatch';

/** release.properties as Gradle reads it (Java properties: forward slashes, no escapes needed). */
export function keyProperties({ storeFile, password, alias = KEY_ALIAS }) {
  return [
    '# The release key of StoryWatch. Keep this file and the key private, and back both up.',
    `storeFile=${storeFile.replaceAll('\\', '/')}`,
    `storePassword=${password}`,
    `keyAlias=${alias}`,
    `keyPassword=${password}`,
    '',
  ].join('\n');
}

/** Asks for a line without showing what is typed. */
function askHidden(question) {
  return new Promise((resolve) => {
    const prompt = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let asked = false;
    prompt._writeToOutput = (text) => {
      if (!asked) {
        process.stdout.write(text);
        asked = true;
      }
    };
    prompt.question(question, (answer) => {
      prompt.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

/** Makes the key in `folder`. `password` is asked for when not given. */
export async function makeKey({ folder = KEY_FOLDER, password, dname } = {}) {
  const storeFile = join(folder, 'release.jks');
  const properties = join(folder, 'release.properties');
  if (existsSync(storeFile) || existsSync(properties)) {
    throw new Error(`A release key is already in ${folder}. It is never replaced: a new key cannot update the app on phones.`);
  }
  if (!process.env.JAVA_HOME || !existsSync(process.env.JAVA_HOME)) {
    throw new Error('JAVA_HOME is not set to an existing folder. If you just set it, restart VS Code.');
  }

  if (!password) {
    password = await askHidden('A password for the key (at least 8 characters, not shown): ');
    if ((await askHidden('The same password again: ')) !== password) throw new Error('The two passwords differ. Nothing was made.');
  }
  if (password.length < 8) throw new Error('The password needs at least 8 characters. Nothing was made.');
  if (/[\\\n\r]/.test(password)) throw new Error('The password cannot hold a backslash or a line break. Nothing was made.');

  mkdirSync(folder, { recursive: true });
  // The password goes through the environment, so it is never on a command line.
  execFileSync(
    join(process.env.JAVA_HOME, 'bin', 'keytool'),
    [
      '-genkeypair', '-keystore', storeFile, '-storetype', 'PKCS12', '-alias', KEY_ALIAS,
      '-keyalg', 'RSA', '-keysize', '4096', '-validity', '36500',
      '-storepass:env', 'STORYWATCH_KEY_PASSWORD',
      ...(dname ? ['-dname', dname] : []),
    ],
    { stdio: 'inherit', env: { ...process.env, STORYWATCH_KEY_PASSWORD: password } },
  );
  writeFileSync(properties, keyProperties({ storeFile, password }));
  return { storeFile, properties };
}

if (import.meta.main) {
  try {
    console.log('keytool will ask for your name and place. They go into the key; anyone with the app can read them.\n');
    const { storeFile, properties } = await makeKey();
    console.log(`\nMade ${storeFile}\nand ${properties}.`);
    console.log('\nBack up both files now, in two places, one of them off this PC.');
    console.log('Without them no update of StoryWatch can be installed, only an uninstall, which deletes the walks.');
  } catch (error) {
    console.error(`\n${error.message}`);
    process.exit(1);
  }
}
