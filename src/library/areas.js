// The area guide that comes with the app: public/catalogue/areas.json, made by `npm run build-catalogue` from
// content/areas.json. A walk that nobody wrote an overview for tells about the neighbourhoods of its stops.
import { readAreas } from '../formats/areas.js';
import { distanceMeters } from '../map/walkMath.js';

const NEAR_STOP_M = 300; // the person's own stop is in the area of the nearest listed stop, this close
export const MOST_TOLD = 3; // areas of a walk that get their text; the others are only named

let loading = null;

/** The areas of the app: [] when the guide cannot be read. Read once. */
export function loadAreas() {
  loading ??= fetch(`${import.meta.env.BASE_URL}catalogue/areas.json`)
    .then((reply) => {
      if (!reply.ok) throw new Error(`catalogue/areas.json: ${reply.status}`);
      return reply.text();
    })
    .then((text) => readAreas(text).file?.areas ?? [])
    .catch((error) => {
      console.warn('The area guide cannot be read.', error);
      loading = null; // the next walk tries again
      return [];
    });
  return loading;
}

/**
 * The areas of the stops, in the order the walk comes to them: { named, told }. `told` are those with the most
 * stops, at most three, the earlier one first where they are equal; also in the order of the walk. `places` is
 * the list of the app's stops. One of them is only in the area that lists it, or in none.
 */
export function areasOf(stops, areas, places) {
  const listedIn = new Map(areas.flatMap((area) => area.stops.map((id) => [id, area])));
  const listed = places.filter(({ id }) => listedIn.has(id));
  const ofApp = new Set(places.map(({ id }) => id));

  const nearest = ({ location }) => {
    let best = null;
    for (const { id, coordinates } of listed) {
      const meters = distanceMeters(location.coordinates, coordinates);
      if (meters <= NEAR_STOP_M && (!best || meters < best.meters)) best = { meters, area: listedIn.get(id) };
    }
    return best?.area;
  };

  const counts = new Map(); // in the order of the walk
  for (const stop of stops) {
    const area = listedIn.get(stop.id) ?? (ofApp.has(stop.id) ? undefined : nearest(stop));
    if (area) counts.set(area, (counts.get(area) ?? 0) + 1);
  }
  const named = [...counts.keys()];
  const most = named.toSorted((a, b) => counts.get(b) - counts.get(a)).slice(0, MOST_TOLD); // equal ones keep their order
  return { named, told: named.filter((area) => most.includes(area)) };
}
