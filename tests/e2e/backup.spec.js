import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { blockMapServer, chooseAppearance, loadingPage, openApp, theme } from './helpers.js';

const SAMPLE = 'tests/fixtures/backup-v1.json';

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
});

const openSettings = (page) => page.getByRole('button', { name: /Settings|Beállítások/ }).click();

async function chooseBackup(page, file) {
  await openSettings(page);
  await page.locator('input[type=file]').setInputFiles(file);
}

async function restoreSample(page) {
  await chooseBackup(page, SAMPLE);
  await page.getByRole('button', { name: /^(Replace|Csere)$/ }).click();
  await expect(page.getByRole('heading', { name: 'Second walk' })).toBeVisible();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
}

test('restoring shows what is in the file first, then brings back walks and preferences', async ({ page }) => {
  await chooseAppearance(page, 'Light');
  await chooseBackup(page, SAMPLE);
  await expect(page.getByText('2 walks, 3 stops')).toBeVisible();
  await expect(page.getByText('Test walk')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('heading', { name: 'Krisztinaváros sample walk' })).toBeVisible();

  await restoreSample(page);
  // The backup says: app in Hungarian (its story language is ignored), appearance like the device, which is light.
  await expect(page.getByRole('button', { name: 'Séta indítása' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('storywatch.appearance'))).toBe('system');
  expect(await theme(page)).toBe('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => theme(page)).toBe('dark');
});

test('an exported backup holds the same library as the one it came from', async ({ page }) => {
  await restoreSample(page);
  await openSettings(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Teljes mentés készítése' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^storywatch-backup-\d{4}-\d\d-\d\d\.json$/);
  const saved = JSON.parse(readFileSync(await file.path(), 'utf8'));
  const sample = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  const byId = ({ walks, stops }) => [walks, stops].map((items) => items.toSorted((a, b) => a.id.localeCompare(b.id)));
  expect(byId(saved.library)).toEqual(byId(sample.library));
  // The language of the stories is no setting any more: the field stays for older apps, always `same-as-ui`.
  expect(saved.preferences).toEqual({ ...sample.preferences, storyLanguage: 'same-as-ui' });
});

test('a damaged backup is refused and changes nothing', async ({ page }) => {
  await restoreSample(page);
  const text = readFileSync(SAMPLE, 'utf8');
  await chooseBackup(page, { name: 'cut.json', mimeType: 'application/json', buffer: Buffer.from(text.slice(0, 3000)) });
  await expect(page.getByText('Ez a mentés nem állítható vissza')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Csere' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Second walk' })).toBeVisible();
});
