// A simple hand-drawn background around the demo area. It only gives the route some
// context when there is no street map; shapes are approximate.
const PARKS = [
  [[19.0249, 47.5022], [19.0284, 47.4994], [19.0297, 47.4998], [19.0262, 47.5029], [19.0249, 47.5022]],
  [[19.0335, 47.4966], [19.0352, 47.4957], [19.0356, 47.4961], [19.0342, 47.497], [19.0335, 47.4966]],
  [[19.0364, 47.4941], [19.0398, 47.4921], [19.0408, 47.4929], [19.0374, 47.4948], [19.0364, 47.4941]],
];
const BLOCKS = [
  [[19.0298, 47.4984], [19.0311, 47.4977], [19.0325, 47.4977], [19.031, 47.4989], [19.0298, 47.4984]],
  [[19.0282, 47.4966], [19.0304, 47.4968], [19.0304, 47.4974], [19.0282, 47.4985], [19.0282, 47.4966]],
  [[19.032, 47.4954], [19.0343, 47.4941], [19.0352, 47.4946], [19.0325, 47.4961], [19.032, 47.4954]],
  [[19.0331, 47.4984], [19.0345, 47.4974], [19.0358, 47.4977], [19.0337, 47.4993], [19.0331, 47.4984]],
  [[19.0288, 47.4946], [19.0303, 47.4922], [19.0318, 47.4926], [19.0298, 47.4952], [19.0288, 47.4946]],
];
const STREETS = [
  [[19.0276, 47.5017], [19.0312, 47.4991], [19.0339, 47.4971], [19.0358, 47.4957], [19.0374, 47.4947], [19.0392, 47.4936]],
  [[19.0276, 47.4989], [19.0294, 47.498], [19.0312, 47.4972], [19.0328, 47.4967], [19.0351, 47.4953], [19.0397, 47.4928]],
  [[19.0351, 47.4973], [19.0325, 47.4968], [19.031, 47.4965], [19.0298, 47.4959], [19.0286, 47.4949], [19.0305, 47.4917]],
  [[19.031, 47.4965], [19.0322, 47.4956], [19.0344, 47.4944], [19.036, 47.4935], [19.0372, 47.4921]],
  [[19.0294, 47.498], [19.0312, 47.4991], [19.0317, 47.4996]],
  [[19.0276, 47.5026], [19.0287, 47.5018], [19.0316, 47.4996], [19.0333, 47.4983], [19.0346, 47.4974]],
];

const collection = (type, shapes) => ({
  type: 'geojson',
  data: {
    type: 'FeatureCollection',
    features: shapes.map((shape) => ({
      type: 'Feature',
      properties: {},
      geometry: { type, coordinates: type === 'Polygon' ? [shape] : shape },
    })),
  },
});

const background = (tokens) => ({
  id: 'background',
  type: 'background',
  paint: { 'background-color': tokens.background },
});

/** Shown for the moment before the street map or schematic is ready. */
export function emptyStyle(tokens) {
  return { version: 8, sources: {}, layers: [background(tokens)] };
}

export function schematicStyle(tokens) {
  return {
    version: 8,
    sources: {
      parks: collection('Polygon', PARKS),
      blocks: collection('Polygon', BLOCKS),
      streets: collection('LineString', STREETS),
    },
    layers: [
      background(tokens),
      { id: 'parks', type: 'fill', source: 'parks', paint: { 'fill-color': tokens.park } },
      { id: 'blocks', type: 'fill', source: 'blocks', paint: { 'fill-color': tokens.block } },
      {
        id: 'streets',
        type: 'line',
        source: 'streets',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': tokens.street,
          'line-width': ['interpolate', ['exponential', 2], ['zoom'], 14, 4, 18, 40],
        },
      },
    ],
  };
}
