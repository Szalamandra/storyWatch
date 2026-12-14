// The app has no buttons for these yet. They prove that the Android side works before
// Listen and Backup are built on it.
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

test('speech: lists voices, speaks to the end, and can be stopped', async () => {
  const page = await device.openPage();
  const { voices } = await native(page, 'Speech', 'voices');
  const languages = [...new Set(voices.map((voice) => voice.language.slice(0, 2)))];
  const hungarian = voices.filter((voice) => voice.language.startsWith('hu'));
  console.log(`${voices.length} voices, ${languages.length} languages. Hungarian:`, hungarian);

  const english = voices.find((voice) => voice.language.startsWith('en') && voice.installed && voice.offline);
  expect(english).toBeTruthy();

  await page.evaluate(() => {
    window.ended = [];
    window.Capacitor.nativeCallback('Speech', 'addListener', { eventName: 'ended' }, (event) =>
      window.ended.push(event),
    );
  });
  const ended = () => page.evaluate(() => window.ended);

  await native(page, 'Speech', 'speak', { id: 'one', text: 'Hello.', voice: english.id });
  await expect.poll(ended, { timeout: 30_000 }).toEqual([{ id: 'one', reason: 'done' }]);

  const long = 'This sentence is long enough to be interrupted. '.repeat(10);
  await native(page, 'Speech', 'speak', { id: 'two', text: long, voice: english.id });
  await page.waitForTimeout(1500);
  await native(page, 'Speech', 'stop');
  await expect.poll(ended).toContainEqual({ id: 'two', reason: 'stopped' });

  await expect(native(page, 'Speech', 'speak', { id: 'x', text: 'x', voice: 'no-such-voice' })).rejects.toThrow();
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
  await device.tapOnScreen(new RegExp(name.replace('.json', '')));
  await expect.poll(() => page.evaluate(() => window.opened === window.bigText)).toBe(true);
  await page.evaluate(() => document.getElementById('trial-input').remove());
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
