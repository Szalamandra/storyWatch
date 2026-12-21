// Addresses instead of coordinates in walk and stops files.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { findAddress, fits, housesOf, middleOfStreet, packAddresses, readAddress, readStreet, streetKey } from '../../src/formats/address.js';
import { placeAddresses } from '../../src/formats/placeAddresses.js';
import { readStops, readWalk } from '../../src/formats/walk.js';
import { planImport } from '../../src/library/importPlan.js';
import { openLibraryStore } from '../../src/library/libraryStore.js';
import { corner, square, walkFile } from '../fixtures/walks.js';

const realList = (name) => JSON.parse(readFileSync(new URL(`../../public/addresses/${name}.json`, import.meta.url), 'utf8'));

// Made-up houses, packed and read back as the app reads them.
const madeUp = packAddresses([
  { name: 'Próba utca', postcode: '1016', number: '1', coordinates: [19.03, 47.49] },
  { name: 'Próba utca', postcode: '1016', number: '42-46', coordinates: [19.031, 47.491] },
  { name: 'Próba utca', postcode: '1016', number: '8a', coordinates: [19.032, 47.492] },
  { name: 'Próba utca', postcode: '1016', number: '3;5', coordinates: [19.0305, 47.4905] },
  { name: 'Próba utca', postcode: '1118', number: '7', coordinates: [19.01, 47.46] },
  { name: 'Próba utca', postcode: '1016', number: '7', coordinates: [19.0306, 47.4906] },
]);
const load = async (name) => madeUp[name] ?? {};
const find = (text) => {
  const wanted = readAddress(text);
  const key = streetKey(wanted.street);
  return findAddress(housesOf(madeUp.p, key), wanted);
};

test('addresses are read in their usual forms', () => {
  expect(readAddress('Tigris utca 42')).toEqual({ postcode: null, street: 'Tigris utca', number: '42' });
  expect(readAddress('1016 Budapest, Tigris u. 42.')).toEqual({ postcode: '1016', street: 'Tigris u.', number: '42' });
  expect(readAddress('Tigris utca 42, 1016 Budapest')).toMatchObject({ postcode: '1016', number: '42' });
  expect(readAddress('Budapest I., Tigris utca 8 / a')).toMatchObject({ street: 'Tigris utca', number: '8/a' });
  expect(readAddress('I. kerület, Tigris utca 8 b')).toMatchObject({ street: 'Tigris utca', number: '8/b' });
  // A street named after a number keeps it.
  expect(readAddress('Budapest, XVI. utca 5')).toMatchObject({ street: 'XVI. utca', number: '5' });
  expect(readAddress('Tigris utca')).toBeNull();
  expect(readAddress('42')).toBeNull();
  expect(streetKey('Tigris u.')).toBe(streetKey('tigris  utca'));
  expect(streetKey('Krisztina krt.')).toBe(streetKey('Krisztina körút'));
});

test('house numbers fit exactly, in a range on the same side, or in a list', () => {
  expect(fits('42', '42')).toBe('exact');
  expect(fits('42-46', '44')).toBe('range');
  expect(fits('42-46', '43')).toBeNull();
  expect(fits('41-44', '43')).toBe('range');
  expect(fits('3;5', '5')).toBe('exact');
  expect(fits('8a', '8/A')).toBe('exact');
  expect(fits('8', '8a')).toBeNull();
});

test('an address is found, or the problem is named', () => {
  expect(find('Próba utca 44')).toEqual({ found: { coordinates: [19.031, 47.491], label: 'Próba utca 42-46, 1016' } });
  expect(find('proba utca 8/a').found.label).toBe('Próba utca 8a, 1016');
  // Only 8a is known: 8/b is not taken for it.
  expect(find('Próba utca 8/b')).toEqual({ problem: 'addressNotFound' });
  // 1/c is not known, but 1 is, and the label says so.
  expect(find('Próba utca 1/c').found.label).toBe('Próba utca 1, 1016');
  expect(find('Próba utca 99')).toEqual({ problem: 'addressNotFound' });
  expect(find('Próba utca 7')).toEqual({ problem: 'addressInSeveralPlaces', values: { postcodes: '1016, 1118' } });
  expect(find('1118 Próba utca 7').found.coordinates).toEqual([19.01, 47.46]);
});

test('real addresses from the list that comes with the app', () => {
  const look = (text) => {
    const wanted = readAddress(text);
    const key = streetKey(wanted.street);
    return findAddress(housesOf(realList(key[0]), key), wanted).found?.label;
  };
  expect(look('Attila út 127')).toBe('Attila út 127, 1012');
  expect(look('Lisznyai utca 11')).toBe('Lisznyai utca 11, 1016');
  expect(look('Tigris utca 42')).toBe('Tigris utca 42-46, 1016');
});

const withAddress = (address, more = {}) => {
  const { location, ...stop } = square();
  return { ...stop, address, ...more };
};
const read = (stops) => readWalk(JSON.stringify(walkFile({ stops })));

test('a stop with only an address gets its coordinates before the import', async () => {
  const result = await placeAddresses(read([corner(), withAddress('Próba utca 44')]), load);
  const placed = result.file.walk.stops[1];
  expect(placed.location).toEqual({ type: 'Point', coordinates: [19.031, 47.491] });
  expect(placed).not.toHaveProperty('address');
  expect(result.warnings).toContainEqual({
    path: ['walk', 'stops', 1, 'address'],
    code: 'placedByAddress',
    values: { label: 'Próba utca 42-46, 1016' },
  });
});

test('an address that is not found refuses the file and names the stop', async () => {
  const result = await placeAddresses(read([corner(), withAddress('Próba utca 99')]), load);
  expect(result.file).toBeNull();
  expect(result.problems).toEqual([{ path: ['walk', 'stops', 1, 'address'], code: 'addressNotFound' }]);
  expect(read([corner(), withAddress(undefined)]).problems).toEqual([{ path: ['walk', 'stops', 1, 'location'], code: 'noPlace' }]);
});

test('coordinates win over an address, which only checks them', async () => {
  const far = await placeAddresses(read([{ ...corner(), address: 'Próba utca 1' }]), load);
  expect(far.file.walk.stops[0].location.coordinates).toEqual(corner().location.coordinates);
  expect(far.warnings).toContainEqual(expect.objectContaining({ code: 'farFromAddress', values: expect.objectContaining({ label: 'Próba utca 1, 1016' }) }));
  const unknown = await placeAddresses(read([{ ...corner(), address: 'Próba utca 99' }]), load);
  expect(unknown.file).not.toBeNull();
  expect(unknown.warnings).toContainEqual(expect.objectContaining({ code: 'addressNotFound' }));
});

test('a street or square is read without a house number', () => {
  expect(readStreet('Tigris utca')).toEqual({ postcode: null, street: 'Tigris utca' });
  expect(readStreet('1013 Döbrentei tér')).toEqual({ postcode: '1013', street: 'Döbrentei tér' });
  expect(readStreet('1013 Budapest, Döbrentei tér')).toEqual({ postcode: '1013', street: 'Döbrentei tér' });
  expect(readStreet('Tigris utca 42')).toBeNull();
  expect(readStreet('Budapest')).toBeNull();
});

test('the middle of a street is one of its houses, the middle of a square is not', () => {
  const house = (name, postcode, number, coordinates) => ({ name, postcode, number, coordinates });
  const street = [
    house('Próba utca', '1016', '1', [19.03, 47.49]),
    house('Próba utca', '1016', '5', [19.0312, 47.4911]),
    house('Próba utca', '1016', '9', [19.032, 47.492]),
  ];
  expect(middleOfStreet(street, { postcode: null })).toEqual({ found: { coordinates: [19.0312, 47.4911], label: 'Próba utca' } });
  const square = [house('Teszt tér', '1013', '1', [19.04, 47.49]), house('Teszt tér', '1013', '2', [19.042, 47.492])];
  expect(middleOfStreet(square, { postcode: null }).found.coordinates).toEqual([19.041, 47.491]);
  // The same name in two districts needs a postcode.
  const twice = [...street, house('Próba utca', '1118', '7', [19.01, 47.46])];
  expect(middleOfStreet(twice, { postcode: null })).toEqual({ problem: 'addressInSeveralPlaces', values: { postcodes: '1016, 1118' } });
  expect(middleOfStreet(twice, { postcode: '1118' }).found.coordinates).toEqual([19.01, 47.46]);
  expect(middleOfStreet([], { postcode: null })).toEqual({ problem: 'addressNotFound' });
});

test('only the build puts a stop in the middle of its street, and says that it is a guess', async () => {
  for (const address of ['1016 Próba utca 99', '1016 Próba utca']) {
    const file = () => read([corner(), withAddress(address)]);
    const built = await placeAddresses(file(), load, { guessStreets: true });
    expect(built.guesses).toEqual({ 'test-square': 'street' });
    expect(built.file.walk.stops[1].location.coordinates).toEqual([19.031, 47.491]);
    expect(built.warnings).toContainEqual({ path: ['walk', 'stops', 1, 'address'], code: 'placedByStreet', values: { label: 'Próba utca' } });
    // The library could not remember the guess, so the import in the app refuses the file.
    expect((await placeAddresses(file(), load)).file).toBeNull();
  }
  // An unknown street, or one in several districts, is still a problem.
  expect((await placeAddresses(read([withAddress('Nincs utca 1')]), load, { guessStreets: true })).problems[0].code).toBe('addressNotFound');
  expect((await placeAddresses(read([withAddress('Próba utca')]), load, { guessStreets: true })).problems[0].code).toBe('addressInSeveralPlaces');
  // With coordinates, a street alone is enough and nothing is a guess.
  const known = await placeAddresses(read([{ ...corner(), address: 'Próba utca' }]), load, { guessStreets: true });
  expect(known.guesses).toEqual({});
  expect(known.warnings.map(({ code }) => code)).toEqual(['noSources']); // of the fixture, nothing about the address
});

test('the place in words and the guess mark never reach the library', async () => {
  const file = read([{ ...corner(), place: { en: 'over the made-up river', hu: 'a kitalált folyó fölött' }, guess: true }]);
  expect(file.warnings.map(({ code }) => code)).not.toContain('unknownField');
  const result = await placeAddresses(file, load);
  expect(result.guesses).toEqual({ 'test-corner': 'place' });
  const { address, place, guess, ...plain } = read([corner()]).file.walk.stops[0];
  expect(result.file.walk.stops[0]).toEqual(plain);
  expect(result.file.walk.stops[0]).not.toHaveProperty('place');
  expect(result.file.walk.stops[0]).not.toHaveProperty('guess');
});

test('stops files work the same, and a missing address list is said plainly', async () => {
  const text = JSON.stringify({ format: 'storywatch.stops', schemaVersion: 1, illustrative: false, stops: [withAddress('Próba utca 3')] });
  const result = await placeAddresses(readStops(text), load);
  expect(result.file.stops[0].location.coordinates).toEqual([19.0305, 47.4905]);
  const offline = await placeAddresses(readStops(text), async () => {
    throw new Error('offline');
  });
  expect(offline).toMatchObject({ file: null, problems: [{ code: 'noAddressList' }] });
});

test('importing the same file again changes nothing', async () => {
  const store = await openLibraryStore('address-1');
  const file = async () => (await placeAddresses(read([corner(), withAddress('Próba utca 44')]), load)).file;
  await store.saveImport(planImport(await file(), await store.read()));
  const again = planImport(await file(), await store.read());
  expect(again.stopPlans.map(({ change }) => change)).toEqual(['identical', 'identical']);
  expect(again.status).toBe('identical');
});
