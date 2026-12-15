// Adds the route to a change of a walk, so that saveImport() stores both together.
import { showWalk } from '../library/library.js';

/**
 * `plan` is what planImport() or a function of walkStops.js worked out, `askRoute` comes from router.js.
 * The route of a file is kept as long as nobody changed which stops there are, or their order.
 * Returns { plan, problem }. Without a way the walk is saved all the same; `problem` then says why:
 * { code: 'farFromPath' or 'noWay', stopId }, stopId null for the start, or { code: 'failed' }.
 */
export async function withRoute(plan, library, askRoute) {
  const walk = walkAfter(plan, library);
  const isOwn = plan.stopsChanged || walk.ownOrder || walk.addedStopIds?.length > 0;
  if (walk.route?.isCalculated || (walk.route && !isOwn)) return { plan, problem: null };
  const { ownRoute: _, ...rest } = plan.walk;
  const without = { ...plan, walk: rest };
  const { points, stopIds } = pointsOf(walk);
  if (points.length < 2) return { plan: without, problem: null };
  try {
    const { route, problem, index } = await askRoute({ points, avoidSteps: walk.start?.avoidSteps ?? false });
    if (problem) return { plan: without, problem: { code: problem, stopId: stopIds[index] } };
    const ownRoute = {
      geometry: { type: 'LineString', coordinates: route.coordinates },
      stopIds: walk.stops.map(({ id }) => id),
      ...(route.climb !== null && { climb: route.climb }),
    };
    return { plan: { ...plan, walk: { ...rest, ownRoute } }, problem: null };
  } catch (error) {
    console.warn('The route could not be calculated.', error);
    return { plan: without, problem: { code: 'failed' } };
  }
}

/** The walk as it will be after the plan is saved. */
function walkAfter({ walk, stops }, library) {
  const changed = new Set(stops.map(({ id }) => id));
  return showWalk({ walks: [walk], stops: [...library.stops.filter(({ id }) => !changed.has(id)), ...stops] }, walk.id);
}

/** The places to walk through. `stopIds` says which stop each one is, or null for the start. */
function pointsOf({ start, stops, shape }) {
  const points = stops.map(({ location }) => location.coordinates);
  const stopIds = stops.map(({ id }) => id);
  if (start) {
    points.unshift(start.coordinates);
    stopIds.unshift(null);
  }
  if (shape === 'loop' && points.length > 1) {
    points.push(points[0]);
    stopIds.push(stopIds[0]);
  }
  return { points, stopIds };
}
