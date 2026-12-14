import { expect, test } from '@playwright/test';
import { chooseAppearance, mapSettled, mapState, theme } from '../e2e/helpers.js';
import { APP_ID } from '../../scripts/android.js';
import * as device from './device.js';

const STREET_MAP = 'Demo, not for navigation';
const SCHEMATIC_MAP = 'Schematic map, not for navigation';

async function firstStart({ phoneIsDark = false } = {}) {
  device.setNightMode(phoneIsDark);
  device.eraseAppData();
  return ready(await device.openPage());
}

async function ready(page) {
  await expect(page.locator('.pin')).toHaveCount(5);
  await page.getByRole('button', { name: 'EN, English' }).click();
  await mapSettled(page);
  return page;
}

async function restart() {
  device.stopApp();
  return ready(await device.openPage());
}

async function shot(page, name) {
  await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
  await page.waitForTimeout(1500);
  device.screenshot(name);
}

test.afterAll(() => {
  device.setAirplaneMode(false);
  device.setNightMode(false);
});

test('first start is dark on a light phone, with the street map', async () => {
  const page = await firstStart();
  expect(await theme(page)).toBe('dark');
  await expect(page.getByText(STREET_MAP)).toBeVisible();
  await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
  await shot(page, 'dark-summary');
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
  await page.getByRole('link').first().click();
  await expect.poll(device.appOnScreen).not.toBe(APP_ID);
  await device.openPage();
  await expect(page.getByText('What to look for')).toBeVisible();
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
    const page = await firstStart();
    await expect(page.getByText(SCHEMATIC_MAP)).toBeVisible();
    await page.locator('.pin').nth(1).click();
    await expect(page.getByText('What to look for')).toBeVisible();
    device.screenshot('dark-offline');
  } finally {
    device.setAirplaneMode(false);
  }
});
