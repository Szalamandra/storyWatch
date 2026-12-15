import { distanceMeters } from '../map/walkMath.js';
import { strings } from '../i18n/strings.js';
import { showStop, stopsOnlyIn } from './library.js';

const SAME_PLACE_M = 30;

/**
 * Works out what saving a checked walk file would do to the library. Changes nothing itself.
 * The preview shows this and the store saves it, so the two cannot differ.
 *
 * With `asCopy` the walk and every changed stop get new IDs, and nothing already saved changes.
 * With `suggest` all stops of the file may be used in planned walks.
 */
export function planImport({ illustrative, walk: fileWalk }, library, options = {}) {
  const { asCopy = false, suggest = false, newId = () => crypto.randomUUID(), now = () => new Date().toISOString() } = options;
  const { id: fileId, stops: fileStops, ...content } = fileWalk;
  const savedWalk = library.walks.find(({ id }) => id === fileId);
  const walkId = asCopy ? newId() : fileId;

  const stopPlans = fileStops.map((stop) => {
    const plan = compareStop(stop, library, fileId);
    if (asCopy && plan.change === 'changed') plan.record.id = newId();
    if (suggest) plan.record.suggested = true;
    return plan;
  });
  const fileStopIds = stopPlans.map(({ record }) => record.id);
  const ownStops = asCopy ? [] : (savedWalk?.addedStopIds ?? []).filter((id) => !fileStopIds.includes(id));

  const ownOrder = !asCopy && savedWalk?.ownOrder;

  const walk = {
    id: walkId,
    illustrative,
    ...content,
    ...(asCopy && { title: copyTitle(content.title) }),
    stopIds: ownOrder ? keepOwnOrder(fileStopIds, savedWalk, ownStops) : keepOwnStops(fileStopIds, savedWalk, ownStops),
    ...(ownStops.length > 0 && { addedStopIds: ownStops }),
    ...(ownOrder && { ownOrder }),
    savedAt: now(),
  };
  if (!asCopy && ownRouteStays(savedWalk, walk, stopPlans, library)) walk.ownRoute = savedWalk.ownRoute;

  const dropped = !asCopy && savedWalk ? savedWalk.stopIds.filter((id) => !walk.stopIds.includes(id)) : [];
  const stopsChanged = stopPlans.some(({ change }) => change === 'changed');
  let status = 'new';
  if (savedWalk) status = !stopsChanged && sameWalk(savedWalk, walk) ? 'identical' : 'update';

  return {
    status,
    canCopy: Boolean(savedWalk) || stopsChanged,
    stopPlans,
    droppedTitles: dropped.map((id) => showStop(library.stops.find((stop) => stop.id === id)).story),
    walk,
    stops: stopPlans.filter(({ change }) => suggest || change !== 'identical').map(({ record }) => record),
    removedStopIds: stopsOnlyIn(library, walkId, dropped),
  };
}

/**
 * Compares a stop from a file with the library. `alsoIn` are the titles of other walks with it,
 * `isEdited` says that the person changed its text in the app, `losesCheck` that its text was checked
 * and is now another one.
 */
export function compareStop({ id, ...base }, library, walkId) {
  const existing = library.stops.find((stop) => stop.id === id);
  let change = 'new';
  if (existing) change = sameContent(existing.base, base) ? 'identical' : 'changed';
  const { reviewStatus, ...edits } = existing?.overrides ?? {};
  const newText = change === 'changed' && !sameContent(existing.base.story, base.story);
  return {
    change,
    // Local edits stay when the imported content is replaced.
    record: {
      id,
      base,
      overrides: newText || !reviewStatus ? edits : { ...edits, reviewStatus },
      suggested: existing?.suggested ?? false,
    },
    losesCheck: newText && reviewStatus === 'reviewed' && base.reviewStatus !== 'reviewed',
    isEdited: Boolean(existing?.overrides.story),
    alsoIn: library.walks.filter((walk) => walk.id !== walkId && walk.stopIds.includes(id)).map((walk) => walk.title),
    maybeSameAs: existing ? null : findDuplicate(base, library.stops),
  };
}

/** The route calculated in the app stays while it passes the same stops at the same places. */
function ownRouteStays(savedWalk, walk, stopPlans, library) {
  const ids = savedWalk?.ownRoute?.stopIds;
  if (!ids || ids.join() !== walk.stopIds.join()) return false;
  // Nothing was changed in the app and the file has a route: that one counts.
  if (walk.route && !walk.ownOrder && !walk.addedStopIds) return false;
  return stopPlans.every(({ record }) => {
    const saved = library.stops.find(({ id }) => id === record.id);
    return saved && sameContent(saved.base.location, record.base.location);
  });
}

/** Stops the person added stay behind the stop they followed, or at the end if that one is gone. */
function keepOwnStops(fileStopIds, savedWalk, ownStops) {
  const stopIds = [...fileStopIds];
  for (const id of savedWalk?.stopIds.filter((stopId) => ownStops.includes(stopId)) ?? []) {
    const place = savedWalk.stopIds.indexOf(id);
    const before = stopIds.indexOf(savedWalk.stopIds[place - 1]);
    if (place === 0) stopIds.unshift(id);
    else stopIds.splice(before < 0 ? stopIds.length : before + 1, 0, id);
  }
  return stopIds;
}

/** The order chosen in the app stays. A stop that is new in the file goes behind the one before it there. */
function keepOwnOrder(fileStopIds, savedWalk, ownStops) {
  const stopIds = savedWalk.stopIds.filter((id) => fileStopIds.includes(id) || ownStops.includes(id));
  fileStopIds.forEach((id, place) => {
    if (!stopIds.includes(id)) stopIds.splice(stopIds.indexOf(fileStopIds[place - 1]) + 1, 0, id);
  });
  return stopIds;
}

// Shortened, because a title over the limit of the format could not be restored from a backup.
const copyTitle = (title) =>
  Object.fromEntries(Object.entries(title).map(([language, text]) => [language, strings[language].copyTitle(text.slice(0, 180))]));

function sameWalk(saved, next) {
  const { savedAt: a, ...before } = saved;
  const { savedAt: b, ...after } = next;
  return sameContent(before, after);
}

export const sameContent = (a, b) => JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b));

function inOrder(value) {
  if (Array.isArray(value)) return value.map(inOrder);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, inOrder(value[key])]));
}

/** A saved stop with another ID that may be the same place. It is only pointed out, never merged. */
function findDuplicate(base, savedStops) {
  const match = savedStops.map(showStop).find((stop) => {
    const wikidata = base.externalIds?.wikidata;
    if (wikidata && wikidata === stop.externalIds?.wikidata) return true;
    const distance = distanceMeters(base.location.coordinates, stop.location.coordinates);
    return distance <= SAME_PLACE_M && similarName(base.story, stop.story);
  });
  return match?.story ?? null;
}

function similarName(one, other) {
  return Object.keys(one).some((language) => {
    if (!other[language]) return false;
    const [a, b] = [one, other].map((story) => plain(story[language].title));
    return a.includes(b) || b.includes(a);
  });
}

const plain = (name) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
