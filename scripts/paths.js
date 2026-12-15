// Turns OpenStreetMap ways into the squares of public/paths/. Plain functions, used by build-paths.js.
// src/routing/network.js reads the result and describes the format.
import { distanceMeters } from '../src/map/walkMath.js';
import { PLACES, SQUARE, squareOf } from '../src/routing/squares.js';

const NEVER = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'construction', 'proposed', 'raceway', 'corridor',
  'bus_guideway', 'busway', 'razed', 'abandoned', 'elevator', 'platform', 'cycleway', 'no', 'rest_area', 'services',
]);
const NEVER_EVEN_WITH_FOOT = new Set(['construction', 'proposed', 'razed', 'abandoned', 'no', 'raceway', 'elevator']);
const OPEN = new Set(['yes', 'designated', 'permissive', 'official']);
const CLOSED = new Set([
  'private', 'no', 'customers', 'delivery', 'residents', 'permit', 'employees', 'military', 'agricultural', 'forestry',
]);
const YARDS = new Set(['driveway', 'parking_aisle', 'drive-through', 'emergency_access']);

/** True if anybody may walk here. */
export function isOpenToWalkers({ highway, foot, access, service, indoor }) {
  if (NEVER_EVEN_WITH_FOOT.has(highway) || indoor === 'yes') return false;
  if (foot === 'use_sidepath' || CLOSED.has(foot)) return false;
  if (OPEN.has(foot)) return true;
  return !CLOSED.has(access) && !NEVER.has(highway) && !YARDS.has(service);
}

/** 0 path, 1 steps, 2 quiet street, 3 bigger road. The same numbers as in src/routing/network.js. */
export function kindOf({ highway }) {
  if (highway === 'steps') return 1;
  if (['residential', 'unclassified', 'service', 'road'].includes(highway)) return 2;
  return /^(primary|secondary|tertiary)/.test(highway) ? 3 : 0;
}

/** True if a point is inside the lines of a border, in any order and direction. */
export function isInside([lng, lat], lines) {
  let inside = false;
  for (const line of lines) {
    for (let i = 1; i < line.length; i += 1) {
      const [[x1, y1], [x2, y2]] = [line[i - 1], line[i]];
      if (y1 > lat !== y2 > lat && lng < x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1)) inside = !inside;
    }
  }
  return inside;
}

/** Leaves out points that lie within about a metre of the straight line. */
export function simplify(points, tolerance = 1) {
  if (points.length < 3) return points;
  const [start, end] = [points[0], points.at(-1)];
  const shrink = Math.cos((start[1] * Math.PI) / 180);
  const flat = ([lng, lat]) => [(lng - start[0]) * shrink * 111_195, (lat - start[1]) * 111_195];
  const [dx, dy] = flat(end);
  let [farthest, at] = [0, 0];
  points.slice(1, -1).forEach((point, i) => {
    const [x, y] = flat(point);
    const along = Math.min(1, Math.max(0, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    const off = Math.hypot(x - along * dx, y - along * dy);
    if (off > farthest) [farthest, at] = [off, i + 1];
  });
  if (farthest <= tolerance) return [start, end];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

/** `border`: lines of [lng, lat]. `heightAt(point)`: metres, or leave it out. */
export function buildPaths({ elements, border, heightAt = null }) {
  const place = new Map();
  const ways = new Map(); // neighbouring downloads both have the ways that cross between them
  for (const item of elements) {
    if (item.type === 'node') place.set(item.id, [item.lon, item.lat]);
    else if (isOpenToWalkers(item.tags)) ways.set(item.id, item);
  }

  // A way is cut where another one meets it: only there can a walker turn.
  const uses = new Map();
  for (const { nodes } of ways.values()) for (const id of nodes) uses.set(id, (uses.get(id) ?? 0) + 1);
  const edges = [];
  for (const { nodes, tags } of ways.values()) {
    let from = 0;
    for (let i = 1; i < nodes.length; i += 1) {
      if (i < nodes.length - 1 && uses.get(nodes[i]) === 1) continue;
      const ids = nodes.slice(from, i + 1);
      from = i;
      if (ids[0] === ids.at(-1) && ids.length < 3) continue;
      edges.push({ a: ids[0], b: ids.at(-1), kind: kindOf(tags), line: simplify(ids.map((id) => place.get(id))) });
    }
  }

  // Paths that nothing connects to the rest would only catch stops that then have no route.
  const next = new Map();
  const link = (a, b) => (next.get(a) ?? next.set(a, []).get(a)).push(b);
  for (const { a, b } of edges) {
    link(a, b);
    link(b, a);
  }
  let main = new Set();
  const seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (const id of group) {
      for (const other of next.get(id)) {
        if (!seen.has(other)) {
          seen.add(other);
          group.push(other);
        }
      }
    }
    if (group.length > main.size) main = new Set(group);
  }

  // Squares that touch Budapest, found by a fine grid of points. Each keeps the ways that start in it.
  const round = ([lng, lat]) => [Math.round(lng * PLACES), Math.round(lat * PLACES)];
  const wanted = new Map();
  const isWanted = (name, point) => {
    if (!wanted.has(name)) {
      const [x, y] = squareOf(point);
      let touches = false;
      for (let i = 0; i <= 10 && !touches; i += 1) {
        for (let j = 0; j <= 10 && !touches; j += 1) {
          touches = isInside([((x + i / 10) * SQUARE[0]) / PLACES, ((y + j / 10) * SQUARE[1]) / PLACES], border);
        }
      }
      wanted.set(name, touches);
    }
    return wanted.get(name);
  };
  const groups = new Map();
  let total = 0;
  for (const edge of edges) {
    const point = place.get(edge.a);
    const name = squareOf(point).join('-');
    if (!main.has(edge.a) || !isWanted(name, point)) continue;
    (groups.get(name) ?? groups.set(name, []).get(name)).push(edge);
    for (let i = 1; i < edge.line.length; i += 1) total += distanceMeters(edge.line[i - 1], edge.line[i]);
  }

  // Junctions get one number for the whole city, so that the squares fit together.
  const names = [...groups.keys()].sort();
  const number = new Map();
  const used = new Set(names.flatMap((name) => groups.get(name).flatMap(({ a, b }) => [a, b])));
  const bySquare = Map.groupBy([...used], (id) => squareOf(place.get(id)).join('-'));
  for (const name of [...bySquare.keys()].sort()) for (const id of bySquare.get(name)) number.set(id, number.size);

  const squares = new Map();
  for (const name of names) {
    const ids = [...new Set(groups.get(name).flatMap(({ a, b }) => [a, b]))].sort((a, b) => number.get(a) - number.get(b));
    const at = new Map(ids.map((id, i) => [id, i]));
    // Every list holds differences to the entry before: small numbers make small files.
    let last = [0, 0, 0];
    const nodes = ids.flatMap((id) => {
      const now = [number.get(id), ...round(place.get(id))];
      const step = now.map((value, i) => value - last[i]);
      last = now;
      return step;
    });
    squares.set(name, {
      nodes,
      ...(heightAt && { heights: ids.map((id) => Math.round(heightAt(place.get(id)))) }),
      edges: groups.get(name).map(({ a, b, kind, line }) => {
        let from = round(line[0]);
        const bends = line.slice(1, -1).flatMap((point) => {
          const now = round(point);
          const step = [now[0] - from[0], now[1] - from[1]];
          from = now;
          return step;
        });
        return [at.get(a), at.get(b), kind, ...bends];
      }),
    });
  }
  const report = `${ways.size} open ways, ${next.size} junctions, ${main.size} of them connected, ${Math.round(total / 1000)} km kept`;
  return { squares, report };
}
