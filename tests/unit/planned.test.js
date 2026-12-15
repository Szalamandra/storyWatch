// Checked stops, routes calculated in the app, planned walks, and backup version 2.
import 'fake-indexeddb/auto';
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, expect, test } from 'vitest';
import { readBackup, writeBackup } from '../../src/formats/backup.js';
import { readWalk } from '../../src/formats/walk.js';
import { planImport } from '../../src/library/importPlan.js';
import { showWalk } from '../../src/library/library.js';
import { openLibraryStore } from '../../src/library/libraryStore.js';
import { planSavePlanned, showPlanned, stopsToPlanWith, withinReach } from '../../src/library/plannedWalk.js';
import { newStop, planAddStops, planEditStop, planMarkStop, planMoveStop } from '../../src/library/walkStops.js';
import { walkTotals } from '../../src/map/walkMath.js';
import { withRoute } from '../../src/routing/withRoute.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';

let store;
let count = 0;
beforeEach(async () => {
  store = await openLibraryStore(`planned-${(count += 1)}`);
  await importWalk(walkFile());
});

const readFile = (file) => readWalk(JSON.stringify(file)).file;
const importWalk = async (file, options) => store.saveImport(planImport(readFile(file), await store.read(), options));
const saved = async (id) => (await store.read()).stops.find((stop) => stop.id === id);
const mark = async (id, marks) => store.saveImport(planMarkStop(await store.read(), 'test-walk', id, marks));
const shown = async () => showWalk(await store.read(), 'test-walk');

/** A stand-in for the worker: a straight line through the points, 7 m uphill. */
const calls = [];
const fakeRoute = async ({ points, avoidSteps }) => {
  calls.push({ points, avoidSteps });
  return { route: { coordinates: points, climb: 7 } };
};
const saveWithRoute = async (plan) => {
  const { plan: complete, problem } = await withRoute(plan, await store.read(), fakeRoute);
  await store.saveImport(complete);
  return problem;
};

test('a stop marked as checked is no longer a draft, may be used in plans, and the mark can be undone', async () => {
  await mark('test-corner', { isChecked: true });
  expect(await saved('test-corner')).toMatchObject({ overrides: { reviewStatus: 'reviewed' }, suggested: true });
  expect((await shown()).stops[0].reviewStatus).toBe('reviewed');
  await mark('test-corner', { suggested: false });
  await mark('test-corner', { isChecked: false });
  expect(await saved('test-corner')).toMatchObject({ overrides: {}, suggested: false });
});

test('an own edit keeps the mark, a changed text from a file takes it away and says so', async () => {
  await mark('test-corner', { isChecked: true });
  const { story } = corner();
  await store.saveImport(planEditStop(await store.read(), 'test-walk', 'test-corner', { ...story, en: { ...story.en, title: 'Mine' } }));
  expect((await saved('test-corner')).overrides).toEqual({ reviewStatus: 'reviewed', story: { en: { title: 'Mine' } } });

  const moved = corner();
  moved.location.coordinates = [19.0302, 47.4982];
  let plan = planImport(readFile(walkFile({ stops: [moved, square()] })), await store.read());
  expect(plan.stopPlans[0]).toMatchObject({ change: 'changed', losesCheck: false });

  const reworded = corner();
  reworded.story.hu.title = 'Új cím';
  plan = planImport(readFile(walkFile({ stops: [reworded, square()] })), await store.read());
  expect(plan.stopPlans[0].losesCheck).toBe(true);
  await store.saveImport(plan);
  expect(await saved('test-corner')).toMatchObject({ overrides: { story: { en: { title: 'Mine' } } }, suggested: true });
  expect((await shown()).stops[0].reviewStatus).toBe('draft');
});

test('a tick at import lets all stops of the file be used in planned walks', async () => {
  const plan = planImport(readFile(walkFile()), await store.read(), { suggest: true });
  expect(plan.status).toBe('identical');
  expect(plan.stops.map(({ suggested }) => suggested)).toEqual([true, true]);
  await importWalk(walkFile({ id: 'second', stops: [church()] }), { suggest: true });
  const library = await store.read();
  const everything = ['residential', 'church', 'public', 'square', 'monument'];
  expect(stopsToPlanWith(library, { categories: everything, drafts: false })).toEqual({ stops: [], draftCount: 1 });
  expect(stopsToPlanWith(library, { categories: everything, drafts: true }).stops.map(({ id }) => id)).toEqual(['test-church']);
  expect(stopsToPlanWith(library, { categories: ['square'], drafts: true }).stops).toEqual([]);
});

test('the route of the file stays until the stops change, then a calculated one takes its place', async () => {
  const fileRoute = (await shown()).route;
  expect(await saveWithRoute(planImport(readFile(walkFile({ title: { en: 'Renamed' } })), await store.read()))).toBeNull();
  expect(calls).toHaveLength(0);
  expect((await shown()).route).toEqual(fileRoute);

  await saveWithRoute(planMoveStop(await store.read(), 'test-walk', 'test-square', -1));
  const walk = await shown();
  expect(walk.route).toMatchObject({ isCalculated: true, climb: 7 });
  expect(walk.route.geometry.coordinates).toEqual([square().location.coordinates, corner().location.coordinates]);
  // 1 extra minute per 10 m uphill, rounded with the rest.
  expect(walkTotals(walk).walkingMinutes).toBe(Math.round(walkTotals({ ...walk, route: fileRoute }).walkingMinutes + 0.7));

  // A change saved without a new route leaves the old one, which then no longer counts.
  const { id: _, ...content } = church();
  await store.saveImport(planAddStops(await store.read(), 'test-walk', [newStop(content, 'own-one')]));
  expect((await shown()).route).toEqual(fileRoute);
});

test('the calculated route stays at a reimport that keeps the stops and their places', async () => {
  const { id: _, ...content } = church();
  await saveWithRoute(planAddStops(await store.read(), 'test-walk', [newStop(content, 'own-one')]));
  expect((await shown()).route.isCalculated).toBe(true);
  const plan = planImport(readFile(walkFile()), await store.read());
  expect(plan.status).toBe('identical');
  const moved = square();
  moved.location.coordinates = [19.033, 47.497];
  await saveWithRoute(planImport(readFile(walkFile({ stops: [corner(), moved] })), await store.read()));
  expect((await shown()).route.geometry.coordinates[1]).toEqual([19.033, 47.497]);
});

test('a stop that no path reaches is named, and the walk is saved without a route', async () => {
  const { id: _, ...content } = church();
  const { plan, problem } = await withRoute(
    planAddStops(await store.read(), 'test-walk', [newStop(content, 'own-one')]),
    await store.read(),
    async () => ({ problem: 'farFromPath', index: 2 }),
  );
  expect(problem).toEqual({ code: 'farFromPath', stopId: 'own-one' });
  expect(plan.walk.ownRoute).toBeUndefined();
  const failed = await withRoute(plan, await store.read(), async () => {
    throw new Error('no worker');
  });
  expect(failed.problem).toEqual({ code: 'failed' });
});

test('a planned walk starts at its start, comes back for a loop, and has no overview', async () => {
  await mark('test-corner', { isChecked: true });
  const library = await store.read();
  const start = [19.029, 47.4985];
  const found = { stopIds: ['test-corner'], route: { coordinates: [start, corner().location.coordinates, start], climb: null } };
  const planned = showPlanned(library, { start, loop: true, avoidSteps: true }, found);
  expect(planned).toMatchObject({ shape: 'loop', start: { coordinates: start, avoidSteps: true }, route: { isCalculated: true } });
  expect(planned.route.climb).toBeUndefined();

  const plan = planSavePlanned(planned, { en: 'My loop' }, new Date('2026-12-15T10:00:00Z'), 'planned-one');
  await store.saveImport(plan);
  const walk = showWalk(await store.read(), 'planned-one');
  expect(walk.overview).toBeUndefined();
  expect(walk.route.geometry.coordinates).toEqual(found.route.coordinates);

  // Later changes of the stops are calculated from the start and back to it, avoiding steps again.
  calls.length = 0;
  const { id: _, ...content } = church();
  await saveWithRoute(planAddStops(await store.read(), 'planned-one', [newStop(content, 'own-one')]));
  expect(calls[0]).toEqual({ points: [start, corner().location.coordinates, church().location.coordinates, start], avoidSteps: true });
});

const PREFERENCES = { appearance: 'dark', uiLanguage: 'en', storyLanguage: 'same-as-ui' };

/** Everything new in version 2: a mark, a calculated route, and a planned walk without an overview. */
async function fillVersionTwo() {
  await importWalk(walkFile({ id: 'second-walk', stops: [square(), church()], route: undefined }));
  await mark('test-corner', { isChecked: true });
  await store.saveImport(planEditStop(await store.read(), 'second-walk', 'test-square', { ...square().story, hu: { ...square().story.hu, title: 'Saját cím' } }));
  await saveWithRoute(planMoveStop(await store.read(), 'test-walk', 'test-square', -1));
  const start = [19.029, 47.4985];
  const planned = showPlanned(await store.read(), { start, loop: false, avoidSteps: false }, {
    stopIds: ['test-corner'],
    route: { coordinates: [start, corner().location.coordinates], climb: 3 },
  });
  await store.saveImport(planSavePlanned(planned, { en: 'Planned test walk' }, new Date('2026-12-15T10:00:00Z'), 'planned-walk'));
}

test('backup version 2 keeps marks, calculated routes and planned walks', async () => {
  await fillVersionTwo();
  const { walks, stops } = await store.read();
  const text = writeBackup({ walks, stops }, PREFERENCES, new Date('2026-12-15T10:00:00Z'));
  if (process.env.WRITE_SAMPLE) writeFileSync('tests/fixtures/backup-v2.json', `${text}\n`);
  const { file, problems } = readBackup(text);
  expect(problems).toEqual([]);
  expect(file.library).toEqual({ walks, stops });
  expect(file.backupVersion).toBe(2);
});

// Never change this file. People have backups like it.
test('the version 2 sample still restores', async () => {
  const { file, problems } = readBackup(readFileSync('tests/fixtures/backup-v2.json', 'utf8'));
  expect(problems).toEqual([]);
  await store.restore(file);
  const library = await store.read();
  expect(showWalk(library, 'planned-walk')).toMatchObject({ start: { coordinates: [19.029, 47.4985] }, route: { climb: 3 } });
  expect(showWalk(library, 'test-walk').route.isCalculated).toBe(true);
  expect(showWalk(library, 'test-walk').stops[1].reviewStatus).toBe('reviewed');
  expect(showWalk(library, 'second-walk').stops[0].story.hu.title).toBe('Saját cím');
});

test('a version 1 backup becomes version 2 without changes to its walks', () => {
  const v1 = JSON.parse(readFileSync('tests/fixtures/backup-v1.json', 'utf8'));
  const { file } = readBackup(JSON.stringify(v1));
  expect(file.backupVersion).toBe(2);
  expect(file.library).toEqual(v1.library);
});

test('stops within reach of the start: there and back for a loop, with the time at the stop', () => {
  const start = [19.03, 47.4982];
  const stops = [corner(), church()]; // about 10 and 430 m away
  expect(withinReach(start, stops, { meters: 500 }, false).map(({ id }) => id)).toEqual(['test-corner', 'test-church']);
  expect(withinReach(start, stops, { meters: 500 }, true).map(({ id }) => id)).toEqual(['test-corner']);
  expect(withinReach(start, stops, { minutes: 6 }, false).map(({ id }) => id)).toEqual(['test-corner']);
});
