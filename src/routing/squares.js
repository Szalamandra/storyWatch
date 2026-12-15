// The path data is cut into squares of about 2 km. Places are whole numbers: degrees times PLACES,
// about one metre.
export const PLACES = 1e5;
export const SQUARE = [3000, 2000]; // 0.03 degrees east-west, 0.02 north-south

export const squareOf = ([lng, lat]) => [
  Math.floor(Math.round(lng * PLACES) / SQUARE[0]),
  Math.floor(Math.round(lat * PLACES) / SQUARE[1]),
];

/** The names of all squares that a box around these points touches, `margin` metres wider. */
export function squaresAround(points, margin) {
  const [north, east] = [margin / 111_195, margin / 75_000];
  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  const [x1, y1] = squareOf([Math.min(...lngs) - east, Math.min(...lats) - north]);
  const [x2, y2] = squareOf([Math.max(...lngs) + east, Math.max(...lats) + north]);
  const names = [];
  for (let x = x1; x <= x2; x += 1) for (let y = y1; y <= y2; y += 1) names.push(`${x}-${y}`);
  return names;
}
