const EARTH_RADIUS_M = 6371000;
const WALKING_M_PER_MINUTE = 75; // 4.5 km/h on level ground

export function lineLengthMeters(coordinates) {
  let total = 0;
  for (let i = 1; i < coordinates.length; i += 1) {
    total += distanceMeters(coordinates[i - 1], coordinates[i]);
  }
  return total;
}

function distanceMeters([lng1, lat1], [lng2, lat2]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

export function walkTotals(walk) {
  const meters = lineLengthMeters(walk.route.geometry.coordinates);
  return {
    kilometers: meters / 1000,
    walkingMinutes: Math.round(meters / WALKING_M_PER_MINUTE),
    visitMinutes: walk.stops.reduce((sum, stop) => sum + stop.visitMinutes, 0),
    stopCount: walk.stops.length,
  };
}

/** [[west, south], [east, north]] around the route and every stop. */
export function walkBounds(walk) {
  const points = [
    ...walk.route.geometry.coordinates,
    ...walk.stops.map((stop) => stop.location.coordinates),
  ];
  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}
