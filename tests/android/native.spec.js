// The Android side of reading aloud and of files, without the buttons of the app.
import { expect, test } from '@playwright/test';
import * as device from './device.js';

const native = (page, plugin, method, options = {}) =>
  page.evaluate((call) => window.Capacitor.nativePromise(call.plugin, call.method, call.options), {
    plugin,
    method,
    options,
  });

test.beforeAll(device.forgetCrashes);
test.afterAll(() => expect(device.crashes()).toBe(''));

const LONG = Array.from({ length: 40 }, (_, i) => `This is sentence number ${i + 1}, and it takes a few seconds to say.`);

/** Opens the app with an English voice and a list of everything that ended. */
async function openForReading() {
  device.stopApp(); // a page from the test before would report everything twice
  const page = await device.openPage();
  const { voices } = await native(page, 'Speech', 'voices');
  const english = voices.find((voice) => voice.language.startsWith('en') && voice.installed && voice.offline);
  expect(english).toBeTruthy();
  await page.evaluate(() => {
    window.ended = [];
    window.Capacitor.nativeCallback('Speech', 'addListener', { eventName: 'ended' }, (event) =>
      window.ended.push(event),
    );
  });
  return {
    page,
    voices,
    read: (id, sentences = LONG) =>
      native(page, 'Speech', 'read', { id, title: 'A test text', stopLabel: 'Stop', voice: english.id, sentences }),
    ended: () => page.evaluate(() => window.ended),
    current: async () => (await native(page, 'Speech', 'current')).id,
  };
}

test('speech: lists voices, reads to the end, and can be stopped', async () => {
  const { page, voices, read, ended, current } = await openForReading();
  const languages = [...new Set(voices.map((voice) => voice.language.slice(0, 2)))];
  console.log(`${voices.length} voices, ${languages.length} languages. Hungarian:`, voices.filter((voice) => voice.language.startsWith('hu')));

  await read('one', ['Hello.', 'This is the end.']);
  await expect.poll(ended, { timeout: 30_000 }).toEqual([{ id: 'one', reason: 'done' }]);
  expect(device.readingServiceRuns()).toBe(false);

  await read('two');
  expect(await current()).toBe('two');
  await page.waitForTimeout(1500);
  await native(page, 'Speech', 'stop');
  // Stopping in the same moment must not crash or leave the notification behind.
  await read('three');
  await native(page, 'Speech', 'stop');
  await expect.poll(ended).toEqual([
    { id: 'one', reason: 'done' },
    { id: 'two', reason: 'stopped' },
    { id: 'three', reason: 'stopped' },
  ]);
  await expect.poll(device.readingServiceRuns).toBe(false);

  await expect(
    native(page, 'Speech', 'read', { id: 'x', title: 'x', stopLabel: 'x', voice: 'no-such-voice', sentences: ['x'] }),
  ).rejects.toThrow();
});

test('speech: Stop in the notification ends reading', async () => {
  const { read, ended } = await openForReading();
  await read('long');
  device.shell('input keyevent KEYCODE_HOME');
  device.shell('cmd statusbar expand-notifications');
  try {
    await device.tapOnScreen(/^Stop$/);
    await expect.poll(ended).toEqual([{ id: 'long', reason: 'stopped' }]);
    await expect.poll(device.readingServiceRuns).toBe(false);
  } finally {
    device.shell('cmd statusbar collapse');
  }
});

test('speech: goes on in another app and with the screen off, until another app makes sound', async () => {
  test.setTimeout(240_000);
  // Android 17's strictest rules about sound in the background, with loud failures.
  device.shell('cmd audio set-enable-hardening throw');
  device.shell('logcat -c');
  try {
    const { page, read, ended, current } = await openForReading();
    await read('long');
    await page.waitForTimeout(3000);

    device.shell('input keyevent KEYCODE_HOME');
    await page.waitForTimeout(15_000);
    expect(device.soundIsPlaying()).toBe(true);
    device.shell('cmd statusbar expand-notifications');
    await device.findOnScreen(/^A test text$/);
    device.screenshot('reading-notification');
    device.shell('cmd statusbar collapse');

    device.shell('input keyevent KEYCODE_SLEEP');
    await page.waitForTimeout(20_000);
    expect(device.soundIsPlaying()).toBe(true);
    device.screenshot('reading-screen-off');
    device.shell('input keyevent KEYCODE_WAKEUP');
    device.shell('wm dismiss-keyguard');
    expect(await current()).toBe('long');
    expect(device.shell('logcat -d').match(/AudioHardening.*/g) ?? []).toEqual([]);

    // A timer that rings in the clock app is another app making sound.
    device.shell('am start -a android.intent.action.SET_TIMER --ei android.intent.extra.alarm.LENGTH 2 --ez android.intent.extra.alarm.SKIP_UI true');
    await expect.poll(ended, { timeout: 30_000 }).toEqual([{ id: 'long', reason: 'interrupted' }]);
    await expect.poll(device.readingServiceRuns).toBe(false);
  } finally {
    device.shell('cmd audio set-enable-hardening enable');
    device.shell('am force-stop com.google.android.deskclock');
  }
});

test('files: the safety copy is replaced and read back', async () => {
  const page = await device.openPage();
  await native(page, 'Files', 'writeSafetyCopy', { text: 'first, longer text' });
  await native(page, 'Files', 'writeSafetyCopy', { text: 'második' });
  expect(await native(page, 'Files', 'readSafetyCopy')).toEqual({ text: 'második' });
});

test('files: Save as writes a large file that the file picker can open again', async () => {
  const page = await device.openPage();
  const name = `storywatch-${Date.now()}.json`;
  // Larger than the 1 MB Android allows in an app's saved state.
  await page.evaluate((fileName) => {
    window.bigText = JSON.stringify({ text: 'árvíztűrő tükörfúrógép '.repeat(80_000) });
    window.saving = window.Capacitor.nativePromise('Files', 'saveAs', { name: fileName, text: window.bigText });
  }, name);
  await device.tapOnScreen(/^save$/i);
  expect(await page.evaluate(() => window.saving)).toEqual({ saved: true });

  await page.evaluate(() => {
    const input = Object.assign(document.createElement('input'), {
      type: 'file',
      accept: 'application/json,.json',
      id: 'trial-input',
    });
    input.style.cssText = 'position:fixed;z-index:9;top:200px;left:20px';
    input.onchange = async () => {
      window.opened = await input.files[0].text();
    };
    document.body.append(input);
  });
  await page.locator('#trial-input').click();
  await device.tapOnScreen(new RegExp(`^${name}$`)); // exactly, because an icon beside it previews the file
  await expect.poll(() => page.evaluate(() => window.opened === window.bigText)).toBe(true);
  await page.evaluate(() => document.getElementById('trial-input').remove());
  device.shell(`rm -f /sdcard/Download/${name}`);
});

test('files: cancelling Save as saves nothing', async () => {
  const page = await device.openPage();
  await page.evaluate(() => {
    window.saving = window.Capacitor.nativePromise('Files', 'saveAs', { name: 'cancelled.json', text: '{}' });
  });
  await page.waitForTimeout(2500);
  device.pressBack();
  expect(await page.evaluate(() => window.saving)).toEqual({ saved: false });
});
