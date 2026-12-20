import { expect, test, vi } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import demo from '../fixtures/sampleWalk.json';
import { loadBasemapStyles } from '../../src/map/basemap.js';
import { composeStyle } from '../../src/map/composeStyle.js';
import { emptyStyle, schematicStyle } from '../../src/map/schematicStyle.js';
import { distanceToWalk, lineLengthMeters, walkBounds, walkTotals } from '../../src/map/walkMath.js';

const tokens = {
  route: '#111111',
  routeCasing: '#222222',
  background: '#333333',
  block: '#444444',
  park: '#555555',
  street: '#666666',
  label: '#777777',
};
const route = demo.walk.route.geometry;
const basemap = {
  version: 8,
  center: [0, 0],
  zoom: 3,
  sources: { tiles: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#ffffff' } },
    { id: 'water-name', type: 'symbol', source: 'tiles' }, // below the roads, as in the dark style
    { id: 'road', type: 'line', source: 'tiles' },
    { id: 'road-name', type: 'symbol', source: 'tiles', 'source-layer': 'transportation_name' },
    { id: 'border', type: 'line', source: 'tiles' },
  ],
};
const ids = (style) => style.layers.map((layer) => layer.id);

test('the route sits above roads and below street names', () => {
  expect(ids(composeStyle(basemap, route, tokens))).toEqual([
    'bg', 'water-name', 'road', 'sw-route-casing', 'sw-route', 'road-name', 'border',
  ]);
});

test('without street names the route goes above everything but labels', () => {
  const plain = { ...basemap, layers: basemap.layers.slice(0, 3) };
  expect(ids(composeStyle(plain, route, tokens)).slice(-2)).toEqual(['sw-route-casing', 'sw-route']);
});

test('the basemap cannot move the camera and is not modified', () => {
  const before = structuredClone(basemap);
  const style = composeStyle(basemap, route, tokens);
  expect(style).not.toHaveProperty('center');
  expect(style).not.toHaveProperty('zoom');
  expect(basemap).toEqual(before);
});

test('without route geometry no line is drawn', () => {
  const style = composeStyle(basemap, null, tokens);
  expect(ids(style)).toEqual(['bg', 'water-name', 'road', 'road-name', 'border']);
  expect(style.sources).not.toHaveProperty('sw-route');
});

test.each([
  ['empty', emptyStyle(tokens)],
  ['schematic', schematicStyle(tokens)],
])('the %s style is valid with the route added', (_, base) => {
  expect(validateStyleMin(composeStyle(base, route, tokens))).toEqual([]);
});

test('schematic mode makes no request', async () => {
  const fetchStyle = vi.fn();
  expect(await loadBasemapStyles({ mode: 'schematic', fetchStyle })).toBeNull();
  expect(fetchStyle).not.toHaveBeenCalled();
});

test('a failing map server gives no street map instead of an error', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await loadBasemapStyles({ fetchStyle: async () => ({ ok: false, status: 503 }) })).toBeNull();
  expect(await loadBasemapStyles({ fetchStyle: async () => { throw new Error('offline'); } })).toBeNull();
});

test('distance is measured along the line', () => {
  // One thousandth of a degree of latitude is about 111 m.
  expect(lineLengthMeters([[19, 47], [19, 47.001]])).toBeCloseTo(111.2, 0);
});

test('demo walk totals and bounds cover every stop', () => {
  const totals = walkTotals(demo.walk);
  expect(totals.stopCount).toBe(5);
  expect(totals.visitMinutes).toBe(27);
  const [[west, south], [east, north]] = walkBounds(demo.walk);
  for (const { location: { coordinates: [lng, lat] } } of demo.walk.stops) {
    expect(lng >= west && lng <= east && lat >= south && lat <= north).toBe(true);
  }
});

test('with no walk, the map shows Krisztina tér close enough for the stops of the app, and nobody is far', () => {
  const noWalk = { stops: [] };
  const [[west, south], [east, north]] = walkBounds(noWalk);
  expect(west).toBeLessThan(19.0315);
  expect(east).toBeGreaterThan(19.0315);
  expect(south).toBeLessThan(47.4983);
  expect(north).toBeGreaterThan(47.4983);
  expect(lineLengthMeters([[west, south], [east, south]])).toBeLessThan(1000);
  expect(distanceToWalk(noWalk, { lng: 20, lat: 48 })).toBe(0);
});
