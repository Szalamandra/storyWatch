// Checked stops and planned walks, on the path data that comes with the app.
import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, loadingPage, mapSettled, mapState, openApp } from './helpers.js';

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const asFile = (content) => ({ name: 'walk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });

/** Imports three made-up stops, ticked for planned walks. */
async function importForPlans(page) {
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(walkFile({ stops: [corner(), square(), church()] })));
  await page.getByRole('checkbox', { name: /Use these stops in planned walks/ }).check();
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
}

async function openPlanner(page) {
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await expect(page.getByRole('heading', { name: 'Plan a walk' })).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
});

test('a stop marked as checked loses the Draft label, and the mark can be taken back', async ({ page }) => {
  await importForPlans(page);
  await button(page, 'Stops').click();
  await page.locator('.sheet .row-title', { hasText: 'Test corner' }).click();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Use in planned walks' })).toBeChecked();
  await button(page, 'Mark as checked').click();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toHaveCount(0);
  await expect(button(page, 'Back to draft')).toBeVisible();
  await page.reload();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  await button(page, 'Stops').click();
  await page.locator('.sheet .row-title', { hasText: 'Test corner' }).click();
  await button(page, 'Back to draft').click();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
});

test('a walk is planned from a chosen start, changed, saved, and still there after a restart', async ({ page }) => {
  await importForPlans(page);
  await openPlanner(page);
  await expect(page.getByText('No stops to choose from.')).toBeVisible();
  await page.getByRole('checkbox', { name: /Also use drafts \(3\)/ }).check();
  await expect(page.getByText('3 stops to choose from')).toBeVisible();

  await button(page, 'Find a walk').click();
  await expect(page.getByText('Choose the start first.')).toBeVisible();
  await button(page, 'Choose on the map').click();
  await expect(page.getByRole('heading', { name: 'Where do you start?' })).toBeVisible();
  await button(page, 'Put it here').click();
  await expect(page.getByText('Chosen on the map')).toBeVisible();
  await page.getByLabel('I have').selectOption({ label: '45 min' });
  await button(page, 'Find a walk').click();

  await expect(page.getByText('3 of 3 stops fit in 45 min.')).toBeVisible();
  await expect(page.locator('.pin')).toHaveCount(3);
  await expect(page.locator('.start-mark')).toBeVisible();
  expect((await mapState(page)).routePoints).toBeGreaterThan(2);
  // A description made by the app from the stops, with nothing invented.
  await expect(page.getByRole('heading', { name: 'The walk', exact: true })).toBeVisible();
  await expect(page.getByText('Put together by the app from the stops.')).toBeVisible();
  await expect(page.getByText(/On the way: a residential building, a church and a square\./)).toBeVisible();
  await expect(page.getByText(/All the stops are drafts, not checked yet\./)).toBeVisible();

  await button(page, 'Leave out Test church').click();
  await expect(page.getByText(/On the way: a residential building and a square\./)).toBeVisible();
  await expect(page.getByText('2 of 3 stops fit in 45 min.')).toBeVisible();
  await expect(page.locator('.pin')).toHaveCount(2);
  await expect(button(page, 'Add Test church anyway')).toBeVisible();
  await expect(page.getByText(/^\+\d+ min$/)).toBeVisible();

  await page.getByLabel('Name of the walk').fill('My lunch walk');
  await button(page, 'Save walk').click();
  await expect(page.getByRole('heading', { name: 'My lunch walk' })).toBeVisible();
  await expect(page.getByText('Distance')).toBeVisible();
  await expect(page.locator('.start-mark')).toBeVisible();
  // Without an area chosen, About this walk has only the description, worked out again when shown.
  await button(page, 'About this walk').click();
  await expect(page.getByRole('heading', { name: 'The walk', exact: true })).toBeVisible();
  await expect(page.getByText(/On the way: a residential building and a square\./)).toBeVisible();
  await expect(page.getByText(/The walk is [\d.]+ km long/)).toBeVisible();
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'My lunch walk' })).toBeVisible();
  await expect(page.locator('.pin')).toHaveCount(2);
  // The start is a place chosen on the map. Nothing in the library comes from the device's location.
  const saved = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('storywatch');
        open.onsuccess = () => {
          const request = open.result.transaction('walks').objectStore('walks').getAll();
          request.onsuccess = () => resolve(request.result.find(({ title }) => title.en === 'My lunch walk'));
        };
      }),
  );
  expect(Object.keys(saved.start)).toEqual(['coordinates', 'avoidSteps']);
});

// The emulator's screen, a small phone, and a phone held sideways.
for (const viewport of [{ width: 411, height: 914 }, { width: 360, height: 640 }, { width: 640, height: 360 }]) {
  test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test('a planned walk fits above the panel and the map notice', async ({ page }) => {
      await importForPlans(page);
      await openPlanner(page);
      await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
      await button(page, 'Choose on the map').click();
      await button(page, 'Put it here').click();
      await button(page, 'Find a walk').click();
      await expect(page.locator('.pin')).toHaveCount(3);
      await expect(page.getByText('Schematic map, not for navigation')).toBeVisible();
      await mapSettled(page);
      const dock = await page.locator('.dock').boundingBox();
      const header = await page.locator('.header').boundingBox();
      for (const pin of await page.locator('.pin').all()) {
        const box = await pin.boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
        expect(box.y + box.height).toBeLessThan(dock.y);
      }
    });
  });
}

test('when nothing fits, the planner says what may help and makes no walk', async ({ page }) => {
  await importForPlans(page);
  await openPlanner(page);
  await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
  await button(page, 'Choose on the map').click();
  // About 3 km away from the stops, in Budapest.
  await page.evaluate(() => window.__storywatchMap.jumpTo({ center: [19.07, 47.51], zoom: 16 }));
  await button(page, 'Put it here').click();
  await page.getByLabel('I have').selectOption({ label: '30 min' });
  await button(page, 'Find a walk').click();
  await expect(page.getByText('No stop fits. More time, a start nearer to the stops, or drafts may help.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan a walk' })).toBeVisible();
});
