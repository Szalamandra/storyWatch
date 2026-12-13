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
