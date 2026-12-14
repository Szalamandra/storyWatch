// Adding stops to a saved walk and removing them. Like planImport(), these only work out what
// would change: the result goes to saveImport() of the store.
import { compareStop } from './importPlan.js';
import { stopsOnlyIn } from './library.js';

export const MOST_STOPS = 100; // the same limit as in a walk file

/** Stops from a checked file, as choices. `inWalk`: the walk already has it. */
export function stopsFromFile(fileStops, library, walkId) {
  const walk = library.walks.find(({ id }) => id === walkId);
  return fileStops.map((stop) => ({
    ...compareStop(stop, library, walkId),
    inWalk: walk.stopIds.includes(stop.id),
  }));
}

/** The stops of other walks, as choices. Made-up ones stay out of a real walk. */
export function stopsFromLibrary(library, walkId) {
  const walk = library.walks.find(({ id }) => id === walkId);
  return library.stops.flatMap((record) => {
    const usedIn = library.walks.filter(({ stopIds }) => stopIds.includes(record.id));
    const madeUp = usedIn.length > 0 && usedIn.every(({ illustrative }) => illustrative);
    if (walk.stopIds.includes(record.id) || (madeUp && !walk.illustrative)) return [];
    const alsoIn = usedIn.map(({ title }) => title);
    return [{ change: 'identical', record, alsoIn, maybeSameAs: null, inWalk: false }];
  });
}

/** A stop written in the app. `content` has passed the check of the format. */
export const newStop = (content, id = crypto.randomUUID()) => ({
  change: 'new',
  record: { id, base: content, overrides: {}, suggested: false },
  inWalk: false,
});

/** Puts the chosen stops before the stop with the ID `before`, or at the end. */
export function planAddStops(library, walkId, chosen, before = null) {
  const walk = library.walks.find(({ id }) => id === walkId);
  const added = chosen.filter(({ inWalk }) => !inWalk).map(({ record }) => record.id);
  const at = before === null ? walk.stopIds.length : walk.stopIds.indexOf(before);
  return {
    // `addedStopIds` lets a later import of the walk file keep them.
    walk: {
      ...walk,
      stopIds: walk.stopIds.toSpliced(at, 0, ...added),
      addedStopIds: [...(walk.addedStopIds ?? []), ...added],
    },
    stops: chosen.filter(({ change }) => change !== 'identical').map(({ record }) => record),
    removedStopIds: [],
  };
}

export function planRemoveStop(library, walkId, stopId) {
  const walk = library.walks.find(({ id }) => id === walkId);
  const without = (ids) => ids?.filter((id) => id !== stopId);
  return {
    walk: { ...walk, stopIds: without(walk.stopIds), ...(walk.addedStopIds && { addedStopIds: without(walk.addedStopIds) }) },
    stops: [],
    removedStopIds: stopsOnlyIn(library, walkId, [stopId]),
  };
}
