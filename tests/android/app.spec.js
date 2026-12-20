import { expect, test } from '@playwright/test';
import { chooseAppearance, importSample, loadingPage, mapSettled, mapState, theme } from '../e2e/helpers.js';
import { APP_ID } from '../../scripts/android.js';
import * as device from './device.js';

const STREET_MAP = 'Demo, not for navigation';
const SCHEMATIC_MAP = 'Schematic map, not for navigation';

/** Starts the app with no data. Most tests then import the made-up sample walk, with its five pins. */
async function firstStart({ phoneIsDark = false, online = true, sample = true } = {}) {
  device.setNightMode(phoneIsDark);
  device.eraseAppData();
  const page = await ready(await device.openPage());
  if (sample) await importSample(page);
  if (online) await showStreetMap(page);
  return page;
}

/**
 * On a PC whose antivirus re-signs HTTPS, the emulator rejects some connections to the map server.
 * The app then offers to load the street map again, so do what a person would.
 */
async function showStreetMap(page) {
  await expect(async () => {
    const retry = page.getByRole('button', { name: 'Load street map' });
    if (await retry.isVisible()) await retry.click();
    await page.waitForFunction(() => window.__storywatchMap.getSource('openmaptiles'), null, { timeout: 10_000 });
    await expect(page.getByText(SCHEMATIC_MAP)).toHaveCount(0, { timeout: 2000 });
  }).toPass({ timeout: 60_000 });
  await mapSettled(page);
}

async function ready(page) {
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 20_000 });
  await expect(loadingPage(page)).toBeHidden();
  await page.getByRole('button', { name: 'EN, English' }).click();
  await mapSettled(page);
  return page;
}

async function restart() {
  device.stopApp();
  const page = await ready(await device.openPage());
  await showStreetMap(page);
  return page;
}

async function shot(page, name) {
  await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
  await page.waitForTimeout(1500);
  device.screenshot(name);
}

test.beforeAll(device.forgetCrashes);

test.afterAll(() => {
  expect(device.crashes()).toBe('');
  device.setAirplaneMode(false);
  device.setNightMode(false);
});

test('first start is dark on a light phone, with the street map', async () => {
  const page = await firstStart();
  expect(await theme(page)).toBe('dark');
  await expect(page.getByText(STREET_MAP)).toBeVisible();
  await shot(page, 'dark-summary');
});

test('with no walk, the start panel shows over the stops of the app, and the map credit folds', async () => {
  const page = await firstStart({ sample: false });
  await expect(page.getByRole('heading', { name: 'Choose a walk' })).toBeVisible();
  await expect(page.locator('.other-pin').first()).toBeVisible();
  const credit = page.locator('.maplibregl-ctrl-attrib');
  await expect(credit).toContainText('OpenStreetMap');
  await expect(credit).not.toHaveClass(/maplibregl-compact-show/, { timeout: 10_000 });
  await shot(page, 'start-panel');

  // A stop of the app has its street and number under the title.
  await page.getByRole('button', { name: 'Find a place' }).first().click();
  await page.locator('dialog').getByRole('searchbox').fill('Szent Gellért school');
  await page.locator('dialog').getByRole('button', { name: /Szent Gellért school/ }).first().click();
  await expect(page.locator('.sheet .stop-where')).toHaveText('Krisztina tér 4');
  await shot(page, 'stop-address');
});

test('the header starts below the status bar and the panel ends above the gesture bar', async () => {
  const page = await firstStart();
  const insets = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.append(probe);
    const { paddingTop, paddingBottom } = getComputedStyle(probe);
    probe.remove();
    return { top: parseFloat(paddingTop), bottom: parseFloat(paddingBottom) };
  });
  expect(insets.top).toBeGreaterThan(0);
  const settings = await page.getByRole('button', { name: 'Settings' }).boundingBox();
  expect(settings.y).toBeGreaterThanOrEqual(insets.top);
  const start = await page.getByRole('button', { name: 'Start walk' }).boundingBox();
  const height = await page.evaluate(() => innerHeight);
  expect(start.y + start.height).toBeLessThanOrEqual(height - insets.bottom);
});

test('ten theme switches keep the stop, the view and one route', async () => {
  const page = await firstStart();
  await page.locator('.pin').nth(3).click();
  await page.waitForTimeout(300);
  await mapSettled(page);
  await shot(page, 'dark-stop');
  const before = await mapState(page);

  for (let i = 0; i < 5; i += 1) {
    await chooseAppearance(page, 'Light');
    if (i === 0) await shot(page, 'light-stop');
    await chooseAppearance(page, 'Dark');
  }
  expect(await mapState(page)).toEqual(before);
  expect(before.overlays).toEqual(['sw-route-casing', 'sw-route']);
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
});

test('Light survives closing the app', async () => {
  let page = await firstStart({ phoneIsDark: true });
  await chooseAppearance(page, 'Light');
  await page.waitForTimeout(1000);
  page = await restart();
  expect(await theme(page)).toBe('light');
  await shot(page, 'light-summary');
});

test('System follows the phone while the app is open', async () => {
  const page = await firstStart();
  await chooseAppearance(page, 'System');
  expect(await theme(page)).toBe('light');
  device.setNightMode(true);
  await expect.poll(() => theme(page)).toBe('dark');
  device.setNightMode(false);
  await expect.poll(() => theme(page)).toBe('light');

  await chooseAppearance(page, 'Dark');
  device.setNightMode(true);
  device.setNightMode(false);
  await page.waitForTimeout(1500);
  expect(await theme(page)).toBe('dark');
});

test('Back closes Settings, then the stop, then leaves the app with the walk intact', async () => {
  let page = await firstStart();
  await page.getByRole('button', { name: 'Start walk' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Read about this stop' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('dialog')).toHaveCount(1);

  device.pressBack();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.getByText('What to look for')).toBeVisible();

  device.pressBack();
  await expect(page.getByText('What to look for')).toHaveCount(0);
  await expect(page.getByText('Stop 2 of 5')).toBeVisible();

  device.pressBack();
  await expect.poll(device.appOnScreen).not.toBe(APP_ID);
  page = await device.openPage();
  await expect(page.getByText('Stop 2 of 5')).toBeVisible();
});

test('a source opens in the browser, not inside the app', async () => {
  const page = await firstStart();
  await page.locator('.pin').first().click();
  // Playwright waits for a page that opens in another app, so it cannot finish this click or
  // read the page afterwards. The rest looks at the device's screen instead.
  await page.locator('.sources a').first().click({ timeout: 5000 }).catch(() => {});
  await expect.poll(device.appOnScreen).not.toBe(APP_ID);
  device.startApp();
  await device.findOnScreen(/^What to look for$/);
  expect(device.appOnScreen()).toBe(APP_ID);
});

test('Hungarian fits the screen', async () => {
  const page = await firstStart();
  await page.getByRole('button', { name: 'HU, Magyar' }).click();
  await page.locator('.pin').first().click();
  await page.waitForTimeout(300);
  await mapSettled(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await shot(page, 'dark-stop-hungarian');
});

test('without internet the schematic map and all texts work', async () => {
  device.setAirplaneMode(true);
  try {
    const page = await firstStart({ online: false });
    await expect(page.getByText(SCHEMATIC_MAP)).toBeVisible();
    await page.locator('.pin').nth(1).click();
    await expect(page.getByText('What to look for')).toBeVisible();
    device.screenshot('dark-offline');
  } finally {
    device.setAirplaneMode(false);
  }
});
