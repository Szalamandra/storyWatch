import { expect, test } from '@playwright/test';
import { blockMapServer, chooseAppearance, chooseLanguage, importSample, loadingPage, mapSettled, mapState, mockMapServer, openApp, theme } from './helpers.js';

const pin = (page, number) => page.locator('.pin').nth(number - 1);

test('first launch on a light device paints dark before the app code runs', async ({ page }) => {
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/');
  expect(await theme(page)).toBe('dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(24, 29, 28)');
});

test('Light is kept after a reload, from the first paint', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await chooseAppearance(page, 'Light');
  expect(await theme(page)).toBe('light');
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.reload();
  expect(await theme(page)).toBe('light');
});

for (const appearance of ['dark', 'light']) {
  test(`the loading page is there before the app code, dark in ${appearance}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('storywatch.appearance', value), appearance);
    await page.route('**/assets/*.js', (route) => route.abort());
    await page.goto('/');
    await expect(page.getByRole('img', { name: 'StoryWatch' })).toBeVisible();
    await expect(loadingPage(page)).toHaveCSS('background-color', 'rgb(24, 29, 28)');
  });
}

test('the loading page leaves when the map server never answers', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', () => {});
  await page.goto('/');
  await expect(page.locator('#panel-title')).toHaveText('Choose a walk', { timeout: 15000 });
  await expect(loadingPage(page)).toBeVisible();
  await expect(loadingPage(page)).toBeHidden({ timeout: 7000 });
  await importSample(page);
  await page.getByRole('button', { name: 'Start walk' }).click();
  await expect(page.getByText('Stop 1 of 5')).toBeVisible();
});

test('with no walk open, a start panel offers the walks, planning and places, over the stops of the app', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page, { sample: false });
  const sheet = page.locator('.sheet');
  await expect(sheet.getByRole('heading', { name: 'Choose a walk' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Plan a walk' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start walk' })).toHaveCount(0);
  await expect(page.locator('.pin')).toHaveCount(0);
  await expect(page.locator('.other-pin').first()).toBeVisible();

  await sheet.getByRole('button', { name: 'Find a place' }).click();
  await expect(page.locator('dialog').getByRole('heading', { name: 'Places' })).toBeVisible();
  await page.keyboard.press('Escape');
  await sheet.getByRole('button', { name: 'My walks' }).click();
  const dialog = page.locator('dialog');
  await expect(dialog.getByRole('heading', { name: 'My walks' })).toBeVisible();
  await expect(dialog.getByText(/sample/i)).toHaveCount(0);
});

const credit = (page) => page.locator('.maplibregl-ctrl-attrib');
const OPEN = /maplibregl-compact-show/;

test('the map credit folds into its ⓘ 5 seconds after the map shows, and the ⓘ opens it again', async ({ page }) => {
  await mockMapServer(page);
  await page.goto('/');
  await expect(credit(page)).toHaveClass(OPEN, { timeout: 15000 });
  await expect(credit(page)).toContainText('Test map credit, OpenStreetMap');
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  await expect(credit(page)).toHaveClass(OPEN);
  await expect(credit(page)).not.toHaveClass(OPEN, { timeout: 8000 });
  await expect(credit(page)).toBeVisible();

  // After that, only the ⓘ opens and closes it.
  const info = credit(page).locator('.maplibregl-ctrl-attrib-button');
  await info.click();
  await expect(credit(page)).toHaveClass(OPEN);
  await page.waitForTimeout(6000);
  await expect(credit(page)).toHaveClass(OPEN);
  await info.click();
  await expect(credit(page)).not.toHaveClass(OPEN);
});

test('the map credit folds at the first touch of the map', async ({ page }) => {
  await mockMapServer(page);
  await page.goto('/');
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  // The loading page leaves when the map is drawn, which starts the 5 seconds.
  const drawn = Date.now();
  await expect(credit(page)).toHaveClass(OPEN);
  await page.mouse.click(40, 300);
  await expect(credit(page)).not.toHaveClass(OPEN, { timeout: 1000 });
  // Later, the 5 seconds could have folded it instead.
  expect(Date.now() - drawn).toBeLessThan(4000);
});

test('the loading page returns while the street map is loaded again', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await page.unroute('https://tiles.openfreemap.org/**');
  let answer;
  const asked = new Promise((resolve) => {
    page.route('https://tiles.openfreemap.org/**', async (route) => {
      resolve();
      await new Promise((go) => { answer = go; });
      await route.abort();
    });
  });
  await page.getByRole('button', { name: 'Load street map' }).click();
  await asked;
  await expect(loadingPage(page)).toBeVisible();
  answer();
  await expect(loadingPage(page)).toBeHidden({ timeout: 4000 });
  await expect(page.getByText('Schematic map, not for navigation')).toBeVisible();
});

test('System follows the device; an explicit choice does not', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await chooseAppearance(page, /System/);
  await expect.poll(() => theme(page)).toBe('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => theme(page)).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('storywatch.appearance'))).toBe('system');

  await chooseAppearance(page, 'Dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(200);
  expect(await theme(page)).toBe('dark');
});

for (const [name, setUp] of [
  ['schematic', blockMapServer],
  ['street map', mockMapServer],
]) {
  test(`ten theme switches keep the stop, camera and route (${name})`, async ({ page }) => {
    await setUp(page);
    await openApp(page);
    await chooseAppearance(page, /System/);
    await pin(page, 3).click();
    await page.waitForTimeout(100);
    await mapSettled(page);
    const before = await mapState(page);
    expect(before.overlays).toEqual(['sw-route-casing', 'sw-route']);

    for (let i = 0; i < 10; i += 1) {
      const scheme = i % 2 ? 'light' : 'dark';
      await page.emulateMedia({ colorScheme: scheme });
      await expect.poll(() => theme(page)).toBe(scheme);
      await expect
        .poll(async () => (await mapState(page)).routeColor)
        .toBe(scheme === 'dark' ? '#63c7be' : '#185b5a');
      const after = await mapState(page);
      expect({ ...after, routeColor: '' }).toEqual({ ...before, routeColor: '' });
    }
    await expect(page.getByRole('heading', { name: 'Sample small park' })).toBeVisible();
    await expect(pin(page, 3)).toHaveAttribute('aria-pressed', 'true');
  });
}

test('switching language changes the text and not the appearance', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await chooseAppearance(page, 'Light');
  await pin(page, 1).click();
  await chooseLanguage(page, 'Magyar');
  await expect(page.getByRole('heading', { name: 'Minta sarokház' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mit nézz meg?' })).toBeVisible();
  expect(await theme(page)).toBe('light');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('hu');
});

test('the globe of the header opens the languages, and Escape or a tap outside closes them', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await pin(page, 1).click();
  const globe = page.getByRole('button', { name: 'Language: English' });
  const menu = page.locator('#language-menu');

  await globe.click();
  await expect(globe).toHaveAttribute('aria-expanded', 'true');
  // The chosen language has a tick, and the focus is on it.
  await expect(menu.getByRole('button', { name: 'English', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(menu.getByRole('button', { name: 'English', exact: true })).toContainText('✓');
  await expect(menu.getByRole('button', { name: 'English', exact: true })).toBeFocused();
  await expect(menu.getByRole('button', { name: 'Magyar', exact: true })).toHaveAttribute('aria-pressed', 'false');

  // Escape closes only the menu, not the stop below it.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(globe).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Sample corner house' })).toBeVisible();

  await globe.click();
  await page.locator('.header .brand').click();
  await expect(menu).toHaveCount(0);

  await chooseLanguage(page, 'Magyar');
  await expect(page.getByRole('button', { name: 'Nyelv: Magyar' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Minta sarokház' })).toBeVisible();
});

test('closing a stop restores the view and the focus', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  const before = (await mapState(page)).camera;
  await pin(page, 5).click();
  await page.waitForTimeout(100);
  await mapSettled(page);
  expect((await mapState(page)).camera).not.toEqual(before);

  // The selected pin stays in the free part of the map.
  const pinBox = await pin(page, 5).boundingBox();
  const dockBox = await page.locator('.dock').boundingBox();
  const headerBox = await page.locator('.header').boundingBox();
  expect(pinBox.y).toBeGreaterThan(headerBox.y + headerBox.height);
  expect(pinBox.y + pinBox.height).toBeLessThan(dockBox.y);

  await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(100);
  await mapSettled(page);
  expect((await mapState(page)).camera).toEqual(before);
  await expect(pin(page, 5)).toBeFocused();
});

test('without the map server the schematic is labelled and can be retried', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await expect(page.getByText('Schematic map, not for navigation')).toBeVisible();
  await page.unroute('https://tiles.openfreemap.org/**');
  await mockMapServer(page);
  await page.getByRole('button', { name: 'Load street map' }).click();
  await expect(page.getByText('Demo, not for navigation')).toBeVisible();
  expect((await mapState(page)).overlays).toEqual(['sw-route-casing', 'sw-route']);
});

test('a style that loads without any tiles also falls back', async ({ page }) => {
  await mockMapServer(page, { tiles: false });
  await openApp(page);
  await expect(page.getByText('Schematic map, not for navigation')).toBeVisible();
});

test('the map also opens on a phone held sideways', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await blockMapServer(page);
  await openApp(page);
  await expect(page.getByText('The map cannot be shown')).toHaveCount(0);
});

test('without WebGL2 the stops can still be opened', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.locator('#panel-title')).toHaveText('Choose a walk', { timeout: 15000 });
  await importSample(page, { pins: false });
  await page.getByRole('button', { name: 'Sample church' }).click();
  await expect(page.getByRole('heading', { name: 'What to look for' })).toBeVisible();
});

test('overview and walk preview work, and the overview stays reachable', async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
  await page.getByRole('button', { name: 'Start walk' }).click();
  await expect(page.getByText('Stop 1 of 5')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Stop 2 of 5')).toBeVisible();
  await page.getByRole('button', { name: 'About this walk' }).click();
  await expect(page.getByRole('heading', { name: 'What connects the route' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Stop 2 of 5')).toBeVisible();
  await page.getByRole('button', { name: 'End walk' }).click();
  await expect(page.getByRole('button', { name: 'Start walk' })).toBeVisible();
});

test('only the map server is contacted and location is never requested', async ({ page }) => {
  const otherHosts = new Set();
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') otherHosts.add(hostname);
  });
  await page.addInitScript(() => {
    window.__locationRequests = 0;
    const count = () => { window.__locationRequests += 1; };
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: count, watchPosition: count },
    });
  });
  await mockMapServer(page);
  await openApp(page);
  await pin(page, 2).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Start walk' }).click();
  expect([...otherHosts]).toEqual(['tiles.openfreemap.org']);
  expect(await page.evaluate(() => window.__locationRequests)).toBe(0);
});
