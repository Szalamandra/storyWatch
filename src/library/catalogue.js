// The stops and walks that come with the app, made by `npm run build-catalogue` (public/catalogue/).
// They are read like files: nothing is in the library until the person adds it.
import { readStops, readWalk } from '../formats/walk.js';
import { compareStop } from './importPlan.js';
import { isMadeUp, showStop } from './library.js';

const folder = () => `${import.meta.env.BASE_URL}catalogue/`;

/** The list of files, or an empty one if it cannot be read. */
export async function loadCatalogueIndex() {
  try {
    const reply = await fetch(`${folder()}index.json`);
    if (!reply.ok) throw new Error(`catalogue/index.json: ${reply.status}`);
    return (await reply.json()).files;
  } catch (error) {
    console.warn('The stops of the app cannot be read.', error);
    return [];
  }
}

/** One file, checked like an imported one: { file, problems, warnings }. */
export async function loadCatalogueFile(name) {
  const reply = await fetch(`${folder()}${name}.json`);
  if (!reply.ok) throw new Error(`catalogue/${name}.json: ${reply.status}`);
  const text = await reply.text();
  const result = readWalk(text);
  return result.problems[0]?.code === 'isStops' ? readStops(text) : result;
}

/** [west, south, east, north] boxes that overlap. */
export const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * The stops to show beside a walk: the person's own ones that are not in it, then those of the app
 * that are not in the library. { stop, kind: 'mine' | 'app' }, each stop once. Made-up stops never
 * show beside a walk; real ones also show when no walk is open, which is how a new person finds them.
 */
export function stopsBeside(library, walk, catalogueStops) {
  const inWalk = new Set(walk.stops.map(({ id }) => id));
  const mine = library.stops
    .filter(({ id }) => !inWalk.has(id) && !isMadeUp(library, id))
    .map((record) => ({ stop: showStop(record), kind: 'mine' }));
  const known = new Set(library.stops.map(({ id }) => id));
  const fromApp = catalogueStops.filter(({ id }) => !inWalk.has(id) && !known.has(id)).map((stop) => ({ stop, kind: 'app' }));
  return [...mine, ...fromApp];
}

/**
 * Adds stops of the app to the library, for planned walks: the person tapped `Add them for planning`.
 * A stop already there keeps its edits, as with a file.
 */
export function planAddForPlanning(library, stops) {
  return {
    walk: null,
    stops: stops.map((stop) => ({ ...compareStop(stop, library, null).record, suggested: true })),
    removedStopIds: [],
  };
}

/** A stop of the app as a choice for planAddStops(). */
export const choiceOf = (library, stop) => ({ ...compareStop(stop, library, null), inWalk: false });
