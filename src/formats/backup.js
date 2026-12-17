// The backup of a whole library, version 3. docs/PLAN.md section 5 describes it for people.
// Before changing anything here, read the skill `change-backup-format`: files people already
// have must stay readable.
import { z } from 'zod';
import { version as appVersion } from '../../package.json';
import { STORY_LANGUAGES } from '../i18n/story.js';
import { LANGUAGES } from '../i18n/strings.js';
import { PREFERENCES } from '../theme/appearance.js';
import {
  areaText,
  check,
  failed,
  itemId,
  noRepeatedIds,
  position,
  readJson,
  routeLine,
  stopContent,
  STOP_TEXTS,
  storyText,
  walkContent,
} from './walk.js';

export const BACKUP_FORMAT = 'storywatch.library-backup';
export const BACKUP_VERSION = 3;
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

/** UPGRADES[1] turns a version 1 backup into version 2, and so on. */
const UPGRADES = {
  // Version 2 allows walks without an overview. An older app cannot show those and refuses the file.
  1: (backup) => ({ ...backup, backupVersion: 2 }),
  // Version 3 allows the category `park`; parks used to be `square`. An older app refuses the file
  // as newer instead of failing on a category it does not know. Older content stays as it was.
  2: (backup) => ({ ...backup, backupVersion: 3 }),
};

const editedTexts = z.object(Object.fromEntries(STOP_TEXTS.map((name) => [name, storyText(name).optional()])));

const library = z
  .object({
    stops: z
      .array(
        z.object({
          id: itemId,
          base: stopContent,
          overrides: z.object({
            story: z.object({ en: editedTexts.optional(), hu: editedTexts.optional() }).optional(),
            reviewStatus: stopContent.shape.reviewStatus.optional(),
          }),
          suggested: z.boolean(),
        }),
      )
      .superRefine(noRepeatedIds),
    walks: z
      .array(
        z.object({
          id: itemId,
          illustrative: z.boolean(),
          ...walkContent.shape,
          overview: walkContent.shape.overview.optional(), // a walk planned in the app has none
          // The opening of a Wikipedia article about the area, chosen for a planned walk. New in version 3
          // without raising it: an older app restores the walk without it.
          area: areaText.optional(),
          stopIds: z.array(itemId).min(1).max(200), // up to 100 from a file and 100 added in the app
          addedStopIds: z.array(itemId).max(100).optional(),
          ownOrder: z.literal(true).optional(),
          start: z.object({ coordinates: position, avoidSteps: z.boolean() }).optional(),
          ownRoute: z
            .object({ geometry: routeLine, stopIds: z.array(itemId).min(1).max(200), climb: z.number().min(0).optional() })
            .optional(),
          savedAt: z.iso.datetime({ error: 'badDate' }),
        }),
      )
      .superRefine(noRepeatedIds),
  })
  .superRefine(({ stops, walks }, context) => {
    const known = new Set(stops.map(({ id }) => id));
    walks.forEach(({ stopIds }, walk) => {
      stopIds.forEach((id, index) => {
        const path = ['walks', walk, 'stopIds', index];
        if (!known.has(id)) context.addIssue({ code: 'custom', message: 'missingStop', path });
        if (stopIds.indexOf(id) !== index) context.addIssue({ code: 'custom', message: 'duplicateId', path });
      });
    });
  });

const backupFile = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    backupVersion: z.literal(BACKUP_VERSION),
    exportedAt: z.iso.datetime({ error: 'badDate' }),
    appVersion: z.string(),
    counts: z.object({ walks: z.number(), stops: z.number() }),
    library,
    preferences: z.object({
      appearance: z.enum(PREFERENCES),
      uiLanguage: z.enum(LANGUAGES),
      storyLanguage: z.enum(STORY_LANGUAGES),
    }),
  })
  .superRefine(({ counts, library: { walks, stops } }, context) => {
    if (counts.walks !== walks.length || counts.stops !== stops.length) {
      context.addIssue({ code: 'custom', message: 'countsDiffer' });
    }
  });

/** The text of a backup file. */
export function writeBackup({ walks, stops }, preferences, now = new Date()) {
  const backup = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    appVersion,
    counts: { walks: walks.length, stops: stops.length },
    library: { stops, walks },
    preferences,
  };
  return JSON.stringify(backup, null, 2);
}

/** Reads a backup. Returns { file, problems } like readWalk(). With any problem `file` is null. */
export function readBackup(text) {
  const { data, problem } = readJson(text);
  if (problem) return failed(problem);
  if (data?.format === 'storywatch.walk') return failed('isWalk');
  if (data?.format !== BACKUP_FORMAT || !(data.backupVersion >= 1)) return failed('notABackup');
  if (data.backupVersion > BACKUP_VERSION) return failed('newerVersion');

  let current = data;
  for (let version = data.backupVersion; version < BACKUP_VERSION; version += 1) current = UPGRADES[version](current);
  const { value, problems } = check(backupFile, current);
  return { file: value, problems };
}
