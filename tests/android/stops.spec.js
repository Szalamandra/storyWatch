// Adding stops on the device: Android's file picker, the Back button and typing with its keyboard.
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adb } from '../../scripts/android.js';
import { chooseLanguage, loadingPage } from '../e2e/helpers.js';
import { church, walkFile } from '../fixtures/walks.js';
import * as device from './device.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });

function pushFile(name, content) {
  mkdirSync('test-results', { recursive: true });
  const path = join('test-results', name);
  writeFileSync(path, JSON.stringify(content));
  adb(`push "${path}" /sdcard/Download/${name}`, { stdio: 'pipe' });
}

async function open() {
  const page = await device.openPage();
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 20_000 });
  await expect(loadingPage(page)).toBeHidden({ timeout: 30_000 }).catch((error) => {
    device.screenshot('stops-loading');
    throw error;
  });
  await chooseLanguage(page, 'English');
  return page;
}

test.beforeAll(device.forgetCrashes);
test.afterAll(() => {
  device.shell('"rm -f /sdcard/Download/storywatch-test-*.json"');
  expect(device.crashes()).toBe('');
});

test('stops are imported and written, and are there after a restart', async () => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  pushFile(`storywatch-test-${stamp}-walk.json`, walkFile());
  pushFile(`storywatch-test-${stamp}-stops.json`, {
    format: 'storywatch.stops',
    schemaVersion: 1,
    illustrative: false,
    stops: [church()],
  });

  device.eraseAppData();
  let page = await open();
  await button(page, 'My walks').click();
  await button(page, 'Import a walk').click();
  await device.tapOnScreen(new RegExp(`^storywatch-test-${stamp}-walk.json$`));
  await button(page, 'Save').click();
  await expect(page.locator('.pin')).toHaveCount(2);

  await button(page, 'Stops').click();
  await button(page, 'Import stops').click();
  await device.tapOnScreen(new RegExp(`^storywatch-test-${stamp}-stops.json$`));
  await expect(button(page, 'Add 1 stop')).toBeVisible();
  device.screenshot('stops-choose');
  await button(page, 'Add 1 stop').click();
  await expect(page.locator('.pin')).toHaveCount(3);

  await button(page, 'New stop').click();
  await expect(page.locator('.new-pin')).toBeVisible();
  await page.waitForTimeout(1500);
  device.screenshot('stops-place');
  await button(page, 'Put it here').click();
  const why = page.getByLabel('Why it matters');
  await page.getByLabel('Title', { exact: true }).fill('My doorway');
  await page.getByLabel('What to look for').fill('Made up.');
  await why.click();
  await expect.poll(device.keyboardIsOpen, { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(1500); // it slides in, and a key pressed meanwhile is lost
  device.shell('input text Invented');
  await expect(why).toHaveValue('Invented');
  device.screenshot('stops-keyboard');
  // The keyboard must not cover the field.
  const visible = await why.evaluate((field) => {
    const { top, bottom } = field.getBoundingClientRect();
    return top >= 0 && bottom <= window.visualViewport.height + 1;
  });
  expect(visible).toBe(true);

  // The first Back closes the keyboard, the second one the form. The text stays.
  device.pressBack();
  await page.waitForTimeout(1000);
  await expect(why).toBeVisible();
  device.pressBack();
  await button(page, 'New stop').click();
  await button(page, 'Put it here').click();
  await expect(why).toHaveValue('Invented');
  await button(page, 'Save').click();
  await expect(page.locator('.pin')).toHaveCount(4);
  await page.waitForTimeout(1000);

  device.stopApp();
  page = await open();
  await expect(page.locator('.pin')).toHaveCount(4);
  await page.locator('.pin').last().click();
  await expect(page.getByRole('heading', { name: 'My doorway' })).toBeVisible();

  // Editing: a translation is added, and Back goes from the form to the stop.
  await button(page, 'Edit text').click();
  const hungarian = page.getByRole('group', { name: 'Hungarian' });
  await hungarian.getByLabel('Title').fill('Kapu');
  await hungarian.getByLabel('What to look for').fill('Kitalált.');
  await hungarian.getByLabel('Why it matters').fill('Kitalált.');
  await page.locator('.sheet').evaluate((sheet) => (sheet.scrollTop = 0));
  await page.waitForTimeout(1000);
  device.screenshot('stops-edit');
  device.pressBack(); // the keyboard
  await page.waitForTimeout(1000);
  device.pressBack();
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'My doorway' })).toBeVisible();
  await button(page, 'Edit text').click();
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: 'My doorway' })).toBeVisible();
  await chooseLanguage(page, 'Magyar');
  await expect(page.getByRole('heading', { name: 'Kapu' })).toBeVisible();
  await chooseLanguage(page, 'English');
});
