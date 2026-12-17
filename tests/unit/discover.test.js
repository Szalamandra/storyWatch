// Discover: made-up Wikipedia answers in the shape the real API gives. Every place is invented.
import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import {
  detailsText,
  foundStopContent,
  knownAs,
  lookAround,
  mergeFound,
  readFound,
  searchUrl,
  similarNames,
} from '../../src/discover/wikipedia.js';
import { readBackup, writeBackup } from '../../src/formats/backup.js';
import { check, stopContent } from '../../src/formats/walk.js';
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

test('the request carries only the chosen point, rounded to about a metre, and the radius', () => {
  const url = new URL(searchUrl('hu', [19.031412345, 47.496912345], 500));
  expect(url.origin).toBe('https://hu.wikipedia.org');
  expect(url.searchParams.get('ggscoord')).toBe('47.49691|19.03141');
  expect(url.searchParams.get('ggsradius')).toBe('500');
  expect(url.searchParams.get('lllang')).toBe('en');
  expect(url.searchParams.get('origin')).toBe('*');
  const numbers = [...url.searchParams.values()].join(' ').match(/\d+\.\d+/g);
  expect(numbers).toEqual(['47.49691', '19.03141']);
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
  });
  expect(found[1].wikidata).toBeNull();
  expect(readFound({}, 'hu')).toEqual([]);
  expect(readFound({ query: { pages: [page(4, 'Rossz', [200, 47])] } }, 'hu')).toEqual([]);
});

test('the two languages are joined by Wikidata ID, nearest first', () => {
  const merged = mergeFound([readFound(HU, 'hu'), readFound(EN, 'en')], CENTER);
  expect(merged.map(({ id, meters }) => [id, meters])).toEqual([
    ['Q900001', 15],
    ['hu2', 172],
    ['Q900002', 351],
  ]);
  // The Hungarian page gives the place; both give their description.
  expect(merged[0].coordinates).toEqual([19.0316, 47.4969]);
  expect(merged[0].descriptions).toEqual({ hu: 'kitalált templom', en: 'made-up church' });
});

test('both Wikipedias are asked; one that fails is left out, and none at all is an error', async () => {
  const asked = [];
  const answering = (failing) => async (url) => {
    asked.push(url);
    const language = new URL(url).hostname.slice(0, 2);
    if (language === failing) return { ok: false, status: 503 };
    return { ok: true, json: async () => (language === 'hu' ? HU : EN) };
  };
  expect((await lookAround(CENTER, 500, answering(null))).length).toBe(3);
  expect(asked.map((url) => new URL(url).hostname)).toEqual(['hu.wikipedia.org', 'en.wikipedia.org']);
  expect((await lookAround(CENTER, 500, answering('en'))).map(({ id }) => id)).toEqual(['Q900001', 'hu2']);
  await expect(lookAround(CENTER, 500, async () => ({ ok: false, status: 503 }))).rejects.toThrow('503');
  await expect(lookAround(CENTER, 500, async () => ({ ok: true, json: async () => ({ error: { code: 'badvalue' } }) }))).rejects.toThrow(
    'badvalue',
  );
});

test('names may mean the same place when one holds the other or they share a telling word', () => {
  expect(similarNames('Próba-templom', 'Próba templom')).toBe(true);
  expect(similarNames('Kitalált sarokház', 'A kitalált sarokház, Próba utca 1')).toBe(true);
  expect(similarNames('Sarokház', 'Saroktorony')).toBe(false);
  expect(similarNames('Próba utca', 'Teszt utca')).toBe(false); // `utca` says nothing
});

test('a found place is a stop you have by its Wikidata ID, or maybe one by a similar name within 30 m', () => {
  const [found] = mergeFound([readFound(HU, 'hu')], CENTER);
  const mine = { ...church(), id: 'my-church', externalIds: { wikidata: 'Q900001' } };
  expect(knownAs(found, [mine], [])).toEqual({ have: { id: 'my-church', title: { en: 'Test church', hu: 'Próba church' } } });

  const near = (meters) => [{ id: 'app-church', title: { hu: 'A Próba-templom' }, coordinates: [19.0316, 47.4969 + meters / 111195] }];
  expect(knownAs(found, [], near(20))).toEqual({ maybe: { id: 'app-church', title: { hu: 'A Próba-templom' } } });
  expect(knownAs(found, [], near(40))).toEqual({});
  expect(knownAs(found, [{ ...square(), location: { type: 'Point', coordinates: [19.0316, 47.4969] } }], [])).toEqual({}); // another name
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
