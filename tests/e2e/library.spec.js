import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, chooseAppearance, loadingPage, mapSettled, mapState, openApp } from './helpers.js';

const openMyWalks = (page) => page.getByRole('button', { name: 'My walks' }).click();

/** Chooses a file in the open library window. */
const chooseFile = (page, file) =>
  page.locator('input[type=file]').setInputFiles({
    name: 'walk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(typeof file === 'string' ? file : JSON.stringify(file)),
  });

async function importWalk(page, file) {
  await openMyWalks(page);
  await chooseFile(page, file);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
}

const restart = async (page) => {
  await page.reload();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
};

const second = (more) => walkFile({ id: 'second-walk', title: { en: 'Second walk' }, stops: [square(), church()], ...more });

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
});

test('a broken file lists its errors and saves nothing', async ({ page }) => {
  const file = walkFile();
  delete file.walk.stops[1].story.hu.title;
  file.walk.stops[0].location.coordinates.reverse();
  await openMyWalks(page);
  await chooseFile(page, file);
  await expect(page.getByText('Stop 2 → Hungarian → title: missing')).toBeVisible();
  await expect(page.getByText('Stop 1 → coordinates: longitude and latitude look swapped')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);

  // The corrected file can be chosen straight away.
  await chooseFile(page, walkFile());
  await expect(page.getByRole('heading', { name: 'Test walk' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('dialog').getByText('Krisztinaváros sample walk')).toBeVisible();
  await expect(page.locator('dialog').getByText('Test walk')).toHaveCount(0);
  await restart(page);
  await expect(page.getByRole('heading', { name: 'Krisztinaváros sample walk' })).toBeVisible();
});

test('something that is not a walk is refused', async ({ page }) => {
  await openMyWalks(page);
  await chooseFile(page, 'hello');
  await expect(page.getByText('not readable JSON')).toBeVisible();
});

/**
 * Views of the same walk. The view leaves room for the notices above the panel, and the one at the
 * start is fitted before `Schematic map` takes the place of the shorter `Demo` notice.
 */
const sameView = (a, b) => Math.abs(a.lng - b.lng) < 0.0005 && Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.zoom - b.zoom) < 0.15;

test('an imported walk opens, with its own pins, route and view, and is there after a restart', async ({ page }) => {
  const sampleView = (await mapState(page)).camera;
  await importWalk(page, walkFile());
  const check = async () => {
    await expect(page.getByRole('heading', { name: 'Test walk' })).toBeVisible();
    await expect(page.locator('.pin')).toHaveCount(2);
    expect((await mapState(page)).routePoints).toBe(2);
  };
  await check();
  expect(sameView((await mapState(page)).camera, sampleView)).toBe(false);
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  await expect(page.getByText('not for navigation')).toHaveText('Schematic map, not for navigation');

  await restart(page);
  await check();

  await openMyWalks(page);
  await page.getByRole('button', { name: /^Krisztinaváros sample walk/ }).click();
  await expect(page.locator('.pin')).toHaveCount(5);
  await mapSettled(page);
  expect(sameView((await mapState(page)).camera, sampleView)).toBe(true);
});

test('updating a shared stop says where else it is used, and deleting asks first', async ({ page }) => {
  await importWalk(page, walkFile());
  await importWalk(page, second());

  const changed = square();
  changed.story.en.title = 'Renamed square';
  await openMyWalks(page);
  await chooseFile(page, second({ stops: [changed, church()] }));
  await expect(page.getByText('You already have this walk.')).toBeVisible();
  await expect(page.getByText('Also in: Test walk')).toBeVisible();
  await page.getByRole('button', { name: 'Update' }).click();
  await page.getByRole('button', { name: 'Stops', exact: true }).click();
  await page.getByRole('button', { name: /^Renamed square/ }).click();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  await openMyWalks(page);
  await page.getByRole('button', { name: 'Delete Second walk' }).click();
  await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByRole('button', { name: 'Delete Second walk' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Delete Second walk' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Test walk/ }).click();
  await page.getByRole('button', { name: 'Stops', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Renamed square/ })).toBeVisible();
});

test('the same file again offers nothing to save; a changed one can become a copy', async ({ page }) => {
  await importWalk(page, walkFile());
  await openMyWalks(page);
  await chooseFile(page, walkFile());
  await expect(page.getByText('nothing in it has changed')).toBeVisible();
  await expect(page.getByRole('button', { name: /Save|Update/ })).toHaveCount(0);
  await chooseFile(page, walkFile({ stops: [corner()] }));
  await expect(page.getByText('No longer in the walk: Test square')).toBeVisible();
  await page.getByRole('button', { name: 'Save as copy' }).click();
  await expect(page.getByRole('heading', { name: 'Test walk (copy)' })).toBeVisible();
  await openMyWalks(page);
  await expect(page.getByRole('button', { name: /^Test walk 2 stops/ })).toBeVisible();
});

test('a walk without a route gets one on the paths, from the data that comes with the app', async ({ page }) => {
  const file = walkFile();
  delete file.walk.route;
  await importWalk(page, file);
  await expect(page.getByText('Distance')).toBeVisible();
  const state = await mapState(page);
  expect(state.overlays).toContain('sw-route');
  expect(state.routePoints).toBeGreaterThan(2); // along streets, not a straight line
});

test('a stop that no path reaches is named, and the walk has pins but no line and no distance', async ({ page }) => {
  const file = walkFile();
  delete file.walk.route;
  file.walk.stops[1].location.coordinates = [21.6254, 47.5316]; // outside Budapest
  await importWalk(page, file);
  await expect(page.getByText('no known path leads near this place: Test square')).toBeVisible();
  await expect(page.getByText('Distance')).toHaveCount(0);
  await expect(page.locator('.pin')).toHaveCount(2);
  const layers = () => page.evaluate(() => window.__storywatchMap.getStyle().layers.map((layer) => layer.id));
  expect(await layers()).not.toContain('sw-route');
  await chooseAppearance(page, 'Light');
  expect(await layers()).not.toContain('sw-route');
});

test('a stop may give its address instead of coordinates, from the list that comes with the app', async ({ page }) => {
  const file = walkFile();
  delete file.walk.route;
  delete file.walk.stops[1].location;
  file.walk.stops[1].address = 'Attila utca 999';
  await openMyWalks(page);
  await chooseFile(page, file);
  await expect(page.getByText('Stop 2 → address: not found among the addresses of Budapest')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);

  file.walk.stops[1].address = '1012 Budapest, Attila út 127';
  await chooseFile(page, file);
  await expect(page.getByText('Stop 2 → address: position found from Attila út 127, 1012')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await mapSettled(page);
  await expect(page.locator('.pin')).toHaveCount(2);
  await expect(page.getByText('Distance')).toBeVisible();
  // The route ends at the path nearest to the house.
  const end = await page.evaluate(() => window.__storywatchMap.getStyle().sources['sw-route'].data.geometry.coordinates.at(-1));
  expect(Math.abs(end[0] - 19.02617)).toBeLessThan(0.0015);
  expect(Math.abs(end[1] - 47.50332)).toBeLessThan(0.001);
});

test('stories can have another language than the app, and missing ones say so', async ({ page }) => {
  const onlyHungarian = corner();
  delete onlyHungarian.story.en;
  await importWalk(page, walkFile({ stops: [onlyHungarian, square()] }));
  await page.locator('.pin').first().click();
  await expect(page.getByRole('heading', { name: 'Próba corner' })).toHaveAttribute('lang', 'hu');
  await expect(page.getByText('There is no English version yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('group', { name: 'Language of the stories' }).getByRole('radio', { name: 'Magyar' }).check();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('heading', { name: 'Próbaséta' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start walk' })).toBeVisible();
  await page.locator('.pin').first().click();
  await expect(page.getByText('There is no English version yet.')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Próbaséta' })).toBeVisible();
});

test('the language of the app can be chosen in the settings too', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('group', { name: 'Language of the app' }).getByRole('radio', { name: 'Magyar' }).check();
  // The settings themselves change at once, and the header buttons follow.
  await expect(page.getByRole('group', { name: 'Az alkalmazás nyelve' }).getByRole('radio', { name: 'Magyar' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'HU, Magyar' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('group', { name: 'Az alkalmazás nyelve' }).getByRole('radio', { name: 'English' }).check();
  await expect(page.getByRole('group', { name: 'Language of the app' })).toBeVisible();
});

test('the app still starts when the device allows no database', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => { throw new Error('not allowed'); };
  });
  await restart(page);
  await expect(page.getByRole('heading', { name: 'Choose a walk' })).toBeVisible();
  // Planning saves the walk, so it is not offered.
  await expect(page.getByRole('button', { name: 'Plan a walk' })).toHaveCount(0);
  await openMyWalks(page);
  await expect(page.getByText('Saved walks cannot be opened on this device.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import a walk' })).toHaveCount(0);
});

test.describe('location', () => {
  const button = (page, name) => page.getByRole('button', { name, exact: true });
  const center = async (page) => {
    await mapSettled(page);
    return page.evaluate(() => window.__storywatchMap.project([19.0318, 47.4968]));
  };

  test('shows the dot, keeps it through a theme switch, and turns off again', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ longitude: 19.0318, latitude: 47.4968, accuracy: 40 });
    await button(page, 'Show my location').click();
    await expect(page.locator('.location')).toBeVisible();
    await expect(button(page, 'Turn off my location')).toBeVisible();
    const { x, y } = await center(page);
    expect(Math.abs(x - 195)).toBeLessThan(3); // the middle of the 390 px wide screen
    expect(y).toBeGreaterThan(100);

    await chooseAppearance(page, 'Light');
    await expect(page.locator('.location')).toBeVisible();

    // Opening a stop moves the map there. The button then offers to come back.
    await page.locator('.pin').nth(2).click();
    await button(page, 'Centre on my location').click();
    await button(page, 'Turn off my location').click();
    await expect(page.locator('.location')).toBeHidden();
  });

  test('far from the walk, the map stays on the walk', async ({ page, context }) => {
    const before = (await mapState(page)).camera;
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ longitude: 21.6273, latitude: 47.5316, accuracy: 40 });
    await button(page, 'Show my location').click();
    await expect(page.getByText(/You are about 19\d km from this walk/)).toBeVisible();
    await mapSettled(page);
    expect((await mapState(page)).camera).toEqual(before);
  });

  test('refusing leaves the walk usable and explains what to do', async ({ page, context }) => {
    await context.grantPermissions([]);
    await button(page, 'Show my location').click();
    await expect(page.getByText('StoryWatch may not use your location.')).toBeVisible();
    await expect(button(page, 'Show my location')).toBeVisible();
    await button(page, 'OK').click();
    await expect(page.getByText('StoryWatch may not use your location.')).toHaveCount(0);
    await button(page, 'Start walk').click();
    await expect(page.getByText('Stop 1 of 5')).toBeVisible();
  });
});
