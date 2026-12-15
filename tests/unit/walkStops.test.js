import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, test } from 'vitest';
import { readBackup, writeBackup } from '../../src/formats/backup.js';
import { readStops, readWalk } from '../../src/formats/walk.js';
import demo from '../../src/fixtures/demoWalk.json';
import { planImport } from '../../src/library/importPlan.js';
import { openLibraryStore } from '../../src/library/libraryStore.js';
import {
  checkStory,
  newStop,
  planAddStops,
  planDeleteStop,
  planEditStop,
  planMarkStop,
  planMoveStop,
  planRemoveStop,
  stopsFromFile,
  stopsFromLibrary,
} from '../../src/library/walkStops.js';
import { routeMissesStops } from '../../src/map/walkMath.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';

let store;
let count = 0;
beforeEach(async () => {
  store = await openLibraryStore(`stops-${(count += 1)}`);
  await importWalk(walkFile());
});

const importWalk = async (file) => store.saveImport(planImport(readWalk(JSON.stringify(file)).file, await store.read()));
const stopsFile = (stops, more) => ({ format: 'storywatch.stops', schemaVersion: 1, illustrative: false, stops, ...more });
const choices = async (stops) => stopsFromFile(readStops(JSON.stringify(stopsFile(stops))).file.stops, await store.read(), 'test-walk');
const add = async (chosen, before) => store.saveImport(planAddStops(await store.read(), 'test-walk', chosen, before));
const order = async () => (await store.read()).walks.find(({ id }) => id === 'test-walk').stopIds;
const { id: _, ...content } = church();

test('stops come from a stops file or out of a walk file', () => {
  expect(readStops(JSON.stringify(stopsFile([church()]))).file.stops).toHaveLength(1);
  expect(readStops(JSON.stringify(walkFile())).file.stops.map(({ id }) => id)).toEqual(['test-corner', 'test-square']);
  const broken = church();
  delete broken.story.hu.title;
  expect(readStops(JSON.stringify(stopsFile([broken]))).problems).toMatchObject([
    { path: ['stops', 0, 'story', 'hu', 'title'], code: 'missing' },
  ]);
  expect(readStops('{"format":"other"}').problems[0].code).toBe('notStops');
  expect(readWalk(JSON.stringify(stopsFile([church()]))).problems[0].code).toBe('isStops');
});

test('stops are added at the end or before a chosen stop', async () => {
  await add([newStop(content, 'own-one')]);
  await add([newStop(content, 'own-two')], 'test-square');
  expect(await order()).toEqual(['test-corner', 'own-two', 'test-square', 'own-one']);
});

test('a stop the walk already has is not added twice, but its text can be updated', async () => {
  const reworded = corner();
  reworded.story.en.title = 'New title';
  const found = await choices([square(), reworded, church()]);
  expect(found.map(({ change, inWalk }) => [change, inWalk])).toEqual([
    ['identical', true],
    ['changed', true],
    ['new', false],
  ]);
  await add(found.slice(1));
  expect(await order()).toEqual(['test-corner', 'test-square', 'test-church']);
  expect((await store.read()).stops.find(({ id }) => id === 'test-corner').base.story.en.title).toBe('New title');
});

test('stops of other walks can be reused, made-up ones only in made-up walks', async () => {
  await importWalk(walkFile({ id: 'second-walk', stops: [square(), church()] }));
  const library = await store.read();
  const found = stopsFromLibrary(library, 'test-walk');
  expect(found.map(({ record }) => record.id)).toEqual(['test-church']);
  await add(found);
  expect((await store.read()).stops).toHaveLength(3);

  library.walks.find(({ id }) => id === 'second-walk').illustrative = true;
  expect(stopsFromLibrary(library, 'test-walk')).toEqual([]);
});

test('importing a newer version of the walk keeps the stops added in the app', async () => {
  await add([newStop(content, 'own-one')], 'test-square');
  await importWalk(walkFile({ title: { en: 'Newer' }, stops: [corner(), church(), square()] }));
  expect(await order()).toEqual(['test-corner', 'own-one', 'test-church', 'test-square']);
  // Nothing new in the file: the added stop alone is not a difference.
  const file = readWalk(JSON.stringify(walkFile({ title: { en: 'Newer' }, stops: [corner(), church(), square()] }))).file;
  expect(planImport(file, await store.read()).status).toBe('identical');
});

test('a removed stop stays in the library, on the map, and can be deleted once no walk has it', async () => {
  await importWalk(walkFile({ id: 'second-walk', stops: [square()] }));
  await store.saveImport(planRemoveStop(await store.read(), 'test-walk', 'test-square'));
  expect((await store.read()).stops).toHaveLength(2);
  await add([newStop(content, 'own-one')]);
  await store.saveImport(planRemoveStop(await store.read(), 'test-walk', 'own-one'));
  let library = await store.read();
  expect(library.stops.map(({ id }) => id).sort()).toEqual(['own-one', 'test-corner', 'test-square']);
  expect(library.walks.find(({ id }) => id === 'test-walk').addedStopIds).toEqual([]);

  // A stop in no walk can still be marked, which leaves the walks as they are.
  await store.saveImport(planMarkStop(library, null, 'own-one', { suggested: true }));
  library = await store.read();
  expect(library.stops.find(({ id }) => id === 'own-one').suggested).toBe(true);
  expect(library.walks).toHaveLength(2);

  expect(() => planDeleteStop(library, 'test-square')).toThrow();
  await store.saveImport(planDeleteStop(library, 'own-one'));
  expect((await store.read()).stops.map(({ id }) => id).sort()).toEqual(['test-corner', 'test-square']);
});

test('a removed stop of a made-up walk goes, unless another walk has it', async () => {
  await importWalk({ ...walkFile({ id: 'made-up', stops: [{ ...church(), id: 'made-up-church' }, { ...corner(), id: 'made-up-corner' }] }), illustrative: true });
  await store.saveImport(planRemoveStop(await store.read(), 'made-up', 'made-up-church'));
  expect((await store.read()).stops.map(({ id }) => id)).not.toContain('made-up-church');
});

test('a removed stop of the file can be brought back by importing the file again', async () => {
  await store.saveImport(planRemoveStop(await store.read(), 'test-walk', 'test-square'));
  await importWalk(walkFile());
  expect(await order()).toEqual(['test-corner', 'test-square']);
});

const move = async (id, by) => store.saveImport(planMoveStop(await store.read(), 'test-walk', id, by));
const edit = async (id, story) => store.saveImport(planEditStop(await store.read(), 'test-walk', id, story));
const saved = async (id) => (await store.read()).stops.find((stop) => stop.id === id);

test('a changed order stays when the file is imported again, and new stops go behind the one before them', async () => {
  await move('test-square', -1);
  expect(await order()).toEqual(['test-square', 'test-corner']);
  expect(planImport(readWalk(JSON.stringify(walkFile())).file, await store.read()).status).toBe('identical');
  await importWalk(walkFile({ stops: [corner(), church(), square()] }));
  expect(await order()).toEqual(['test-square', 'test-corner', 'test-church']);
  await importWalk(walkFile({ stops: [{ ...church(), id: 'test-first' }, corner(), square()] }));
  expect(await order()).toEqual(['test-first', 'test-square', 'test-corner']);
});

test('moving only an added stop does not freeze the order of the file', async () => {
  await add([newStop(content, 'own-one')]);
  await move('own-one', -1);
  await importWalk(walkFile({ stops: [square(), corner()] }));
  expect(await order()).toEqual(['test-square', 'test-corner', 'own-one']);
});

test('an edit stores only what differs, and nothing after the original text is back', async () => {
  const { story } = corner();
  await edit('test-corner', { ...story, en: { ...story.en, title: 'Mine' } });
  expect((await saved('test-corner')).overrides).toEqual({ story: { en: { title: 'Mine' } } });
  expect((await saved('test-corner')).base.story).toEqual(story);
  await edit('test-corner', story);
  expect((await saved('test-corner')).overrides).toEqual({});
});

test('edited texts are checked: a language is complete or empty, and an imported one cannot be emptied', () => {
  const { en, hu } = corner().story;
  const none = { title: '', whatToLookFor: ' ', whyItMatters: '' };
  expect(checkStory({ en, hu: none }, { en }).value).toEqual({ en });
  expect(checkStory({ en, hu: { ...none, title: 'Cím' } }, { en }).problems.map(({ path, code }) => [path.join(), code])).toEqual([
    ['hu,whatToLookFor', 'empty'],
    ['hu,whyItMatters', 'empty'],
  ]);
  expect(checkStory({ en, hu: none }, { en, hu }).problems).toHaveLength(3);
});

test('added, moved and edited stops are part of a backup', async () => {
  await add([newStop(content)]);
  await move('test-square', -1);
  await edit('test-square', { ...square().story, hu: { ...square().story.hu, title: 'Saját' } });
  const preferences = { appearance: 'dark', uiLanguage: 'en', storyLanguage: 'same-as-ui' };
  const { walks, stops } = await store.read();
  expect(walks[0].ownOrder).toBe(true);
  const { file, problems } = readBackup(writeBackup({ walks, stops }, preferences));
  expect(problems).toEqual([]);
  expect(file.library).toEqual({ walks, stops });
});

test('a route that passes every stop is told apart from one that misses a stop', () => {
  const draft = JSON.parse(readFileSync('content/drafts/kv-tunnel-to-vermezo.json', 'utf8'));
  expect(routeMissesStops(demo.walk)).toBe(false);
  expect(routeMissesStops(draft.walk)).toBe(false);
  const away = church();
  away.location.coordinates = [19.05, 47.49];
  expect(routeMissesStops({ ...draft.walk, stops: [...draft.walk.stops, away] })).toBe(true);
  expect(routeMissesStops({ stops: [church()] })).toBe(false);
});
