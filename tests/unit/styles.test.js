import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { storyParts, withoutMarks } from '../../src/components/uncertain.js';
import { readStyles } from '../../src/formats/styles.js';
import { findStyles, styleMatcher } from '../../src/library/styles.js';

const source = { id: 's1', title: 'A made-up source', url: 'https://example.org/style', language: 'en', accessedOn: '2026-01-01' };
const made = (id, en, hu) => ({
  id,
  reviewStatus: 'draft',
  names: { en, hu },
  text: { en: { title: id, whatToLookFor: 'Made up.' }, hu: { title: id, whatToLookFor: 'Kitalált.' } },
  sources: [source],
});
const styles = [
  made('baroque', ['Baroque', 'neo-Baroque'], ['barokk*', 'neobarokk*']),
  made('romanesque', ['Romanesque'], ['román kori', 'román stílus*']),
  made('classicism', ['classicist'], ['klasszicista*']),
];
const found = (text, language) => {
  const matcher = styleMatcher(styles, language);
  return findStyles(text, matcher).map(({ start, end, style }) => [text.slice(start, end), style.id]);
};

test('a style name is found as whole words, whatever the capitals, and the longest name wins', () => {
  expect(found('A neo-Baroque villa beside a baroque church.', 'en')).toEqual([
    ['neo-Baroque', 'baroque'],
    ['baroque', 'baroque'],
  ]);
  expect(found('Baroques and baroquely are other words.', 'en')).toEqual([]);
  expect(found('A baroque-style front.', 'en')).toEqual([['baroque', 'baroque']]);
});

test('a Hungarian name with * takes endings, and one without must match whole', () => {
  expect(found('A barokkos homlokzat mellett egy neobarokk villa.', 'hu')).toEqual([
    ['barokkos', 'baroque'],
    ['neobarokk', 'baroque'],
  ]);
  expect(found('A Román fivérek tervezték, román stílusban.', 'hu')).toEqual([['román stílusban', 'romanesque']]);
  expect(found('Egy román kori kerengő.', 'hu')).toEqual([['román kori', 'romanesque']]);
});

test('without styles nothing is found', () => {
  expect(styleMatcher([], 'en')).toBeNull();
  expect(findStyles('A baroque front.', null)).toEqual([]);
});

test('the parts of a passage mark only the first mention of each style, next to the signs', () => {
  const matcher = styleMatcher(styles, 'en');
  const text = 'A baroque front of 1750 (to be checked), a classicist gate (or a copf one) and more baroque ornament.';
  const parts = storyParts(text, (segment) => findStyles(segment, matcher));
  expect(parts.filter(({ kind }) => kind === 'style').map(({ text: words, style }) => [words, style.id])).toEqual([
    ['baroque', 'baroque'],
    ['classicist', 'classicism'],
  ]);
  expect(parts.filter(({ kind }) => kind === 'sign').map(({ word, sign }) => [word, sign])).toEqual([
    ['1750', 'check'],
    ['gate', 'other'],
  ]);
  const shown = parts.map((part) => (part.kind === 'sign' ? part.word + part.after : part.text)).join('');
  expect(shown).toBe(withoutMarks(text));
});

test('a style guide is checked like a walk file', () => {
  const file = { format: 'storywatch.styles', schemaVersion: 1, styles };
  expect(readStyles(JSON.stringify(file)).problems).toEqual([]);

  const twice = { ...file, styles: [...styles, made('other', ['Baroque'], ['más'])] };
  expect(readStyles(JSON.stringify(twice)).warnings.map(({ code }) => code)).toEqual(['sameStyleName']);

  const starInside = { ...file, styles: [made('bad', ['ba*roque'], ['barokk'])] };
  expect(readStyles(JSON.stringify(starInside)).file).toBeNull();
  expect(readStyles(JSON.stringify({ format: 'storywatch.walk' })).problems[0].code).toBe('notStyles');
});

test('the style guide of the app is valid, in both languages, and never rests on Wikipedia alone', () => {
  const { file, problems, warnings } = readStyles(readFileSync('content/styles.json', 'utf8'));
  expect(problems).toEqual([]);
  expect(warnings).toEqual([]);
  for (const style of file.styles) {
    for (const language of ['en', 'hu']) {
      expect(style.names[language].length, style.id).toBeGreaterThan(0);
      expect(style.text[language].whatToLookFor.length, style.id).toBeGreaterThan(0);
    }
    expect(style.sources.some(({ url }) => !url.includes('wikipedia.org')), style.id).toBe(true);
  }
});

test('a passage cut into sentences still marks a style only at its first mention', () => {
  const matcher = styleMatcher(styles, 'en');
  const find = (segment) => findStyles(segment, matcher);
  const seen = new Set();
  const marked = ['A baroque front. ', 'More baroque ornament.'].map((sentence) =>
    storyParts(sentence, find, seen).filter(({ kind }) => kind === 'style').length,
  );
  expect(marked).toEqual([1, 0]);
});
