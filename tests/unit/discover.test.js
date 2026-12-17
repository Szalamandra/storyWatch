// Discover: made-up Wikipedia answers in the shape the real API gives. Every place is invented.
import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import {
  areasNear,
  detailsText,
  foundStopContent,
  knownAs,
  lookAround,
  lookUpOpening,
  mergeFound,
  MOST_PER_LANGUAGE,
  readFound,
  readOpening,
  searchUrl,
  SEARCH_RADIUS,
  similarNames,
  within,
} from '../../src/discover/wikipedia.js';
import { initialWalkState, walkReducer } from '../../src/app/walkState.js';
import { readBackup, writeBackup } from '../../src/formats/backup.js';
import { areaText, check, stopContent } from '../../src/formats/walk.js';
import { openLibraryStore } from '../../src/library/libraryStore.js';
import { newStop } from '../../src/library/walkStops.js';
import { church, square } from '../fixtures/walks.js';

const CENTER = [19.0314, 47.4969];

const page = (pageid, title, [lon, lat], more = {}) => ({ pageid, ns: 0, title, coordinates: [{ lat, lon, primary: true, globe: 'earth' }], ...more });
const HU = {
  batchcomplete: true,
  query: {
    pages: [
      page(1, 'Próba-templom', [19.0316, 47.4969], {
        pageprops: { wikibase_item: 'Q900001' },
        description: 'kitalált templom',
        fullurl: 'https://hu.wikipedia.org/wiki/Pr%C3%B3ba-templom',
        langlinks: [{ lang: 'en', title: 'Test church (made up)', url: 'https://en.wikipedia.org/wiki/Test_church_(made_up)' }],
      }),
      page(2, 'Kitalált sarokház', [19.0301, 47.4982], { fullurl: 'https://hu.wikipedia.org/wiki/Kital%C3%A1lt_sarokh%C3%A1z' }),
      { pageid: 3, ns: 0, title: 'Hely nélkül', pageprops: { wikibase_item: 'Q900003' } }, // no coordinates
    ],
  },
};
const EN = {
  batchcomplete: true,
  query: {
    pages: [
      page(11, 'Test church (made up)', [19.0317, 47.497], {
        pageprops: { wikibase_item: 'Q900001' },
        description: 'made-up church',
        fullurl: 'https://en.wikipedia.org/wiki/Test_church_(made_up)',
      }),
      page(12, 'Test tower (made up)', [19.035, 47.499], {
        pageprops: { wikibase_item: 'Q900002' },
        fullurl: 'https://en.wikipedia.org/wiki/Test_tower_(made_up)',
      }),
    ],
  },
};

test('the request carries only the chosen point, rounded to about 10 m, and the radius', () => {
  const url = new URL(searchUrl('hu', [19.031412345, 47.496912345], 500));
  expect(url.origin).toBe('https://hu.wikipedia.org');
  expect(url.searchParams.get('ggscoord')).toBe('47.4969|19.0314');
  expect(url.searchParams.get('ggsradius')).toBe('500');
  expect(url.searchParams.get('lllang')).toBe('en');
  expect(url.searchParams.get('origin')).toBe('*');
  const numbers = [...url.searchParams.values()].join(' ').match(/\d+\.\d+/g);
  expect(numbers).toEqual(['47.4969', '19.0314']);
});

test('an answer gives its places with the other language, and leaves out pages without a place', () => {
  const found = readFound(HU, 'hu');
  expect(found.map(({ id }) => id)).toEqual(['Q900001', 'hu2']);
  expect(found[0]).toEqual({
    id: 'Q900001',
    wikidata: 'Q900001',
    coordinates: [19.0316, 47.4969],
    titles: { hu: 'Próba-templom', en: 'Test church (made up)' },
    urls: { hu: 'https://hu.wikipedia.org/wiki/Pr%C3%B3ba-templom', en: 'https://en.wikipedia.org/wiki/Test_church_(made_up)' },
    descriptions: { hu: 'kitalált templom' },
    isArea: false,
  });
  expect(found[1].wikidata).toBeNull();
  expect(readFound({}, 'hu')).toEqual([]);
  expect(readFound({ query: { pages: [page(4, 'Rossz', [200, 47])] } }, 'hu')).toEqual([]);
});

test('the two languages are joined by Wikidata ID, nearest first', () => {
  const merged = mergeFound([readFound(HU, 'hu'), readFound(EN, 'en')], CENTER);
  expect(merged.map(({ id, meters }) => [id, meters])).toEqual([
    ['Q900001', 15],
    ['hu2', 174],
    ['Q900002', 357],
  ]);
  // The Hungarian page gives the place; both give their description.
  expect(merged[0].coordinates).toEqual([19.0316, 47.4969]);
  expect(merged[0].descriptions).toEqual({ hu: 'kitalált templom', en: 'made-up church' });
});

test('Wikipedia is asked once, for the farthest radius; a smaller one is chosen from the answer', () => {
  expect(SEARCH_RADIUS).toBe(1000);
  const merged = mergeFound([readFound(HU, 'hu'), readFound(EN, 'en')], CENTER);
  expect(within(merged, 250).map(({ id }) => id)).toEqual(['Q900001', 'hu2']);
  expect(within(merged, 500)).toHaveLength(3);
});

test('Back and Escape go one step back through Discover', () => {
  const step = (state, action) => walkReducer(state, action);
  const choosing = step(initialWalkState, { type: 'openDiscoverPlace', searched: false });
  expect(step(choosing, { type: 'closePanel' }).panel).toBe('summary');
  const results = step(choosing, { type: 'openDiscover' });
  const card = step(results, { type: 'openFound', foundId: 'Q900001' });
  const form = step(card, { type: 'openFoundStop' });
  expect(form).toMatchObject({ panel: 'foundStop', foundId: 'Q900001' });
  expect(step(form, { type: 'closePanel' })).toMatchObject({ panel: 'found', foundId: 'Q900001' });
  expect(step(card, { type: 'closePanel' })).toMatchObject({ panel: 'discover', foundId: null });
  const elsewhere = step(results, { type: 'openDiscoverPlace', searched: true });
  expect(step(elsewhere, { type: 'closePanel' }).panel).toBe('discover');
  expect(step(results, { type: 'closePanel' }).panel).toBe('summary');
});

test('both Wikipedias are asked; one that fails is left out, and none at all is an error', async () => {
  const asked = [];
  const answering = (failing) => async (url) => {
    asked.push(url);
    const language = new URL(url).hostname.slice(0, 2);
    if (language === failing) return { ok: false, status: 503 };
    return { ok: true, json: async () => (language === 'hu' ? HU : EN) };
  };
  const both = await lookAround(CENTER, 500, answering(null));
  expect(both).toMatchObject({ reach: 500, missing: [] });
  expect(both.places).toHaveLength(3);
  expect(asked.map((url) => new URL(url).hostname)).toEqual(['hu.wikipedia.org', 'en.wikipedia.org']);
  const huOnly = await lookAround(CENTER, 500, answering('en'));
  expect(huOnly.places.map(({ id }) => id)).toEqual(['Q900001', 'hu2']);
  expect(huOnly.missing).toEqual(['en']);
  await expect(lookAround(CENTER, 500, async () => ({ ok: false, status: 503 }))).rejects.toThrow('503');
  await expect(lookAround(CENTER, 500, async () => ({ ok: true, json: async () => ({ error: { code: 'badvalue' } }) }))).rejects.toThrow(
    'badvalue',
  );
});

test('an answer with as many places as Wikipedia gives at once is complete only up to its farthest', async () => {
  const [lng, lat] = CENTER;
  // About 5.6 m apart to the north: the farthest is about 550 m away.
  const pages = Array.from({ length: MOST_PER_LANGUAGE }, (_, index) => ({
    pageid: 100 + index,
    title: `Kitalált ház ${index}`,
    coordinates: [{ lat: lat + (index + 1) * 0.00005, lon: lng, primary: true }],
  }));
  const request = async (url) => ({
    ok: true,
    json: async () => (url.includes('//hu.') ? { query: { pages } } : EN),
  });
  const { places, reach } = await lookAround(CENTER, 1000, request);
  expect(reach).toBeGreaterThan(540);
  expect(reach).toBeLessThan(570);
  expect(places.length).toBe(MOST_PER_LANGUAGE + 2);
});

test('an article is about an area when either language types it so', () => {
  const typed = (type, more) => page(more.pageid, more.title, [19.032, 47.497], { pageprops: { wikibase_item: more.wikidata }, ...(type && { coordinates: [{ lat: 47.497, lon: 19.032, primary: true, type }] }) });
  // As on the real Wikipedia: Hungarian says `city`, English `landmark`, and a county has no type at all.
  const hu = { query: { pages: [typed('city', { pageid: 1, title: 'Kitalált városrész', wikidata: 'Q900010' }), typed('landmark', { pageid: 2, title: 'Kitalált ház', wikidata: 'Q900011' })] } };
  const en = { query: { pages: [typed('landmark', { pageid: 11, title: 'Made-up quarter', wikidata: 'Q900010' }), typed(null, { pageid: 12, title: 'Made-up county', wikidata: 'Q900012' }), typed('adm2nd', { pageid: 13, title: 'Made-up district', wikidata: 'Q900013' })] } };
  const merged = mergeFound([readFound(hu, 'hu'), readFound(en, 'en')], CENTER);
  expect(Object.fromEntries(merged.map(({ id, isArea }) => [id, isArea]))).toEqual({ Q900010: true, Q900011: false, Q900012: false, Q900013: true });
  expect(areasNear(merged).map(({ id }) => id)).toEqual(['Q900010', 'Q900013']);
  expect(new URL(searchUrl('hu', CENTER, 1000)).searchParams.get('coprop')).toBe('type');
});

test('an opening keeps whole paragraphs up to 700 characters, always the first, and says when it left some out', () => {
  const answer = (extract) => ({ query: { pages: [{ pageid: 1, title: 'Kitalált városrész', fullurl: 'https://hu.wikipedia.org/wiki/Kital%C3%A1lt_v%C3%A1rosr%C3%A9sz', extract }] } });
  const sentence = (n) => 'Kitalált mondat. '.repeat(n).trim();
  expect(readOpening(answer(`${sentence(10)}\n${sentence(10)}`), 'hu')).toEqual({
    title: 'Kitalált városrész',
    url: 'https://hu.wikipedia.org/wiki/Kital%C3%A1lt_v%C3%A1rosr%C3%A9sz',
    text: `${sentence(10)}\n\n${sentence(10)}`,
    shortened: false,
  });
  const long = readOpening(answer(`${sentence(25)}\n\n${sentence(25)}\n${sentence(2)}`), 'hu');
  expect(long).toMatchObject({ text: sentence(25), shortened: true });
  expect(readOpening(answer(sentence(60)), 'hu')).toMatchObject({ text: sentence(60), shortened: false }); // never cut inside
  expect(readOpening({ query: { pages: [{ title: 'Nincs', missing: true }] } }, 'hu')).toBeNull();
  expect(readOpening(answer(''), 'hu')).toBeNull();
});

test('the opening of an area in both languages is in the shape a walk stores, and is asked only once', async () => {
  const asked = [];
  const request = async (url) => {
    asked.push(url);
    const { hostname, searchParams } = new URL(url);
    const language = hostname.slice(0, 2);
    const title = searchParams.get('titles');
    return { ok: true, json: async () => ({ query: { pages: [{ title, fullurl: `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title)}`, extract: language === 'hu' ? 'Kitalált nyitó bekezdés.\nMásodik.' : 'A made-up opening.' }] } }) };
  };
  const place = { titles: { hu: 'Egyszer kérdezett városrész', en: 'Asked-once quarter' } };
  const area = await lookUpOpening(place, new Date(2026, 11, 17), request);
  expect(area).toEqual({
    text: { hu: 'Kitalált nyitó bekezdés.\n\nMásodik.', en: 'A made-up opening.' },
    sources: [
      { id: 'w1', title: 'Wikipedia: Egyszer kérdezett városrész', url: `https://hu.wikipedia.org/wiki/${encodeURIComponent('Egyszer kérdezett városrész')}`, language: 'hu', accessedOn: '2026-12-17' },
      { id: 'w2', title: 'Wikipedia: Asked-once quarter', url: 'https://en.wikipedia.org/wiki/Asked-once%20quarter', language: 'en', accessedOn: '2026-12-17' },
    ],
    shortened: [],
    licence: 'CC BY-SA 4.0',
  });
  expect(check(areaText, area).problems).toEqual([]);
  // Only the title is sent; opened again, nothing is asked.
  expect(asked.map((url) => [...new URL(url).searchParams.keys()].sort())).toEqual([
    ['action', 'exintro', 'explaintext', 'format', 'formatversion', 'inprop', 'origin', 'prop', 'redirects', 'titles'],
    ['action', 'exintro', 'explaintext', 'format', 'formatversion', 'inprop', 'origin', 'prop', 'redirects', 'titles'],
  ]);
  await lookUpOpening(place, new Date(2026, 11, 17), request);
  expect(asked).toHaveLength(2);
  // A language that fails is left out; none at all is an error, and is asked again next time.
  const failing = async () => ({ ok: false, status: 503 });
  await expect(lookUpOpening({ titles: { hu: 'Sosem válaszol' } }, new Date(), failing)).rejects.toThrow('503');
  expect(await lookUpOpening({ titles: { hu: 'Sosem válaszol' } }, new Date(), request)).toMatchObject({ text: { hu: expect.any(String) } });
});

test('names may mean the same place when one holds the other or they share a telling word', () => {
  expect(similarNames('Próba-templom', 'Próba templom')).toBe(true);
  expect(similarNames('Kitalált sarokház', 'A kitalált sarokház, Próba utca 1')).toBe(true);
  expect(similarNames('Sarokház', 'Saroktorony')).toBe(false);
  expect(similarNames('Próba utca', 'Teszt utca')).toBe(false); // `utca` says nothing
  expect(similarNames('Havas-próbatemplom', 'A havas templom')).toBe(true); // a hyphen parts words
  expect(similarNames('Tér', 'Tér utca')).toBe(false); // too short to tell
});

test('a found place is a stop you have by its Wikidata ID, or maybe one by a similar name within 30 m', () => {
  const [found] = mergeFound([readFound(HU, 'hu')], CENTER);
  const mine = { ...church(), id: 'my-church', externalIds: { wikidata: 'Q900001' } };
  expect(knownAs(found, [mine], [])).toEqual({ have: { id: 'my-church', title: { en: 'Test church', hu: 'Próba church' } } });

  const near = (meters) => [{ id: 'app-church', title: { hu: 'A Próba-templom' }, coordinates: [19.0316, 47.4969 + meters / 111195] }];
  expect(knownAs(found, [], near(20))).toEqual({ maybe: { id: 'app-church', title: { hu: 'A Próba-templom' } } });
  expect(knownAs(found, [], near(40))).toEqual({});
  const tower = { ...square(), story: { en: { ...square().story.en, title: 'Tall corner tower' } }, location: { type: 'Point', coordinates: [19.0316, 47.4969] } };
  expect(knownAs(found, [tower], [])).toEqual({}); // another name in the same place
});

test('the stop made from a found place has the texts written, its place, Wikidata ID and articles as sources', async () => {
  const [found] = mergeFound([readFound(HU, 'hu')], CENTER);
  const form = { language: 'hu', title: 'Próba-templom', whatToLookFor: 'Saját szöveg.', whyItMatters: 'Saját ok.', category: 'church', visitMinutes: '5' };
  const { value, problems } = check(stopContent, foundStopContent(found, form, new Date(2026, 11, 17)));
  expect(problems).toEqual([]);
  expect(value).toMatchObject({
    category: 'church',
    location: { coordinates: [19.0316, 47.4969] },
    reviewStatus: 'draft',
    externalIds: { wikidata: 'Q900001' },
    story: { hu: { title: 'Próba-templom', whatToLookFor: 'Saját szöveg.' } },
  });
  expect(value.sources).toEqual([
    { id: 's1', title: 'Wikipedia: Próba-templom', url: found.urls.hu, language: 'hu', accessedOn: '2026-12-17', supports: ['title'] },
    { id: 's2', title: 'Wikipedia: Test church (made up)', url: found.urls.en, language: 'en', accessedOn: '2026-12-17', supports: ['title'] },
  ]);
  expect(check(stopContent, foundStopContent(found, { ...form, whyItMatters: ' ' }, new Date())).value).toBeNull();

  // Saved in no walk, it is backed up and restored like any stop.
  const store = await openLibraryStore('discover-backup');
  await store.saveImport({ walk: null, stops: [{ ...newStop(value, 'found-stop').record, suggested: true }], removedStopIds: [] });
  const before = await store.read();
  const { file } = readBackup(writeBackup(before, { appearance: 'dark', uiLanguage: 'hu', storyLanguage: 'hu' }));
  expect(file).not.toBeNull();
  const again = await openLibraryStore('discover-restored');
  await again.restore(file);
  expect((await again.read()).stops).toEqual(before.stops);
});

test('the copied details have the names, the Wikidata and article links, and the place', () => {
  const [found] = mergeFound([readFound(HU, 'hu')], CENTER);
  expect(detailsText(found)).toBe(
    [
      'Próba-templom',
      'Test church (made up)',
      'Wikidata: https://www.wikidata.org/wiki/Q900001',
      'https://hu.wikipedia.org/wiki/Pr%C3%B3ba-templom',
      'https://en.wikipedia.org/wiki/Test_church_(made_up)',
      '47.4969, 19.0316',
    ].join('\n'),
  );
});
