// The addresses of Budapest from an OpenStreetMap extract, for public/addresses/.
// A walk or stops file may give a stop's address instead of its coordinates (src/formats/address.js).
import { metersBetween, streetKey } from '../src/formats/address.js';
import { attribute, eachLine, unescape } from './osm.js';
import { isInside } from './paths.js';

const DOUBLE_M = 30; // the same address twice this close, such as a building and its entrance, is kept once

/** Every node and way with a street and house number, inside `border`. Returns { houses, report }. */
export async function readAddresses(file, border) {
  const found = []; // { name, postcode, number, coordinates } or { ..., nodes } for ways
  let element = null;
  let relations = 0;
  await eachLine(file, (line) => {
    const start = line.trimStart();
    if (start.startsWith('<node ') || start.startsWith('<way ') || start.startsWith('<relation ')) {
      const type = start.slice(1, start.indexOf(' '));
      element = { type, tags: {}, nodes: [] };
      if (type === 'node') element.coordinates = [Number(attribute(start, 'lon')), Number(attribute(start, 'lat'))];
      if (start.endsWith('/>')) element = null;
    } else if (element && start.startsWith('<nd ')) element.nodes.push(Number(attribute(start, 'ref')));
    else if (element && start.startsWith('<tag ')) element.tags[unescape(attribute(start, 'k'))] = unescape(attribute(start, 'v'));
    else if (element && /^<\/(node|way|relation)>/.test(start)) {
      const { tags } = element;
      if (tags['addr:street'] && tags['addr:housenumber']) {
        if (element.type === 'relation') relations += 1;
        else {
          found.push({
            name: tags['addr:street'].trim(),
            postcode: /^\d{4}$/.test(tags['addr:postcode'] ?? '') ? tags['addr:postcode'] : null,
            number: tags['addr:housenumber'].trim(),
            ...(element.type === 'node' ? { coordinates: element.coordinates } : { nodes: element.nodes }),
          });
        }
      }
      element = null;
    }
  });

  // A way gets the middle of its points. A closed way repeats its first point at the end.
  const wanted = new Set(found.flatMap(({ nodes }) => nodes ?? []));
  const places = new Map();
  await eachLine(file, (line) => {
    const start = line.trimStart();
    if (!start.startsWith('<node ')) return;
    const id = Number(attribute(start, 'id'));
    if (wanted.has(id)) places.set(id, [Number(attribute(start, 'lon')), Number(attribute(start, 'lat'))]);
  });
  for (const house of found) {
    if (!house.nodes) continue;
    const ids = house.nodes.at(0) === house.nodes.at(-1) ? house.nodes.slice(1) : house.nodes;
    const points = ids.map((id) => places.get(id)).filter(Boolean);
    house.coordinates = points.length ? [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length) : null;
    delete house.nodes;
  }

  const houses = [];
  const seen = new Map(); // street key and number → coordinates already kept
  let outside = 0;
  let doubles = 0;
  for (const house of found) {
    if (!house.coordinates) continue;
    if (!isInside(house.coordinates, border)) {
      outside += 1;
      continue;
    }
    const key = `${streetKey(house.name)}|${house.number}|${house.postcode}`;
    const kept = seen.get(key) ?? [];
    if (kept.some((place) => metersBetween(place, house.coordinates) < DOUBLE_M)) {
      doubles += 1;
      continue;
    }
    seen.set(key, [...kept, house.coordinates]);
    houses.push(house);
  }
  const streets = new Set(houses.map(({ name }) => name)).size;
  const report = `${houses.length} addresses on ${streets} streets; left out: ${outside} outside Budapest, ${doubles} doubles, ${relations} on relations`;
  return { houses, report };
}
