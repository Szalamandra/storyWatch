import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compareWithPlaces } from '../../scripts/catalogue.js';
import { readAreas } from '../../src/formats/areas.js';
import { areasOf } from '../../src/library/areas.js';

// Made-up areas in a row, each with stops of the app about 750 m from the next area.
const source = { id: 's1', title: 'A made-up source', url: 'https://example.org/area', language: 'en', accessedOn: '2026-01-01' };
const texts = (title, more) => ({ title, history: 'Made up.', architecture: 'Made up.', ...more });
const made = (id, stops, more = {}) => ({
  id,
  reviewStatus: 'draft',
  stops,
  text: { en: texts(`Area ${id}`), hu: texts(`${id} negyed`) },
  sources: [source],
  ...more,
});
const file = (areas) => JSON.stringify({ format: 'storywatch.areas', schemaVersion: 1, areas });
const codes = (text) => readAreas(text).problems.map(({ path, code }) => `${path.join('.')} ${code}`);

test('an area guide is checked like a walk file', () => {
  expect(readAreas(file([made('north', ['a', 'b']), made('south', ['c'])])).problems).toEqual([]);
  expect(codes(file([made('north', ['a', 'b']), made('south', ['b'])]))).toEqual(['areas.1.stops.0 stopInTwoAreas']);
  expect(codes(file([made('north', ['a']), made('north', ['b'])]))).toEqual(['areas.1.id duplicateId']);
  expect(codes(JSON.stringify({ format: 'storywatch.styles' }))).toEqual([' notAreas']);

  const oneLanguage = { en: texts('North', { lookOutFor: 'A made-up door.' }), hu: texts('Észak') };
  expect(codes(file([made('north', ['a'], { text: oneLanguage })]))).toEqual(['areas.0.text.hu.lookOutFor missing']);
  const long = { en: texts('North', { history: 'x'.repeat(601) }), hu: texts('Észak') };
  expect(codes(file([made('north', ['a'], { text: long })]))).toEqual(['areas.0.text.en.history tooLong']);
});

const at = (id, lng) => ({ id, coordinates: [lng, 47.5] });
const stop = (id, lng = 0) => ({ id, location: { type: 'Point', coordinates: [lng, 47.5] } });
const [one, two, three, four] = [made('one', ['a1', 'a2']), made('two', ['b1', 'b2']), made('three', ['c1']), made('four', ['d1', 'd2'])];
const guide = [one, two, three, four];
const places = [at('a1', 19), at('a2', 19.001), at('b1', 19.01), at('b2', 19.011), at('c1', 19.02), at('d1', 19.03), at('d2', 19.031), at('alone', 19.001)];
const ids = ({ named, told }) => [named, told].map((areas) => areas.map(({ id }) => id));

test('the areas of a walk come in the order of its stops, and the three with the most stops are told', () => {
  expect(ids(areasOf([stop('b1'), stop('a1'), stop('b2')], guide, places))).toEqual([['two', 'one'], ['two', 'one']]);
  // Four areas: `three` and `one` have one stop each, and the earlier one is told.
  const walk = [stop('c1'), stop('a1'), stop('b1'), stop('d1'), stop('b2'), stop('d2')];
  expect(ids(areasOf(walk, guide, places))).toEqual([['three', 'one', 'two', 'four'], ['three', 'two', 'four']]);
  expect(areasOf(walk, [], places)).toEqual({ named: [], told: [] });
});

test("the person's own stop is in the area of the nearest listed stop within 300 m", () => {
  const degrees = (meters) => meters / 75_200; // of longitude, this far north
  expect(ids(areasOf([stop('mine', 19 - degrees(200))], guide, places))[0]).toEqual(['one']);
  expect(ids(areasOf([stop('mine', 19 - degrees(400))], guide, places))[0]).toEqual([]);
  expect(ids(areasOf([stop('mine', 19.01 - degrees(100))], guide, places))[0]).toEqual(['two']);
  // A stop of the app that no area lists stays without one, however close the next area is.
  expect(ids(areasOf([stop('alone', 19.001)], guide, places))[0]).toEqual([]);
});

test('the build says which stops are in no area, and which listed ones the app has not', () => {
  expect(compareWithPlaces([made('north', ['a1', 'gone'])], [at('a1', 19), at('a2', 19)])).toEqual({
    unknown: [{ area: 'north', id: 'gone' }],
    without: ['a2'],
  });
});

test.runIf(existsSync('content/areas.json'))('the area guide of the app is valid and lists only stops of the app', () => {
  const { file: areas, problems, warnings } = readAreas(readFileSync('content/areas.json', 'utf8'));
  expect(problems).toEqual([]);
  expect(warnings).toEqual([]);
  const { places: ofApp } = JSON.parse(readFileSync('public/catalogue/places.json', 'utf8'));
  expect(compareWithPlaces(areas.areas, ofApp).unknown).toEqual([]);
});
