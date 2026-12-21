// The Places screen: every stop by district and street, with a search for titles, streets and
// addresses, a filter, and the nearest first.
// The catalogue, its list of places and the address list are made up, so nothing depends on real content.
import { expect, test } from '@playwright/test';
import { packAddresses } from '../../src/formats/address.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, mapSettled, openApp } from './helpers.js';

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });

// A stop far from the sample walk, in a file the map has no reason to read.
const far = () => ({
  ...square(),
  id: 'app-far',
  category: 'monument',
  location: { type: 'Point', coordinates: [19.0602, 47.5208] },
  story: {
    en: { title: 'Test far statue', whatToLookFor: 'A made-up detail (to be checked). It is in the testish style, not real.', whyItMatters: 'Built in 1911 (or 1912), as made up here.' },
    hu: { title: 'Próba szobor', whatToLookFor: 'Kitalált részlet. Nem valódi.', whyItMatters: '1911-ben (vagy 1912-ben) épült, kitalálva.' },
  },
});
// A made-up style guide: the word "testish" in What to look for gets a note on that style.
const styleGuide = () => ({
  format: 'storywatch.styles',
  schemaVersion: 1,
  styles: [
    {
      id: 'testish',
      reviewStatus: 'draft',
      names: { en: ['testish style'], hu: ['próbás*'] },
      text: {
        en: { title: 'Testish', whatToLookFor: 'Made-up square windows (to be checked).' },
        hu: { title: 'Próbás', whatToLookFor: 'Kitalált szögletes ablakok.' },
      },
      sources: [{ id: 's1', title: 'A made-up style page', url: 'https://example.org/testish', language: 'en', accessedOn: '2026-01-01' }],
    },
  ],
});
// A made-up stop whose pin is a guess, in the middle of its square.
const guessed = () => ({
  ...far(),
  id: 'app-guess',
  location: { type: 'Point', coordinates: [19.0612, 47.5212] },
  story: { en: { title: 'Test guessed fountain', whatToLookFor: 'Made up.', whyItMatters: 'Made up.' }, hu: { title: 'Próba kút', whatToLookFor: 'Kitalált.', whyItMatters: 'Kitalált.' } },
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

async function madeUpCatalogue(page, more = []) {
  const files = [
    { name: 'app-walk', kind: 'walk', id: 'app-walk', title: appWalk().walk.title, bounds: [19.0345, 47.4958, 19.0345, 47.4958], stops: 1, reviewed: 0 },
    { name: 'far-stops', kind: 'stops', bounds: [19.0602, 47.5208, 19.0602, 47.5208], stops: 1, reviewed: 0 },
  ];
  const places = [
    place(church(), 'app-walk', { street: 'Próba utca', number: '5', near: true, district: 1 }),
    place(far(), 'far-stops', { street: 'Messze tér', number: '2', near: false, district: 13 }),
    ...more,
  ];
  // The made-up street of the address search. Its file is the one for streets starting with P.
  const addresses = packAddresses([{ name: 'Próba utca', postcode: '1016', number: '3', coordinates: [19.0343, 47.4959] }]);
  await page.route('**/catalogue/index.json', (route) => route.fulfill({ json: { format: 'storywatch.catalogue', version: 1, files } }));
  await page.route('**/catalogue/places.json', (route) => route.fulfill({ json: { format: 'storywatch.places', version: 1, places } }));
  await page.route('**/catalogue/app-walk.json', (route) => route.fulfill({ json: appWalk() }));
  await page.route('**/catalogue/far-stops.json', (route) => route.fulfill({ json: stopsFile([far(), guessed()]) }));
  await page.route('**/addresses/p.json', (route) => route.fulfill({ json: addresses.p }));
  await page.route('**/catalogue/styles.json', (route) => route.fulfill({ json: styleGuide() }));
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

test('a street is suggested while typing and lists the stops beside it', async ({ page }) => {
  await button(page, 'Find a place').click();
  const dialog = page.locator('dialog');
  await dialog.getByRole('searchbox').fill('Prób');
  await expect(dialog.getByRole('heading', { name: 'Streets' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Próba utca District I' }).click();
  await expect(dialog.getByRole('searchbox')).toHaveValue('Próba utca');
  await expect(dialog.getByRole('searchbox')).toBeFocused();
  await expect(dialog.getByRole('heading', { name: 'On and near Próba utca' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test church.*m away/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test far statue/ })).toHaveCount(0);
  await expect(dialog.getByText('1 place', { exact: true })).toBeVisible();
});

test('the filter hides a kind of place and says how many are shown', async ({ page }) => {
  await button(page, 'Find a place').click();
  const dialog = page.locator('dialog');
  const filter = dialog.getByRole('button', { name: 'Filter' });
  await expect(filter).toHaveAttribute('aria-expanded', 'false');
  await filter.click();
  await expect(filter).toHaveAttribute('aria-expanded', 'true');
  await dialog.getByRole('checkbox', { name: 'Monument' }).uncheck();
  await expect(dialog.getByText('1 of 2 places')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Test far statue/ })).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: 'District XIII' })).toHaveCount(0);
  await dialog.getByRole('checkbox', { name: 'Drafts' }).uncheck();
  await expect(dialog.getByText('No place fits what is ticked. Tick more under Filter.')).toBeVisible();
});

test('Nearest to me orders the places by distance from the position, only after the tap', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ longitude: 19.0601, latitude: 47.5208 }); // beside the far statue
  await button(page, 'Find a place').click();
  const dialog = page.locator('dialog');
  await expect(dialog.getByRole('heading', { name: 'District I', exact: true })).toBeVisible();
  await expect(page.locator('.location')).toBeHidden(); // the position is not read before the tap
  await dialog.getByRole('button', { name: 'Nearest to me' }).click();
  await expect(dialog.getByRole('heading', { name: 'Nearest to you' })).toBeVisible();
  await expect(page.locator('.location')).toBeAttached(); // the dot on the map, as after the location button
  await expect(page.locator('.location')).not.toHaveAttribute('hidden');
  const rows = dialog.locator('.rows li');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Test far statue');
  await expect(rows.first()).toContainText('8 m away');
  await expect(rows.last()).toContainText('Test church');
  // Back to the districts; the position stays on, as after the location button.
  await dialog.getByRole('button', { name: 'By district' }).click();
  await expect(dialog.getByRole('heading', { name: 'District I', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Nearest to me' })).toBeVisible();
});

test('a park has its own kind and pictogram', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Stop 3, Sample small park, Park' })).toBeVisible();
});

test('a stop chosen far from the map opens with its pin, and its uncertain facts have a sign with a note', async ({ page }) => {
  await button(page, 'Find a place').click();
  await page.locator('dialog').getByRole('button', { name: /Test far statue/ }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Test far statue' })).toBeFocused();
  // Neither bracket is shown: a sign stands for each, and a tap opens its note.
  const sheet = page.locator('.sheet');
  await expect(sheet).not.toContainText('to be checked', { useInnerText: true });
  await expect(sheet).not.toContainText('1912', { useInnerText: true });
  await expect(sheet).toContainText('A made-up detail. It is in the testish style, not real.', { useInnerText: true });
  await expect(sheet).toContainText('Built in 1911, as made up here.', { useInnerText: true });
  const oneSource = page.getByRole('button', { name: 'Only one source' });
  await expect(oneSource).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('note')).toHaveCount(0);
  await oneSource.click();
  await expect(oneSource).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('note')).toHaveText('Only one source gives this, so it still needs checking.');
  await page.getByRole('button', { name: 'Sources disagree' }).click();
  await expect(page.getByRole('note')).toHaveCount(2);
  await oneSource.click();
  await expect(page.getByRole('note')).toHaveText('Sources disagree. Another source says: 1912');
  await expect(page.getByRole('note').locator('em')).toHaveText('1912');
  await mapSettled(page);
  await expect(page.locator('#other-app-far')).toBeVisible();
  const zoom = await page.evaluate(() => window.__storywatchMap.getZoom());
  expect(zoom).toBeGreaterThanOrEqual(15);
});

test('a place that is a guess has a green ? sign with a note, in both languages', async ({ page }) => {
  await madeUpCatalogue(page, [place(guessed(), 'far-stops', { street: 'Messze tér', number: '', near: false, district: 13, guess: 'street' })]);
  await page.reload();
  await button(page, 'Find a place').click();
  const dialog = page.locator('dialog');
  // In the list the sign is only a mark, on the guessed place alone.
  await expect(dialog.getByRole('img', { name: 'The place is a guess' })).toHaveCount(1);
  await dialog.getByRole('button', { name: /Test guessed fountain.*Messze tér.*The place is a guess/ }).click();
  const where = page.locator('.sheet .stop-where');
  await expect(where).toHaveText('Messze tér', { useInnerText: true });
  const sign = page.getByRole('button', { name: 'The place is a guess' });
  await expect(sign).toHaveAttribute('aria-expanded', 'false');
  await sign.click();
  await expect(page.getByRole('note')).toHaveText('The exact place is not known, only that it is here: Messze tér. The pin is a guess, in the middle of it.');
  await sign.click();
  await expect(page.getByRole('note')).toHaveCount(0);

  await button(page, 'Find a place').click();
  await dialog.getByRole('button', { name: /Test far statue/ }).click();
  await expect(where).toHaveText('Messze tér 2');
  await expect(sign).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem('storywatch.uiLanguage', 'hu'));
  await page.reload();
  await button(page, 'Hely keresése').click();
  await dialog.getByRole('button', { name: /Test guessed fountain|Próba kút/ }).click();
  await page.getByRole('button', { name: 'A hely becslés' }).click();
  await expect(page.getByRole('note')).toHaveText('A pontos hely nem ismert, csak az, hogy itt van: Messze tér. A tű becslés, ennek a közepén áll.');
});

test('a style named in What to look for is in italics, and its sign opens a note on that style', async ({ page }) => {
  await button(page, 'Find a place').click();
  await page.locator('dialog').getByRole('button', { name: /Test far statue/ }).click();
  const sheet = page.locator('.sheet');
  await expect(sheet.locator('em', { hasText: 'testish' })).toHaveText('testish');
  await expect(sheet.locator('em', { hasText: 'style' })).toHaveText('style');
  const info = page.getByRole('button', { name: 'Style: Testish' });
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  await expect(info).toHaveAttribute('title', 'Testish: Made-up square windows.');
  await info.click();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  const note = page.getByRole('note');
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('Draft');
  await expect(note.locator('strong')).toHaveText('Testish');
  await expect(note).toContainText('Made-up square windows.', { useInnerText: true });
  await expect(note).not.toContainText('to be checked', { useInnerText: true });
  await expect(note.getByRole('link', { name: 'A made-up style page' })).toHaveAttribute('href', 'https://example.org/testish');
  // A ! sign inside the style note opens its own note too.
  await note.getByRole('button', { name: 'Only one source' }).click();
  await expect(page.getByRole('note')).toHaveCount(2);
  await info.click();
  await expect(page.getByRole('note')).toHaveCount(0);
});

test('a stop has its street and number under the title, and its distance once the position is known', async ({ page, context }) => {
  // The address list holds only made-up houses, so the nearest one is known.
  const houses = packAddresses([
    { name: 'Próba utca', postcode: '1016', number: '3', coordinates: [19.0343, 47.4959] },
    { name: 'Próba utca', postcode: '1016', number: '9', coordinates: [19.0303, 47.4983] },
  ]);
  await page.route('**/addresses/*.json', (route) => route.fulfill({ json: route.request().url().endsWith('/p.json') ? houses.p : {} }));
  const where = page.locator('.sheet .stop-where');

  // A stop of the app: its address comes from the list of places, with or without a house of its own.
  await button(page, 'Find a place').click();
  await page.locator('dialog').getByRole('button', { name: /Test far statue/ }).click();
  await expect(where).toHaveText('Messze tér 2');
  await button(page, 'Find a place').click();
  await page.locator('dialog').getByRole('button', { name: /Test church/ }).click();
  await expect(where).toHaveText('near Próba utca 5');
  await page.keyboard.press('Escape');

  // A stop of your own: the nearest house of the address list, within 60 m.
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'walk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(walkFile({ stops: [corner()] }))),
  });
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.locator('.pin').first().click();
  await expect(page.getByRole('heading', { name: 'Test corner' })).toBeFocused();
  await expect(where).toHaveText('near Próba utca 9');

  // The distance shows only once the location button was tapped.
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ longitude: 19.0301, latitude: 47.4972, accuracy: 20 });
  await expect(where).not.toContainText('away');
  await button(page, 'Show my location').click();
  await expect(where).toHaveText(/^near Próba utca 9, 1\d\d m away$/);
});

test('the Places button hides while a walk is planned', async ({ page }) => {
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await expect(button(page, 'Find a place')).toHaveCount(0);
  await button(page, 'Close').click();
  await expect(button(page, 'Find a place')).toBeVisible();
});
