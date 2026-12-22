// The time at each stop, chosen in Settings, changes the times shown and is kept on this device.
import { expect, test } from '@playwright/test';
import { mockMapServer, openApp } from './helpers.js';

const atStops = (page) => page.locator('.facts div').filter({ has: page.locator('dt', { hasText: 'At stops' }) }).locator('dd');

async function chooseStopTime(page, name, minutes = null) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const group = page.getByRole('group', { name: 'Time at each stop' });
  await group.getByRole('radio', { name }).check();
  if (minutes !== null) {
    await page.getByRole('slider', { name: 'Minutes at each stop' }).fill(String(minutes));
    await expect(group.locator('output')).toHaveText(`${minutes} min`);
  }
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.locator('dialog')).toHaveCount(0);
}

test('the time at each stop follows the setting and is kept', async ({ page }) => {
  await mockMapServer(page);
  await openApp(page);
  await expect(atStops(page)).toHaveText('27 min'); // the stops' own minutes: 5 + 6 + 4 + 8 + 4

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: /As the stop says/ })).toBeChecked();
  await expect(page.getByRole('slider')).toHaveCount(0); // only with Set minutes
  await page.getByRole('button', { name: 'Close' }).last().click();

  await chooseStopTime(page, /Set minutes/, 10);
  await expect(atStops(page)).toHaveText('50 min');

  await chooseStopTime(page, /No time/);
  await expect(atStops(page)).toHaveText('0 min');

  await chooseStopTime(page, /Reading time/);
  await expect(atStops(page)).not.toHaveText('0 min');

  await page.reload();
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: /Reading time/ })).toBeChecked();
});
