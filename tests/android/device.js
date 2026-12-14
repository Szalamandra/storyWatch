// The emulator or phone, seen from outside the app.
import { _android as android, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { adb, APP_ID, startApp } from '../../scripts/android.js';

export const shell = (command) => adb(`shell ${command}`).toString();

export const setNightMode = (on) => shell(`cmd uimode night ${on ? 'yes' : 'no'}`);
export const setAirplaneMode = (on) => shell(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`);
export const pressBack = () => shell('input keyevent KEYCODE_BACK');
export const stopApp = () => shell(`am force-stop ${APP_ID}`);
export const eraseAppData = () => shell(`pm clear ${APP_ID}`);

/** The package name of the app on screen. */
export const appOnScreen = () =>
  /ResumedActivity.*?\s([\w.]+)\//.exec(shell('dumpsys activity activities'))?.[1];

/** Starts the app, or brings it back, and returns its page. */
export async function openPage() {
  startApp();
  const [device] = await android.devices();
  const webView = await device.webView({ pkg: APP_ID });
  return webView.page();
}

export function screenshot(name) {
  mkdirSync('screenshots', { recursive: true });
  writeFileSync(`screenshots/android-${name}.png`, adb('exec-out screencap -p'));
}

/** Taps something outside the app, such as a button in Android's file dialog. */
export async function tapOnScreen(pattern) {
  let spot;
  await expect
    .poll(
      () => {
        const nodes = shell('uiautomator dump /dev/tty').match(/<node [^>]*>/g) ?? [];
        const node = nodes.find((one) => pattern.test(/ text="([^"]*)"/.exec(one)?.[1] ?? ''));
        spot = node && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
        return Boolean(spot);
      },
      { message: `${pattern} on screen`, timeout: 40_000 },
    )
    .toBe(true);
  const [left, top, right, bottom] = spot.slice(1).map(Number);
  shell(`input tap ${Math.round((left + right) / 2)} ${Math.round((top + bottom) / 2)}`);
}
