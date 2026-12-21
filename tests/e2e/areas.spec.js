// The texts of the neighbourhoods in a planned walk. The area guide and its stops are made up.
import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, loadingPage, mapSettled, openApp } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const DRAFT = 'Draft. The facts have not been reviewed yet.';

const source = (id, name) => ({ id, title: `Source ${name}`, url: `https://example.org/${name}`, language: 'en', accessedOn: '2026-12-14', supports: ['history'] });
const area = (id, stops, name, sources) => ({
  id,
  reviewStatus: 'draft',
  stops,
  text: {
    en: { title: `${name} quarter`, history: `${name} was made up in 1900 (to be checked).`, architecture: 'The houses are in copf style.', lookOutFor: `A made-up door in ${name}.` },
    hu: { title: `${name} negyed`, history: `${name} 1900-ban (ellenőrizendő) lett kitalálva.`, architecture: 'A házak copf stílusúak.', lookOutFor: `Kitalált kapu itt: ${name}.` },
  },
  sources,
});
// Stops of the app at the same places as the test stops: the person's own stops go into the area of the nearest one.
const place = (id, { location }) => ({ id, file: 'made-up', title: { en: id, hu: id }, category: 'residential', coordinates: location.coordinates, draft: true });
const places = [place('app-corner', corner()), place('app-square', square()), place('app-church', church())];
const guide = {
  format: 'storywatch.areas',
  schemaVersion: 1,
  areas: [
    area('west', ['app-corner', 'app-square'], 'West', [source('s1', 'west'), source('s2', 'both')]),
    area('east', ['app-church'], 'East', [source('s1', 'both')]),
  ],
};

/** Opens the app with a guide, and plans a walk through the three made-up stops. */
async function planWalk(page, areas) {
  await blockMapServer(page);
  await page.route('**/catalogue/places.json', (route) => route.fulfill({ json: { format: 'storywatch.places', version: 1, places } }));
  await page.route('**/catalogue/areas.json', (route) => (areas ? route.fulfill({ json: areas }) : route.fulfill({ status: 404 })));
  await openApp(page);
  await button(page, 'My walks').click();
  const file = { name: 'walk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(walkFile({ stops: [corner(), square(), church()] }))) };
  await page.locator('dialog input[type=file]').setInputFiles(file);
  await page.getByRole('checkbox', { name: /Use these stops in planned walks/ }).check();
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
  await button(page, 'Choose on the map').click();
  await button(page, 'Put it here').click();
  await page.getByLabel('I have').selectOption({ label: '45 min' });
  await button(page, 'Find a walk').click();
  await expect(page.locator('.pin')).toHaveCount(3);
}

test('a planned walk tells about its neighbourhoods, follows a left-out stop, and keeps them after a restart', async ({ page }) => {
  await page.addInitScript(() => {
    window.spoken = [];
    const voices = [{ voiceURI: 'en', lang: 'en-GB', localService: true }, { voiceURI: 'hu', lang: 'hu-HU', localService: true }];
    const fake = Object.assign(new EventTarget(), { getVoices: () => voices, speak: ({ text }) => window.spoken.push(text), cancel: () => window.spoken.splice(0) });
    Object.defineProperty(window, 'speechSynthesis', { value: fake });
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
  });
  await planWalk(page, guide);

  // The description waits for the address list, which takes a while when many tests run at once.
  await expect(page.getByText(/Areas: (West quarter and East quarter|East quarter and West quarter)\./)).toBeVisible({ timeout: 15000 });
  await expect(heading(page, 'West quarter')).toBeVisible();
  await expect(heading(page, 'East quarter')).toBeVisible();
  await expect(page.getByText('A made-up door in East.')).toBeVisible();
  await expect(page.getByText(DRAFT)).toHaveCount(2);
  // The mark is a sign, the style has its note, and a page that both areas use is listed once.
  await expect(page.locator('.sheet')).not.toContainText('(to be checked)');
  await expect(page.getByRole('link', { name: /Source both/ })).toHaveCount(1);
  // The app has a text of its own, so it does not offer to ask Wikipedia.
  await expect(heading(page, 'About the area')).toHaveCount(0);

  await button(page, 'Leave out Test church').click();
  await expect(heading(page, 'East quarter')).toHaveCount(0);
  await expect(heading(page, 'West quarter')).toBeVisible();

  await page.getByLabel('Name of the walk').fill('My area walk');
  await button(page, 'Save walk').click();
  await expect(heading(page, 'My area walk')).toBeVisible();
  await page.reload();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  await button(page, 'About this walk').click();
  await expect(heading(page, 'West quarter')).toBeVisible();
  await expect(page.getByText(/Areas: West quarter\./)).toBeVisible();
  await expect(page.getByText(DRAFT)).toHaveCount(1);

  // Listen reads the area too, without the mark.
  await button(page, 'Listen').click();
  const spoken = await page.evaluate(() => window.spoken);
  expect(spoken).toContain('West quarter');
  expect(spoken.join(' ')).toContain('A made-up door in West.');
  expect(spoken.join(' ')).not.toContain('to be checked');
  await button(page, 'Stop').click();

  await page.getByRole('button', { name: /Magyar/ }).click();
  await expect(heading(page, 'West negyed')).toBeVisible();
  await expect(page.getByText('Kitalált kapu itt: West.')).toBeVisible();
});

test('without an area guide the planner offers Wikipedia as before', async ({ page }) => {
  await planWalk(page, null);
  await expect(heading(page, 'The walk')).toBeVisible();
  await expect(heading(page, 'About the area')).toBeVisible();
  await expect(page.getByText(/Areas?:/)).toHaveCount(0);
});
