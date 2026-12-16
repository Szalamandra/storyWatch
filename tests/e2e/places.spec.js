// The Places screen: every stop by district and street, with a search for titles and addresses.
// The catalogue, its list of places and the address list are made up, so nothing depends on real content.
import { expect, test } from '@playwright/test';
import { packAddresses } from '../../src/formats/address.js';
import { church, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, mapSettled, openApp } from './helpers.js';

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });

// A stop far from the sample walk, in a file the map has no reason to read.
const far = () => ({
  ...square(),
  id: 'app-far',
  category: 'monument',
  location: { type: 'Point', coordinates: [19.0602, 47.5208] },
  story: {
    en: { title: 'Test far statue', whatToLookFor: 'A made-up detail. It is not real.', whyItMatters: 'Built in 1911 (or 1912), as made up here.' },
    hu: { title: 'Próba szobor', whatToLookFor: 'Kitalált részlet. Nem valódi.', whyItMatters: '1911-ben (vagy 1912-ben) épült, kitalálva.' },
  },
});
const stopsFile = (stops) => ({ format: 'storywatch.stops', schemaVersion: 1, illustrative: false, stops });
const appWalk = () => walkFile({ id: 'app-walk', title: { en: 'Walk of the app', hu: 'Az alkalmazás sétája' }, stops: [church()] });

const place = (stop, file, more) => ({
  id: stop.id,
  file,
  title: { en: stop.story.en.title, hu: stop.story.hu.title },
  category: stop.category,
  coordinates: stop.location.coordinates,
  draft: true,
  ...more,
});

async function madeUpCatalogue(page) {
  const files = [
    { name: 'app-walk', kind: 'walk', id: 'app-walk', title: appWalk().walk.title, bounds: [19.0345, 47.4958, 19.0345, 47.4958], stops: 1, reviewed: 0 },
    { name: 'far-stops', kind: 'stops', bounds: [19.0602, 47.5208, 19.0602, 47.5208], stops: 1, reviewed: 0 },
  ];
  const places = [
    place(church(), 'app-walk', { street: 'Próba utca', number: '5', near: true, district: 1 }),
    place(far(), 'far-stops', { street: 'Messze tér', number: '2', near: false, district: 13 }),
  ];
  // The made-up street of the address search. Its file is the one for streets starting with P.
  const addresses = packAddresses([{ name: 'Próba utca', postcode: '1016', number: '3', coordinates: [19.0343, 47.4959] }]);
  await page.route('**/catalogue/index.json', (route) => route.fulfill({ json: { format: 'storywatch.catalogue', version: 1, files } }));
  await page.route('**/catalogue/places.json', (route) => route.fulfill({ json: { format: 'storywatch.places', version: 1, places } }));
  await page.route('**/catalogue/app-walk.json', (route) => route.fulfill({ json: appWalk() }));
  await page.route('**/catalogue/far-stops.json', (route) => route.fulfill({ json: stopsFile([far()]) }));
  await page.route('**/addresses/p.json', (route) => route.fulfill({ json: addresses.p }));
}

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  await madeUpCatalogue(page);
  await openApp(page);
});

test('Places lists the stops by district and finds titles and addresses', async ({ page }) => {
  await button(page, 'Find a place').click();
  const dialog = page.locator('dialog');
  await expect(dialog.getByRole('heading', { name: 'Places' })).toBeFocused();
  await expect(dialog.getByRole('heading', { name: 'District I', exact: true })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'District XIII' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test church.*near Próba utca 5.*Draft/ })).toBeVisible();

  // A title, in either language, without accents.
  const search = dialog.getByRole('searchbox', { name: 'Search an address or a building' });
  await search.fill('proba szobor');
  await expect(dialog.getByText('1 place')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test far statue/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test church/ })).toHaveCount(0);

  // An address: looked up in the address list of the app, with the stops around it.
  await search.fill('Próba u. 3');
  await expect(dialog.getByRole('heading', { name: 'Near Próba utca 3, 1016' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test church.*m away/ })).toBeVisible();

  await search.fill('nothing like this');
  await expect(dialog.getByText('No place matches. Try a street name.')).toBeVisible();
  // In the search field, Escape first empties it, as in any search field; then it closes the screen.
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a stop chosen far from the map opens with its pin, and disagreements show in italics', async ({ page }) => {
  await button(page, 'Find a place').click();
  await page.locator('dialog').getByRole('button', { name: /Test far statue/ }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Test far statue' })).toBeFocused();
  await expect(page.locator('.sheet em')).toHaveText('(or 1912)');
  await mapSettled(page);
  await expect(page.locator('#other-app-far')).toBeVisible();
  const zoom = await page.evaluate(() => window.__storywatchMap.getZoom());
  expect(zoom).toBeGreaterThanOrEqual(15);
});

test('the Places button hides while a walk is planned', async ({ page }) => {
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await expect(button(page, 'Find a place')).toHaveCount(0);
  await button(page, 'Close').click();
  await expect(button(page, 'Find a place')).toBeVisible();
});
