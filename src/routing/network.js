// The ways people can walk, put together from the squares in public/paths/. scripts/paths.js writes
// them. One square:
//   nodes    [number, x, y, number, x, y, …]   junctions, as differences to the one before. The number
//            is the same in every square, so neighbours fit together.
//   heights  metres above the sea, one per junction. May be missing.
//   edges    [[from, to, kind, dx, dy, …]]   from and to are places in `nodes`, then the bends of the way
import { distanceMeters, nearestOnLeg } from '../map/walkMath.js';
import { PLACES } from './squares.js';

/** A way from one junction to the next. */
export const KIND = { path: 0, steps: 1, quietStreet: 2, bigRoad: 3 };

export const newNetwork = () => ({ nodes: new Map(), edges: [] });

export function addSquare(network, { nodes, heights, edges }) {
  const here = [];
  let [number, x, y] = [0, 0, 0];
  for (let i = 0; i < nodes.length; i += 3) {
    number += nodes[i];
    x += nodes[i + 1];
    y += nodes[i + 2];
    if (!network.nodes.has(number)) {
      network.nodes.set(number, { place: [x / PLACES, y / PLACES], height: heights?.[i / 3] ?? null, links: [] });
    }
    here.push(network.nodes.get(number));
  }
  for (const [from, to, kind, ...bends] of edges) {
    const [a, b] = [here[from], here[to]];
    const line = [a.place];
    let [bendX, bendY] = a.place.map((degrees) => Math.round(degrees * PLACES));
    for (let i = 0; i < bends.length; i += 2) {
      bendX += bends[i];
      bendY += bends[i + 1];
      line.push([bendX / PLACES, bendY / PLACES]);
    }
    line.push(b.place);
    let meters = 0;
    for (let i = 1; i < line.length; i += 1) meters += distanceMeters(line[i - 1], line[i]);
    const edge = { a, b, kind, line, meters };
    network.edges.push(edge);
    a.links.push(edge);
    if (a !== b) b.links.push(edge);
  }
}

/**
 * The nearest place on any way: { edge, leg, place, along, off }. `leg` counts the pieces of the line,
 * `along` is in metres from its beginning and `off` the distance to the point. null without any way.
 */
export function nearestPath(network, point) {
  let best = null;
  for (const edge of network.edges) {
    let along = 0;
    for (let leg = 1; leg < edge.line.length; leg += 1) {
      const [start, end] = [edge.line[leg - 1], edge.line[leg]];
      const { place, off } = nearestOnLeg(point, start, end);
      if (!best || off < best.off) best = { edge, leg, place, off, along: along + distanceMeters(start, place) };
      along += distanceMeters(start, end);
    }
  }
  return best;
}
