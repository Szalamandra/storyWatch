import { distanceMeters } from '../map/walkMath.js';
import { strings } from '../i18n/strings.js';
import { showStop, stopsOnlyIn } from './library.js';

const SAME_PLACE_M = 30;

/**
 * Works out what saving a checked walk file would do to the library. Changes nothing itself.
 * The preview shows this and the store saves it, so the two cannot differ.
 *
 * With `asCopy` the walk and every changed stop get new IDs, and nothing already saved changes.
 */
export function planImport({ illustrative, walk: fileWalk }, library, options = {}) {
  const { asCopy = false, newId = () => crypto.randomUUID(), now = () => new Date().toISOString() } = options;
  const { id: fileId, stops: fileStops, ...content } = fileWalk;
  const saved = new Map(library.stops.map((stop) => [stop.id, stop]));
  const savedWalk = library.walks.find(({ id }) => id === fileId);
  const walkId = asCopy ? newId() : fileId;

  const stopPlans = fileStops.map(({ id: fileStopId, ...base }) => {
    const existing = saved.get(fileStopId);
    let change = 'new';
    if (existing) change = sameContent(existing.base, base) ? 'identical' : 'changed';
    const id = asCopy && change === 'changed' ? newId() : fileStopId;
    return {
      change,
      title: base.story,
      // Local edits stay when the imported content is replaced.
      record: { id, base, overrides: existing?.overrides ?? {}, suggested: existing?.suggested ?? false },
      alsoIn: library.walks.filter((walk) => walk.id !== fileId && walk.stopIds.includes(fileStopId)).map((walk) => walk.title),
      maybeSameAs: existing ? null : findDuplicate(base, library.stops),
    };
  });

  const walk = {
    id: walkId,
    illustrative,
    ...content,
    ...(asCopy && { title: copyTitle(content.title) }),
    stopIds: stopPlans.map(({ record }) => record.id),
    savedAt: now(),
  };

  const dropped = !asCopy && savedWalk ? savedWalk.stopIds.filter((id) => !walk.stopIds.includes(id)) : [];
  const stopsChanged = stopPlans.some(({ change }) => change === 'changed');
  let status = 'new';
  if (savedWalk) status = !stopsChanged && sameWalk(savedWalk, walk) ? 'identical' : 'update';

  return {
    status,
    canCopy: Boolean(savedWalk) || stopsChanged,
    stopPlans,
    droppedTitles: dropped.map((id) => saved.get(id).base.story),
    walk,
    stops: stopPlans.filter(({ change }) => change !== 'identical').map(({ record }) => record),
    removedStopIds: stopsOnlyIn(library, walkId, dropped),
  };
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
