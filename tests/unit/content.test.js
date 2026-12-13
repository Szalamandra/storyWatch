import { expect, test } from 'vitest';
import demo from '../../src/fixtures/demoWalk.json';
import { loadLanguage, strings } from '../../src/i18n/strings.js';

const shape = (value) =>
  value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
    : typeof value;

test('both languages have the same interface texts', () => {
  expect(shape(strings.hu)).toEqual(shape(strings.en));
});

test('the first language follows the device, then the saved choice', () => {
  const empty = { getItem: () => null };
  expect(loadLanguage(empty, 'hu-HU')).toBe('hu');
  expect(loadLanguage(empty, 'de-DE')).toBe('en');
  expect(loadLanguage({ getItem: () => 'en' }, 'hu-HU')).toBe('en');
});

test('demo content is marked as sample and links only to the placeholder site', () => {
  expect(demo.illustrative).toBe(true);
  for (const stop of demo.walk.stops) {
    expect(stop.reviewStatus).toBe('draft');
    expect(stop.story.en.whatToLookFor).toMatch(/^Sample text\./);
    expect(stop.story.hu.whatToLookFor).toMatch(/^Mintaszöveg\./);
    for (const source of stop.sources) expect(new URL(source.url).hostname).toBe('example.org');
  }
});
