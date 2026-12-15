// Chooses stops for a walk: as many as fit, then the shortest way between them. Plain functions.
//
// `legs[i][j]` is the way from place i to place j: { minutes, meters }, or null if there is none.
// Place 0 is the start and place n is candidate n - 1.

/** Up to this many candidates every combination is compared. Above, a good one is looked for. */
export const EXACT_UP_TO = 12;

/**
 * `visits`: minutes at each candidate. `budget`: { minutes } or { meters }, where minutes include the
 * visits. Returns { order, total, leftOut }: places of candidates, and what one more would cost.
 */
export function planWalk({ legs, visits, budget, loop, exactUpTo = EXACT_UP_TO }) {
  const measure = measureFor(legs, visits, budget, loop);
  const all = visits.map((_, i) => i);
  const order = visits.length <= exactUpTo ? bestOfAll(all, measure) : goodOne(all, measure);
  return describe(order, all, legs, visits, loop);
}

/** For `Another walk`: this many random mixes are compared. */
export const RANDOM_TRIES = 16;

/**
 * A walk from a random mix. The candidates are tried in a shuffled order and put in where they cost
 * least, as long as the walk still fits; then the order is made as short as it gets. Of several mixes
 * the one with the most stops wins, so a far stop does not use up the whole walk. `random()` gives
 * numbers from 0 to 1, so a test can repeat it. `avoid` lists sets of candidates already shown: those
 * do not count. Returns what planWalk() does, and `same` if no other mix was found.
 */
export function randomOne({ legs, visits, budget, loop, random, avoid = [], tries = RANDOM_TRIES }) {
  const measure = measureFor(legs, visits, budget, loop);
  const all = visits.map((_, i) => i);
  const shown = new Set(avoid.map(setKey));
  const better = (a, b) => !b || a.length > b.length || (a.length === b.length && lengthOf(a, measure) < lengthOf(b, measure));
  let first = null;
  let best = null;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const mix = shuffled(all, random);
    let order = [];
    // A second round, because a shorter order can leave room for a stop that did not fit before.
    for (let round = 0; round < 2; round += 1) {
      for (const item of mix) {
        if (order.includes(item)) continue;
        const longer = insertCheapest(order, item, measure);
        if (longer.length <= measure.limit) order = longer.order;
      }
      order = improve(order, measure);
    }
    first ??= order;
    if (!shown.has(setKey(order)) && better(order, best)) best = order;
  }
  return { ...describe(best ?? first, all, legs, visits, loop), same: !best };
}

const setKey = (items) => items.toSorted((a, b) => a - b).join();

function shuffled(items, random) {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

/** Numbers from 0 to 1 that repeat for the same `seed` (mulberry32). */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The best order of exactly these candidates, however long it gets. */
export function arrange({ legs, visits, chosen, budget, loop }) {
  const measure = { ...measureFor(legs, visits, budget, loop), limit: Infinity };
  const order = chosen.length <= EXACT_UP_TO ? bestOfAll(chosen, measure) : improve(goodOne(chosen, measure), measure);
  return describe(order, visits.map((_, i) => i), legs, visits, loop);
}

/** One number to keep small: minutes or metres. Places here count from 0 without the start. */
function measureFor(legs, visits, budget, loop) {
  const inMinutes = budget.minutes !== undefined;
  const size = (from, to) => {
    const leg = legs[from][to];
    return leg ? (inMinutes ? leg.minutes : leg.meters) : Infinity;
  };
  return {
    limit: inMinutes ? budget.minutes : budget.meters,
    start: (to) => size(0, to + 1) + (inMinutes ? visits[to] : 0),
    between: (from, to) => size(from + 1, to + 1) + (inMinutes ? visits[to] : 0),
    home: (from) => (loop ? size(from + 1, 0) : 0),
  };
}

const lengthOf = (order, { start, between, home }) =>
  order.length ? order.reduce((sum, to, i) => sum + (i ? between(order[i - 1], to) : start(to)), home(order.at(-1))) : 0;

/** For every set of stops and every last stop in it: the shortest way. Then the largest set that fits. */
function bestOfAll(items, measure) {
  const n = items.length;
  const shortest = new Float64Array((1 << n) * n).fill(Infinity);
  const before = new Int8Array((1 << n) * n).fill(-1);
  for (let i = 0; i < n; i += 1) shortest[(1 << i) * n + i] = measure.start(items[i]);
  let best = { count: 0, length: 0, set: 0, last: -1 };
  for (let set = 1; set < 1 << n; set += 1) {
    const count = bitsIn(set);
    for (let last = 0; last < n; last += 1) {
      const length = shortest[set * n + last];
      if (length > measure.limit || length === Infinity) continue;
      const whole = length + measure.home(items[last]);
      if (whole <= measure.limit && whole < Infinity && (count > best.count || (count === best.count && whole < best.length))) {
        best = { count, length: whole, set, last };
      }
      for (let next = 0; next < n; next += 1) {
        if (set & (1 << next)) continue;
        const at = (set | (1 << next)) * n + next;
        const longer = length + measure.between(items[last], items[next]);
        if (longer < shortest[at]) {
          shortest[at] = longer;
          before[at] = last;
        }
      }
    }
  }
  const order = [];
  for (let { set, last } = best; last !== -1; ) {
    order.unshift(items[last]);
    const previous = before[set * n + last];
    set &= ~(1 << last);
    last = previous;
  }
  return order;
}

function bitsIn(set) {
  let count = 0;
  for (let rest = set; rest; rest &= rest - 1) count += 1;
  return count;
}

/** Puts in the cheapest stop again and again, tidies the order, and tries other first stops. */
function goodOne(items, measure) {
  let best = [];
  for (const first of items) {
    let order = lengthOf([first], measure) <= measure.limit ? [first] : [];
    if (!order.length || lengthOf(order, measure) === Infinity) continue;
    for (;;) {
      let next = null;
      for (const item of items) {
        if (order.includes(item)) continue;
        const longer = insertCheapest(order, item, measure);
        if (longer.length <= measure.limit && longer.length < (next?.length ?? Infinity)) next = longer;
      }
      if (!next) break;
      order = improve(next.order, measure);
    }
    if (order.length > best.length || (order.length === best.length && lengthOf(order, measure) < lengthOf(best, measure))) {
      best = order;
    }
  }
  return best;
}

function insertCheapest(order, item, measure) {
  let best = { length: Infinity, order };
  for (let at = 0; at <= order.length; at += 1) {
    const longer = order.toSpliced(at, 0, item);
    const length = lengthOf(longer, measure);
    if (length < best.length) best = { length, order: longer };
  }
  return best;
}

/** Turns parts of the walk around and moves single stops, as long as that makes it shorter. */
function improve(order, measure) {
  let best = order;
  let length = lengthOf(best, measure);
  for (let better = true; better; ) {
    better = false;
    for (let i = 0; i < best.length; i += 1) {
      for (let j = 0; j < best.length; j += 1) {
        const turned = i < j && [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)];
        const moved = i !== j && best.toSpliced(i, 1).toSpliced(j, 0, best[i]);
        for (const other of [turned, moved]) {
          if (!other) continue;
          const shorter = lengthOf(other, measure);
          if (shorter < length - 1e-6) {
            [best, length, better] = [other, shorter, true];
          }
        }
      }
    }
  }
  return best;
}

function describe(order, all, legs, visits, loop) {
  const measures = {
    minutes: measureFor(legs, visits, { minutes: Infinity }, loop),
    meters: measureFor(legs, visits, { meters: Infinity }, loop),
  };
  const total = { minutes: lengthOf(order, measures.minutes), meters: lengthOf(order, measures.meters) };
  const leftOut = all
    .filter((item) => !order.includes(item))
    .map((item) => {
      const extra = (name) => insertCheapest(order, item, measures[name]).length - total[name];
      const minutes = extra('minutes');
      return { item, extra: minutes === Infinity ? null : { minutes, meters: extra('meters') } };
    });
  return { order, total, leftOut };
}
