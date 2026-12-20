const EARTH_RADIUS_M = 6371000;
const WALKING_M_PER_MINUTE = 75; // 4.5 km/h on level ground
const CLIMB_M_PER_MINUTE = 10; // on top of that, uphill

/** `climb` in metres, or null if it is not known. */
export const walkingMinutes = (meters, climb) => meters / WALKING_M_PER_MINUTE + (climb ?? 0) / CLIMB_M_PER_MINUTE;

/** How far `minutes` of walking on level ground go, in metres. */
export const walkableMeters = (minutes) => minutes * WALKING_M_PER_MINUTE;

/** Metres in one degree of latitude, on the sphere distanceMeters() uses. */
const METERS_PER_DEGREE = (EARTH_RADIUS_M * Math.PI) / 180;

/** The box [west, south, east, north] that holds every point within `meters` of `center`. */
export function boxAround([lng, lat], meters) {
  const latitude = meters / METERS_PER_DEGREE;
  const longitude = latitude / Math.cos((lat * Math.PI) / 180);
  return [lng - longitude, lat - latitude, lng + longitude, lat + latitude];
}

export function lineLengthMeters(coordinates) {
  let total = 0;
  for (let i = 1; i < coordinates.length; i += 1) {
    total += distanceMeters(coordinates[i - 1], coordinates[i]);
  }
  return total;
}

export function distanceMeters([lng1, lat1], [lng2, lat2]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

/** Without a route there is no honest distance, so both walking figures are null. */
export function walkTotals(walk) {
  const meters = walk.route ? lineLengthMeters(walk.route.geometry.coordinates) : null;
  return {
    kilometers: meters && meters / 1000,
    walkingMinutes: meters && Math.round(walkingMinutes(meters, walk.route.climb)),
    visitMinutes: walk.stops.reduce((sum, stop) => sum + stop.visitMinutes, 0),
    stopCount: walk.stops.length,
  };
}

/** Metres from a position to the nearest stop; 0 when there is no walk to be far from. */
export function distanceToWalk(walk, { lng, lat }) {
  if (!walk.stops.length) return 0;
  return Math.min(...walk.stops.map((stop) => distanceMeters([lng, lat], stop.location.coordinates)));
}

const NEAR_ROUTE_M = 75;
const NEAR_CALCULATED_ROUTE_M = 105; // a little more than FARTHEST_FROM_PATH_M in routing/route.js

/** True if a stop is too far from the route line, for example one that was added later. */
export function routeMissesStops({ route, stops }) {
  if (!route) return false;
  const { coordinates } = route.geometry;
  const limit = route.isCalculated ? NEAR_CALCULATED_ROUTE_M : NEAR_ROUTE_M;
  return stops.some((stop) => {
    const point = stop.location.coordinates;
    return !coordinates.some((end, i) => nearestOnLeg(point, coordinates[Math.max(0, i - 1)], end).off <= limit);
  });
}

/** The nearest place on a short line and the metres to it. Over a few hundred metres the ground counts as flat. */
export function nearestOnLeg(point, start, end) {
  const shrink = Math.cos((point[1] * Math.PI) / 180);
  const flat = ([lng, lat]) => [(lng - point[0]) * shrink, lat - point[1]];
  const [[ax, ay], [bx, by]] = [flat(start), flat(end)];
  const [dx, dy] = [bx - ax, by - ay];
  const along = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  const degrees = Math.hypot(ax + along * dx, ay + along * dy);
  return {
    place: [start[0] + along * (end[0] - start[0]), start[1] + along * (end[1] - start[1])],
    off: (degrees * Math.PI * EARTH_RADIUS_M) / 180,
  };
}

/** Krisztina tér, where the app's walks begin. */
export const HOME = [19.0315, 47.4983];
export const HOME_RADIUS_M = 450; // MapView.jsx makes it smaller on a small screen, so the stops of the app show

/**
 * [[west, south], [east, north]] around the route and every stop, or with no walk a box around Krisztina tér,
 * `homeRadius` metres from it.
 */
export function walkBounds(walk, homeRadius = HOME_RADIUS_M) {
  const points = [
    ...(walk.start ? [walk.start.coordinates] : []),
    ...(walk.route?.geometry.coordinates ?? []),
    ...walk.stops.map((stop) => stop.location.coordinates),
  ];
  if (!points.length) {
    const [west, south, east, north] = boxAround(HOME, homeRadius);
    return [
      [west, south],
      [east, north],
    ];
  }
  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}
