import { expect, test } from 'vitest';
import { buildCatalogue } from '../../scripts/catalogue.js';
import { addressesIn, buildPlaces, districtAround, districtOf, nearestHouse, readAllHouses } from '../../scripts/places.js';
import { splitUncertain } from '../../src/components/uncertain.js';
import { packAddresses } from '../../src/formats/address.js';
import {
  entriesNear,
  findTypedAddress,
  groupByDistrict,
  matchEntries,
  placeEntries,
  roman,
  sortEntries,
  titleOf,
} from '../../src/library/places.js';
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

test('the other value of a disagreement is cut out, so it can be shown in italics', () => {
  expect(splitUncertain('It stands at 527 m (or 529 m) above the sea.')).toEqual([
    { text: 'It stands at 527 m ', uncertain: false },
    { text: '(or 529 m)', uncertain: true },
    { text: ' above the sea.', uncertain: false },
  ]);
  expect(splitUncertain('1911-ben (vagy 1912-ben) kezdett épülni (vagy nem).').filter(({ uncertain }) => uncertain)).toEqual([
    { text: '(vagy 1912-ben)', uncertain: true },
    { text: '(vagy nem)', uncertain: true },
  ]);
  // Other brackets stay plain, and the parts always join back into the text.
  const plain = 'The Istenszeme (Eye of God) inn, or so they say.';
  expect(splitUncertain(plain)).toEqual([{ text: plain, uncertain: false }]);
  const mixed = 'A (or B), C (vagy D)';
  expect(splitUncertain(mixed).map(({ text }) => text).join('')).toBe(mixed);
  expect(splitUncertain('')).toEqual([]);
  expect(splitUncertain(undefined)).toEqual([]);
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
});

test('an address typed in is found in the list of the app, and the stops around it', async () => {
  const found = await findTypedAddress('Próba utca 3', readAddresses);
  expect(found).toEqual({ coordinates: [19.031, 47.4975], label: 'Próba utca 3, 1016' });
  expect(await findTypedAddress('Próba utca', readAddresses)).toBeNull();
  expect(await findTypedAddress('Nincs utca 4', readAddresses)).toBeNull();
  expect(await findTypedAddress('Próba utca 3', async () => Promise.reject(new Error('offline')))).toBeNull();
  const near = entriesNear(placeEntries(places, library), found.coordinates, 250);
  expect(near.map(({ id, meters }) => [id, meters])).toEqual([
    ['test-corner', 103],
    ['test-square', 112],
  ]);
});
