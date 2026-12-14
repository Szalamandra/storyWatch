// Starts the first virtual phone and waits until it is ready.
//   npm run emulator
import { execSync, spawn } from 'node:child_process';
import { openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { adb } from './android.js';

const MINUTES = 8;
const LOG = join(tmpdir(), 'storywatch-emulator.log');
const emulator = join(process.env.ANDROID_HOME ?? '', 'emulator', 'emulator');

const isReady = () => {
  try {
    return adb('shell getprop sys.boot_completed', { stdio: 'pipe' }).toString().trim() === '1';
  } catch {
    return false; // not started yet
  }
};

if (isReady()) {
  console.log('A phone or emulator is already running.');
  process.exit(0);
}

const device = execSync(`"${emulator}" -list-avds`).toString().trim().split(/\r?\n/).at(-1);
// With the automatic graphics mode the emulator crashed on this PC (Intel UHD 620, old driver)
// as soon as the app opened. "swangle" draws with the processor: slower, but it works.
const options = ['-avd', device, '-gpu', 'swangle', '-no-snapshot', '-no-boot-anim', '-crash-report-mode', 'never'];

let exited;
function start() {
  exited = false;
  const log = openSync(LOG, 'w');
  const child = spawn(emulator, options, { detached: true, stdio: ['ignore', log, log] });
  child.on('exit', () => (exited = true));
  child.unref();
}

start();
console.log(`Starting ${device}. This takes a few minutes.`);

for (let i = 0; i < MINUTES * 12; i += 1) {
  await wait(5000);
  if (isReady()) {
    console.log('Ready. Give it another minute to calm down, then run: npm run android');
    process.exit(0);
  }
  if (exited) {
    const output = readFileSync(LOG, 'utf8');
    // The previous one can take a while to shut down.
    if (output.includes('multiple emulators with the same AVD')) start();
    else {
      console.error(`The emulator stopped. Its last messages, also in ${LOG}:`);
      console.error(output.trim().split('\n').slice(-5).join('\n'));
      process.exit(1);
    }
  }
}
console.error(`Not ready after ${MINUTES} minutes. Close other programs and try again. Log: ${LOG}`);
process.exit(1);
