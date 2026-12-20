// The saved street map of a walk. In the browser tests the button is switched on with VITE_SAVED_MAP;
// in a normal browser it is missing, because only the Android app may download maps.
import { expect, test } from '@playwright/test';
import { walkFile } from '../fixtures/walks.js';
import { blockMapServer, loadingPage, mapSettled, mockMapServer, openApp } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const asFile = (content) => ({ name: 'walk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });

test('a saved map shows the street map without internet, and can be removed', async ({ page }) => {
  await mockMapServer(page);
  await openApp(page);
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(walkFile()));
  await button(page, 'Save').click();
  await mapSettled(page);

  await button(page, 'Stops').click();
  await expect(page.getByText('Saves the street map around this walk')).toBeVisible();
  await button(page, 'Save the map').click();
  await expect(page.getByText(/^Saved on .*, 0\.1 MB\./)).toBeVisible();
  const saved = await page.evaluate(async () => (await (await caches.open('storywatch-map')).keys()).map(({ url }) => url));
  expect(saved.filter((url) => url.includes('/styles/'))).toHaveLength(2);
  expect(saved.filter((url) => url.includes('/t/14/')).length).toBeGreaterThan(0);
  expect(saved.some((url) => url.includes('/t/9/'))).toBe(false); // far-away zooms are left out

  await page.unrouteAll();
  await blockMapServer(page);
  await page.reload();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  await mapSettled(page);
  await expect(page.getByText('Schematic map, not for navigation')).toHaveCount(0);
  const layers = await page.evaluate(() => window.__storywatchMap.getStyle().layers.map(({ id }) => id));
  expect(layers).toContain('road');

  await button(page, 'Stops').click();
  await button(page, 'Remove').last().click();
  await expect(button(page, 'Save the map')).toBeVisible();
  const left = await page.evaluate(async () => (await (await caches.open('storywatch-map')).keys()).length);
  expect(left).toBe(0);
});
