// Import through Android's own file picker, and Android's own location question.
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adb } from '../../scripts/android.js';
import { importSample, loadingPage } from '../e2e/helpers.js';
import { walkFile } from '../fixtures/walks.js';
import * as device from './device.js';

/** Puts a file in the device's Download folder. */
function pushFile(name, content) {
  mkdirSync('test-results', { recursive: true });
  const path = join('test-results', name);
  writeFileSync(path, JSON.stringify(content));
  adb(`push "${path}" /sdcard/Download/${name}`, { stdio: 'pipe' });
}

async function open() {
  const page = await device.openPage();
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 20_000 });
  await expect(loadingPage(page)).toBeHidden();
  await page.getByRole('button', { name: 'EN, English' }).click();
  return page;
}

async function firstStart() {
  device.eraseAppData();
  return open();
}

async function pickFile(page, name) {
  await page.getByRole('button', { name: /Import a walk|Choose another file/ }).click();
  await device.tapOnScreen(new RegExp(`^${name}$`));
}

test.beforeAll(device.forgetCrashes);
test.afterAll(() => {
  device.shell('"rm -f /sdcard/Download/storywatch-test-*.json"');
  device.setAirplaneMode(false);
  expect(device.crashes()).toBe('');
});

test('a broken file is explained, a good one is saved and opens without internet after a restart', async () => {
  const stamp = Date.now();
  const broken = walkFile();
  delete broken.walk.stops[1].story.hu.title;
  pushFile(`storywatch-test-${stamp}-broken.json`, broken);
  pushFile(`storywatch-test-${stamp}-good.json`, walkFile());

  let page = await firstStart();
  await page.getByRole('button', { name: 'My walks' }).click();
  await pickFile(page, `storywatch-test-${stamp}-broken.json`);
  await expect(page.getByText('Stop 2 → Hungarian → title: missing')).toBeVisible();
  device.screenshot('import-problems');
  await pickFile(page, `storywatch-test-${stamp}-good.json`);
  await expect(page.getByText('New walk')).toBeVisible();
  device.screenshot('import-preview');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Test walk' })).toBeVisible();
  await page.waitForTimeout(1000);

  device.setAirplaneMode(true);
  try {
    device.stopApp();
    page = await open();
    await expect(page.getByRole('heading', { name: 'Test walk' })).toBeVisible();
    await expect(page.locator('.pin')).toHaveCount(2);
    await page.locator('.pin').first().click();
    await expect(page.getByText('A made-up detail.')).toBeVisible();
  } finally {
    device.setAirplaneMode(false);
  }
});

test('Back closes My walks and keeps the app open', async () => {
  const page = await firstStart();
  await page.getByRole('button', { name: 'My walks' }).click();
  await expect(page.locator('dialog')).toHaveCount(1);
  device.pressBack();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Choose a walk' })).toBeVisible();
});

test('location is asked for on the first tap and then shown', async () => {
  const page = await firstStart();
  await page.getByRole('button', { name: 'Show my location' }).click();
  await device.tapOnScreen(/^while using the app$/i);
  // The emulator passes a position on only when it gets a new one.
  let height = 120;
  await expect(async () => {
    height += 1;
    adb(`emu geo fix 19.0318 47.4968 ${height} 8`, { stdio: 'pipe' });
    await expect(page.locator('.location')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  device.screenshot('location');
});

test('refusing the location leaves the walk usable', async () => {
  const page = await firstStart();
  await page.getByRole('button', { name: 'Show my location' }).click();
  await device.tapOnScreen(/^don.t allow$/i);
  await expect(page.getByText('StoryWatch may not use your location.')).toBeVisible();
  device.screenshot('location-refused');
  await importSample(page);
  await page.getByRole('button', { name: 'Start walk' }).click();
  await expect(page.getByText('Stop 1 of 5')).toBeVisible();
});
