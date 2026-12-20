// Backup and restore through Android's own file dialogs, with the app erased in between.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { adb } from '../../scripts/android.js';
import { loadingPage, theme } from '../e2e/helpers.js';
import * as device from './device.js';

const SAMPLE = 'tests/fixtures/backup-v1.json';

test.beforeAll(device.forgetCrashes);
test.afterAll(() => {
  device.shell('"rm -f /sdcard/Download/storywatch-backup-*.json /sdcard/Download/storywatch-test-*.json"');
  device.setAirplaneMode(false);
  device.setNightMode(false);
  expect(device.crashes()).toBe('');
});

async function open() {
  const page = await device.openPage();
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 20_000 });
  await expect(loadingPage(page)).toBeHidden();
  return page;
}

async function restore(page, fileName) {
  await page.getByRole('button', { name: /Settings|Beállítások/ }).click();
  await page.getByRole('button', { name: /Restore from backup|Visszaállítás mentésből/ }).click();
  await device.tapOnScreen(new RegExp(`^${fileName}$`));
  await expect(page.getByText(/2 walks, 3 stops|2 séta, 3 megálló/)).toBeVisible();
  device.screenshot('restore-preview');
  await page.getByRole('button', { name: /^(Replace|Csere)$/ }).click();
  await expectSampleLibrary(page);
}

async function expectSampleLibrary(page) {
  await expect(page.getByRole('heading', { name: 'Second walk' })).toBeVisible({ timeout: 20_000 });
  await expect(loadingPage(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Séta indítása' })).toBeVisible(); // the app is in Hungarian
}

test('export, erase the app, restore, and restart without internet: everything is there', async () => {
  test.setTimeout(300_000);
  const sampleName = `storywatch-test-${Date.now()}.json`;
  adb(`push "${SAMPLE}" /sdcard/Download/${sampleName}`, { stdio: 'pipe' });
  device.shell('"rm -f /sdcard/Download/storywatch-backup-*.json"');
  device.setNightMode(false);
  device.eraseAppData();
  let page = await open();
  await restore(page, sampleName);

  await page.getByRole('button', { name: 'Beállítások' }).click();
  await page.getByRole('button', { name: 'Teljes mentés készítése' }).scrollIntoViewIfNeeded();
  device.screenshot('backup-settings');
  await page.getByRole('button', { name: 'Teljes mentés készítése' }).click();
  await device.tapOnScreen(/^save$/i);
  await expect(page.getByText('A mentés elkészült.')).toBeVisible();
  const exported = device.shell('"cat /sdcard/Download/storywatch-backup-*.json"');
  expect(JSON.parse(exported).library.walks).toHaveLength(2);
  const exportedName = device.shell('"ls /sdcard/Download/"').match(/storywatch-backup-\S+\.json/)[0];

  device.eraseAppData();
  page = await open();
  await restore(page, exportedName);

  device.setAirplaneMode(true);
  device.stopApp();
  page = await open();
  await expectSampleLibrary(page);
  expect(await theme(page)).toBe('light'); // `system` on a light phone
  await page.getByRole('button', { name: 'HU, Magyar' }).click();
  const inBackup = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  const stored = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('storywatch');
        request.onsuccess = () => {
          const all = request.result.transaction('stops').objectStore('stops').getAll();
          all.onsuccess = () => resolve(all.result);
        };
      }),
  );
  expect(stored).toEqual(inBackup.library.stops.toSorted((a, b) => a.id.localeCompare(b.id)));
  device.setAirplaneMode(false);
});

test('when the library is lost, the app offers its safety copy', async () => {
  let page = await open();
  await expectSampleLibrary(page); // from the test before
  await page.evaluate(() => {
    indexedDB.deleteDatabase('storywatch');
    window.location.reload();
  });
  await expect(page.getByText('Visszahozod a sétáidat?')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1000);
  device.screenshot('safety-copy');
  await page.getByRole('button', { name: 'Visszahozom' }).click();
  await expectSampleLibrary(page);

  // Deleting the walks on purpose is not a loss.
  await page.getByRole('button', { name: 'Sétáim' }).click();
  for (let left = 2; left > 0; left -= 1) {
    await page.locator('.row-action').first().click();
    await page.locator('.confirm .button-danger').click();
    await expect(page.locator('.row-action')).toHaveCount(left - 1);
  }
  await page.waitForTimeout(1000);
  device.stopApp();
  page = await open();
  await page.waitForTimeout(1000);
  await expect(page.locator('dialog')).toHaveCount(0);
});
