import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { readWalk } from '../../src/formats/walk.js';
import { planImport } from '../../src/library/importPlan.js';
import { planDelete, showWalk } from '../../src/library/library.js';
import { openLibraryStore } from '../../src/library/libraryStore.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';

let store;
let count = 0;
beforeEach(async () => {
  count += 1;
  store = await openLibraryStore(`library-${count}`);
});

const checked = (file) => readWalk(JSON.stringify(file)).file;
const plan = async (file, options) => planImport(checked(file), await store.read(), options);
const save = async (file, options) => store.saveImport(await plan(file, options));
const changes = ({ stopPlans }) => stopPlans.map(({ change }) => change);

const second = (more) => walkFile({ id: 'second-walk', title: { en: 'Second walk' }, stops: [square(), church()], ...more });
const reworded = (stop) => {
  stop.story.en.whyItMatters = 'Reworded.';
  return stop;
};

test('a saved walk comes back exactly as it was in the file', async () => {
  const file = walkFile();
  await save(file);
  const library = await store.read();
  expect(library.openWalkId).toBe('test-walk');
  expect(showWalk(library, 'test-walk')).toEqual({ ...checked(file).walk, illustrative: false });
});

test('two walks share one stop', async () => {
  await save(walkFile());
  expect(changes(await plan(second()))).toEqual(['identical', 'new']);
  await save(second());
  const { walks, stops } = await store.read();
  expect(walks).toHaveLength(2);
  expect(stops.map(({ id }) => id).sort()).toEqual(['test-church', 'test-corner', 'test-square']);
});

test('changing a shared stop names the other walk and changes it there too', async () => {
  await save(walkFile());
  await save(second());
  const update = await plan(second({ stops: [reworded(square()), church()] }));
  expect(update).toMatchObject({ status: 'update', canCopy: true });
  expect(update.stopPlans[0]).toMatchObject({ change: 'changed', alsoIn: [{ en: 'Test walk' }] });
  await store.saveImport(update);
  expect(showWalk(await store.read(), 'test-walk').stops[1].story.en.whyItMatters).toBe('Reworded.');
});

test('a copy leaves everything already saved as it was', async () => {
  await save(walkFile());
  const before = showWalk(await store.read(), 'test-walk');
  await save(walkFile({ stops: [corner(), reworded(square())] }), { asCopy: true });
  const library = await store.read();
  expect(showWalk(library, 'test-walk')).toEqual(before);
  const copy = library.walks.find(({ id }) => id !== 'test-walk');
  expect(copy.title).toEqual({ en: 'Test walk (copy)', hu: 'Próbaséta (másolat)' });
  expect(copy.stopIds[0]).toBe('test-corner'); // unchanged, so shared
  expect(copy.stopIds[1]).not.toBe('test-square');
});

test('the same file again has nothing to save', async () => {
  await save(walkFile());
  expect(await plan(walkFile())).toMatchObject({ status: 'identical', stops: [], removedStopIds: [] });
});

test('a local edit survives a reimport', async () => {
  const first = await plan(walkFile());
  first.stops[0].overrides = { story: { hu: { title: 'Saját cím' } } };
  await store.saveImport(first);
  await save(walkFile({ stops: [reworded(corner()), square()] }));
  const [stop] = showWalk(await store.read(), 'test-walk').stops;
  expect(stop.story.hu.title).toBe('Saját cím');
  expect(stop.story.en.whyItMatters).toBe('Reworded.');
});

test('a stop dropped by an update goes, unless another walk uses it', async () => {
  await save(walkFile());
  await save(second());
  const update = await plan(walkFile({ stops: [church()] }));
  expect(update.droppedTitles.map(({ en }) => en.title)).toEqual(['Test corner', 'Test square']);
  expect(update.removedStopIds).toEqual(['test-corner']);
});

test('deleting a walk keeps its stops, or on request those no other walk uses', async () => {
  await save(walkFile());
  await save(second());
  await store.deleteWalk(planDelete(await store.read(), 'test-walk'));
  let { walks, stops } = await store.read();
  expect(walks.map(({ id }) => id)).toEqual(['second-walk']);
  expect(stops.map(({ id }) => id).sort()).toEqual(['test-church', 'test-corner', 'test-square']);

  await save(walkFile());
  expect(planDelete(await store.read(), 'test-walk', { withStops: true }).stopIds).toEqual(['test-corner']);
  await store.deleteWalk(planDelete(await store.read(), 'test-walk', { withStops: true }));
  ({ walks, stops } = await store.read());
  expect(walks.map(({ id }) => id)).toEqual(['second-walk']);
  expect(stops.map(({ id }) => id).sort()).toEqual(['test-church', 'test-square']);
});

test('deleting a made-up walk always deletes the stops no other walk uses', async () => {
  await save({ ...walkFile(), illustrative: true });
  expect(planDelete(await store.read(), 'test-walk').stopIds).toEqual(['test-corner', 'test-square']);
});

test('a stop that may already be saved under another ID is pointed out', async () => {
  await save(walkFile());
  const near = { ...corner(), id: 'other-id', location: { type: 'Point', coordinates: [19.0302, 47.4983] } };
  const far = { ...near, location: { type: 'Point', coordinates: [19.04, 47.4983] } };
  const found = async (stop) => (await plan(second({ stops: [stop] }))).stopPlans[0].maybeSameAs?.en.title;
  expect(await found(near)).toBe('Test corner');
  expect(await found(far)).toBeUndefined();
  await save(walkFile({ stops: [{ ...corner(), externalIds: { wikidata: 'Q1' } }] }));
  expect(await found({ ...far, externalIds: { wikidata: 'Q1' } })).toBe('Test corner');
});

test('a save that fails midway changes nothing', async () => {
  await save(walkFile());
  const before = await store.read();
  const bad = await plan(second());
  bad.stops.push({ noId: true });
  await expect(store.saveImport(bad)).rejects.toThrow();
  expect(await store.read()).toEqual(before);
});
