// The time at each stop, a choice of the settings.
import { expect, test } from 'vitest';
import { strings } from '../../src/i18n/strings.js';
import {
  loadStopTime,
  readingMinutes,
  saveStopTime,
  STOP_TIME_KEY,
  stopTimer,
  withStopTime,
} from '../../src/library/stopTime.js';

const memoryStorage = () => {
  const data = new Map();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
};

const words = (count, word = 'word') => Array.from({ length: count }, () => word).join(' ');
const headingWords = (language) =>
  `${strings[language].whatToLookFor} ${strings[language].whyItMatters}`.split(/\s+/).length;

/** A stop whose English card has `count` words in all, headings included. */
const stopOf = (count, { language = 'en', visitMinutes = 5, extra = '' } = {}) => ({
  id: 'one',
  visitMinutes,
  story: {
    [language]: {
      title: 'Title',
      whatToLookFor: words(count - 2 - headingWords(language)) + extra,
      whyItMatters: 'Why.',
    },
  },
});

test('the stop’s own time is the default, and what is stored comes back', () => {
  const storage = memoryStorage();
  expect(loadStopTime(storage)).toEqual({ kind: 'own', minutes: 5 });
  saveStopTime(storage, { kind: 'minutes', minutes: 12 });
  expect(JSON.parse(storage.data.get(STOP_TIME_KEY))).toEqual({ kind: 'minutes', minutes: 12 });
  expect(loadStopTime(storage)).toEqual({ kind: 'minutes', minutes: 12 });
});

test('values that are not valid count as the default, and minutes stay within 1 to 20', () => {
  const storage = memoryStorage();
  for (const [stored, expected] of [
    ['not json', { kind: 'own', minutes: 5 }],
    [JSON.stringify({ kind: 'forever', minutes: 3 }), { kind: 'own', minutes: 5 }],
    [JSON.stringify({ kind: 'minutes', minutes: 99 }), { kind: 'minutes', minutes: 20 }],
    [JSON.stringify({ kind: 'minutes', minutes: 0 }), { kind: 'minutes', minutes: 1 }],
    [JSON.stringify({ kind: 'none', minutes: 'ten' }), { kind: 'none', minutes: 5 }],
  ]) {
    storage.data.set(STOP_TIME_KEY, stored);
    expect(loadStopTime(storage)).toEqual(expected);
  }
});

test('blocked storage does not break the app', () => {
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  expect(loadStopTime(blocked)).toEqual({ kind: 'own', minutes: 5 });
  expect(() => saveStopTime(blocked, { kind: 'none', minutes: 5 })).not.toThrow();
});

test('the reading time is the words the voice reads, at 150 a minute in English, rounded up', () => {
  expect(readingMinutes(stopOf(150), 'en')).toBe(1);
  expect(readingMinutes(stopOf(151), 'en')).toBe(2);
  expect(readingMinutes(stopOf(20), 'en')).toBe(1);
});

test('Hungarian is read more slowly, and a missing language is timed in the language shown', () => {
  expect(readingMinutes(stopOf(220, { language: 'hu' }), 'hu')).toBe(2);
  expect(readingMinutes(stopOf(221, { language: 'hu' }), 'hu')).toBe(3);
  expect(readingMinutes(stopOf(221, { language: 'hu' }), 'en')).toBe(3);
});

test('check marks are not read, so they are not counted', () => {
  expect(readingMinutes(stopOf(150, { extra: ' (to be checked)' }), 'en')).toBe(1);
});

test('each choice gives its minutes, and only copies change', () => {
  const stop = stopOf(300, { visitMinutes: 7 });
  expect(stopTimer({ kind: 'own', minutes: 3 }, 'en')(stop)).toBe(7);
  expect(stopTimer({ kind: 'none', minutes: 3 }, 'en')(stop)).toBe(0);
  expect(stopTimer({ kind: 'minutes', minutes: 3 }, 'en')(stop)).toBe(3);
  expect(stopTimer({ kind: 'reading', minutes: 3 }, 'en')(stop)).toBe(2);

  const [timed] = withStopTime([stop], stopTimer({ kind: 'minutes', minutes: 11 }, 'en'));
  expect(timed).toEqual({ ...stop, visitMinutes: 11 });
  expect(stop.visitMinutes).toBe(7);
});
