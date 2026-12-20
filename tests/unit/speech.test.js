import { expect, test } from 'vitest';
import { chooseVoice } from '../../src/speech/chooseVoice.js';
import { splitSentences, storySentences } from '../../src/speech/sentences.js';

const voice = (id, language, more) => ({ id, language, offline: true, installed: true, quality: 300, ...more });

test('a voice on the device is preferred to a better online one', () => {
  const voices = [voice('online', 'hu-HU', { offline: false, quality: 500 }), voice('local', 'hu-HU')];
  expect(chooseVoice(voices, 'hu').id).toBe('local');
});

test('a voice that is not installed does not count, an online one does', () => {
  const missing = voice('missing', 'hu-HU', { installed: false });
  expect(chooseVoice([missing], 'hu')).toBeNull();
  expect(chooseVoice([missing, voice('online', 'hu-HU', { offline: false })], 'hu').id).toBe('online');
});

test('Hungarian is never read with a voice for another language', () => {
  expect(chooseVoice([voice('a', 'en-GB'), voice('b', 'huh-XX')], 'hu')).toBeNull();
  expect(chooseVoice([], 'en')).toBeNull();
});

test('British, then American English come before others, then the better voice', () => {
  const voices = [
    voice('au', 'en-AU', { quality: 500 }),
    voice('us', 'en-US'),
    voice('gb-plain', 'en-GB'),
    voice('gb-good', 'en-GB', { quality: 400 }),
  ];
  expect(chooseVoice(voices, 'en').id).toBe('gb-good');
  expect(chooseVoice(voices.slice(0, 2), 'en').id).toBe('us');
});

test('text is split into sentences, and Hungarian dates stay whole', () => {
  expect(splitSentences('First one. Second one?  Third!', 'en')).toEqual(['First one.', 'Second one?', 'Third!']);
  expect(splitSentences('Az alapkövet 1795. szeptember 13-án tették le. Kész.', 'hu')).toEqual([
    'Az alapkövet 1795. szeptember 13-án tették le.',
    'Kész.',
  ]);
});

test('a sentence too long for Android is cut at a space, without losing words', () => {
  const long = 'word '.repeat(2000).trim();
  const parts = splitSentences(long, 'en');
  expect(Math.max(...parts.map((part) => part.length))).toBeLessThanOrEqual(3500);
  expect(parts.join(' ')).toBe(long);
});

test('a story is cut into sentences as shown, with its marks, and never inside a bracket', () => {
  const text = 'A Nay Rezső (vagy id. Ray Rezső) tervezte. Második mondat (ellenőrizendő). Harmadik.';
  const sentences = storySentences(text, 'hu');
  expect(sentences).toEqual(['A Nay Rezső (vagy id. Ray Rezső) tervezte. ', 'Második mondat (ellenőrizendő). ', 'Harmadik.']);
  expect(sentences.join('')).toBe(text);
  expect(storySentences('One. Two (or 2.5 m).', 'en')).toEqual(['One. ', 'Two (or 2.5 m).']);
  expect(storySentences('', 'en')).toEqual([]);
});
