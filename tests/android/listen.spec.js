// Listen as a person uses it. native.spec.js tests the notification, which needs a longer text.
import { expect, test } from '@playwright/test';
import * as device from './device.js';

test.beforeAll(device.forgetCrashes);
test.afterAll(() => expect(device.crashes()).toBe(''));

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function openFirstStop() {
  device.stopApp();
  const page = await device.openPage();
  await page.locator('.pin').first().click();
  return page;
}

test('Listen reads a stop without internet, and closing the card stops it', async () => {
  device.setAirplaneMode(true);
  try {
    const page = await openFirstStop();
    // A real touch. Playwright's own click may scroll the panel.
    await expect(button(page, 'Listen')).toBeEnabled({ timeout: 20_000 }); // the speech engine is starting
    await page.waitForTimeout(1500);
    const { x, y } = await button(page, 'Listen').evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { x: (box.x + box.width / 2) * devicePixelRatio, y: (box.y + box.height / 2) * devicePixelRatio };
    });
    device.shell(`input tap ${Math.round(x)} ${Math.round(y)}`);
    await expect.poll(device.soundIsPlaying, { timeout: 20_000 }).toBe(true);
    device.screenshot('listen');
    expect(await page.locator('.sheet').evaluate((sheet) => sheet.scrollTop)).toBe(0);
    device.pressBack();
    await expect.poll(device.soundIsPlaying).toBe(false);
    await expect.poll(device.readingServiceRuns).toBe(false);
  } finally {
    device.setAirplaneMode(false);
  }
});

test('a Hungarian story never gets an English voice', async () => {
  const page = await openFirstStop();
  await page.getByRole('button', { name: /Magyar/ }).click();
  await expect(button(page, 'Meghallgatás')).toBeVisible();
  // The virtual phone has no Hungarian voice of its own, only an online one.
  await expect(page.getByText('Online hangot használ')).toBeVisible();
  device.screenshot('listen-hungarian');
  await button(page, 'Hangok telepítése').click();
  await page.waitForTimeout(3000);
  device.screenshot('install-voices');
  device.pressBack();
  device.startApp();
  await expect(button(page, 'Meghallgatás')).toBeVisible();
  await page.getByRole('button', { name: /English/ }).click();
});
