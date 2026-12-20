import { expect, test } from '@playwright/test';
import { chooseAppearance, mapSettled, mapState, openApp } from './helpers.js';

// Uses the real OpenFreeMap server and writes to screenshots/. Run it with:
//   LIVE_BASEMAP=1 npx playwright test live
test.skip(!process.env.LIVE_BASEMAP, 'set LIVE_BASEMAP=1 to use the real map server');

test('real street map in both themes', async ({ page }) => {
  const shot = async (name) => {
    await mapSettled(page);
    await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
    await page.waitForTimeout(800);
    await page.screenshot({ path: `screenshots/${name}.png` });
  };
  await openApp(page);
  await expect(page.getByText('Demo, not for navigation')).toBeVisible();
  await shot('dark-summary');
  await page.locator('.pin').nth(3).click();
  await page.waitForTimeout(100);
  await shot('dark-stop');
  const before = await mapState(page);
  expect(before.roadsAboveRoute).toEqual([]);

  for (const name of ['Light', 'Dark', 'Light', 'Dark', 'Light']) await chooseAppearance(page, name);
  await shot('light-stop');
  const after = await mapState(page);
  expect(after.roadsAboveRoute).toEqual([]);
  expect({ ...after, routeColor: '' }).toEqual({ ...before, routeColor: '' });

  await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(100);
  await shot('light-summary');
  await page.getByRole('button', { name: 'Settings' }).click();
  await shot('light-settings');
});

/** Waits for the real tiles, then writes screenshots/<name>.png. */
async function shot(page, name) {
  await mapSettled(page);
  await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
  await page.waitForTimeout(800);
  await page.screenshot({ path: `screenshots/${name}.png` });
}

/** Opens a stop of the app through Places, by a word of its title. */
async function openFromPlaces(page, search) {
  await page.getByRole('button', { name: /^(Find a place|Hely keresése)$/ }).first().click();
  await page.locator('dialog').getByRole('searchbox').fill(search);
  await page.locator('dialog').getByRole('button', { name: new RegExp(search) }).first().click();
  await expect(page.locator('dialog')).toHaveCount(0);
}

test('no walk open: the start panel, the folded credit and a stop of the app with its address', async ({ page }) => {
  await openApp(page, { sample: false });
  await expect(page.getByRole('heading', { name: 'Choose a walk' })).toBeVisible();
  const credit = page.locator('.maplibregl-ctrl-attrib');
  await expect(credit).toContainText('OpenStreetMap');
  await expect(credit).not.toHaveClass(/maplibregl-compact-show/, { timeout: 10000 });
  await shot(page, 'dark-start');
  await credit.locator('.maplibregl-ctrl-attrib-button').click();
  await shot(page, 'dark-start-credit-open');
  await credit.locator('.maplibregl-ctrl-attrib-button').click();
  await openFromPlaces(page, 'Szent Gellért');
  await expect(page.locator('.sheet .stop-where')).toHaveText('Krisztina tér 4');
  await shot(page, 'dark-stop-address');
  await chooseAppearance(page, 'Light');
  await shot(page, 'light-stop-address');
});

test.describe('Hungarian on a small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('the start panel and a stop with its address', async ({ page }) => {
    await openApp(page, { sample: false });
    await page.getByRole('button', { name: 'HU, Magyar' }).click();
    await expect(page.getByRole('heading', { name: 'Válassz sétát' })).toBeVisible();
    await shot(page, 'hu-small-start');
    await openFromPlaces(page, 'Szent Gellért');
    await expect(page.locator('.sheet .stop-where')).toHaveText('Krisztina tér 4');
    await shot(page, 'hu-small-stop-address');
  });
});

test.describe('a wide window', () => {
  test.use({ viewport: { width: 1200, height: 760 } });

  test('the start panel', async ({ page }) => {
    await openApp(page, { sample: false });
    await expect(page.getByRole('heading', { name: 'Choose a walk' })).toBeVisible();
    await shot(page, 'wide-start');
  });
});

