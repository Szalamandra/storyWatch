export const ROUTE_SOURCE = 'sw-route';
export const ROUTE_CASING_LAYER = 'sw-route-casing';
export const ROUTE_LAYER = 'sw-route';

/**
 * Returns one complete style: basemap plus our route.
 *
 * The route is rebuilt from app data on every call and never copied from the map's current
 * style, so repeated theme switches cannot lose or duplicate it. Any camera in the basemap
 * style is dropped: the app owns the camera.
 */
export function composeStyle(basemap, routeGeometry, tokens) {
  const { center, zoom, bearing, pitch, ...style } = basemap;

  const layers = style.layers.map((layer) => {
    // Patterns would hide our colours, and the dark style names one that does not exist.
    const { 'fill-pattern': pattern, ...paint } = layer.paint ?? {};
    return { ...layer, paint: { ...paint, ...quietColors(layer, tokens) } };
  });
  if (!routeGeometry) return { ...style, layers };

  const routeLayers = [
    routeLine(ROUTE_CASING_LAYER, tokens.routeCasing, [14, 8, 18, 14]),
    routeLine(ROUTE_LAYER, tokens.route, [14, 4, 18, 8]),
  ];
  layers.splice(routePosition(layers), 0, ...routeLayers);

  return {
    ...style,
    sources: {
      ...style.sources,
      [ROUTE_SOURCE]: {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: routeGeometry },
      },
    },
    layers,
  };
}

/**
 * Just below the street names, so they stay readable and nothing else covers the route.
 * "The first label" is not enough: OpenFreeMap's dark style has labels below its roads.
 */
function routePosition(layers) {
  const streetNames = layers.findIndex(
    (layer) => layer.type === 'symbol' && layer['source-layer'] === 'transportation_name',
  );
  if (streetNames !== -1) return streetNames;
  return layers.findLastIndex((layer) => layer.type !== 'symbol') + 1;
}

/** Our colours for the parts of a street map that matter on foot. The rest keeps its own. */
function quietColors({ id, type, 'source-layer': sourceLayer }, tokens) {
  if (type === 'background') return { 'background-color': tokens.background };
  if (type === 'fill' && sourceLayer === 'building') return { 'fill-color': tokens.block };
  if (type === 'fill' && /park|wood/.test(id)) return { 'fill-color': tokens.park };
  if (type === 'line' && /^highway_(path|minor|major_inner|motorway_inner)$/.test(id)) {
    return { 'line-color': tokens.street };
  }
  if (type === 'symbol' && ['transportation_name', 'place'].includes(sourceLayer)) {
    return {
      'text-color': tokens.label,
      'text-halo-color': tokens.background,
      'text-halo-width': 1.5,
    };
  }
  return {};
}

function routeLine(id, color, widthStops) {
  return {
    id,
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': color,
      'line-width': ['interpolate', ['linear'], ['zoom'], ...widthStops],
    },
  };
}
