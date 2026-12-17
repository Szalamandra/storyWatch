import 'fake-indexeddb/auto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, expect, test } from 'vitest';
import { BACKUP_VERSION, readBackup, writeBackup } from '../../src/formats/backup.js';
import { describeProblem } from '../../src/formats/describeProblem.js';
import { readWalk } from '../../src/formats/walk.js';
import { strings } from '../../src/i18n/strings.js';
import { planImport } from '../../src/library/importPlan.js';
import { showWalk } from '../../src/library/library.js';
import { openLibraryStore } from '../../src/library/libraryStore.js';
import { church, park, square, walkFile } from '../fixtures/walks.js';

const PREFERENCES = { appearance: 'system', uiLanguage: 'hu', storyLanguage: 'en' };

let store;
let count = 0;
const newStore = () => openLibraryStore(`backup-${(count += 1)}`);
beforeEach(async () => {
  store = await newStore();
});

const save = async (file, options) =>
  store.saveImport(planImport(readWalk(JSON.stringify(file)).file, await store.read(), options));
const backupNow = async () => writeBackup(await store.read(), PREFERENCES);
const problems = (backup) => {
  const text = typeof backup === 'string' ? backup : JSON.stringify(backup);
  const result = readBackup(text);
  expect(result.file).toBeNull();
  return result.problems.map((problem) => describeProblem(problem, strings.en));
};

/** Two walks that share a stop, one of them without a route, and a local edit. */
async function fillLibrary() {
  await save(walkFile());
  await save(walkFile({ id: 'second-walk', stops: [square(), church()], route: undefined }));
  const { stops, walks } = await store.read();
  stops.find(({ id }) => id === 'test-square').overrides = { story: { hu: { title: 'Saját cím' } } };
  await store.restore({ library: { stops, walks }, preferences: PREFERENCES });
}

test('a restored backup brings back walks, the shared stop, local edits and preferences', async () => {
  await fillLibrary();
  const before = await store.read();
  const { file } = readBackup(await backupNow());

  store = await newStore();
  await save(walkFile({ id: 'other', stops: [church()] }));
  await store.restore(file);
  const after = await store.read();
  expect(after).toEqual(before);
  expect(after.newPreferences).toEqual(PREFERENCES);
  expect(showWalk(after, 'second-walk').stops[0].story.hu.title).toBe('Saját cím');
  expect(showWalk(after, 'second-walk').stops[0].story.hu.whatToLookFor).toBe('Kitalált részlet. Nem valódi.');

  await store.preferencesApplied();
  expect((await store.read()).newPreferences).toBeNull();
});

test('a stop that is in no walk, as after removing it or adding it for planning, is backed up too', async () => {
  await fillLibrary();
  const library = await store.read();
  const loose = { ...library.stops.find(({ id }) => id === 'test-church'), id: 'loose-stop', suggested: true };
  await store.saveImport({ walk: null, stops: [loose], removedStopIds: [] });
  const before = await store.read();
  expect(before.openWalkId).toBe(library.openWalkId);
  const { file } = readBackup(await backupNow());

  store = await newStore();
  await store.restore(file);
  expect(await store.read()).toEqual(before);
});

test('an empty library can be backed up and restored', async () => {
  const { file } = readBackup(await backupNow());
  await save(walkFile());
  await store.restore(file);
  expect(await store.read()).toMatchObject({ walks: [], stops: [], openWalkId: null });
});

test('a copy of a walk with the longest allowed title can still be restored', async () => {
  const file = walkFile({ title: { en: 'x'.repeat(200) } });
  await save(file);
  await save(file, { asCopy: true });
  expect(readBackup(await backupNow()).problems).toEqual([]);
});

// Never change this file. People have backups like it.
test('the version 1 sample still restores', async () => {
  const { file, problems: found } = readBackup(readFileSync('tests/fixtures/backup-v1.json', 'utf8'));
  expect(found).toEqual([]);
  await store.restore(file);
  const library = await store.read();
  expect(library.walks.map(({ id }) => id).sort()).toEqual(['second-walk', 'test-walk']);
  expect(showWalk(library, 'second-walk').stops[0].story.hu.title).toBe('Saját cím');
  expect(library.newPreferences).toEqual(PREFERENCES);
});

/** Version 3: a park, in a walk without a route that shares a stop with another walk, with a local edit. */
test('backup version 3 keeps parks', async () => {
  await save(walkFile());
  await save(walkFile({ id: 'park-walk', title: { en: 'Park walk', hu: 'Parkséta' }, stops: [park(), square()], route: undefined }));
  const { stops, walks } = await store.read();
  stops.find(({ id }) => id === 'test-park').overrides = { story: { hu: { title: 'Saját park' } } };
  await store.restore({ library: { stops, walks }, preferences: PREFERENCES });
  const library = await store.read();
  const text = writeBackup(library, PREFERENCES, new Date('2026-12-16T10:00:00Z'));
  if (process.env.WRITE_SAMPLE) writeFileSync('tests/fixtures/backup-v3.json', `${text}\n`);
  const { file, problems: found } = readBackup(text);
  expect(found).toEqual([]);
  expect(file.backupVersion).toBe(3);
  expect(file.library).toEqual({ walks: library.walks, stops: library.stops });
});

// Never change these files. People have backups like them.
test('every backup sample still restores', async () => {
  const samples = readdirSync('tests/fixtures').filter((name) => /^backup-v\d+\.json$/.test(name));
  expect(samples).toHaveLength(BACKUP_VERSION);
  for (const name of samples) {
    const { file, problems: found } = readBackup(readFileSync(`tests/fixtures/${name}`, 'utf8'));
    expect(found, name).toEqual([]);
    store = await newStore();
    await store.restore(file);
    const library = await store.read();
    expect(library.walks.length, name).toBe(file.counts.walks);
    expect(library.stops.length, name).toBe(file.counts.stops);
  }
  const library = await store.read(); // the last one, version 3
  expect(showWalk(library, 'park-walk').stops[0]).toMatchObject({ category: 'park', story: { hu: { title: 'Saját park' } } });
});

test('damaged, newer, inconsistent and wrong files are refused with a reason', async () => {
  await fillLibrary();
  const text = await backupNow();
  const changed = (change) => {
    const backup = JSON.parse(text);
    change(backup);
    return problems(backup);
  };
  expect(problems(text.slice(0, -40))).toEqual([strings.en.problem.notJson]);
  expect(problems('null')).toEqual([strings.en.problem.notABackup]);
  expect(problems(walkFile())).toEqual([strings.en.problem.isWalk]);
  expect(changed((backup) => (backup.backupVersion = BACKUP_VERSION + 1))).toEqual([strings.en.problem.newerVersion]);
  expect(changed((backup) => (backup.backupVersion = 'one'))).toEqual([strings.en.problem.notABackup]);
  expect(changed((backup) => (backup.counts.stops = 7))).toEqual([strings.en.problem.countsDiffer]);
  expect(
    changed((backup) => {
      backup.library.stops = backup.library.stops.filter(({ id }) => id !== 'test-church');
      backup.counts.stops = 2;
    }),
  ).toEqual(['Walk 1 → Stop 2: this stop is not in the backup']);
});

test('a restore that fails midway changes nothing', async () => {
  await fillLibrary();
  const before = await store.read();
  const { file } = readBackup(await backupNow());
  // A function cannot be stored, so the last write fails after everything was cleared.
  await expect(store.restore({ ...file, preferences: { appearance: () => {} } })).rejects.toThrow();
  expect(await store.read()).toEqual(before);
});
