// Milestone 4: stops beside the walk, the stops that come with the app, and the livelier planner.
// The app's own catalogue is replaced by made-up files, so the tests do not depend on real content.
import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, loadingPage, mapSettled, openApp } from './helpers.js';

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const asFile = (content) => ({ name: 'walk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });

// A checked stop of the app, beside the draft ones. Made up like the others.
const fountain = () => ({
  ...square(),
  id: 'app-fountain',
  category: 'monument',
  reviewStatus: 'reviewed',
  location: { type: 'Point', coordinates: [19.0312, 47.4976] },
  story: {
    en: { title: 'Test fountain', whatToLookFor: 'A made-up detail. It is not real.', whyItMatters: 'A made-up reason.' },
    hu: { title: 'Próba kút', whatToLookFor: 'Kitalált részlet. Nem valódi.', whyItMatters: 'Kitalált ok.' },
  },
});
const appWalk = () => walkFile({ id: 'app-walk', title: { en: 'Walk of the app', hu: 'Az alkalmazás sétája' }, stops: [church(), fountain()] });

async function madeUpCatalogue(page) {
  const files = [{ name: 'app-walk', kind: 'walk', id: 'app-walk', title: appWalk().walk.title, bounds: [19.0312, 47.4958, 19.0345, 47.4976], stops: 2, reviewed: 1 }];
  await page.route('**/catalogue/index.json', (route) => route.fulfill({ json: { format: 'storywatch.catalogue', version: 1, files } }));
  await page.route('**/catalogue/app-walk.json', (route) => route.fulfill({ json: appWalk() }));
}

async function importWalk(page, file, { forPlans = false } = {}) {
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(file));
  if (forPlans) await page.getByRole('checkbox', { name: /Use these stops in planned walks/ }).check();
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
}

/** Pins beside the walk may stand outside the view, where a real tap cannot reach them. */
const tapOther = (page, id) => page.locator(`#other-${id}`).dispatchEvent('click');

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  await madeUpCatalogue(page);
  await openApp(page);
});

test('stops of the app show beside the sample, drafts lighter, and can be added for planning', async ({ page }) => {
  await expect(page.locator('.other-pin')).toHaveCount(2);
  await expect(page.locator('#other-test-church .arch-draft')).toHaveCount(1);
  await expect(page.locator('#other-app-fountain .arch-draft')).toHaveCount(0);
  await expect(page.locator('#other-test-church')).toHaveAccessibleName('Test church, Church, Not in this walk, Draft');

  await tapOther(page, 'test-church');
  await expect(page.getByRole('heading', { name: 'Test church' })).toBeFocused();
  await expect(page.getByText('Comes with the app, church')).toBeVisible();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
  await expect(button(page, 'Add to this walk')).toHaveCount(0); // the sample cannot change
  await button(page, 'Add for planning').click();
  await expect(page.getByText('Not in this walk, church')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Use in planned walks' })).toBeChecked();
  await button(page, 'Close').click();
  await expect(page.locator('#other-test-church')).toBeFocused();


  // The planner offers the other stops of the app around the start.
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await expect(page.getByText('No stops to choose from.', { exact: false })).toBeVisible(); // the church is a draft
  await expect(page.getByText(/more stops? within reach/)).toHaveCount(0); // no start yet
  await button(page, 'Choose on the map').click();
  await button(page, 'Put it here').click();
  await expect(page.getByText('The app has 1 more stop within reach of the start.')).toBeVisible();
  await button(page, 'Add them for planning').click();
  await expect(page.getByText(/more stops? within reach/)).toHaveCount(0);
  await expect(page.getByText('1 stop to choose from')).toBeVisible(); // the checked fountain
  await expect(page.getByRole('checkbox', { name: /Also use drafts \(1\)/ })).toBeVisible();
  await button(page, 'Close').click();
  await expect(page.locator('.other-pin')).toHaveCount(2); // now the person's own
});

test('the planner offers the stops of the app within reach of the start, also where the map has not been', async ({ page }) => {
  // A file about 1.3 km east of the sample: out of view, but within a 60-minute loop.
  const tower = { ...church(), id: 'app-far-tower', category: 'public', location: { type: 'Point', coordinates: [19.05, 47.497] } };
  const files = [
    { name: 'app-walk', kind: 'walk', id: 'app-walk', title: appWalk().walk.title, bounds: [19.0312, 47.4958, 19.0345, 47.4976], stops: 2, reviewed: 1 },
    { name: 'app-far', kind: 'stops', bounds: [19.05, 47.497, 19.05, 47.497], stops: 1, reviewed: 0 },
  ];
  await page.route('**/catalogue/index.json', (route) => route.fulfill({ json: { format: 'storywatch.catalogue', version: 1, files } }));
  await page.route('**/catalogue/app-far.json', (route) =>
    route.fulfill({ json: { format: 'storywatch.stops', schemaVersion: 1, illustrative: false, stops: [tower] } }),
  );
  await openApp(page);
  await expect(page.locator('.other-pin')).toHaveCount(2);
  await expect(page.locator('#other-app-far-tower')).toHaveCount(0); // its file is not read yet

  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await button(page, 'Choose on the map').click();
  await button(page, 'Put it here').click();
  await expect(page.getByText('The app has 3 more stops within reach of the start.')).toBeVisible();
  await button(page, 'Add them for planning').click();
  await expect(page.getByText(/more stops? within reach/)).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
  await expect(page.getByText('3 stops to choose from')).toBeVisible();
});

test('a walk of the app is added through the import preview', async ({ page }) => {
  await button(page, 'My walks').click();
  await expect(page.getByRole('heading', { name: 'Walks in the app' })).toBeVisible();
  await page.getByRole('button', { name: /Walk of the app/ }).click();
  await expect(page.getByRole('heading', { name: 'Walk of the app' })).toBeVisible();
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.locator('.pin')).toHaveCount(2);
  await expect(page.locator('.other-pin')).toHaveCount(0);
  await button(page, 'My walks').click();
  await expect(page.getByRole('heading', { name: 'Walks in the app' })).toHaveCount(0);
});

test('a removed stop stays on the map, goes back into the walk, and can then be deleted', async ({ page }) => {
  await importWalk(page, walkFile());
  await expect(page.locator('.pin')).toHaveCount(2);
  await button(page, 'Stops').click();
  await button(page, 'Change order or remove').click();
  await button(page, 'Remove Test square').click();
  await expect(page.getByText('Remove this stop from the walk? It stays on the map, so you can add it again.')).toBeVisible();
  await page.getByRole('group').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator('.pin')).toHaveCount(1);
  await expect(page.locator('#other-test-square')).toBeAttached();

  await button(page, 'Close').click();
  await tapOther(page, 'test-square');
  await expect(page.getByText('Not in this walk, square')).toBeVisible();
  await expect(button(page, 'Delete this stop')).toBeVisible(); // no walk has it now
  await page.getByLabel('Place in the walk').selectOption({ label: 'Before 1. Test corner' });
  await button(page, 'Add to this walk').click();
  await expect(page.getByText('Stop 1, square')).toBeVisible();
  await expect(page.locator('.pin')).toHaveCount(2);
  await expect(page.locator('#other-test-square')).toHaveCount(0);
});

test('deleting a walk keeps its stops on the map, unless asked to delete them too', async ({ page }) => {
  await importWalk(page, walkFile());
  await button(page, 'My walks').click();
  await button(page, 'Delete Test walk').click();
  await expect(page.getByText('Delete this walk? Its stops stay on the map.')).toBeVisible();
  const alsoStops = page.getByRole('checkbox', { name: 'Also delete its 2 stops that no other walk uses' });
  await expect(alsoStops).not.toBeChecked();
  await page.getByRole('group').getByRole('button', { name: 'Delete', exact: true }).click();
  await button(page, 'Close').click();
  await expect(page.locator('#other-test-corner')).toBeAttached();

  // A stop in no walk can be deleted from its card.
  await tapOther(page, 'test-corner');
  await button(page, 'Delete this stop').click();
  await page.getByRole('group').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('#other-test-corner')).toHaveCount(0);
  await expect(page.locator('#other-test-square')).toBeAttached();

  await importWalk(page, walkFile());
  await button(page, 'My walks').click();
  await button(page, 'Delete Test walk').click();
  await page.getByRole('checkbox', { name: /Also delete its/ }).check();
  await page.getByRole('group').getByRole('button', { name: 'Delete', exact: true }).click();
  await button(page, 'Close').click();
  await expect(page.locator('#other-test-corner')).toHaveCount(0);
  await expect(page.locator('#other-test-square')).toHaveCount(0);
});

test('the planner remembers its choices and offers another walk, the walk before, and pins to add', async ({ page }) => {
  await importWalk(page, walkFile({ stops: [corner(), square(), church()] }), { forPlans: true });
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
  await page.getByLabel('I have').selectOption({ label: '45 min' });
  await button(page, 'Choose on the map').click();
  await button(page, 'Put it here').click();
  await button(page, 'Find a walk').click();
  await expect(page.getByText('3 of 3 stops fit in 45 min.')).toBeVisible();
  await expect(button(page, 'Previous walk')).toBeDisabled();

  // All three fit, so no other mix is a new walk.
  await button(page, 'Another walk').click();
  await expect(page.getByText('No other walk fits these settings.', { exact: false })).toBeVisible();

  await button(page, 'Leave out Test church').click();
  await expect(page.getByText('2 of 3 stops fit in 45 min.')).toBeVisible();
  // The left-out stop shows on the map; its pin leads to its row.
  await tapOther(page, 'test-church');
  await expect(page.locator('#left-test-church')).toBeFocused();

  await button(page, 'Another walk').click();
  await expect(page.getByText('3 of 3 stops fit in 45 min.')).toBeVisible();
  await button(page, 'Previous walk').click();
  await expect(page.getByText('2 of 3 stops fit in 45 min.')).toBeVisible();
  await expect(button(page, 'Previous walk')).toBeDisabled();

  await page.reload();
  await expect(loadingPage(page)).toBeHidden();
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await expect(page.getByLabel('I have')).toHaveValue('minutes-45');
  await expect(page.getByRole('checkbox', { name: /Also use drafts/ })).toBeChecked();
  await expect(page.getByText('Not chosen yet')).toBeVisible(); // the start is not kept
});
