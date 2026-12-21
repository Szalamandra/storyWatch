import { expect, test } from 'vitest';
import { buildCatalogue } from '../../scripts/catalogue.js';
import { lookedAtIn, placesList, stopsIn } from '../../scripts/places-list.js';
import { addressesIn, buildPlaces, districtAround, districtOf, nearestHouse, placeWordsIn, readAllHouses } from '../../scripts/places.js';
import { lastWord, storyPieces, withoutChecks, withoutMarks } from '../../src/components/uncertain.js';
import { packAddresses } from '../../src/formats/address.js';
import {
  byDistance,
  entriesNear,
  entriesOnStreet,
  filterEntries,
  groupByDistrict,
  lookUpTyped,
  matchEntries,
  placeEntries,
  roman,
  sortEntries,
  titleOf,
} from '../../src/library/places.js';
import { whereIs } from '../../src/library/stopAddress.js';
import { strings } from '../../src/i18n/strings.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';

// A made-up address list. Every street and house is invented; the points sit near the fixtures.
const HOUSES = [
  { name: 'Próba utca', postcode: '1016', number: '1', coordinates: [19.0302, 47.4982] }, // 8 m from the corner
  { name: 'Próba utca', postcode: '1016', number: '3', coordinates: [19.031, 47.4975] },
  { name: 'Teszt tér', postcode: '1122', number: '2', coordinates: [19.0345, 47.4962] }, // 45 m from the church
  { name: 'Ékezet köz', postcode: null, number: '5', coordinates: [19.0323, 47.497] },
];
const packed = packAddresses(HOUSES);
const readAddresses = async (name) => packed[name] ?? {};

test('the other value of a disagreement goes under a sign after the fact', () => {
  expect(storyPieces('It stands at 527 m (or 529 m) above the sea.')).toEqual([
    { text: 'It stands at 527 m', sign: 'other', other: '529 m', several: false, after: '' },
    { text: ' above the sea.', sign: null },
  ]);
  expect(storyPieces('1911-ben (vagy 1912-ben) kezdett épülni (vagy nem).')).toEqual([
    { text: '1911-ben', sign: 'other', other: '1912-ben', several: false, after: '' },
    { text: ' kezdett épülni', sign: 'other', other: 'nem', several: false, after: '.' },
  ]);
  expect(storyPieces('Built in 1906–09 (or 1904–09, or 1907).')[0]).toMatchObject({ other: '1904–09, or 1907', several: true });
  // Other brackets stay plain.
  const plain = 'The Istenszeme (Eye of God) inn, or so they say.';
  expect(storyPieces(plain)).toEqual([{ text: plain, sign: null }]);
  expect(storyPieces('')).toEqual([]);
  expect(storyPieces(undefined)).toEqual([]);
});

test('a fact to be checked gets a sign instead of the words, in either language', () => {
  // The punctuation right after a mark stays with the sign, so an open note never comes before it.
  expect(storyPieces('It was built in 1924 (to be checked).')).toEqual([{ text: 'It was built in 1924', sign: 'check', after: '.' }]);
  expect(storyPieces('1924-ben (ellenőrizendő) épült, 1930-ban (vagy 1931-ben) bővítették.')).toEqual([
    { text: '1924-ben', sign: 'check', after: '' },
    { text: ' épült, 1930-ban', sign: 'other', other: '1931-ben', several: false, after: '' },
    { text: ' bővítették.', sign: null },
  ]);
  // Only the exact mark: a longer bracket that merely mentions checking stays plain.
  const plain = 'The gate (checked every night) is closed.';
  expect(storyPieces(plain)).toEqual([{ text: plain, sign: null }]);
  // A disagreement already has its sign, and a mark with nothing before it is dropped.
  expect(storyPieces('In 1850 (or 1852) (to be checked).').map(({ sign }) => sign)).toEqual(['other', null]);
  expect(storyPieces('(to be checked) Then.')).toEqual([{ text: ' Then.', sign: null }]);
});

test('the card shows the text without the brackets, and the voice reads the other values', () => {
  for (const text of ['A (to be checked), B (or C) D (ellenőrizendő).', 'In 1850 (or 1852) (to be checked).', 'Plain.']) {
    expect(storyPieces(text).map(({ text: piece, after = '' }) => piece + after).join('')).toBe(withoutMarks(text));
  }
  const text = 'It fell on 19 June 1927 (to be checked), in a storm (or in the rain).';
  expect(withoutMarks(text)).toBe('It fell on 19 June 1927, in a storm.');
  expect(withoutChecks(text)).toBe('It fell on 19 June 1927, in a storm (or in the rain).');
  expect(withoutChecks(undefined)).toBe(undefined);
});

test('the sign keeps the last word on its line', () => {
  expect(lastWord('fell on 19 June 1927')).toEqual(['fell on 19 June ', '1927']);
  expect(lastWord('(or 1904–09, or 1907)')).toEqual(['(or 1904–09, or ', '1907)']);
  expect(lastWord('1924-ben')).toEqual(['', '1924-ben']);
});

test('districts come from Budapest postcodes', () => {
  expect(districtOf('1016')).toBe(1);
  expect(districtOf('1123')).toBe(12);
  expect(districtOf('1239')).toBe(23);
  expect(districtOf('1241')).toBeNull();
  expect(districtOf('2000')).toBeNull();
  expect(districtOf(null)).toBeNull();
  expect([1, 4, 9, 11, 12, 14, 19, 23].map(roman)).toEqual(['I', 'IV', 'IX', 'XI', 'XII', 'XIV', 'XIX', 'XXIII']);
});

test('the nearest house counts only within the limit', async () => {
  const houses = await readAllHouses(readAddresses);
  expect(houses).toHaveLength(4);
  expect(nearestHouse(houses, corner().location.coordinates, 60)?.number).toBe('1');
  expect(nearestHouse(houses, [19.05, 47.51], 60)).toBeNull();
  // The district of a lonely hilltop comes from all houses around it, only when they agree.
  expect(districtAround(houses, [19.0345, 47.4915])).toBe(12);
  expect(districtAround(houses, [19.0322, 47.4945])).toBeNull();
});

test('places get the address of their file, or the nearest house, and a district', async () => {
  const houses = await readAllHouses(readAddresses);
  const addressed = { ...square(), location: { type: 'Point', coordinates: [19.0311, 47.4976] } };
  const { format, places } = buildPlaces(
    [
      { name: 'one', stops: [corner(), addressed, church()], addresses: { 'test-square': '1016 Budapest, Próba u. 3' } },
      { name: 'two', stops: [corner()], addresses: {} },
    ],
    houses,
  );
  expect(format).toBe('storywatch.places');
  expect(places.map(({ id, file, street, number, near, district }) => [id, file, street, number, near, district])).toEqual([
    ['test-corner', 'one', 'Próba utca', '1', true, 1],
    ['test-square', 'one', 'Próba utca', '3', false, 1],
    ['test-church', 'one', 'Teszt tér', '2', true, 12],
  ]);
  expect(places[0]).toMatchObject({ title: { en: 'Test corner', hu: 'Próba corner' }, category: 'residential', draft: true });
  expect(addressesIn(JSON.stringify(walkFile({ stops: [{ ...corner(), address: 'Próba utca 1' }] })))).toEqual({ 'test-corner': 'Próba utca 1' });
  expect(addressesIn('{ not json')).toEqual({});
});

test('places carry the place in words, the street alone and the guess', async () => {
  const words = { en: 'over the made-up river', hu: 'a kitalált folyó fölött' };
  const { location, ...unplaced } = square();
  const stops = [{ ...corner(), place: words }, { ...unplaced, address: '1016 Próba utca 99' }, { ...church(), address: 'Teszt tér' }];
  const text = JSON.stringify(walkFile({ stops }));
  expect(placeWordsIn(text)).toEqual({ 'test-corner': words });
  const { places: list, pins, files } = await buildCatalogue([{ name: 'a-walk', text }], readAddresses);
  const [bridge, guessed, onSquare] = list.places;
  expect(bridge).toMatchObject({ place: words, street: 'Próba utca', near: true });
  expect(bridge).not.toHaveProperty('guess');
  expect(guessed).toMatchObject({ street: 'Próba utca', number: '99', near: false, guess: 'street', district: 1 });
  expect(onSquare).toMatchObject({ street: 'Teszt tér', number: '', near: false });
  expect(onSquare).not.toHaveProperty('guess');
  expect(pins).toEqual(['test-square (a-walk): house not found, so the pin is a guess, in the middle of Próba utca']);
  expect(JSON.stringify(files)).not.toContain('made-up river');

  // Shown: the own address, then the words, then the house it is near.
  const show = (place, language) => whereIs(place, strings[language], language);
  expect([bridge, guessed, onSquare].map((place) => show(place, 'en'))).toEqual(['over the made-up river', 'Próba utca 99', 'Teszt tér']);
  expect(show(bridge, 'hu')).toBe('a kitalált folyó fölött');
  expect(show({ street: 'Próba utca', number: '1', near: true }, 'en')).toBe('near Próba utca 1');
  expect(show({}, 'en')).toBeNull();
  expect(show(null, 'en')).toBeNull();
  expect(matchEntries([{ ...bridge, titles: bridge.title }], 'folyo')).toHaveLength(1);

  const table = placesList({ places: list, index: { files: [] }, lookedAt: [], leftOut: [], today: new Date(2026, 11, 21) });
  expect(table).toContain('| over the made-up river |');
  expect(table).toContain('| Próba utca 99 (guess) |');
  expect(table).toContain('| Teszt tér |');
});

test('the catalogue build writes the places too', async () => {
  const { places } = await buildCatalogue(
    [
      { name: 'a-walk', text: JSON.stringify(walkFile()) },
      { name: 'places', text: JSON.stringify(walkFile({ id: 'other' })) },
    ],
    readAddresses,
  );
  expect(places.places.map(({ id }) => id)).toEqual(['test-corner', 'test-square']);
});

// A library as the store keeps it: one walk of the person's, and a made-up sample.
const record = (stop, overrides = {}) => ({ id: stop.id, base: stop, overrides, suggested: false });
const ownStop = { ...church(), id: 'test-own', story: { en: { ...church().story.en, title: 'My own place' } } };
const library = {
  walks: [
    { id: 'mine', stopIds: ['test-corner', 'test-own'], illustrative: false },
    { id: 'sample', stopIds: ['test-sample'], illustrative: true },
  ],
  stops: [
    record(corner(), { story: { en: { title: 'Edited corner' } }, reviewStatus: 'reviewed' }),
    record(ownStop),
    record({ ...square(), id: 'test-sample' }),
  ],
};
const places = [
  { id: 'test-church', file: 'one', title: { en: 'Test church', hu: 'Próba templom' }, category: 'church', coordinates: [19.0345, 47.4958], draft: true, street: 'Teszt tér', number: '2', near: true, district: 12 },
  { id: 'test-corner', file: 'one', title: { en: 'Test corner', hu: 'Próba sarok' }, category: 'residential', coordinates: [19.0301, 47.4982], draft: true, street: 'Próba utca', number: '1', near: true, district: 1 },
  { id: 'test-square', file: 'two', title: { en: 'Test square' }, category: 'square', coordinates: [19.0322, 47.4969], draft: true, street: 'Próba utca', number: '11', near: false, district: 1 },
];

test('the list for checking has contents, a table per district, the walks and what was looked at', () => {
  const index = { files: [{ name: 'one', kind: 'walk', title: { en: 'Test walk', hu: 'Próbaséta' }, stops: 2 }, { name: 'two', kind: 'stops', stops: 1 }] };
  const candidates = '# Places\n\n### Looked at but not written\n\n- **Test villa (XII):** no second source.\n\n## Later\n\n- not this\n';
  const list = placesList({
    places: { places: [...places, { ...places[2], id: 'test-far', title: { hu: 'Messzi' }, street: undefined, district: null, draft: false }] },
    index,
    lookedAt: lookedAtIn(candidates.replace(/\n/g, '\r\n')),
    leftOut: [
      { name: 'made-up', stops: stopsIn(JSON.stringify(walkFile())), reasons: ['made-up content (illustrative: true)'] },
      { name: 'broken', stops: stopsIn('{ not json'), reasons: ['unreadable'] },
    ],
    today: new Date(2026, 11, 17),
  });
  expect(list).not.toMatch(/[^\r]\n/); // Windows line endings, like the other files
  const lines = list.split('\r\n');
  expect(lines).toContain('Made on 17 December 2026 by `npm run build-catalogue`, from the list the app itself uses (public/catalogue/places.json): 4 places. Do not edit it by hand: the next build writes it again.');
  expect(lines).toContain('- [District I (I. kerület)](#district-1): 2 places');
  expect(lines).toContain('  - Streets: Próba utca');
  expect(lines).toContain('- [District XII (XII. kerület)](#district-12): 1 place');
  expect(lines).toContain('- [No district](#no-district): 1 place');
  expect(lines).toContain('  - Without an address: 1');
  expect(lines).toContain('<a id="district-12"></a>');
  // By district, then street and house number.
  const rows = lines.filter((line) => line.startsWith('| ') && !line.startsWith('| Address'));
  expect(rows).toEqual([
    '| near Próba utca 1 | Test corner | Próba sarok | Residential building, draft | 47.49820, 19.03010 |',
    '| Próba utca 11 | Test square |  | Square, draft | 47.49690, 19.03220 |',
    '| near Teszt tér 2 | Test church | Próba templom | Church, draft | 47.49580, 19.03450 |',
    '| (none found) |  | Messzi | Square | 47.49690, 19.03220 |',
  ]);
  expect(lines).toContain('- Test walk (Próbaséta), 2 stops');
  expect(lines).toContain('- Test villa (XII): no second source.');
  expect(lines).not.toContain('- not this');
  expect(lines).toContain('- Test corner: written, but left out of the app: made-up content (illustrative: true)');
  expect(lines).toContain('- The draft broken: written, but left out of the app: unreadable');
});

test('the list shows edited titles, then the own stops, never made-up ones', () => {
  const entries = sortEntries(placeEntries(places, library), 'en');
  expect(entries.map(({ id }) => id)).toEqual(['test-corner', 'test-square', 'test-church', 'test-own']);
  // A stop in the library shows as the person has it, not as the list of the app has it.
  expect(titleOf(entries[0], 'hu')).toEqual({ text: 'Próba corner', language: 'hu' });
  // A story without the wanted language shows another one, with its language.
  expect(titleOf(entries[1], 'hu')).toEqual({ text: 'Test square', language: 'en' });
  expect(titleOf(entries[0], 'en').text).toBe('Edited corner');
  expect(entries[0].draft).toBe(false);
  expect(entries[3]).toMatchObject({ mine: true, file: null, district: null });
  expect(groupByDistrict(entries).map(({ district, mine, entries: inGroup }) => [district, mine, inGroup.length])).toEqual([
    [1, false, 2],
    [12, false, 1],
    [null, true, 1],
  ]);
});

test('a search matches word starts in titles and addresses, without accents', () => {
  const entries = placeEntries(places, library);
  const ids = (query) => matchEntries(entries, query).map(({ id }) => id);
  expect(ids('')).toHaveLength(4);
  expect(ids('proba u. 1')).toEqual(['test-corner', 'test-square']);
  expect(ids('Próba utca 11')).toEqual(['test-square']);
  expect(ids('templom')).toEqual(['test-church']);
  expect(ids('TESZT TÉR')).toEqual(['test-church']);
  expect(ids('own')).toEqual(['test-own']);
  expect(ids('orner')).toEqual([]);
  // A district named in the search keeps only its stops, and its numeral is not a word of the title.
  expect(ids('XII. kerület')).toEqual(['test-church']);
  expect(ids('12. ker')).toEqual(['test-church']);
  expect(ids('District I')).toEqual(['test-corner', 'test-square']);
  expect(ids('I. kerület próba')).toEqual(['test-corner', 'test-square']);
  // The last word may still be being typed, so "u" is not yet read as "utca"; "u." is.
  const onAttila = [{ ...entries[0], titles: { hu: 'Attila út 10' } }];
  expect(matchEntries(onAttila, 'attila u')).toHaveLength(1);
  expect(matchEntries(onAttila, 'attila u.')).toHaveLength(0);
});

test('an address typed in is found in the list of the app, and the stops around it', async () => {
  const { address: found, street, streets } = await lookUpTyped('Próba utca 3', readAddresses);
  expect(found).toEqual({ coordinates: [19.031, 47.4975], label: 'Próba utca 3, 1016' });
  expect([street, streets]).toEqual([null, []]);
  expect((await lookUpTyped('Nincs utca 4', readAddresses)).address).toBeNull();
  const offline = async () => Promise.reject(new Error('offline'));
  expect(await lookUpTyped('Próba utca 3', offline)).toEqual({ address: null, street: null, streets: [] });
  const near = entriesNear(placeEntries(places, library), found.coordinates, 250);
  expect(near.map(({ id, meters }) => [id, meters])).toEqual([
    ['test-corner', 103],
    ['test-square', 112],
  ]);
});

test('a street typed without a number lists the stops on it, then those beside it; part of a name suggests streets', async () => {
  const { street } = await lookUpTyped('proba u.', readAddresses);
  expect(street).toMatchObject({ key: 'proba utca', name: 'Próba utca', districts: [1] });
  const entries = placeEntries(places, library);
  // The square has its own address there; the corner is only near house 1, 8 m away.
  expect(entriesOnStreet(entries, street).map(({ id, meters }) => [id, meters])).toEqual([
    ['test-square', undefined],
    ['test-corner', 8],
  ]);
  const names = async (query) => (await lookUpTyped(query, readAddresses)).streets.map(({ name }) => name);
  expect(await names('Prób')).toEqual(['Próba utca']);
  expect(await names('proba ut')).toEqual(['Próba utca']);
  expect(await names('ekez')).toEqual(['Ékezet köz']);
  expect((await lookUpTyped('ekez', readAddresses)).streets[0].districts).toEqual([]); // no postcode
  expect(await names('pr')).toEqual([]); // too short to suggest
  expect(await names('Nincs')).toEqual([]);
});

test('the filter hides kinds of place, drafts or checked stops; the nearest come first when asked', () => {
  const entries = placeEntries(places, library);
  const ids = (choice) => filterEntries(entries, choice).map(({ id }) => id);
  expect(ids()).toEqual(['test-church', 'test-corner', 'test-square', 'test-own']);
  expect(ids({ kinds: ['church', 'square'] })).toEqual(['test-church', 'test-square', 'test-own']);
  expect(ids({ states: ['checked'] })).toEqual(['test-corner']); // marked as checked in the library
  expect(ids({ kinds: ['residential'], states: ['draft'] })).toEqual([]);
  const sorted = byDistance(entries, corner().location.coordinates);
  expect(sorted.map(({ id }) => id)).toEqual(['test-corner', 'test-square', 'test-church', 'test-own']);
  expect(sorted[0].meters).toBe(0);
  expect(sorted[1].meters).toBeLessThan(sorted[2].meters);
});
