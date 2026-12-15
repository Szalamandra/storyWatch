// Saves the street map around a walk, so that it shows without internet. Only in the Android app,
// because OpenFreeMap allows such downloads only from an app that names itself (capacitor.config.json
// adds StoryWatch to the browser name). Its terms: started by the person, at most 3,000 tiles and
// 50 MB, at most 4 requests at once. The saved parts live in the browser's file cache, not in the
// library, so backups leave them out.
import { addProtocol } from 'maplibre-gl';
import { isAndroidApp } from '../platform/android.js';
import { walkBounds } from './walkMath.js';

export const canSaveMaps = isAndroidApp || import.meta.env.VITE_SAVED_MAP === 'true';

const CACHE = 'storywatch-map';
const PROTOCOL = 'saved';
const LIMITS = { tiles: 3000, bytes: 50 * 1024 * 1024, atOnce: 4 };
const ZOOMS = { from: 12, to: 14 }; // closer than 14, the map enlarges the tiles of 14
const MARGIN_M = 400;
// Latin letters, the extra ones of Hungarian (ő, ű), and typographic dashes and quotes.
const GLYPH_RANGES = ['0-255', '256-511', '8192-8447'];

const listUrl = (walkId) => `https://storywatch.invalid/saved-map/${encodeURIComponent(walkId)}`;
const withoutProtocol = (url) => url.replace(`${PROTOCOL}://`, '');

/** Tiles, letters and icons never change under the same address: the saved copy comes first. */
const neverChanges = (url) => /\.(pbf|mvt|png|webp|jpg)(\?|$)|\/sprites?\//.test(url);

let protocolAdded = false;

/**
 * Makes the map ask through `saved://`. Saved parts answer first; the rest comes from the internet.
 * The descriptions of the map (style, TileJSON) come from the internet first, because their newest
 * version can point to newer tiles; without internet the saved one is used.
 */
export function throughSavedMap(style) {
  if (!canSaveMaps) return style;
  if (!protocolAdded) {
    addProtocol(PROTOCOL, answer);
    protocolAdded = true;
  }
  const wrap = (url) => (typeof url === 'string' && /^https?:/.test(url) ? `${PROTOCOL}://${url}` : url);
  const sources = Object.fromEntries(
    Object.entries(style.sources).map(([name, source]) => [
      name,
      { ...source, ...(source.url && { url: wrap(source.url) }), ...(source.tiles && { tiles: source.tiles.map(wrap) }) },
    ]),
  );
  const sprite = Array.isArray(style.sprite) ? style.sprite.map((one) => ({ ...one, url: wrap(one.url) })) : wrap(style.sprite);
  return { ...style, sources, ...(sprite && { sprite }), ...(style.glyphs && { glyphs: wrap(style.glyphs) }) };
}

async function answer({ url, type }, controller) {
  const address = withoutProtocol(url);
  const saved = () => caches.open(CACHE).then((cache) => cache.match(address));
  let response = neverChanges(address) ? await saved() : null;
  if (!response) {
    try {
      response = await fetch(address, { signal: controller.signal });
      if (!response.ok && !neverChanges(address)) response = (await saved()) ?? response;
    } catch (error) {
      response = neverChanges(address) ? null : await saved();
      if (!response) throw error;
    }
  }
  if (!response.ok) throw new Error(`${address}: ${response.status}`);
  if (type === 'json') return { data: await response.json() };
  if (type === 'string') return { data: await response.text() };
  return { data: await response.arrayBuffer() };
}

/** A style saved with a map, for when the internet is missing. null if none was saved. */
export async function savedStyle(url) {
  if (!canSaveMaps) return null;
  const response = await (await caches.open(CACHE)).match(url);
  return response ? response.json() : null;
}

/** { savedAt, bytes } of the map saved for this walk, or null. */
export async function savedMapOf(walkId) {
  if (!canSaveMaps) return null;
  const response = await (await caches.open(CACHE)).match(listUrl(walkId));
  if (!response) return null;
  const { savedAt, bytes } = await response.json();
  return { savedAt, bytes };
}

/** The tiles that cover the walk, in OSM numbering. */
export function tilesAround(walk, { from, to } = ZOOMS) {
  const [[west, south], [east, north]] = walkBounds(walk);
  const [dLat, dLng] = [MARGIN_M / 111_195, MARGIN_M / (111_195 * Math.cos((south * Math.PI) / 180))];
  const tiles = [];
  for (let z = from; z <= to; z += 1) {
    const n = 2 ** z;
    const x = (lng) => Math.floor(((lng + 180) / 360) * n);
    const y = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
    for (let tx = x(west - dLng); tx <= x(east + dLng); tx += 1) {
      for (let ty = y(north + dLat); ty <= y(south - dLat); ty += 1) tiles.push({ z, x: tx, y: ty });
    }
  }
  return tiles;
}

/** Every address the map needs around the walk, for the given styles (one per theme). */
export async function addressesFor(walk, styles, styleUrls, fetchJson) {
  const addresses = new Set(styleUrls);
  const tiles = tilesAround(walk);
  for (const style of styles) {
    for (const source of Object.values(style.sources)) {
      if (!['vector', 'raster'].includes(source.type)) continue;
      const tileJson = source.url ? await fetchJson(source.url) : source;
      if (source.url) addresses.add(source.url);
      const [minzoom, maxzoom] = [tileJson.minzoom ?? 0, tileJson.maxzoom ?? 22];
      for (const { z, x, y } of tiles) {
        if (z < minzoom || z > maxzoom) continue;
        for (const template of tileJson.tiles ?? []) addresses.add(template.replace('{z}', z).replace('{x}', x).replace('{y}', y));
      }
    }
    for (const fonts of style.glyphs ? fontStacks(style) : []) {
      for (const range of GLYPH_RANGES) {
        addresses.add(style.glyphs.replace('{fontstack}', encodeURIComponent(fonts.join(','))).replace('{range}', range));
      }
    }
    const sprites = Array.isArray(style.sprite) ? style.sprite.map(({ url }) => url) : [style.sprite].filter(Boolean);
    for (const sprite of sprites) for (const end of ['.json', '.png', '@2x.json', '@2x.png']) addresses.add(sprite + end);
  }
  return [...addresses];
}

function fontStacks(style) {
  const stacks = new Map();
  for (const layer of style.layers) {
    const fonts = layer.layout?.['text-font'];
    if (Array.isArray(fonts) && fonts.every((font) => typeof font === 'string')) stacks.set(fonts.join(','), fonts);
  }
  return [...stacks.values()];
}

/**
 * Downloads and keeps what `addresses` lists. `onProgress(done, total)`. Throws Error('tooBig') above
 * the limits of OpenFreeMap; then nothing new stays saved.
 */
export async function saveMap(walkId, addresses, onProgress = () => {}) {
  if (addresses.length > LIMITS.tiles) throw new Error('tooBig');
  const cache = await caches.open(CACHE);
  const before = new Set((await cache.keys()).map(({ url }) => url));
  let bytes = 0;
  let done = 0;
  const queue = [...addresses];
  const worker = async () => {
    for (let address = queue.shift(); address; address = queue.shift()) {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`${address}: ${response.status}`);
      const body = await response.blob();
      bytes += body.size;
      if (bytes > LIMITS.bytes) throw new Error('tooBig');
      await cache.put(address, new Response(body, { headers: response.headers }));
      done += 1;
      onProgress(done, addresses.length);
    }
  };
  try {
    await Promise.all(Array.from({ length: LIMITS.atOnce }, worker));
  } catch (error) {
    queue.length = 0;
    for (const address of addresses) if (!before.has(address)) await cache.delete(address);
    throw error;
  }
  const list = { savedAt: new Date().toISOString(), bytes, addresses };
  await cache.put(listUrl(walkId), new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
  return { savedAt: list.savedAt, bytes };
}

/** Removes the map of a walk. Parts that the map of another walk also uses stay. */
export async function removeMap(walkId) {
  if (!canSaveMaps) return;
  const cache = await caches.open(CACHE);
  const own = await cache.match(listUrl(walkId));
  if (!own) return;
  await cache.delete(listUrl(walkId));
  const others = await Promise.all(
    (await cache.keys())
      .filter(({ url }) => url.startsWith(listUrl('')))
      .map(async (request) => (await (await cache.match(request)).json()).addresses),
  );
  const keep = new Set(others.flat());
  for (const address of (await own.json()).addresses) if (!keep.has(address)) await cache.delete(address);
}
