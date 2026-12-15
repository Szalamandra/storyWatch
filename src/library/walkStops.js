// Changing the stops of a saved walk. Like planImport(), these only work out what would change:
// the result goes to saveImport() of the store.
import { check, STOP_TEXTS, stopContent } from '../formats/walk.js';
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

/**
 * Puts the chosen stops before the stop with the ID `before`, or at the end. With `suggest` they may be
 * used in planned walks. `stopsChanged` says in all these plans that the walk needs another route.
 */
export function planAddStops(library, walkId, chosen, before = null, { suggest = false } = {}) {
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
    stops: chosen
      .filter(({ change }) => suggest || change !== 'identical')
      .map(({ record }) => (suggest ? { ...record, suggested: true } : record)),
    removedStopIds: [],
    stopsChanged: true,
  };
}

/**
 * The stop leaves the walk but stays in the library, on the map, for planned walks and other walks.
 * Only a made-up stop goes when no other walk has it: it must not turn up beside real ones.
 */
export function planRemoveStop(library, walkId, stopId) {
  const walk = library.walks.find(({ id }) => id === walkId);
  const without = (ids) => ids?.filter((id) => id !== stopId);
  return {
    walk: { ...walk, stopIds: without(walk.stopIds), ...(walk.addedStopIds && { addedStopIds: without(walk.addedStopIds) }) },
    stops: [],
    removedStopIds: walk.illustrative ? stopsOnlyIn(library, walkId, [stopId]) : [],
    stopsChanged: true,
  };
}

/** Deletes a stop that no walk has. Stops of walks are removed from the walk first. */
export function planDeleteStop(library, stopId) {
  if (library.walks.some(({ stopIds }) => stopIds.includes(stopId))) throw new Error(`Stop ${stopId} is in a walk.`);
  return { walk: null, stops: [], removedStopIds: [stopId] };
}

/** Swaps a stop with its neighbour: `by` is -1 or 1. */
export function planMoveStop(library, walkId, stopId, by) {
  const walk = library.walks.find(({ id }) => id === walkId);
  const at = walk.stopIds.indexOf(stopId);
  const neighbour = walk.stopIds[at + by];
  // `ownOrder` says that the order of the walk file no longer counts. Moving an added stop leaves it.
  const isAdded = (id) => walk.addedStopIds?.includes(id);
  const ownOrder = walk.ownOrder || !(isAdded(stopId) || isAdded(neighbour));
  return {
    walk: { ...walk, stopIds: walk.stopIds.with(at, neighbour).with(at + by, stopId), ...(ownOrder && { ownOrder }) },
    stops: [],
    removedStopIds: [],
    stopsChanged: true,
  };
}

/**
 * Checks edited texts, { en, hu } with all three texts each. A language with no text at all is left
 * out, unless the original has it: then the missing texts are reported.
 */
export function checkStory(texts, original) {
  const isEmpty = (code) => STOP_TEXTS.every((name) => !texts[code][name].trim());
  const codes = Object.keys(texts).filter((code) => original[code] || !isEmpty(code));
  return check(stopContent.shape.story, Object.fromEntries(codes.map((code) => [code, texts[code]])));
}

/** Keeps the imported texts and stores only what differs, so a later import cannot undo an edit. */
export function planEditStop(library, walkId, stopId, story) {
  const record = library.stops.find(({ id }) => id === stopId);
  const { story: _, ...others } = record.overrides;
  const edits = Object.entries(story).flatMap(([code, texts]) => {
    const changed = STOP_TEXTS.filter((name) => texts[name] !== record.base.story[code]?.[name]);
    return changed.length ? [[code, Object.fromEntries(changed.map((name) => [name, texts[name]]))]] : [];
  });
  return {
    walk: library.walks.find(({ id }) => id === walkId),
    stops: [{ ...record, overrides: { ...others, ...(edits.length && { story: Object.fromEntries(edits) }) } }],
    removedStopIds: [],
  };
}

/**
 * Says about a stop that its facts were checked, or may be used in planned walks, or takes that back.
 * Only a tap of the person does this. A checked stop may be used, unless that is switched off later.
 */
export function planMarkStop(library, walkId, stopId, { isChecked, suggested }) {
  // walkId is null for a stop shown beside the walk: the open walk stays as it is.
  const record = library.stops.find(({ id }) => id === stopId);
  const { reviewStatus: _, ...others } = record.overrides;
  let next = { ...record, suggested: suggested ?? (isChecked || record.suggested) };
  if (isChecked !== undefined) {
    const reviewStatus = isChecked ? 'reviewed' : 'draft';
    next = { ...next, overrides: { ...others, ...(reviewStatus !== record.base.reviewStatus && { reviewStatus }) } };
  }
  return { walk: library.walks.find(({ id }) => id === walkId), stops: [next], removedStopIds: [] };
}
