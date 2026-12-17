import { expect, test } from 'vitest';
import { buildCatalogue } from '../../scripts/catalogue.js';
import { packAddresses } from '../../src/formats/address.js';
import { readWalk } from '../../src/formats/walk.js';
import { planImport } from '../../src/library/importPlan.js';
import { choiceOf, overlaps, planAddForPlanning, stopsBeside } from '../../src/library/catalogue.js';
import { showWalk } from '../../src/library/library.js';
import { loadPlanSettings, PLAN_SETTINGS_KEY, savePlanSettings } from '../../src/library/planSettings.js';
import { church, corner, square, walkFile } from '../fixtures/walks.js';

const text = (file) => JSON.stringify(file);
const stopsFile = (stops) => ({ format: 'storywatch.stops', schemaVersion: 1, illustrative: false, stops });
// A made-up address list, packed as the app reads it: only this house is known.
const addresses = packAddresses([{ name: 'Próba utca', postcode: '1016', number: '1', coordinates: [19.031, 47.4975] }]);
const readAddresses = async (name) => addresses[name] ?? {};

test('the catalogue takes valid files, leaves out the others and says why', async () => {
  const addressed = { ...church(), id: 'test-addressed', location: undefined, address: '1016 Budapest, Próba utca 1' };
  const { index, files, skipped } = await buildCatalogue(
    [
      { name: 'a-walk', text: text(walkFile()) },
      { name: 'broken', text: '{ not json' },
      { name: 'made-up', text: text({ ...walkFile({ id: 'made-up' }), illustrative: true }) },
      { name: 'some-stops', text: text(stopsFile([square(), addressed])) },
      { name: 'clash', text: text(stopsFile([{ ...corner(), visitMinutes: 9 }])) },
    ],
    readAddresses,
  );
  expect(index.format).toBe('storywatch.catalogue');
  expect(index.files.map(({ name, kind }) => [name, kind])).toEqual([
    ['a-walk', 'walk'],
    ['some-stops', 'stops'],
  ]);
  expect(index.files[0]).toMatchObject({ id: 'test-walk', stops: 2, reviewed: 0, title: { en: 'Test walk' } });
  expect(skipped.map(({ name }) => name)).toEqual(['broken', 'made-up', 'clash']);
  expect(skipped[2].reasons[0]).toContain('test-corner');
  // Addresses become coordinates, and the files read like an imported file.
  const placed = files['some-stops'].stops.find(({ id }) => id === 'test-addressed');
  expect(placed.location.coordinates).toEqual([19.031, 47.4975]);
  expect(readWalk(text(files['a-walk'])).file).not.toBeNull();
});

test('stops beside a walk: the own ones first, then those of the app, never made-up ones', () => {
  let library = { walks: [], stops: [], openWalkId: null };
  const save = (plan) => {
    const stops = new Map(library.stops.map((stop) => [stop.id, stop]));
    for (const stop of plan.stops) stops.set(stop.id, stop);
    for (const id of plan.removedStopIds) stops.delete(id);
    const walks = plan.walk ? [...library.walks.filter(({ id }) => id !== plan.walk.id), plan.walk] : library.walks;
    library = { walks, stops: [...stops.values()], openWalkId: plan.walk?.id ?? library.openWalkId };
  };
  save(planImport(readWalk(text(walkFile({ stops: [corner()] }))).file, library));
  save(planImport(readWalk(text(walkFile({ id: 'second', stops: [square()] }))).file, library));
  save(planImport(readWalk(text({ ...walkFile({ id: 'made-up', stops: [{ ...church(), id: 'made-up-stop' }] }), illustrative: true })).file, library));
  const walk = showWalk(library, 'test-walk');
  const beside = stopsBeside(library, walk, [corner(), square(), church()]);
  expect(beside.map(({ stop, kind }) => [stop.id, kind])).toEqual([
    ['test-square', 'mine'],
    ['test-church', 'app'],
  ]);

  // Adding a stop of the app for planning puts it in the library, switched on for the planner.
  const plan = planAddForPlanning(library, [church()]);
  expect(plan.walk).toBeNull();
  expect(plan.stops).toMatchObject([{ id: 'test-church', suggested: true, overrides: {} }]);
  expect(choiceOf(library, church())).toMatchObject({ change: 'new', inWalk: false });
});

test('areas overlap when their boxes touch', () => {
  expect(overlaps([0, 0, 1, 1], [1, 1, 2, 2])).toBe(true);
  expect(overlaps([0, 0, 1, 1], [1.1, 0, 2, 1])).toBe(false);
});

test('the planner remembers its choices, but not the start, and ignores what it does not know', () => {
  const storage = new Map();
  const local = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  expect(loadPlanSettings(local)).toMatchObject({ start: null, budget: 'minutes-60', loop: true, drafts: false });
  savePlanSettings(local, { start: [19, 47], budget: 'meters-4000', loop: false, categories: ['church'], avoidSteps: true, drafts: true });
  expect(JSON.parse(storage.get(PLAN_SETTINGS_KEY))).not.toHaveProperty('start');
  expect(loadPlanSettings(local)).toEqual({ start: null, budget: 'meters-4000', loop: false, categories: ['church'], avoidSteps: true, drafts: true });
  storage.set(PLAN_SETTINGS_KEY, JSON.stringify({ budget: 'minutes-7', loop: 'yes', categories: ['church', 'castle'] }));
  expect(loadPlanSettings(local)).toMatchObject({ budget: 'minutes-60', loop: true, categories: ['church'] });
  storage.set(PLAN_SETTINGS_KEY, '{ broken');
  expect(loadPlanSettings(local).budget).toBe('minutes-60');
});

test('choices saved before parks existed keep parks where they kept squares; later choices are kept as they are', () => {
  const storage = new Map();
  const local = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  storage.set(PLAN_SETTINGS_KEY, JSON.stringify({ categories: ['church', 'square'] }));
  expect(loadPlanSettings(local).categories).toEqual(['church', 'square', 'park']);
  storage.set(PLAN_SETTINGS_KEY, JSON.stringify({ categories: ['church'] }));
  expect(loadPlanSettings(local).categories).toEqual(['church']);
  savePlanSettings(local, { ...loadPlanSettings(local), categories: ['square'] });
  expect(loadPlanSettings(local).categories).toEqual(['square']);
  expect(loadPlanSettings({ getItem: () => null }).categories).toContain('park');
});
