// The emulator or phone, seen from outside the app.
import { _android as android, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { adb, APP_ID, startApp } from '../../scripts/android.js';

export { startApp };

export const shell = (command) => adb(`shell ${command}`).toString();

export const setNightMode = (on) => shell(`cmd uimode night ${on ? 'yes' : 'no'}`);
export const setAirplaneMode = (on) => shell(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`);
export const pressBack = () => shell('input keyevent KEYCODE_BACK');
export const keyboardIsOpen = () => shell('dumpsys input_method').includes('mInputShown=true');
export const stopApp = () => shell(`am force-stop ${APP_ID}`);
export const eraseAppData = () => shell(`pm clear ${APP_ID}`);

export const readingServiceRuns = () => shell(`dumpsys activity services ${APP_ID}`).includes('ReadingService');

/** Whether any app's sound is running right now, according to Android. */
export const soundIsPlaying = () => /AudioPlaybackConfiguration.*state:started/.test(shell('dumpsys audio'));

export const forgetCrashes = () => shell('logcat -b crash -c');
/** What Android recorded about crashes of the app, or an empty text. */
export const crashes = () => {
  const log = shell('logcat -b crash -d');
  return log.includes(APP_ID) ? log : '';
};

/** The package name of the app on screen. */
export const appOnScreen = () =>
  /ResumedActivity.*?\s([\w.]+)\//.exec(shell('dumpsys activity activities'))?.[1];

/** Starts the app, or brings it back, and returns its page. */
export async function openPage() {
  startApp();
  const [device] = await android.devices();
  // By process, because a copy of the app that was just closed is still listed for a moment.
  let pid;
  await expect
    .poll(() => {
      pid = shell(`"pidof ${APP_ID} || true"`).trim();
      // After erasing the app's data, Android may still close it once. crashes() finds real ones.
      if (!pid) startApp();
      return pid;
    })
    .not.toBe('');
  const webView = await device.webView({ socketName: `webview_devtools_remote_${pid}` });
  const page = await webView.page();
  // Playwright pretends the page is in light mode unless told not to.
  await page.emulateMedia({ colorScheme: null });
  return page;
}

export function screenshot(name) {
  mkdirSync('screenshots', { recursive: true });
  writeFileSync(`screenshots/android-${name}.png`, adb('exec-out screencap -p'));
}

/** Waits for a text or a labelled icon on the device's screen, also outside the app, and returns its middle. */
export async function findOnScreen(pattern) {
  let spot;
  await expect
    .poll(
      () => {
        // Writes no file while the screen is still moving, so this may take a few tries.
        shell('uiautomator dump /sdcard/window_dump.xml');
        const nodes = shell('"cat /sdcard/window_dump.xml 2>/dev/null; rm -f /sdcard/window_dump.xml"').match(/<node [^>]*>/g) ?? [];
        const says = (node, name) => pattern.test(new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1] ?? '');
        const node = nodes.find((one) => says(one, 'text') || says(one, 'content-desc'));
        spot = node && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
        return Boolean(spot);
      },
      { message: `${pattern} on screen`, timeout: 40_000 },
    )
    .toBe(true);
  const [left, top, right, bottom] = spot.slice(1).map(Number);
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
}

/** Taps something outside the app, such as a button in Android's file dialog. */
export async function tapOnScreen(pattern) {
  const { x, y } = await findOnScreen(pattern);
  shell(`input tap ${x} ${y}`);
}
