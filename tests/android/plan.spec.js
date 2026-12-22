// Planning a walk and saving its map on the device, then using both without internet.
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adb } from '../../scripts/android.js';
import { chooseLanguage, loadingPage, mapSettled } from '../e2e/helpers.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import * as device from './device.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const SCHEMATIC_MAP = 'Schematic map, not for navigation';

async function open() {
  const page = await device.openPage();
  await expect(loadingPage(page)).toBeHidden();
  await chooseLanguage(page, 'English');
  await mapSettled(page);
  return page;
}

/** See app.spec.js: the antivirus of this PC sometimes breaks the first connection. */
async function showStreetMap(page) {
  await expect(async () => {
    const retry = button(page, 'Load street map');
    if (await retry.isVisible()) await retry.click();
    await page.waitForFunction(() => window.__storywatchMap.getSource('openmaptiles'), null, { timeout: 10_000 });
    await expect(page.getByText(SCHEMATIC_MAP)).toHaveCount(0, { timeout: 2000 });
  }).toPass({ timeout: 60_000 });
  await mapSettled(page);
}

test.beforeAll(device.forgetCrashes);
test.afterAll(() => {
  device.setAirplaneMode(false);
  device.shell('"rm -f /sdcard/Download/storywatch-test-*.json"');
  expect(device.crashes()).toBe('');
});

test('a planned walk and its saved map work without internet', async () => {
  test.setTimeout(240_000);
  const name = `storywatch-test-${Date.now()}-plan.json`;
  mkdirSync('test-results', { recursive: true });
  // The third stop gives an address instead of coordinates, so the address list is read in the app.
  const { location, ...byAddress } = church();
  const stops = [corner(), square(), { ...byAddress, address: 'Attila út 2' }];
  writeFileSync(join('test-results', name), JSON.stringify(walkFile({ stops })));
  adb(`push "${join('test-results', name)}" /sdcard/Download/${name}`, { stdio: 'pipe' });

  device.eraseAppData();
  let page = await open();
  expect(await page.evaluate(() => navigator.userAgent)).toContain('StoryWatch');

  await button(page, 'My walks').click();
  await button(page, 'Import a walk').click();
  await device.tapOnScreen(new RegExp(`^${name}$`));
  await expect(page.getByText('Stop 3 → address: position found from Attila út 2, 1013')).toBeVisible();
  await page.getByRole('checkbox', { name: /Use these stops in planned walks/ }).check();
  await button(page, 'Save').click();
  await expect(page.locator('.pin')).toHaveCount(3);

  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
  await button(page, 'Choose on the map').click();
  await button(page, 'Put it here').click();
  const started = Date.now();
  await button(page, 'Find a walk').click();
  await expect(page.getByText(/stops fit in 60 min/)).toBeVisible({ timeout: 30_000 });
  console.log(`Planning took ${Date.now() - started} ms on the device.`);
  device.screenshot('plan-result');
  await button(page, 'Save walk').click();
  await expect(page.getByRole('heading', { name: 'Walk of 60 min' })).toBeVisible();

  await showStreetMap(page);
  await button(page, 'Stops').click();
  await button(page, 'Save the map').click();
  await expect(page.getByText(/^Saved on /)).toBeVisible({ timeout: 120_000 });
  device.screenshot('saved-map');

  device.setAirplaneMode(true);
  device.stopApp();
  page = await device.openPage();
  await expect(loadingPage(page)).toBeHidden({ timeout: 20_000 });
  await mapSettled(page);
  await expect(page.getByRole('heading', { name: 'Walk of 60 min' })).toBeVisible();
  await expect(page.getByText(SCHEMATIC_MAP)).toHaveCount(0);
  await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
  await page.waitForTimeout(1500);
  device.screenshot('saved-map-offline');
  const drawn = await page.evaluate(() => window.__storywatchMap.queryRenderedFeatures().filter((f) => f.source === 'openmaptiles').length);
  expect(drawn).toBeGreaterThan(0);
});
