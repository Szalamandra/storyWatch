// Routes and planned walks on a small made-up street grid. No real map data is needed.
import { expect, test } from 'vitest';
import { buildPaths, isOpenToWalkers } from '../../scripts/paths.js';
import { lineLengthMeters } from '../../src/map/walkMath.js';
import { addSquare, newNetwork } from '../../src/routing/network.js';
import { arrange, planWalk, randomOne, seededRandom } from '../../src/routing/planWalk.js';
import { climbOf, routeThrough } from '../../src/routing/route.js';
import { openRouter } from '../../src/routing/tasks.js';

// A grid of 5 by 5 junctions, 0.002 degrees apart (about 150 m east-west, 220 m north-south). It
// crosses the edge between two squares at 19.02.
const WEST = 19.016;
const SOUTH = 47.49;
const STEP = 0.002;
const at = (x, y) => [WEST + x * STEP, SOUTH + y * STEP];
const nodeId = (x, y) => 1000 + x * 10 + y;

function grid({ steps = [], closed = [], extra = [] } = {}) {
  const elements = [];
  for (let x = 0; x < 5; x += 1) {
    for (let y = 0; y < 5; y += 1) {
      const [lon, lat] = at(x, y);
      elements.push({ type: 'node', id: nodeId(x, y), lon, lat });
    }
  }
  let id = 1;
  const way = (a, b, tags) => elements.push({ type: 'way', id: (id += 1), nodes: [nodeId(...a), nodeId(...b)], tags });
  for (let x = 0; x < 5; x += 1) {
    for (let y = 0; y < 5; y += 1) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (x + dx > 4 || y + dy > 4) continue;
        const name = `${x},${y}-${x + dx},${y + dy}`;
        const tags = { highway: steps.includes(name) ? 'steps' : 'footway', ...(closed.includes(name) && { access: 'private' }) };
        way([x, y], [x + dx, y + dy], tags);
      }
    }
  }
  elements.push(...extra);
  return elements;
}

const BORDER = [[[19, 47.48], [19.05, 47.48], [19.05, 47.51], [19, 47.51], [19, 47.48]]];
// The height rises towards the north: 10 m from one row to the next.
const heightAt = ([, lat]) => 100 + ((lat - SOUTH) / STEP) * 10;

function network(options) {
  const { squares } = buildPaths({ elements: grid(options), border: BORDER, heightAt });
  const ways = newNetwork();
  for (const square of squares.values()) addSquare(ways, square);
  return { ways, squares };
}

const length = (route) => Math.round(lineLengthMeters(route.coordinates));

test('only ways open to walkers are used', () => {
  expect(isOpenToWalkers({ highway: 'footway' })).toBe(true);
  expect(isOpenToWalkers({ highway: 'residential', access: 'private' })).toBe(false);
  expect(isOpenToWalkers({ highway: 'service', access: 'private', foot: 'yes' })).toBe(true);
  expect(isOpenToWalkers({ highway: 'motorway' })).toBe(false);
  expect(isOpenToWalkers({ highway: 'primary', foot: 'use_sidepath' })).toBe(false);
  expect(isOpenToWalkers({ highway: 'service', service: 'driveway' })).toBe(false);
  expect(isOpenToWalkers({ highway: 'construction', foot: 'yes' })).toBe(false);
});

test('the shortest way follows the grid, and squares fit together without a gap', () => {
  const { ways, squares } = network();
  expect([...squares.keys()].sort()).toEqual(['633-2374', '634-2374']);
  const { route } = routeThrough(ways, [at(0, 0), at(4, 0)]);
  expect(length(route)).toBe(Math.round(lineLengthMeters([at(0, 0), at(4, 0)])));
  expect(route.climb).toBe(0);
});

test('a closed way is left out, and a place far from every path gets no route', () => {
  const { ways } = network({ closed: ['0,0-1,0'] });
  const { route } = routeThrough(ways, [at(0, 0), at(1, 0)]);
  expect(length(route)).toBeGreaterThan(Math.round(lineLengthMeters([at(0, 0), at(1, 0)])) * 2);
  expect(routeThrough(ways, [at(0, 0), [19.03, 47.5]])).toEqual({ problem: 'farFromPath', index: 1 });
});

test('steps are taken when they save a lot, and avoided when asked', () => {
  // Every way north of the bottom row is steps, apart from the far east column.
  const steps = [0, 1, 2, 3].flatMap((x) => [0, 1, 2, 3].map((y) => `${x},${y}-${x},${y + 1}`));
  const { ways } = network({ steps });
  const direct = routeThrough(ways, [at(0, 0), at(0, 4)]).route;
  const around = routeThrough(ways, [at(0, 0), at(0, 4)], { avoidSteps: true }).route;
  expect(length(direct)).toBe(Math.round(lineLengthMeters([at(0, 0), at(0, 4)])));
  expect(length(around)).toBeGreaterThan(length(direct) * 2);
  // Uphill is counted the same on both ways: 40 m.
  expect([direct.climb, around.climb]).toEqual([40, 40]);
});

test('small ups and downs of the height data are not counted as climbing', () => {
  expect(climbOf([100, 102, 100, 102, 100])).toBe(0);
  expect(climbOf([100, 105, 100, 110])).toBe(15);
  expect(climbOf([100, null])).toBeNull();
});

/** Legs between places on a line, in minutes: place i stands at i * 10 minutes. */
const onALine = (positions) =>
  positions.map((a) => positions.map((b) => ({ minutes: Math.abs(a - b) * 10, meters: Math.abs(a - b) * 750 })));

test('the planner takes as many stops as fit, in the shortest order, with the way back for a loop', () => {
  // The start, then stops at 1, 2 and 6.
  const legs = onALine([0, 2, 1, 6]);
  const visits = [5, 5, 5];
  expect(planWalk({ legs, visits, budget: { minutes: 50 }, loop: false })).toMatchObject({
    order: [1, 0],
    total: { minutes: 30 },
  });
  // Back to the start costs 20 minutes more.
  const loop = planWalk({ legs, visits, budget: { minutes: 50 }, loop: true });
  expect(loop).toMatchObject({ order: [1, 0], total: { minutes: 50 } });
  expect(loop.leftOut).toEqual([{ item: 2, extra: { minutes: 85, meters: 6000 } }]);
  expect(planWalk({ legs, visits, budget: { meters: 4600 }, loop: false }).order).toEqual([1, 0, 2]);
});

test('an impossible budget gives an empty walk, never a walk over the budget', () => {
  const result = planWalk({ legs: onALine([0, 5]), visits: [5], budget: { minutes: 30 }, loop: true });
  expect(result.order).toEqual([]);
  expect(result.leftOut).toEqual([{ item: 0, extra: { minutes: 105, meters: 7500 } }]);
});

test('chosen stops are put in the best order even beyond the budget', () => {
  const result = arrange({ legs: onALine([0, 6, 2, 1]), visits: [5, 5, 5], chosen: [0, 1, 2], budget: { minutes: 10 }, loop: false });
  expect(result.order).toEqual([2, 1, 0]);
  expect(result.total.minutes).toBe(75);
});

test('the fast planner finds as many stops as the exact one, and nearly as short', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let round = 0; round < 12; round += 1) {
    const places = Array.from({ length: 14 }, () => [random() * 3000, random() * 3000]);
    const legs = places.map((a) =>
      places.map((b) => {
        const meters = Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3;
        return { meters, minutes: meters / 75 };
      }),
    );
    const task = { legs, visits: places.slice(1).map(() => 5), budget: { minutes: 60 + round * 10 }, loop: round % 2 === 0 };
    const exact = planWalk({ ...task, exactUpTo: 20 });
    const fast = planWalk({ ...task, exactUpTo: 0 });
    expect(fast.order.length).toBe(exact.order.length);
    expect(fast.total.minutes).toBeLessThanOrEqual(exact.total.minutes * 1.1);
  }
});

/** Places scattered over a square of `size` metres, with ways 1.3 times as long as a straight line. */
function scattered(count, seed, size = 3000) {
  const random = seededRandom(seed);
  const places = Array.from({ length: count }, () => [random() * size, random() * size]);
  return places.map((a) =>
    places.map((b) => {
      const meters = Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3;
      return { meters, minutes: meters / 75 };
    }),
  );
}

test('one random mix after another: each fits the budget, is new, and is nearly as full as the best', () => {
  const legs = scattered(16, 3, 1500);
  const task = { legs, visits: legs.slice(1).map(() => 5), budget: { minutes: 60 }, loop: true };
  const best = planWalk(task);
  const shown = [best.order];
  for (let seed = 1; seed <= 6; seed += 1) {
    const mix = randomOne({ ...task, random: seededRandom(seed), avoid: shown });
    expect(mix.same).toBe(false);
    expect(mix.total.minutes).toBeLessThanOrEqual(60);
    expect(mix.order.length).toBeGreaterThanOrEqual(best.order.length - 2);
    expect(mix.leftOut).toHaveLength(15 - mix.order.length);
    shown.push(mix.order);
  }
  expect(new Set(shown.map((order) => order.toSorted((a, b) => a - b).join())).size).toBe(7);
  // The same seed gives the same walk.
  expect(randomOne({ ...task, random: seededRandom(4) })).toEqual(randomOne({ ...task, random: seededRandom(4) }));
});

test('a random mix avoids the walks already shown, and says when it finds no other', () => {
  const legs = scattered(10, 5);
  const task = { legs, visits: legs.slice(1).map(() => 5), budget: { minutes: 45 }, loop: false };
  const first = randomOne({ ...task, random: seededRandom(1) });
  const second = randomOne({ ...task, random: seededRandom(1), avoid: [first.order] });
  expect(second.same).toBe(false);
  expect(second.order.toSorted()).not.toEqual(first.order.toSorted());
  // With one stop that fits, there is only one walk.
  const one = { legs: onALine([0, 1, 9]), visits: [5, 5], budget: { minutes: 20 }, loop: false };
  const only = randomOne({ ...one, random: seededRandom(2) });
  expect(only.order).toEqual([0]);
  expect(randomOne({ ...one, random: seededRandom(3), avoid: [[0]] })).toMatchObject({ order: [0], same: true });
});

test('the router plans on the paths, and stops further than the budget allows are left out', async () => {
  const { squares } = buildPaths({ elements: grid(), border: BORDER, heightAt });
  const router = openRouter(async (name) => (name === 'index' ? { squares: [...squares.keys()] } : squares.get(name)));
  const stops = [
    { id: 'near', coordinates: at(1, 0), visitMinutes: 5 },
    { id: 'middle', coordinates: at(2, 1), visitMinutes: 5 },
    { id: 'far', coordinates: [19.2, 47.6], visitMinutes: 5 },
  ];
  const result = await router.plan({ start: at(0, 0), stops, budget: { minutes: 30 }, loop: true, avoidSteps: false });
  expect(result.stopIds.toSorted()).toEqual(['middle', 'near']); // a loop is as long both ways
  expect(result.leftOut).toEqual([{ id: 'far', extra: null }]);
  expect(result.route.coordinates[0]).toEqual(at(0, 0).map((degrees) => Number(degrees.toFixed(6))));
  const chosen = await router.plan({ start: at(0, 0), stops, budget: { minutes: 30 }, loop: true, avoidSteps: false, chosenIds: ['middle'] });
  expect(chosen.stopIds).toEqual(['middle']);
  expect(chosen.leftOut.map(({ id }) => id)).toEqual(['near', 'far']);
  // Another walk: a random mix other than the one shown. Here only one other set fits.
  const another = await router.plan({ start: at(0, 0), stops, budget: { minutes: 14 }, loop: false, avoidSteps: false, seed: 1, avoid: [['near']] });
  expect(another).toMatchObject({ stopIds: ['middle'], same: false });
});
