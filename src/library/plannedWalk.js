// Walks that the app puts together from stops of the library. ../routing/planWalk.js chooses the stops.
import { showStop } from './library.js';

/** The stops that may be used: switched on by the person, and drafts only if that was asked for. */
export function stopsToPlanWith(library, { categories, drafts }) {
  const allowed = library.stops.filter(({ suggested }) => suggested).map(showStop);
  const wanted = allowed.filter(({ category }) => categories.includes(category));
  const isDraft = ({ reviewStatus }) => reviewStatus === 'draft';
  return { stops: drafts ? wanted : wanted.filter((stop) => !isDraft(stop)), draftCount: wanted.filter(isDraft).length };
}

/** The result of the planner, in the same shape as showWalk() gives, so the map can show it unsaved. */
export function showPlanned(library, { start, loop, avoidSteps }, { stopIds, route }) {
  const stops = new Map(library.stops.map((stop) => [stop.id, stop]));
  return {
    id: 'planned',
    illustrative: false,
    shape: loop ? 'loop' : 'point-to-point',
    start: { coordinates: start, avoidSteps },
    route: {
      geometry: { type: 'LineString', coordinates: route.coordinates },
      ...(route.climb !== null && { climb: route.climb }),
      isCalculated: true,
    },
    stops: stopIds.map((id) => showStop(stops.get(id))),
  };
}

/** What saveImport() stores for it. It has no overview: nobody has written one. */
export function planSavePlanned(planned, title, now = new Date(), id = crypto.randomUUID()) {
  const { geometry, climb } = planned.route;
  const stopIds = planned.stops.map((stop) => stop.id);
  return {
    walk: {
      id,
      illustrative: false,
      title,
      shape: planned.shape,
      start: planned.start,
      stopIds,
      ownRoute: { geometry, stopIds, ...(climb !== undefined && { climb }) },
      savedAt: now.toISOString(),
    },
    stops: [],
    removedStopIds: [],
  };
}
