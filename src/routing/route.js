// Finds the best way on foot. Plain functions over a network from network.js.
import { KIND, nearestPath } from './network.js';

/** A stop further than this from every way gets no route. A straight line there would be a guess. */
export const FARTHEST_FROM_PATH_M = 100;

/** How much longer a metre feels. Quiet paths win over a road that is a little shorter. */
const factors = (avoidSteps) => ({
  [KIND.path]: 1,
  [KIND.steps]: avoidSteps ? 20 : 1.5,
  [KIND.quietStreet]: 1.05,
  [KIND.bigRoad]: 1.3,
});

/** The height data is rough. Ups and downs smaller than this are not counted. */
const SMOOTHING_M = 3;

/**
 * The best ways from one place to several others. Both are results of nearestPath().
 * Returns one { meters, heights, line } per target, or null where nothing leads there.
 */
export function findWays(network, from, targets, { avoidSteps = false } = {}) {
  const factor = factors(avoidSteps);
  const cost = new Map();
  const cameBy = new Map();
  const heap = [];
  const reach = (node, value, step) => {
    if (value >= (cost.get(node) ?? Infinity)) return;
    cost.set(node, value);
    cameBy.set(node, step);
    push(heap, [value, node]);
  };
  // From the middle of a way one can leave at both ends.
  const { edge: first } = from;
  reach(first.a, from.along * factor[first.kind], { leaveBy: 'a' });
  reach(first.b, (first.meters - from.along) * factor[first.kind], { leaveBy: 'b' });

  const ends = new Set(targets.flatMap(({ edge }) => [edge.a, edge.b]));
  const done = new Set();
  while (heap.length && ends.size) {
    const [, node] = pop(heap);
    if (done.has(node)) continue;
    done.add(node);
    ends.delete(node);
    for (const edge of node.links) {
      const next = edge.a === node ? edge.b : edge.a;
      if (!done.has(next)) reach(next, cost.get(node) + edge.meters * factor[edge.kind], { edge, node });
    }
  }

  return targets.map((target) => {
    const { edge } = target;
    const ways = [
      { end: 'a', value: (cost.get(edge.a) ?? Infinity) + target.along * factor[edge.kind] },
      { end: 'b', value: (cost.get(edge.b) ?? Infinity) + (edge.meters - target.along) * factor[edge.kind] },
    ];
    if (edge === first) ways.push({ end: null, value: Math.abs(target.along - from.along) * factor[edge.kind] });
    const best = ways.reduce((one, other) => (other.value < one.value ? other : one));
    return best.value === Infinity ? null : describeWay(from, target, best.end, cameBy);
  });
}

/** `end` is the end of the target's way, 'a' or 'b', or null if both places are on the same way. */
function describeWay(from, target, end, cameBy) {
  if (!end) {
    const [one, other] = from.along <= target.along ? [from, target] : [target, from];
    const line = [one.place, ...one.edge.line.slice(one.leg, other.leg), other.place];
    return {
      meters: other.along - one.along,
      heights: [heightOn(from), heightOn(target)],
      line: one === from ? line : line.reverse(),
    };
  }
  // Backwards, from the target to the start.
  let node = target.edge[end];
  let { meters } = partOfWay(target, end);
  const { line } = partOfWay(target, end);
  const heights = [heightOn(target), node.height];
  let step = cameBy.get(node);
  while (!step.leaveBy) {
    const { edge, node: before } = step;
    line.push(...(edge.b === node ? edge.line.toReversed() : edge.line));
    meters += edge.meters;
    heights.push(before.height);
    node = before;
    step = cameBy.get(node);
  }
  const start = partOfWay(from, step.leaveBy);
  line.push(...start.line.reverse());
  heights.push(heightOn(from));
  return { meters: meters + start.meters, heights: heights.reverse(), line: line.reverse() };
}

/** From a place on a way to one of its ends. */
function partOfWay({ edge, leg, place, along }, end) {
  return end === 'a'
    ? { meters: along, line: [place, ...edge.line.slice(0, leg).reverse()] }
    : { meters: edge.meters - along, line: [place, ...edge.line.slice(leg)] };
}

function heightOn({ edge, along }) {
  if (edge.a.height === null || edge.b.height === null) return null;
  return edge.a.height + ((edge.b.height - edge.a.height) * along) / (edge.meters || 1);
}

/** Metres uphill, without the small ups and downs. null if any height is missing. */
export function climbOf(heights) {
  if (heights.includes(null)) return null;
  let climb = 0;
  let level = heights[0];
  for (const height of heights) {
    if (Math.abs(height - level) < SMOOTHING_M) continue;
    if (height > level) climb += height - level;
    level = height;
  }
  return Math.round(climb);
}

/**
 * One walk through all points in this order.
 * Returns { route: { coordinates, climb } } or { problem, index } for the point it cannot reach.
 */
export function routeThrough(network, points, options) {
  const places = points.map((point) => nearestPath(network, point));
  const lost = places.findIndex((place) => !place || place.off > FARTHEST_FROM_PATH_M);
  if (lost !== -1) return { problem: 'farFromPath', index: lost };
  const coordinates = [];
  const heights = [];
  for (let i = 1; i < places.length; i += 1) {
    const [way] = findWays(network, places[i - 1], [places[i]], options);
    if (!way) return { problem: 'noWay', index: i };
    coordinates.push(...way.line);
    heights.push(...way.heights);
  }
  const line = coordinates.filter(([lng, lat], i) => i === 0 || lng !== coordinates[i - 1][0] || lat !== coordinates[i - 1][1]);
  // Two stops at the same place: a line needs two points all the same.
  if (line.length === 1) line.push(line[0]);
  return { route: { coordinates: line.map((point) => point.map(round)), climb: climbOf(heights) } };
}

const round = (degrees) => Number(degrees.toFixed(6));

// A heap of [cost, node], smallest first.
function push(heap, item) {
  let i = heap.push(item) - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent][0] <= item[0]) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = item;
}

function pop(heap) {
  const top = heap[0];
  const item = heap.pop();
  if (!heap.length) return top;
  let i = 0;
  for (;;) {
    let child = 2 * i + 1;
    if (child >= heap.length) break;
    if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child += 1;
    if (item[0] <= heap[child][0]) break;
    heap[i] = heap[child];
    i = child;
  }
  heap[i] = item;
  return top;
}
