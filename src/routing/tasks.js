// What worker.js does: loads the squares around the given places and calculates with them.
import { distanceMeters, walkingMinutes } from '../map/walkMath.js';
import { addSquare, nearestPath, newNetwork } from './network.js';
import { arrange, planWalk, randomOne, seededRandom } from './planWalk.js';
import { climbOf, FARTHEST_FROM_PATH_M, findWays, routeThrough } from './route.js';
import { squaresAround } from './squares.js';

/** Room for a detour around the places themselves. */
const MARGIN_M = 600;

/** More than this would take long on a phone. The nearest ones count. */
export const MOST_CANDIDATES = 40;

/**
 * `load(name)` reads a file of public/paths/. Returns the tasks; squares stay loaded between them.
 */
export function openRouter(load) {
  const network = newNetwork();
  const loaded = new Map();
  let index = null;
  let lastLegs = { key: null };

  async function networkAround(points) {
    index ??= load('index');
    index.catch(() => (index = null)); // so the next task tries again
    const { squares } = await index;
    const wanted = squaresAround(points, MARGIN_M).filter((name) => squares.includes(name));
    await Promise.all(
      wanted.map((name) => {
        if (!loaded.has(name)) {
          const square = load(name).then((data) => addSquare(network, data));
          loaded.set(name, square);
          square.catch(() => loaded.delete(name));
        }
        return loaded.get(name);
      }),
    );
    return network;
  }

  /** The ways between all places, once per set of places: changing the result asks for the same again. */
  async function legsBetween(points, options) {
    const key = JSON.stringify([points, options]);
    if (lastLegs.key === key) return lastLegs;
    const ways = await networkAround(points);
    const places = points.map((point) => nearestPath(ways, point));
    const onPath = places.map((place) => Boolean(place) && place.off <= FARTHEST_FROM_PATH_M);
    const reachable = places.filter((_, i) => onPath[i]);
    const legs = places.map((from, i) => {
      if (!onPath[i]) return places.map(() => null);
      const found = findWays(ways, from, reachable, options).values();
      return places.map((_, j) => {
        const way = onPath[j] ? found.next().value : null;
        return way && { meters: way.meters, minutes: walkingMinutes(way.meters, climbOf(way.heights)) };
      });
    });
    lastLegs = { key, legs, startOnPath: onPath[0] };
    return lastLegs;
  }

  return {
    /** { points, avoidSteps } → what routeThrough() returns */
    async route({ points, avoidSteps }) {
      return routeThrough(await networkAround(points), points, { avoidSteps });
    },

    /**
     * { start, stops: [{ id, coordinates, visitMinutes }], budget, loop, avoidSteps, chosenIds, seed, avoid }
     * With `chosenIds` exactly these stops are put in order. With a `seed`, a random mix of them that
     * fits, other than the sets of stop IDs in `avoid`. Without either, the most that fit.
     * Returns { problem } or { stopIds, total, leftOut: [{ id, extra }], route, same }: `same` says
     * that no mix other than those in `avoid` was found.
     */
    async plan({ start, stops, budget, loop, avoidSteps, chosenIds, seed, avoid = [] }) {
      const { near, far } = withinReach(start, stops, budget, loop);
      const { legs, startOnPath } = await legsBetween([start, ...near.map(({ coordinates }) => coordinates)], { avoidSteps });
      if (!startOnPath) return { problem: 'startFarFromPath' };
      const task = { legs, visits: near.map(({ visitMinutes }) => visitMinutes), budget, loop };
      const placeOf = (id) => near.findIndex((stop) => stop.id === id);
      const chosen = chosenIds?.map(placeOf);
      let found;
      if (chosen) found = arrange({ ...task, chosen });
      else if (seed !== undefined) {
        const shown = avoid.map((ids) => ids.map(placeOf).filter((place) => place >= 0));
        found = randomOne({ ...task, random: seededRandom(seed), avoid: shown });
      } else found = planWalk(task);
      const { order, total, leftOut, same = false } = found;
      const points = order.map((i) => near[i].coordinates);
      const { route = null } = order.length
        ? routeThrough(network, [start, ...points, ...(loop ? [start] : [])], { avoidSteps })
        : {};
      return {
        stopIds: order.map((i) => near[i].id),
        total,
        leftOut: [
          ...leftOut.map(({ item, extra }) => ({ id: near[item].id, extra })),
          ...far.map(({ id }) => ({ id, extra: null })),
        ],
        route,
        same,
      };
    },
  };
}

/** Even a straight line to the others would be too long, so their ways need no calculation. */
function withinReach(start, stops, budget, loop) {
  const ordered = stops
    .map((stop) => ({ stop, meters: distanceMeters(start, stop.coordinates) * (loop ? 2 : 1) }))
    .sort((a, b) => a.meters - b.meters);
  // Twice the budget: for a stop that just misses it, the result says what it would cost.
  const inReach = ({ stop, meters }) =>
    budget.minutes === undefined ? meters <= budget.meters * 2 : walkingMinutes(meters) + stop.visitMinutes <= budget.minutes * 2;
  const near = ordered.filter(inReach).slice(0, MOST_CANDIDATES);
  return { near: near.map(({ stop }) => stop), far: ordered.filter((item) => !near.includes(item)).map(({ stop }) => stop) };
}
