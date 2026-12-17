import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { z } from 'zod';
import demo from '../../src/fixtures/demoWalk.json';
import { describeProblem } from '../../src/formats/describeProblem.js';
import { readWalk, walkFile as schema } from '../../src/formats/walk.js';
import { strings } from '../../src/i18n/strings.js';
import { corner, square, walkFile } from '../fixtures/walks.js';

const read = (file) => readWalk(JSON.stringify(file));
const messages = (result, language = 'en') => result.problems.map((problem) => describeProblem(problem, strings[language]));
/** The messages after one change to a good file. */
const broken = (change, language) => {
  const file = walkFile();
  change(file.walk, file);
  const result = read(file);
  if (result.problems.length) expect(result.file).toBeNull();
  return messages(result, language);
};

test('the sample walk and a small walk are valid', () => {
  expect(read(demo)).toMatchObject({ problems: [], warnings: [] });
  expect(read(walkFile()).file.walk.stops).toHaveLength(2);
});

test('errors name the stop, the language and the field, in both languages', () => {
  const noTitle = (walk) => delete walk.stops[1].story.hu.title;
  expect(broken(noTitle)).toEqual(['Stop 2 → Hungarian → title: missing']);
  expect(broken(noTitle, 'hu')).toEqual(['2. megálló → magyar → cím: hiányzik']);
});

test('all errors are listed at once', () => {
  expect(
    broken((walk) => {
      walk.stops[0].category = 'castle';
      walk.stops[0].story.en.whyItMatters = '  ';
      walk.stops[1].sources[0].url = 'javascript:alert(1)';
      walk.stops[1].visitMinutes = 'five';
      walk.route.geometry.coordinates[1] = [47.4969, 19.0322];
    }),
  ).toEqual([
    'route → point 2: longitude and latitude look swapped. Longitude comes first',
    'Stop 1 → category: must be residential, house, church, public, square, park, monument',
    'Stop 1 → English → Why it matters: empty',
    'Stop 2 → visit minutes: wrong kind of value',
    'Stop 2 → Source 1 → link: must be a web address starting with http:// or https://',
  ]);
});

test.each([
  ['swapped stop', (walk) => walk.stops[0].location.coordinates.reverse(), 'Stop 1 → coordinates: longitude and latitude look swapped. Longitude comes first'],
  ['impossible place', (walk) => { walk.stops[0].location.coordinates = [19, 100]; }, 'Stop 1 → coordinates: outside the allowed range'],
  ['one ID twice', (walk) => { walk.stops[1].id = walk.stops[0].id; }, 'Stop 2 → ID: this ID is used twice'],
  ['unsafe ID', (walk) => { walk.id = 'Séta 1'; }, 'ID: use only a–z, 0–9 and hyphens'],
  ['no text at all', (walk) => { walk.stops[0].story = {}; }, 'Stop 1 → story: no English or Hungarian text'],
  ['no stops', (walk) => { walk.stops = []; }, 'stops: too few'],
  ['one-point route', (walk) => walk.route.geometry.coordinates.pop(), 'Route → coordinates: too few'],
  ['bad date', (walk) => { walk.stops[0].sources[0].accessedOn = '14.12.2026'; }, 'Stop 1 → Source 1 → date opened: must be a date such as 2026-12-31'],
])('%s is refused', (_, change, message) => {
  expect(broken(change).map((one) => one.toLowerCase())).toEqual([message.toLowerCase()]);
});

test('one language and no route are fine', () => {
  const file = walkFile();
  delete file.walk.route;
  delete file.walk.stops[0].story.en;
  delete file.walk.title.hu;
  expect(read(file).problems).toEqual([]);
});

test('house is read as residential, and an empty location asks for a place', () => {
  const file = walkFile();
  file.walk.stops[1].category = 'house';
  expect(read(file).file.walk.stops[1].category).toBe('residential');
  expect(broken((walk) => (walk.stops[0].location = null))).toEqual(['Stop 1 → location: needs coordinates or an address']);
});

test('unknown fields and missing sources are warnings, and unknown fields are left out', () => {
  const file = walkFile({ stops: [{ ...corner(), colour: 'red' }, { ...square(), sources: [] }] });
  const result = read(file);
  expect(result.warnings.map((one) => describeProblem(one, strings.en))).toEqual([
    'Stop 1 → colour: unknown field, left out',
    'About this walk: no sources',
    'Stop 2: no sources',
  ]);
  expect(result.file.walk.stops[0]).not.toHaveProperty('colour');
});

test.each([
  ['{"format": "storywatch.walk", ', 'notJson'],
  ['null', 'notAWalk'],
  ['{"format": "something"}', 'notAWalk'],
  ['{"format": "storywatch.library-backup"}', 'isBackup'],
  ['{"format": "storywatch.walk", "schemaVersion": 2}', 'newerVersion'],
])('%s is refused as a whole', (text, code) => {
  expect(readWalk(text)).toEqual({ file: null, problems: [{ path: [], code }], warnings: [] });
});

test('docs/walk.schema.json is up to date (npm run check-walk -- --schema)', () => {
  const written = JSON.parse(readFileSync('docs/walk.schema.json', 'utf8'));
  expect(written).toEqual(z.toJSONSchema(schema, { io: 'input' }));
});
