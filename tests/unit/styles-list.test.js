import { expect, test } from 'vitest';
import { stylesList } from '../../scripts/styles-list.js';

// Made-up styles, stops and areas: none of it is about real buildings.
const style = (id, title, en, hu, reviewStatus = 'reviewed') => ({
  id,
  reviewStatus,
  names: { en, hu },
  text: {
    en: { title, whatToLookFor: `Made-up note on ${title}.` },
    hu: { title: `${title} (hu)`, whatToLookFor: `Kitalált jegyzet: ${title}.` },
  },
  sources: [{ id: 's1', title: `Source on ${title}`, url: `https://example.org/${id}`, language: 'en', accessedOn: '2026-12-22', supports: ['whatToLookFor'] }],
});
const styles = [style('test-wavy', 'Wavy style', ['wavy style'], ['hullámos*']), style('test-square', 'Square style', ['square style'], ['szögletes*'], 'draft')];
const stop = (id, en, hu) => ({
  id,
  story: { en: { title: `Stop ${id}`, whatToLookFor: en }, ...(hu && { hu: { title: `Megálló ${id}`, whatToLookFor: hu } }) },
});
const stops = [
  stop('a', 'A house in wavy style. It has a door.', 'Hullámos ház.'),
  stop('b', 'Look at the wavy style front and the Art Deco lamp. Then go on.'),
  stop('c', 'A plain wall.', 'Szögletes homlokzat, art deco kapuval.'),
  stop('d', 'Nothing to name.'),
];
const areas = [
  {
    id: 'test-area',
    stops: ['a', 'b', 'missing'],
    text: { en: { title: 'Test Area', history: 'Old.', architecture: 'Mostly in square style.' }, hu: { title: 'Próbanegyed', history: 'Régi.', architecture: 'Szögletes házak.' } },
  },
];
const places = [
  { id: 'a', district: 1 },
  { id: 'b', district: 1 },
  { id: 'c', district: 5 },
];
const today = new Date(2026, 11, 22);

test('the style list gives each note, where stops name it, the areas and the words with no note', () => {
  const list = stylesList({ styles, stops, areas, places, today });
  expect(list).not.toMatch(/[^\r]\n/); // Windows line endings, like the other files
  expect(list).toContain('from content/styles.json: 2 styles, 1 checked, and from the 4 stops of the app');

  // Each note with its names, texts and sources; the draft is said.
  expect(list).toContain('### Wavy style (Wavy style (hu))');
  expect(list).toContain('### Square style (Square style (hu)), draft');
  expect(list).toContain('- Written in Hungarian as: `hullámos*`');
  expect(list).toContain('**What to look for:** Made-up note on Wavy style.');
  expect(list).toContain('- [Source on Wavy style](https://example.org/test-wavy)');
  expect(list).toContain('**Named in 2 stops:** Stop a; Stop b');
  expect(list).toContain('**Named in 1 stop:** Stop c');

  // Areas: only stops of the app count, and the area text is searched too.
  expect(list).toContain('| Test Area | 2 | Wavy style 2 | Square style |');
  expect(list).toContain('**Stops in no area: 2**');
  expect(list).toContain('| District V | 1 | Square style 1 |');
  expect(list).toContain('| No district | 1 | none |');

  // A style word with no note, with the sentence it is in, in each language.
  expect(list).toContain('### Art Deco: 2 stops');
  expect(list).toContain('  - en: Look at the wavy style front and the Art Deco lamp.');
  expect(list).toContain('  - hu: Szögletes homlokzat, art deco kapuval.');
});

test('a word drops out of the uncovered list once a note finds it', () => {
  const withDeco = [...styles, style('test-deco', 'Deco', ['Art Deco'], ['art deco*'])];
  const list = stylesList({ styles: withDeco, stops, areas, places, today });
  expect(list).not.toContain('### Art Deco');
  expect(list).toContain('[Style words with no note yet](#uncovered): 0 words');
  expect(list).toContain('- None found.');
});

test('without a style guide the list says why', () => {
  const list = stylesList({ styles: null, styleProblems: ['content/styles.json is missing'], stops, areas: [], places, today });
  expect(list).toContain('**The app has no style notes now:**');
  expect(list).toContain('- content/styles.json is missing');
  expect(list).toContain('| (no area guide) | | | |');
  expect(list).toContain('### Art Deco: 2 stops');
});
