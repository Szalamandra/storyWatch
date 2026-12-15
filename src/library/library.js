import { STOP_TEXTS } from '../formats/walk.js';

// Plain functions over the library's data: { walks, stops, openWalkId }.

/** The stop as the app shows it: the imported content with local edits on top. */
export function showStop({ id, base, overrides }) {
  const story = { ...base.story };
  for (const [language, texts] of Object.entries(overrides.story ?? {})) {
    const edited = { ...story[language], ...texts };
    // After a reimport without this language, a single edited field is not a story.
    if (STOP_TEXTS.every((name) => edited[name])) story[language] = edited;
  }
  return { ...base, id, story, reviewStatus: overrides.reviewStatus ?? base.reviewStatus };
}

/**
 * A saved walk with its stops filled in, in the same shape as in a walk file. The route calculated in
 * the app takes the place of the one from the file, but only while it fits the order of the stops.
 */
export function showWalk(library, walkId) {
  const walk = library.walks.find(({ id }) => id === walkId);
  if (!walk) return null;
  const { stopIds, savedAt, ownRoute, ...rest } = walk;
  const stops = new Map(library.stops.map((stop) => [stop.id, stop]));
  const fits = ownRoute && ownRoute.stopIds.join() === stopIds.join();
  const route = fits ? { geometry: ownRoute.geometry, climb: ownRoute.climb, isCalculated: true } : walk.route;
  return { ...rest, ...(route && { route }), stops: stopIds.map((id) => showStop(stops.get(id))) };
}

/** Which of these stops no walk uses, apart from the given one. */
export function stopsOnlyIn(library, walkId, stopIds) {
  const elsewhere = new Set(library.walks.filter(({ id }) => id !== walkId).flatMap((walk) => walk.stopIds));
  return stopIds.filter((id) => !elsewhere.has(id));
}

export function planDelete(library, walkId) {
  const { stopIds } = library.walks.find(({ id }) => id === walkId);
  return { walkId, stopIds: stopsOnlyIn(library, walkId, stopIds) };
}
