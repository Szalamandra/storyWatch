import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, loadingPage, mapSettled, mapState, openApp } from './helpers.js';

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const asFile = (content) => ({
  name: 'file.json',
  mimeType: 'application/json',
  buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
});
const stopsFile = (stops, more) => ({ format: 'storywatch.stops', schemaVersion: 1, illustrative: false, stops, ...more });
const chooseStopsFile = (page, content) => page.locator('#stops-file').setInputFiles(asFile(content));
const openStops = (page) => button(page, 'Stops').click();
const expectStops = (page, titles) => expect(page.locator('.sheet .row-title')).toHaveText(titles);
const addChosen = async (page, n) => {
  await button(page, `Add ${n} stop`).click();
  await expect(page.locator('dialog')).toHaveCount(0);
};

async function importWalk(page, file) {
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(file));
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
}

const restart = async (page) => {
  await page.reload();
  await expect(loadingPage(page)).toBeHidden();
  await mapSettled(page);
};

/** What lies under the tip of the pin for a new stop. */
const underPin = (page) =>
  page.evaluate(() => {
    const pin = document.querySelector('.new-pin').getBoundingClientRect();
    const map = document.querySelector('.map').getBoundingClientRect();
    return window.__storywatchMap.unproject([pin.left + pin.width / 2 - map.left, pin.bottom - map.top]).toArray();
  });

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  await openApp(page);
});

test('the sample walk cannot be changed, and says what to do instead', async ({ page }) => {
  await openStops(page);
  await expect(page.getByText('The sample walk cannot be changed.')).toBeVisible();
  for (const name of ['New stop', 'Import stops', 'Change order or remove']) await expect(button(page, name)).toHaveCount(0);
  await expect(button(page, /^Remove/, false)).toHaveCount(0);
  await page.locator('.sheet .row-stop').first().click();
  await expect(button(page, 'Edit text')).toHaveCount(0);
  await button(page, 'Close').click();
  await openStops(page);
  await page.locator('.sheet').getByRole('button', { name: 'My walks' }).click();
  await expect(page.locator('dialog')).toBeVisible();
});

test('a new stop goes where the pin stands, at the chosen place in the walk', async ({ page }) => {
  await importWalk(page, walkFile());
  await openStops(page);
  await button(page, 'New stop').click();
  const start = await underPin(page);
  await page.mouse.move(120, 220);
  await page.mouse.down();
  await page.mouse.move(60, 160, { steps: 8 });
  await page.waitForTimeout(200); // no swing after the drag
  await page.mouse.up();
  await mapSettled(page);
  const [lng, lat] = await underPin(page);
  expect(lng).toBeGreaterThan(start[0]);
  expect(lat).toBeLessThan(start[1]);
  await button(page, 'Put it here').click();

  // Nothing is saved while a text is missing.
  await page.getByLabel('Title', { exact: true }).fill('My doorway');
  await button(page, 'Save').click();
  await expect(page.getByText('English → What to look for: empty')).toBeVisible();

  // Moving the pin starts at the same place and keeps the text.
  await button(page, 'Move the pin').click();
  await mapSettled(page);
  const again = await underPin(page);
  expect(again[0]).toBeCloseTo(lng, 4);
  expect(again[1]).toBeCloseTo(lat, 4);
  await button(page, 'Put it here').click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('My doorway');

  await page.getByLabel('What to look for').fill('Made up.');
  await page.getByLabel('Why it matters').fill('Made up too.');
  await page.getByLabel('Place in the walk').selectOption({ label: 'Before 2. Test square' });
  await button(page, 'Save').click();
  await expect(button(page, 'New stop')).toBeVisible();
  await expectStops(page, ['Test corner', 'My doorway', 'Test square']);

  await restart(page);
  await expect(page.locator('.pin')).toHaveCount(3);
  await page.locator('.pin').nth(1).click();
  await expect(page.getByRole('heading', { name: 'My doorway' })).toBeVisible();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
  await mapSettled(page);
  const saved = await page.evaluate(
    () =>
      new Promise((resolve) => {
        indexedDB.open('storywatch').onsuccess = ({ target }) => {
          const all = target.result.transaction('stops').objectStore('stops').getAll();
          all.onsuccess = () => resolve(all.result.find(({ base }) => base.story.en?.title === 'My doorway').base.location.coordinates);
        };
      }),
  );
  expect(saved[0]).toBeCloseTo(lng, 4);
  expect(saved[1]).toBeCloseTo(lat, 4);
});

test('closing the form goes back to the list, and the text is still there', async ({ page }) => {
  await importWalk(page, walkFile());
  await openStops(page);
  await button(page, 'New stop').click();
  await button(page, 'Cancel').click();
  await button(page, 'New stop').click();
  await button(page, 'Put it here').click();
  await page.getByLabel('Title', { exact: true }).fill('Half written');
  await page.keyboard.press('Escape');
  await button(page, 'New stop').click();
  await button(page, 'Put it here').click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Half written');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // It belongs to this walk and does not turn up in another one.
  await importWalk(page, walkFile({ id: 'second-walk', title: { en: 'Second walk' } }));
  await openStops(page);
  await button(page, 'New stop').click();
  await button(page, 'Put it here').click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('');
});

test('the location button puts the pin where you are', async ({ page, context }) => {
  await importWalk(page, walkFile());
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ longitude: 19.0318, latitude: 47.4968, accuracy: 10 });
  await openStops(page);
  await button(page, 'New stop').click();
  await button(page, 'Show my location').click();
  await expect(page.locator('.location')).toBeVisible();
  await mapSettled(page);
  const [lng, lat] = await underPin(page);
  expect(lng).toBeCloseTo(19.0318, 4);
  expect(lat).toBeCloseTo(47.4968, 4);
});

test('stops are imported from a stops file, and only the ticked ones', async ({ page }) => {
  await importWalk(page, walkFile());
  await openStops(page);
  const extra = { ...church(), id: 'test-extra' };
  extra.story.en.title = 'Test extra';
  await chooseStopsFile(page, stopsFile([square(), church(), extra]));
  const dialog = page.locator('dialog');
  await expect(dialog.getByRole('checkbox', { name: /Test square.*Already in this walk/ })).toBeDisabled();
  await dialog.getByRole('checkbox', { name: /Test extra/ }).uncheck();
  await page.getByLabel('Place in the walk').selectOption({ label: 'Before 1. Test corner' });
  await addChosen(page, 1);
  await expectStops(page, ['Test church', 'Test corner', 'Test square']);
  await expect(page.locator('.pin')).toHaveCount(3);

  // The walk's own file knows nothing of the added stop. Importing it again keeps the stop.
  await button(page, 'Close').click();
  await expect(page.getByText('Distance')).toBeVisible();
  await expect(page.getByText('The route on the map does not pass every stop.')).toHaveCount(0);
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(walkFile({ subtitle: { en: 'Newer' } })));
  await button(page, 'Update').click();
  await expect(page.getByText('Newer')).toBeVisible();
  await expect(page.locator('.pin')).toHaveCount(3);
});

test('a walk file gives its stops; other files are refused with the reason', async ({ page }) => {
  await importWalk(page, walkFile());
  await openStops(page);
  await chooseStopsFile(page, 'hello');
  await expect(page.getByText('not readable JSON')).toBeVisible();
  await chooseStopsFile(page, stopsFile([church()], { illustrative: true }));
  await expect(page.getByText('These are made-up sample stops.')).toBeVisible();
  const broken = church();
  delete broken.story.hu.title;
  await chooseStopsFile(page, stopsFile([broken]));
  await expect(page.getByText('Stop 1 → Hungarian → title: missing')).toBeVisible();
  await chooseStopsFile(page, walkFile({ id: 'elsewhere', stops: [corner(), church()] }));
  await addChosen(page, 1);
  await expectStops(page, ['Test corner', 'Test square', 'Test church']);
  await button(page, 'Close').click();

  // The other way round, the walk import says where a stops file belongs.
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(stopsFile([church()])));
  await expect(page.getByText('These are stops without a walk.')).toBeVisible();
});

test('a stop of another walk can be reused, and a removed stop stays in the other walk', async ({ page }) => {
  await importWalk(page, walkFile({ id: 'second-walk', title: { en: 'Second walk' }, stops: [square(), church()] }));
  await importWalk(page, walkFile());
  await openStops(page);
  await button(page, 'Choose from my walks').click();
  await expect(button(page, 'Add 0 stops')).toBeDisabled();
  await page.getByRole('checkbox', { name: /Test church.*Also in: Second walk/ }).check();
  await addChosen(page, 1);
  await expect(button(page, 'Choose from my walks')).toHaveCount(0); // nothing is left to choose

  await button(page, 'Change order or remove').click();
  await button(page, 'Remove Test church').click();
  await button(page, 'Keep').click();
  await button(page, 'Remove Test church').click();
  await button(page, 'Remove').click();
  await expect(page.locator('.pin')).toHaveCount(2);
  await button(page, 'Remove Test square').click();
  await button(page, 'Remove').click();
  await expect(page.locator('.pin')).toHaveCount(1);
  await expect(button(page, /^Remove/, false)).toHaveCount(0); // a walk keeps at least one stop

  await button(page, 'Close').click();
  await button(page, 'My walks').click();
  await button(page, /^Second walk/, false).click();
  await expect(page.locator('.pin')).toHaveCount(2);
});

test('adding a stop during a walk stays at the same stop', async ({ page }) => {
  await importWalk(page, walkFile());
  await button(page, 'Start walk').click();
  await button(page, 'Next').click();
  await expect(page.getByText('Stop 2 of 2')).toBeVisible();
  await openStops(page);
  await chooseStopsFile(page, stopsFile([church()]));
  await page.getByLabel('Place in the walk').selectOption({ label: 'Before 1. Test corner' });
  await addChosen(page, 1);
  await button(page, 'Close').click();
  await expect(page.getByText('Stop 3 of 3')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Test square' })).toBeVisible();

  // Removing the stop you are at moves to a stop that exists.
  await openStops(page);
  await button(page, 'Change order or remove').click();
  await button(page, 'Remove Test square').click();
  await button(page, 'Remove').click();
  await button(page, 'Close').click();
  await expect(page.getByText('Stop 2 of 2')).toBeVisible();

  // After the walk, the map shows all of it again.
  await button(page, 'End walk').click();
  await mapSettled(page);
  expect(Number((await mapState(page)).camera.zoom)).toBeLessThan(16.5);
});

test('the order can be changed, with the focus staying on the arrow, and survives an import', async ({ page }) => {
  await importWalk(page, walkFile({ stops: [corner(), square(), church()] }));
  await openStops(page);
  await button(page, 'Change order or remove').click();
  await button(page, 'Move Test corner down').click();
  await expectStops(page, ['Test square', 'Test corner', 'Test church']);
  await expect(button(page, 'Move Test corner down')).toBeFocused();
  await expect(page.getByText('Test corner is now stop 2 of 3.')).toBeAttached();
  await page.keyboard.press('Enter');
  await expectStops(page, ['Test square', 'Test church', 'Test corner']);
  await page.keyboard.press('Enter'); // already the last one
  await button(page, 'Move Test church up').click();
  await expectStops(page, ['Test church', 'Test square', 'Test corner']);
  await button(page, 'Done').click();
  await expect(button(page, 'Move Test church up')).toHaveCount(0);
  await button(page, 'Close').click();
  await expect(page.getByText('Distance')).toBeVisible();
  await expect(page.getByText('The route on the map still follows the old one.')).toHaveCount(0);

  await button(page, 'My walks').click();
  const newer = walkFile({ subtitle: { en: 'Newer' }, stops: [corner(), square(), church()] });
  await page.locator('dialog input[type=file]').setInputFiles(asFile(newer));
  await button(page, 'Update').click();
  await expect(page.getByText('Newer')).toBeVisible();
  await restart(page);
  await openStops(page);
  await expectStops(page, ['Test church', 'Test square', 'Test corner']);
});

test('a text can be changed and translated, and an import does not undo it', async ({ page }) => {
  const onlyEnglish = corner();
  delete onlyEnglish.story.hu;
  await importWalk(page, walkFile({ stops: [onlyEnglish, square()] }));
  await importWalk(page, walkFile({ id: 'second-walk', title: { en: 'Second walk' }, stops: [onlyEnglish] }));
  await page.locator('.pin').first().click();
  await mapSettled(page);
  const view = (await mapState(page)).camera;
  await button(page, 'Edit text').click();
  await expect(page.getByText('Also in: Test walk. The text changes there too.')).toBeVisible();
  const english = page.getByRole('group', { name: 'English' });
  const hungarian = page.getByRole('group', { name: 'Hungarian' });
  await english.getByLabel('Title').fill('Better title');
  await hungarian.getByLabel('Title').fill('Saját cím');

  // Half a translation is refused. Back keeps what was written, and goes back to the stop.
  await button(page, 'Save').click();
  await expect(page.getByText('Hungarian → Why it matters: empty')).toBeVisible();
  // The form covers the map, also the pin under it.
  const pinIsCovered = await page.evaluate(() => {
    const { left, top, width, height } = document.querySelector('.pin .arch-selected').getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2).closest('.sheet') !== null;
  });
  expect(pinIsCovered).toBe(true);
  await button(page, 'Close').click();
  await expect(page.getByRole('heading', { name: 'Test corner' })).toBeVisible();
  await button(page, 'Edit text').click();
  await expect(hungarian.getByLabel('Title')).toHaveValue('Saját cím');
  await hungarian.getByLabel('What to look for').fill('Kitalált.');
  await hungarian.getByLabel('Why it matters').fill('Az is.');
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: 'Better title' })).toBeVisible();
  await mapSettled(page);
  const after = (await mapState(page)).camera;
  expect(Number(after.lat)).toBeCloseTo(Number(view.lat), 3);
  expect(Number(after.lng)).toBeCloseTo(Number(view.lng), 3);
  await button(page, 'Close').click();

  // The imported text changes, the person's own text stays, and the preview says so.
  const reworded = corner();
  reworded.story.en.title = 'Title of the file';
  reworded.story.en.whyItMatters = 'A new reason.';
  delete reworded.story.hu;
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(walkFile({ stops: [reworded, square()] })));
  await expect(page.getByText('The texts you changed yourself stay as they are.')).toBeVisible();
  await button(page, 'Update').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.locator('.pin').first().click();
  await expect(page.getByRole('heading', { name: 'Better title' })).toBeVisible();
  await expect(page.getByText('A new reason.')).toBeVisible();

  // The original can be brought back, and Cancel throws changes away.
  await button(page, 'Edit text').click();
  await button(page, 'Back to the original text').click();
  await expect(english.getByLabel('Title')).toHaveValue('Title of the file');
  await expect(hungarian.getByLabel('Title')).toHaveValue('Saját cím');
  await button(page, 'Cancel').click();
  await expect(page.getByRole('heading', { name: 'Better title' })).toBeVisible();
  await button(page, 'Edit text').click();
  await button(page, 'Back to the original text').click();
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: 'Title of the file' })).toBeVisible();
});
