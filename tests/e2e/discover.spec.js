// Discover, with made-up Wikipedia answers in the shape the real API gives. Every place is invented.
import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { blockMapServer, loadingPage, mapSettled, openApp } from './helpers.js';

const WIKIPEDIA = 'https://*.wikipedia.org/w/api.php**';
const CORNER = corner().location.coordinates;
// The parameters of a request. The only numbers in it are the point and the radius.
const PARAMETERS = [
  'action', 'format', 'formatversion', 'origin', 'generator', 'ggscoord', 'ggsradius', 'ggslimit',
  'prop', 'coprop', 'inprop', 'ppprop', 'lllang', 'llprop', 'colimit', 'lllimit',
];
// The parameters of a request for the opening of an article: no point, only the title.
const OPENING_PARAMETERS = ['action', 'format', 'formatversion', 'origin', 'prop', 'exintro', 'explaintext', 'inprop', 'redirects', 'titles'];
// The made-up openings. The English second paragraph is too long to keep, so the text is shortened.
const OPENINGS = {
  hu: { 'Kitalált negyed': 'A Kitalált negyed a tesztek kitalált városrésze.\nIlyen hely nincs.' },
  en: { 'Made-up quarter': `Made-up quarter is an invented part of town for the tests.\n${'There is no such place. '.repeat(30)}` },
};
// The places of the list, not the areas under them.
const PLACE_ROWS = '.sheet > .rows .row-title';
const QUARTER_URL = 'https://en.wikipedia.org/wiki/Made-up_quarter';

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const asFile = (content) => ({ name: 'walk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });

/** One made-up page. `at` is [east, north] in degrees from the point asked about. */
function wikiPage(language, { pageid, title, wikidata, at, from, description, other, type }) {
  const [lon, lat] = (from ?? []).length ? [from[0] + at[0], from[1] + at[1]] : at;
  return {
    pageid,
    ns: 0,
    title,
    fullurl: `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`,
    coordinates: [{ lat, lon, primary: true, globe: 'earth', ...(type && { type }) }],
    ...(wikidata && { pageprops: { wikibase_item: wikidata } }),
    ...(description && { description }),
    ...(other && {
      langlinks: [{ lang: other.language, title: other.title, url: `https://${other.language}.wikipedia.org/wiki/${encodeURIComponent(other.title.replaceAll(' ', '_'))}` }],
    }),
  };
}

/** The answer of one Wikipedia around the point of the request. */
function answer(language, [lng, lat]) {
  const near = (at) => ({ from: [lng, lat], at });
  const hu = [
    wikiPage('hu', { pageid: 1, title: 'Kitalált templom', wikidata: 'Q900001', ...near([0.0002, 0]), description: 'kitalált templom', other: { language: 'en', title: 'Made-up church' } }),
    wikiPage('hu', { pageid: 2, title: 'Kitalált sarokház', ...near([0, 0.0015]) }),
    wikiPage('hu', { pageid: 3, title: 'Kitalált tér', wikidata: 'Q900002', ...near([0, -0.003]), other: { language: 'en', title: 'Made-up square' } }),
    wikiPage('hu', { pageid: 4, title: 'Kitalált kút', wikidata: 'Q900004', ...near([0, 0.007]), other: { language: 'en', title: 'Made-up fountain' } }),
    // An article about a whole part of town: not a place, but an area.
    wikiPage('hu', { pageid: 5, title: 'Kitalált negyed', wikidata: 'Q900006', ...near([0.001, 0.001]), type: 'city', other: { language: 'en', title: 'Made-up quarter' } }),
  ];
  const en = [
    wikiPage('en', { pageid: 11, title: 'Made-up church', wikidata: 'Q900001', ...near([0.0002, 0]), description: 'made-up church', other: { language: 'hu', title: 'Kitalált templom' } }),
    wikiPage('en', { pageid: 13, title: 'Made-up square', wikidata: 'Q900002', ...near([0, -0.003]), other: { language: 'hu', title: 'Kitalált tér' } }),
    wikiPage('en', { pageid: 14, title: 'Made-up fountain', wikidata: 'Q900004', ...near([0, 0.007]), other: { language: 'hu', title: 'Kitalált kút' } }),
    // Beside the person's stop `Test corner`, with a similar name: maybe the same place.
    wikiPage('en', { pageid: 15, title: 'Test corner house', wikidata: 'Q900005', ...near([0.0001, 0]) }),
    wikiPage('en', { pageid: 16, title: 'Made-up quarter', wikidata: 'Q900006', ...near([0.001, 0.001]), type: 'city', other: { language: 'hu', title: 'Kitalált negyed' } }),
  ];
  return { batchcomplete: true, query: { pages: language === 'hu' ? hu : en } };
}

/** The answer for the opening of an article, as Wikipedia gives it with formatversion 2. */
function opening(language, title) {
  const extract = OPENINGS[language][title];
  const url = `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
  const page = extract === undefined ? { ns: 0, title, missing: true } : { pageid: 99, ns: 0, title, extract, fullurl: url };
  return { batchcomplete: true, query: { pages: [page] } };
}

/**
 * Answers every request like Wikipedia. `offline.value` true answers none, 'hu' or 'en' leaves out that one.
 * Returns the URLs asked.
 */
async function fakeWikipedia(page, offline = { value: false }) {
  const asked = [];
  await page.route(WIKIPEDIA, (route) => {
    const url = new URL(route.request().url());
    asked.push(url);
    const language = url.hostname.split('.')[0];
    if (offline.value === true || offline.value === language) return route.abort('internetdisconnected');
    if (url.searchParams.has('titles')) return route.fulfill({ json: opening(language, url.searchParams.get('titles')) });
    const [lat, lng] = url.searchParams.get('ggscoord').split('|').map(Number);
    return route.fulfill({ json: answer(language, [lng, lat]) });
  });
  return asked;
}

/** The person's walk: `Test corner`, and `Test square`, which has the Wikidata ID of the made-up square. */
async function importWalk(page) {
  await button(page, 'My walks').click();
  const file = walkFile({ stops: [corner(), { ...square(), externalIds: { wikidata: 'Q900002' } }] });
  await page.locator('dialog input[type=file]').setInputFiles(asFile(file));
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
}

/** Three made-up stops for planned walks, and a walk planned from the corner. */
async function planWalk(page) {
  await button(page, 'My walks').click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(walkFile({ stops: [corner(), square(), church()] })));
  await page.getByRole('checkbox', { name: /Use these stops in planned walks/ }).check();
  await button(page, 'Save').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await mapSettled(page);
  await button(page, 'My walks').click();
  await button(page, 'Plan a walk').click();
  await page.getByRole('checkbox', { name: /Also use drafts/ }).check();
  await button(page, 'Choose on the map').click();
  await pinOn(page, CORNER);
  await button(page, 'Put it here').click();
  await button(page, 'Find a walk').click();
  await expect(page.getByText('3 of 3 stops fit', { exact: false })).toBeVisible();
}

async function openDiscover(page) {
  await button(page, 'My walks').click();
  await button(page, 'Discover places').click();
  await expect(page.getByRole('heading', { name: 'Where should I look?' })).toBeFocused();
}

/** Moves the map until the pin stands on `point`, as a person would by dragging. */
async function pinOn(page, point) {
  await page.evaluate(([lng, lat]) => {
    const map = window.__storywatchMap;
    const pin = document.querySelector('.new-pin');
    const { x, y } = map.project([lng, lat]);
    map.panBy([x - parseFloat(pin.style.left), y - parseFloat(pin.style.top)], { animate: false });
  }, point);
  await mapSettled(page);
}

test.beforeEach(async ({ page }) => {
  await blockMapServer(page);
  // No stops of the app, so only the person's stops can be like a found place.
  await page.route('**/catalogue/places.json', (route) => route.fulfill({ json: { format: 'storywatch.places', version: 1, places: [] } }));
  await openApp(page);
});

test('Wikipedia is asked only after Look here, with only the chosen point and the radius', async ({ page }) => {
  const asked = await fakeWikipedia(page);
  await importWalk(page);
  await openDiscover(page);
  await expect(page.getByText('Only this point is sent.', { exact: false })).toBeVisible();
  await pinOn(page, CORNER);
  expect(asked).toHaveLength(0);

  await button(page, 'Look here').click();
  await expect(page.getByRole('heading', { name: 'Places on Wikipedia' })).toBeVisible();
  await expect(page.getByText('4 places on Wikipedia within 500 m, and 2 of them may already be stops.')).toBeVisible();
  expect(asked.map(({ hostname }) => hostname).sort()).toEqual(['en.wikipedia.org', 'hu.wikipedia.org']);
  for (const url of asked) {
    expect(url.pathname).toBe('/w/api.php');
    expect([...url.searchParams.keys()].sort()).toEqual([...PARAMETERS].sort());
    expect(url.searchParams.get('ggscoord')).toBe(`${CORNER[1].toFixed(4)}|${CORNER[0].toFixed(4)}`);
    expect(url.searchParams.get('ggsradius')).toBe('1000');
    expect([...url.searchParams.values()].join(' ').match(/\d+\.\d+/g)).toEqual([CORNER[1].toFixed(4), CORNER[0].toFixed(4)]);
  }

  // The list, nearest first, with what the person already has. Another radius asks nothing more.
  const rows = page.locator(PLACE_ROWS);
  await expect(rows).toHaveText(['Test corner house', 'Made-up church', 'Kitalált sarokház', 'Made-up square']);
  await expect(page.locator('.sheet .rows li', { hasText: 'Test corner house' })).toContainText('Maybe already a stop');
  await expect(page.locator('.sheet .rows li', { hasText: 'Made-up square' })).toContainText('You have this stop');
  await expect(page.locator('.sheet .rows li', { hasText: 'Made-up church' })).toContainText('made-up church, 15 m');
  await expect(page.locator('.found-pin')).toHaveCount(4);
  await expect(page.locator('.sheet .passage .row-title')).toHaveText(['Made-up quarter']);
  await page.getByLabel('Distance from the point').selectOption({ label: '250 m' });
  await expect(page.getByText('3 places on Wikipedia within 250 m, and 1 of them may already be a stop.')).toBeVisible();
  await expect(page.locator('.found-pin')).toHaveCount(3);
  await page.getByLabel('Distance from the point').selectOption({ label: '1 km' });
  await expect(rows).toHaveCount(5);
  expect(asked).toHaveLength(2);

  // The card of a place, from the list or from its pin on the map.
  await page.locator('.sheet .rows button', { hasText: 'Test corner house' }).click();
  await expect(page.getByRole('heading', { name: 'Test corner house' })).toBeFocused();
  await expect(page.getByText('Maybe already a stop: Test corner')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#found-row-Q900005')).toBeFocused();
  await page.getByLabel('Distance from the point').selectOption({ label: '250 m' });
  const pin = page.getByRole('button', { name: 'Kitalált sarokház, on Wikipedia, not a stop' });
  await pin.click();
  await expect(page.getByRole('heading', { name: 'Kitalált sarokház' })).toBeVisible();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.found-pin[aria-pressed=true]')).toHaveCount(1);
  expect(asked).toHaveLength(2);
});

test('a found place becomes a draft stop with its Wikidata ID and the articles as sources', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fakeWikipedia(page);
  await importWalk(page);
  await openDiscover(page);
  await pinOn(page, CORNER);
  await button(page, 'Look here').click();
  await page.locator('.sheet .rows button', { hasText: 'Made-up church' }).click();

  await expect(page.getByRole('heading', { name: 'Made-up church' })).toBeFocused();
  await expect(page.getByText('Kitalált templom')).toBeVisible();
  await expect(page.getByText('made-up church', { exact: true })).toBeVisible();
  const hungarian = `https://hu.wikipedia.org/wiki/${encodeURIComponent('Kitalált_templom')}`;
  await expect(page.getByRole('link', { name: 'The article in English' })).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Made-up_church');
  await expect(page.getByRole('link', { name: 'The article in Hungarian' })).toHaveAttribute('href', hungarian);
  await button(page, 'Copy the details').click();
  await expect(page.getByText('Copied. You can paste the details into a message.')).toBeVisible();
  // Windows puts its own line ends on the clipboard.
  expect((await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')).toBe(
    [
      'Kitalált templom',
      'Made-up church',
      'Wikidata: https://www.wikidata.org/wiki/Q900001',
      hungarian,
      'https://en.wikipedia.org/wiki/Made-up_church',
      '47.4982, 19.0303',
    ].join('\n'),
  );

  // The form: the title of the article, the texts written by the person, nothing ticked for them.
  await button(page, 'Make a stop').click();
  await expect(page.getByLabel('Title')).toHaveValue('Made-up church');
  await expect(page.getByRole('checkbox', { name: 'Use in planned walks' })).not.toBeChecked();
  await button(page, 'Save').click();
  await expect(page.locator('.problems li')).not.toHaveCount(0);
  await page.getByLabel('What to look for').fill('A made-up detail of the test.');
  await page.getByLabel('Why it matters').fill('A made-up reason of the test.');
  await page.getByLabel('Kind of place').selectOption('church');
  await button(page, 'Save').click();

  // Its card: a draft beside the walk, with the articles as sources.
  await expect(page.getByRole('heading', { name: 'Made-up church' })).toBeVisible();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wikipedia: Kitalált templom' })).toHaveAttribute('href', hungarian);
  await expect(page.getByRole('link', { name: 'Wikipedia: Made-up church' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Use in planned walks' })).not.toBeChecked();
  const stopPin = page.getByRole('button', { name: 'Made-up church, Church, Not in this walk, Draft' });
  await expect(stopPin).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Close').click();
  await expect(stopPin.locator('.arch-draft')).toHaveCount(1);

  // Looking again, the place is a stop the person has.
  await openDiscover(page);
  await pinOn(page, CORNER);
  await button(page, 'Look here').click();
  await expect(page.locator('.sheet .rows li', { hasText: 'Made-up church' })).toContainText('You have this stop');
  await page.locator('.sheet .rows button', { hasText: 'Made-up church' }).click();
  await expect(page.getByText('You have this stop: Made-up church')).toBeVisible();
  await expect(button(page, 'Make a stop')).toHaveCount(0);
});

test('without internet, the list says so and Try again asks again', async ({ page }) => {
  const offline = { value: true };
  const asked = await fakeWikipedia(page, offline);
  await openDiscover(page);
  await button(page, 'Look here').click();
  await expect(page.getByRole('alert')).toContainText('Wikipedia could not be reached. Check the internet connection and try again.');
  await expect(page.locator('.found-pin')).toHaveCount(0);
  // One Wikipedia answers: its places, and a note that the other's are missing.
  offline.value = 'hu';
  await button(page, 'Try again').click();
  await expect(page.getByRole('alert')).toHaveText('The Hungarian Wikipedia did not answer, so its articles are missing. You can try again.');
  await expect(page.locator(PLACE_ROWS)).toHaveText(['Test corner house', 'Made-up church', 'Made-up square']);
  offline.value = false;
  await button(page, 'Try again').click();
  await expect(page.getByText('places on Wikipedia within 500 m', { exact: false })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('');
  await expect(button(page, 'Try again')).toHaveCount(0);
  expect(asked).toHaveLength(6);
});

test('Back and Escape go one step back, and Look elsewhere keeps the list to come back to', async ({ page }) => {
  await fakeWikipedia(page);
  await openDiscover(page);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Start walk')).toBeVisible();

  await openDiscover(page);
  await button(page, 'Look here').click();
  await page.locator('.sheet .rows button').first().click();
  await button(page, 'Make a stop').click();
  await page.getByLabel('What to look for').fill('Kept while going back.');
  await page.keyboard.press('Escape');
  await expect(button(page, 'Make a stop')).toBeVisible();
  await button(page, 'Make a stop').click();
  await expect(page.getByLabel('What to look for')).toHaveValue('Kept while going back.');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Places on Wikipedia' })).toBeVisible();
  await button(page, 'Look elsewhere').click();
  await expect(page.getByRole('heading', { name: 'Where should I look?' })).toBeVisible();
  await expect(page.locator('.found-pin')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Places on Wikipedia' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Start walk')).toBeVisible();
  await expect(page.locator('.found-pin')).toHaveCount(0);
});

test('in Hungarian', async ({ page }) => {
  await fakeWikipedia(page);
  await importWalk(page);
  await page.getByRole('button', { name: /Magyar/ }).click();
  await button(page, 'Sétáim').click();
  await button(page, 'Helyek felfedezése').click();
  await expect(page.getByRole('heading', { name: 'Hol keressek?' })).toBeVisible();
  await expect(page.getByText('Csak ezt a pontot küldi el.', { exact: false })).toBeVisible();
  await pinOn(page, CORNER);
  await button(page, 'Itt keress').click();
  await expect(page.getByText('4 hely a Wikipédián 500 m-en belül, ebből 2 talán már megálló.')).toBeVisible();
  await expect(page.locator(PLACE_ROWS)).toHaveText(['Test corner house', 'Kitalált templom', 'Kitalált sarokház', 'Kitalált tér']);
  await expect(page.getByRole('heading', { name: 'Területek a környéken' })).toBeVisible();
  await expect(page.locator('.sheet .passage .row-title')).toHaveText(['Kitalált negyed']);
  await expect(page.locator('.sheet .rows li', { hasText: 'Kitalált tér' })).toContainText('Már a megállóid között van');
  await page.locator('.sheet .rows button', { hasText: 'Kitalált templom' }).click();
  await expect(page.getByText('15 m-re a ponttól')).toBeVisible();
  await expect(page.getByRole('link', { name: 'A magyar szócikk' })).toBeVisible();
  await expect(button(page, 'Megálló készítése')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#found-row-Q900006').click();
  await expect(page.getByRole('heading', { name: 'A környék' })).toBeVisible();
  await expect(page.getByText('A Kitalált negyed a tesztek kitalált városrésze.')).toBeVisible();
  await expect(page.locator('.credit')).toHaveText('A Wikipédia Kitalált negyed szócikkéből. A szöveg licence: CC BY-SA 4.0.');
});

test('an area is listed apart, without a pin, and its card shows the opening with the credit', async ({ page }) => {
  const asked = await fakeWikipedia(page);
  await openDiscover(page);
  await pinOn(page, CORNER);
  await button(page, 'Look here').click();
  // The count is of the places only.
  await expect(page.getByText('4 places on Wikipedia within 500 m.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Areas around here' })).toBeVisible();
  await expect(page.locator('.sheet .passage .row-title')).toHaveText(['Made-up quarter']);
  await expect(page.locator('.found-pin')).toHaveCount(4);
  await expect(page.getByRole('button', { name: /^Made-up quarter, on Wikipedia/ })).toHaveCount(0);
  expect(asked).toHaveLength(2);

  await page.locator('#found-row-Q900006').click();
  await expect(page.getByRole('heading', { name: 'Made-up quarter' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'The area' })).toBeVisible();
  await expect(page.getByText('Made-up quarter is an invented part of town for the tests.')).toBeVisible();
  await expect(page.getByText('There is no such place.', { exact: false })).toHaveCount(0);
  const credit = page.locator('.credit');
  await expect(credit).toHaveText('From the Wikipedia article Made-up quarter, shortened. Text under CC BY-SA 4.0.');
  await expect(credit.getByRole('link', { name: 'Made-up quarter' })).toHaveAttribute('href', QUARTER_URL);
  await expect(credit.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
  await expect(button(page, 'Copy the details')).toBeVisible();
  await expect(button(page, 'Make a stop')).toHaveCount(0);

  // Only the title of the article was sent, to each Wikipedia that has it.
  const openings = asked.slice(2);
  expect(openings.map(({ hostname }) => hostname).sort()).toEqual(['en.wikipedia.org', 'hu.wikipedia.org']);
  for (const url of openings) {
    expect([...url.searchParams.keys()].sort()).toEqual([...OPENING_PARAMETERS].sort());
    expect(url.searchParams.get('titles')).toBe(url.hostname === 'hu.wikipedia.org' ? 'Kitalált negyed' : 'Made-up quarter');
    expect(url.search).not.toMatch(/\d+\.\d+/);
  }
  // Opened again, it asks nothing.
  await page.keyboard.press('Escape');
  await expect(page.locator('#found-row-Q900006')).toBeFocused();
  await page.locator('#found-row-Q900006').click();
  await expect(credit).toBeVisible();
  expect(asked).toHaveLength(4);
});

test('a planned walk keeps the opening of an area chosen on Wikipedia, under About this walk', async ({ page }) => {
  const asked = await fakeWikipedia(page);
  await planWalk(page);
  await expect(page.getByRole('heading', { name: 'About the area' })).toBeVisible();
  await expect(page.getByText('Only the start you chose is sent.', { exact: false })).toBeVisible();
  expect(asked).toHaveLength(0);

  // Only the start is sent, and only areas are offered.
  await button(page, 'Look on Wikipedia').click();
  const pick = button(page, 'Made-up quarter');
  await expect(pick).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.pick')).toHaveCount(1);
  expect(asked).toHaveLength(2);
  for (const url of asked) {
    expect([...url.searchParams.values()].join(' ').match(/\d+\.\d+/g)).toEqual([CORNER[1].toFixed(4), CORNER[0].toFixed(4)]);
  }

  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.credit')).toContainText('Made-up quarter, shortened');
  await button(page, 'Leave out').click();
  await expect(pick).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.credit')).toHaveCount(0);
  await pick.click();
  await expect(page.locator('.credit')).toBeVisible();
  expect(asked).toHaveLength(4); // the opening was read once

  // Another mix of stops from the same start keeps it.
  await button(page, 'Leave out Test church').click();
  await expect(page.getByText('2 of 3 stops fit', { exact: false })).toBeVisible();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');

  await page.getByLabel('Name of the walk').fill('My area walk');
  await button(page, 'Save walk').click();
  await expect(page.getByRole('heading', { name: 'My area walk' })).toBeVisible();
  await button(page, 'About this walk').click();
  await expect(page.getByRole('heading', { name: 'About this walk' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'The area' })).toBeVisible();
  await expect(page.getByText('Draft. The facts have not been reviewed yet.')).toBeVisible();
  await expect(page.getByText('Made-up quarter is an invented part of town for the tests.')).toBeVisible();
  await expect(page.locator('.credit').getByRole('link', { name: 'Made-up quarter' })).toHaveAttribute('href', QUARTER_URL);

  // After a restart, in Hungarian, without asking Wikipedia.
  await page.reload();
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  await page.getByRole('button', { name: /Magyar/ }).click();
  await button(page, 'A séta története').click();
  await expect(page.getByRole('heading', { name: 'A környék' })).toBeVisible();
  await expect(page.getByText('A Kitalált negyed a tesztek kitalált városrésze.')).toBeVisible();
  await expect(page.locator('.credit')).toHaveText('A Wikipédia Kitalált negyed szócikkéből. A szöveg licence: CC BY-SA 4.0.');
  expect(asked).toHaveLength(4);
});

test('the area of a planned walk: Try again without internet, and a new start asks again', async ({ page }) => {
  const offline = { value: true };
  const asked = await fakeWikipedia(page, offline);
  await planWalk(page);
  await button(page, 'Look on Wikipedia').click();
  await expect(page.getByText('Wikipedia could not be reached. Check the internet connection and try again.')).toBeVisible();
  offline.value = false;
  await button(page, 'Try again').click();
  await button(page, 'Made-up quarter').click();
  await expect(page.locator('.credit')).toBeVisible();

  // Another start forgets the choice.
  await button(page, 'Change').click();
  await button(page, 'Change the start').click();
  await pinOn(page, square().location.coordinates);
  await button(page, 'Put it here').click();
  await button(page, 'Find a walk').click();
  await expect(page.getByRole('heading', { name: 'Your walk' })).toBeVisible();
  await expect(page.locator('.pick')).toHaveCount(0);
  await page.getByRole('button', { name: /Magyar/ }).click();
  await expect(page.getByRole('heading', { name: 'A környékről' })).toBeVisible();
  await expect(button(page, 'Keresés a Wikipédián')).toBeVisible();
  expect(asked).toHaveLength(6);
});

test('with the location on, Wikipedia gets the point under the pin, not the position', async ({ page, context }) => {
  const asked = await fakeWikipedia(page);
  await importWalk(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ longitude: 19.033, latitude: 47.499, accuracy: 40 });
  await button(page, 'Show my location').click();
  await expect(page.locator('.location')).toBeVisible();
  await openDiscover(page);
  // The person drags the map away from their position, then stops on the corner.
  await page.mouse.move(200, 250);
  await page.mouse.down();
  await page.mouse.move(240, 300, { steps: 5 });
  await page.mouse.up();
  await pinOn(page, CORNER);
  await button(page, 'Look here').click();
  await expect(page.getByText('4 places on Wikipedia within 500 m', { exact: false })).toBeVisible();
  for (const url of asked) {
    expect(url.searchParams.get('ggscoord')).toBe(`${CORNER[1].toFixed(4)}|${CORNER[0].toFixed(4)}`);
    expect(url.search).not.toContain('47.499|');
    expect(url.search).not.toContain('19.033');
  }
});
