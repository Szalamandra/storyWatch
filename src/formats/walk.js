// The walk file, version 1. docs/PLAN.md section 4 describes it for people.
// Also runs in Node, for `npm run check-walk`, so nothing here may need a browser.
import { z } from 'zod';

export const WALK_FORMAT = 'storywatch.walk';
export const WALK_VERSION = 1;
export const STOPS_FORMAT = 'storywatch.stops';
export const STOPS_VERSION = 1;
export const MAX_WALK_BYTES = 5 * 1024 * 1024;

export const STOP_TEXTS = ['title', 'whatToLookFor', 'whyItMatters'];
const OVERVIEW_TEXTS = ['connection', 'styles', 'people'];

// The short `error` words are keys of `problem` in i18n/strings.js.
const line = z.string().trim().min(1).max(200);
const passage = z.string().trim().min(1).max(5000);
const id = z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'badId' });

/** One value per language. Either language may be missing, but not both. */
const inLanguages = (value) =>
  z
    .object({ en: value.optional(), hu: value.optional() })
    .refine((texts) => texts.en !== undefined || texts.hu !== undefined, { error: 'noLanguage' });

export const storyText = (name) => (name === 'title' ? line : passage);

const texts = (names) => inLanguages(z.object(Object.fromEntries(names.map((name) => [name, storyText(name)]))));

const inHungary = ([lng, lat]) => lng > 16 && lng < 23 && lat > 45.7 && lat < 48.6;

export const position = z.tuple([z.number(), z.number()]).superRefine((point, context) => {
  const [lng, lat] = point;
  // In Hungary both orders are valid numbers, and the wrong one lands in Saudi Arabia.
  if (!inHungary(point) && inHungary([lat, lng])) context.addIssue({ code: 'custom', message: 'swapped' });
  else if (Math.abs(lng) > 180 || Math.abs(lat) > 85) context.addIssue({ code: 'custom', message: 'outOfRange' });
});

export const sources = (supported) =>
  z.array(
    z.object({
      id,
      title: line,
      url: z.url({ protocol: /^https?$/, error: 'badLink' }),
      language: z.string().regex(/^[a-z]{2,3}$/, { error: 'badLanguage' }),
      accessedOn: z.iso.date({ error: 'badDate' }),
      supports: z.array(z.enum(supported)).optional(),
    }),
  );

export const routeLine = z.object({ type: z.literal('LineString'), coordinates: z.array(position).min(2).max(20_000) });

/** What a stop says, without its ID. Stored as `base` in the library. */
export const stopContent = z.object({
  category: z.enum(['residential', 'church', 'public', 'square', 'park', 'monument']), // `park` needs backup version 3
  location: z.object({ type: z.literal('Point'), coordinates: position }),
  visitMinutes: z.number().int().min(0).max(600),
  reviewStatus: z.enum(['draft', 'reviewed']),
  externalIds: z
    .object({ wikidata: z.string().regex(/^Q[1-9]\d*$/, { error: 'badWikidata' }).nullish() })
    .optional(),
  story: texts(STOP_TEXTS),
  sources: sources(STOP_TEXTS),
});

/** Everything about a walk except its stops. */
export const walkContent = z.object({
  title: inLanguages(line),
  subtitle: inLanguages(line).optional(),
  shape: z.enum(['loop', 'point-to-point']),
  overview: z.object({
    origin: z.enum(['authored', 'generated']),
    text: texts(OVERVIEW_TEXTS),
    sources: sources(OVERVIEW_TEXTS),
  }),
  route: z
    .object({
      origin: z.enum(['authored', 'generated']),
      geometry: routeLine,
    })
    .optional(),
});

/**
 * The opening of a Wikipedia article about the area of a walk, copied under the article's licence:
 * `sources` names the article in each language, `shortened` the languages where paragraphs were left
 * out. Only walks in the library have it, never a walk file.
 */
export const AREA_LICENCE = 'CC BY-SA 4.0';
export const areaText = z.object({
  text: inLanguages(passage),
  sources: sources(['text']).min(1).max(2),
  shortened: z.array(z.enum(['en', 'hu'])).max(2),
  licence: z.literal(AREA_LICENCE),
});

export const itemId = id;

/** Reports every ID that was already used earlier in the list. */
export function noRepeatedIds(items, context) {
  const seen = new Set();
  items.forEach((item, index) => {
    if (seen.has(item.id)) context.addIssue({ code: 'custom', message: 'duplicateId', path: [index, 'id'] });
    seen.add(item.id);
  });
}

/**
 * In a file, `house` is another name for `residential`. The library stores only `residential`,
 * so backups and older apps see no new value.
 */
const fileCategory = z
  .enum(['residential', 'house', ...stopContent.shape.category.options.slice(1)])
  .transform((category) => (category === 'house' ? 'residential' : category));

/**
 * A stop in a file may give its address instead of its coordinates. placeAddresses() then finds
 * the coordinates before the import, so the library only ever stores coordinates.
 * `"location": null` counts as no location, so it gets the same message as a missing one.
 * `place` says in words where a stop without a street is, such as "over the Danube", and `guess` that
 * its coordinates are only a guess. Both are for the list of places of the app (scripts/places.js):
 * placeAddresses() takes them off with the address, so they are never stored.
 */
const fileStop = z
  .object({
    id,
    ...stopContent.shape,
    category: fileCategory,
    location: stopContent.shape.location.nullish().transform((location) => location ?? undefined),
    address: line.optional(),
    place: inLanguages(line).optional(),
    guess: z.boolean().optional(),
  })
  .superRefine((stop, context) => {
    if (!stop.location && !stop.address) context.addIssue({ code: 'custom', message: 'noPlace', path: ['location'] });
  });

const stopList = z.array(fileStop).min(1).max(100).superRefine(noRepeatedIds);

export const walkFile = z.object({
  format: z.literal(WALK_FORMAT),
  schemaVersion: z.literal(WALK_VERSION),
  illustrative: z.boolean(),
  walk: z.object({
    id,
    ...walkContent.shape,
    stops: stopList,
  }),
});

/** Stops without a walk around them, to add to a walk in the app. */
export const stopsFile = z.object({
  format: z.literal(STOPS_FORMAT),
  schemaVersion: z.literal(STOPS_VERSION),
  illustrative: z.boolean(),
  stops: stopList,
});

/**
 * Reads a walk file. Returns { file, problems, warnings }.
 * With any problem `file` is null. A problem or warning is { path, code, values }.
 */
export function readWalk(text) {
  const { data, problem } = readJson(text);
  if (problem) return failed(problem);
  if (data?.format === 'storywatch.library-backup') return failed('isBackup');
  if (data?.format === STOPS_FORMAT) return failed('isStops');
  if (data?.format !== WALK_FORMAT) return failed('notAWalk');
  if (data.schemaVersion > WALK_VERSION) return failed('newerVersion');

  const { value, problems } = check(walkFile, data);
  if (!value) return { file: null, problems, warnings: [] };
  return { file: value, problems: [], warnings: [...unknownFields(data, value), ...withoutSources(value.walk)] };
}

/** Reads the stops of a stops file or of a walk file. Like readWalk(), with { illustrative, stops } as `file`. */
export function readStops(text) {
  const { data, problem } = readJson(text);
  if (problem) return failed(problem);
  if (data?.format === WALK_FORMAT) {
    const { file, ...rest } = readWalk(text);
    return { ...rest, file: file && { illustrative: file.illustrative, stops: file.walk.stops } };
  }
  if (data?.format === 'storywatch.library-backup') return failed('isBackup');
  if (data?.format !== STOPS_FORMAT) return failed('notStops');
  if (data.schemaVersion > STOPS_VERSION) return failed('newerVersion');

  const { value, problems } = check(stopsFile, data);
  if (!value) return { file: null, problems, warnings: [] };
  return { file: value, problems: [], warnings: [...unknownFields(data, value), ...stopsWithoutSources(value.stops, ['stops'])] };
}

export const failed = (code) => ({ file: null, problems: [{ path: [], code }], warnings: [] });

export function readJson(text) {
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { problem: 'notJson' };
  }
}

/** Runs a schema and turns its findings into { path, code, values }. */
export function check(schema, data) {
  const result = schema.safeParse(data, { error: commonCode });
  if (result.success) return { value: result.data, problems: [] };
  return {
    value: null,
    problems: result.error.issues.map(({ path, message, values }) => ({ path, code: message, values })),
  };
}

function commonCode(issue) {
  if (issue.input === undefined) return 'missing';
  if (issue.code === 'invalid_value') return 'notAllowed';
  if (issue.code === 'too_small' && issue.origin === 'string') return 'empty';
  if (issue.code === 'too_small' && issue.origin === 'array') return 'tooFew';
  if (issue.code === 'too_big' && issue.origin !== 'number') return 'tooLong';
  if (issue.code === 'too_small' || issue.code === 'too_big') return 'outOfRange';
  return 'wrongType';
}

/** Fields the format does not have, usually typing mistakes. The schema has already left them out. */
export function unknownFields(input, output, path = []) {
  if (typeof input !== 'object' || input === null) return [];
  return Object.keys(input).flatMap((key) => {
    const here = [...path, Array.isArray(input) ? Number(key) : key];
    return Object.hasOwn(output, key) ? unknownFields(input[key], output[key], here) : [{ path: here, code: 'unknownField' }];
  });
}

function withoutSources(walk) {
  const warnings = stopsWithoutSources(walk.stops, ['walk', 'stops']);
  if (!walk.overview.sources.length) warnings.unshift({ path: ['walk', 'overview'], code: 'noSources' });
  return warnings;
}

const stopsWithoutSources = (stops, path) =>
  stops.flatMap((stop, index) => (stop.sources.length ? [] : [{ path: [...path, index], code: 'noSources' }]));
