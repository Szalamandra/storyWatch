import { expect, test } from 'vitest';
import { packAddresses, readAllHouses } from '../../src/formats/address.js';
import { strings } from '../../src/i18n/strings.js';
import { addressNear, addressOf, streetAndNumber } from '../../src/library/stopAddress.js';
import { describeWalk } from '../../src/library/walkDescription.js';
import { church, corner, park, square } from '../fixtures/walks.js';

// A made-up address list and list of places. Every street and house is invented; the points sit near the fixtures.
const packed = packAddresses([
  { name: 'Próba utca', postcode: '1016', number: '1', coordinates: [19.0302, 47.4982] }, // 8 m from the corner
  { name: 'Teszt tér', postcode: '1122', number: '2', coordinates: [19.0345, 47.4962] }, // 45 m from the church
]);
const houses = () => readAllHouses(async (name) => packed[name] ?? {});
const places = async () => [
  { id: 'test-square', street: 'Próba utca', number: '3', near: false, district: 1 },
  { id: 'test-park', district: 12 }, // a place of the app with no house close by
];

test("a stop of the app has the address of the app's list, another stop the nearest house", async () => {
  expect(await addressOf(square(), { places, houses })).toEqual({ street: 'Próba utca', number: '3', near: false, district: 1 });
  const park12 = await addressOf(park(), { places, houses });
  expect(park12.district).toBe(12);
  expect(streetAndNumber(park12)).toBeNull();
  expect(await addressOf(corner(), { places, houses })).toEqual({ street: 'Próba utca', number: '1', near: true, district: 1 });
  expect(await addressNear([19.05, 47.51], houses)).toBeNull();
});

// A made-up style, named in the church's text.
const styles = [
  {
    id: 'test-baroque',
    names: { en: ['baroque'], hu: ['barokk*'] },
    text: { en: { title: 'Baroque' }, hu: { title: 'Barokk' } },
  },
];
// Made-up areas of the area guide, in the order of the walk.
const areas = [
  { text: { en: { title: 'Test quarter' }, hu: { title: 'Próbanegyed' } } },
  { text: { en: { title: 'Made-up hill' }, hu: { title: 'Kitalált-hegy' } } },
];
const baroqueChurch = () => {
  const stop = church();
  stop.story.en.whatToLookFor = 'A made-up baroque door.';
  stop.story.hu.whatToLookFor = 'Kitalált barokk kapu.';
  return stop;
};
const line = { type: 'LineString', coordinates: [[19.03, 47.498], [19.04, 47.498]] }; // about 750 m

test('a planned loop is described from its route, districts, areas, start, kinds of stop, styles and drafts', () => {
  const walk = {
    shape: 'loop',
    start: { coordinates: [19.0302, 47.4982] },
    route: { geometry: line, climb: 12, isCalculated: true },
    stops: [corner(), baroqueChurch(), square()],
  };
  const near = { street: 'Próba utca', number: '1', near: true, district: 1 };
  const facts = { addresses: [near, null, { street: 'Teszt tér', number: '2', near: false, district: 12 }], startAddress: near, areas, styles };

  expect(describeWalk(walk, facts, 'en')).toBe(
    'The walk is 0.8 km long, with 12 m uphill, and takes about 26 min with the stops. In Districts I and XII. ' +
      'Areas: Test quarter and Made-up hill. Start and end: near Próba utca 1. On the way: a residential building, a church and a square. ' +
      'Styles named in the stops: Baroque. All the stops are drafts, not checked yet.',
  );
  expect(describeWalk(walk, facts, 'hu')).toBe(
    'A séta 0,8 km hosszú, 12 m emelkedővel; a megállókkal együtt körülbelül 26 perc. Kerületek: I. és XII. ' +
      'Városrészek: Próbanegyed és Kitalált-hegy. Kezdete és vége: Próba utca 1 közelében. Útközben: egy lakóépület, egy templom és egy tér. ' +
      'A megállók szövegében említett stílusok: barokk. Mindegyik megálló vázlat, még nincs ellenőrizve.',
  );
});

test('a walk one way starts at its first stop and ends at its last; nothing unknown is said', () => {
  const checked = { ...corner(), reviewStatus: 'reviewed' };
  const walk = { shape: 'point-to-point', route: { geometry: line }, stops: [checked, square(), square()] };
  const addresses = [
    { street: 'Próba utca', number: '1', near: false, district: 1 },
    null,
    { street: 'Próba utca', number: '3', near: false, district: 1 },
  ];
  const english = describeWalk(walk, { addresses, styles }, 'en');
  expect(english).toContain('In District I. Start: Próba utca 1. End: Próba utca 3.');
  expect(english).toContain('On the way: a residential building and 2 squares.');
  expect(english).toContain('2 of the 3 stops are drafts, not checked yet.');
  expect(english).not.toContain('Styles');
  expect(english).not.toContain('uphill');
  const hungarian = describeWalk(walk, { addresses, styles }, 'hu');
  expect(hungarian).toContain('Kerület: I. Kezdete: Próba utca 1. Vége: Próba utca 3.');
  expect(hungarian).toContain('Útközben: egy lakóépület és 2 tér.');
  expect(hungarian).toContain('A megállók közül 2 vázlat, még nincs ellenőrizve.');

  // Without a route there is no honest length, and without addresses no districts or ends.
  const bare = describeWalk({ shape: 'point-to-point', stops: [checked] }, { addresses: [null] }, 'en');
  expect(bare).toBe('About 5 min at the stops. On the way: a residential building.');
});

test('durations read as hours and minutes in both languages', () => {
  const { en, hu } = { en: strings.en.walkDescription, hu: strings.hu.walkDescription };
  expect([45, 60, 85].map(en.duration)).toEqual(['45 min', '1 h', '1 h 25 min']);
  expect([45, 120, 85].map(hu.duration)).toEqual(['45 perc', '2 óra', '1 óra 25 perc']);
  expect(en.drafts(1, 1)).toBe('The stop is a draft, not checked yet.');
  expect(en.drafts(1, 4)).toBe('1 of the 4 stops is a draft, not checked yet.');
});
