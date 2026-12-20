// Listen as a person uses it. native.spec.js tests the notification, which needs a longer text.
import { expect, test } from '@playwright/test';
import { importSample, loadingPage, mapSettled } from '../e2e/helpers.js';
import * as device from './device.js';

test.beforeAll(device.forgetCrashes);
test.afterAll(() => expect(device.crashes()).toBe(''));

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function openFirstStop() {
  device.stopApp();
  const page = await device.openPage();
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 20_000 });
  await expect(loadingPage(page)).toBeHidden();
  await mapSettled(page);
  // The tests before may have left no walk open.
  if (!(await page.locator('.pin').count())) await importSample(page);
  await page.locator('.pin').first().click();
  return page;
}

/** A real touch in the middle of the first line of `locator`. Playwright's own click may scroll the panel. */
async function touch(page, locator) {
  const { x, y } = await locator.evaluate((element) => {
    const box = element.getClientRects()[0];
    return { x: (box.x + box.width / 2) * devicePixelRatio, y: (box.y + box.height / 2) * devicePixelRatio };
  });
  device.shell(`input tap ${Math.round(x)} ${Math.round(y)}`);
}

const readingId = async (page) =>
  (await page.evaluate(() => window.Capacitor.nativePromise('Speech', 'current', {}))).id;

test('Listen reads a stop without internet, and closing the card stops it', async () => {
  device.setAirplaneMode(true);
  try {
    const page = await openFirstStop();
    // A real touch. Playwright's own click may scroll the panel.
    await expect(button(page, 'Listen')).toBeEnabled({ timeout: 20_000 }); // the speech engine is starting
    await page.waitForTimeout(1500);
    const { x, y } = await button(page, 'Listen').evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { x: (box.x + box.width / 2) * devicePixelRatio, y: (box.y + box.height / 2) * devicePixelRatio };
    });
    device.shell(`input tap ${Math.round(x)} ${Math.round(y)}`);
    await expect.poll(device.soundIsPlaying, { timeout: 20_000 }).toBe(true);
    device.screenshot('listen');
    expect(await page.locator('.sheet').evaluate((sheet) => sheet.scrollTop)).toBe(0);
    device.pressBack();
    await expect.poll(device.soundIsPlaying).toBe(false);
    await expect.poll(device.readingServiceRuns).toBe(false);
  } finally {
    device.setAirplaneMode(false);
  }
});

test('a Hungarian story never gets an English voice', async () => {
  const page = await openFirstStop();
  await page.getByRole('button', { name: /Magyar/ }).click();
  await expect(button(page, 'Meghallgatás')).toBeVisible();
  // The virtual phone has no Hungarian voice of its own, only an online one.
  await expect(page.getByText('Online hangot használ')).toBeVisible();
  device.screenshot('listen-hungarian');
  await button(page, 'Hangok telepítése').click();
  await page.waitForTimeout(3000);
  device.screenshot('install-voices');
  device.pressBack();
  device.startApp();
  await expect(button(page, 'Meghallgatás')).toBeVisible();
  await page.getByRole('button', { name: /English/ }).click();
});

test('while reading, a tap on a sentence reads on from there, and the notification stays', async () => {
  const page = await openFirstStop();
  // The test before may have left the app in Hungarian.
  await page.getByRole('button', { name: 'EN, English' }).click();
  await expect(button(page, 'Listen')).toBeEnabled({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await touch(page, button(page, 'Listen'));
  await expect.poll(device.soundIsPlaying, { timeout: 20_000 }).toBe(true);
  await expect(page.getByText('Tap a sentence to read on from there.')).toBeVisible();
  const before = await readingId(page);
  expect(before).toBeTruthy();

  await touch(page, page.locator('.sheet .sentence').first());
  await expect.poll(() => readingId(page)).not.toBe(before);
  expect(await readingId(page)).toBeTruthy();
  await expect.poll(device.soundIsPlaying).toBe(true);
  expect(device.readingServiceRuns()).toBe(true);
  device.screenshot('listen-read-on');

  await touch(page, button(page, 'Stop'));
  await expect.poll(device.soundIsPlaying).toBe(false);
  await expect.poll(device.readingServiceRuns).toBe(false);
});
