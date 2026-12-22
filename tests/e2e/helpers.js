import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';

/** The made-up walk most tests start with: five sample stops in Krisztinaváros, with a route. */
export const SAMPLE_WALK = readFileSync(new URL('../fixtures/sampleWalk.json', import.meta.url));

const MAP_SERVER = 'https://tiles.openfreemap.org/**';

/** No network map: the app must fall back to its schematic. */
export const blockMapServer = (page) => page.route(MAP_SERVER, (route) => route.abort());

/** A tiny stand-in for the two OpenFreeMap styles, sharing one tile source like the real ones. */
export const mockMapServer = (page, { tiles = true } = {}) =>
  page.route(MAP_SERVER, (route) => {
    const url = route.request().url();
    if (url.includes('/styles/')) {
      const color = url.endsWith('/dark') ? '#000000' : '#ffffff';
      return route.fulfill({
        json: {
          version: 8,
          center: [0, 0],
          zoom: 1,
          sources: {
            openmaptiles: {
              type: 'vector',
              tiles: ['https://tiles.openfreemap.org/t/{z}/{x}/{y}'],
              maxzoom: 14,
              attribution: 'Test map credit, OpenStreetMap',
            },
          },
          layers: [
            { id: 'background', type: 'background', paint: { 'background-color': color } },
            { id: 'road', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-color': color } },
          ],
        },
      });
    }
    return tiles ? route.fulfill({ body: Buffer.alloc(0) }) : route.abort();
  });

export const loadingPage = (page) => page.locator('#loading');

/**
 * Opens the app, which starts with no walk open. With `sample`, as most tests want, the made-up sample walk
 * is imported through My walks, so its five pins and route are on the map.
 */
export async function openApp(page, { sample = true } = {}) {
  await page.goto('/');
  // The first page of a fresh browser can take 6 seconds to load the app's code on this PC.
  await expect(page.locator('#panel-title')).toBeVisible({ timeout: 15000 });
  await expect(loadingPage(page)).toBeHidden({ timeout: 15000 });
  if (sample) await importSample(page);
  await mapSettled(page);
}

/** Imports the sample walk through My walks; it then opens. Without a map (no WebGL2) there are no pins to count. */
export async function importSample(page, { pins = true } = {}) {
  await page.getByRole('button', { name: /^(My walks|Sétáim)$/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'sample.json', mimeType: 'application/json', buffer: SAMPLE_WALK });
  await page.getByRole('button', { name: /^(Save|Mentés)$/ }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  if (pins) await expect(page.locator('.pin')).toHaveCount(5);
}

export const mapSettled = (page) =>
  page.waitForFunction(() => {
    const map = window.__storywatchMap;
    return map && !map.isMoving() && map.getStyle()?.layers.length > 3;
  });

export async function chooseAppearance(page, name) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name }).check();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.locator('dialog')).toHaveCount(0);
}

/** Opens the globe of the header and chooses `English` or `Magyar`. */
export async function chooseLanguage(page, name) {
  await page.getByRole('button', { name: /^(Language|Nyelv): / }).click();
  await page.locator('#language-menu').getByRole('button', { name, exact: true }).click();
  await expect(page.locator('#language-menu')).toHaveCount(0);
}

export const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);

export const mapState = (page) =>
  page.evaluate(() => {
    const map = window.__storywatchMap;
    const style = map.getStyle();
    const { lng, lat } = map.getCenter();
    return {
      camera: { lng: lng.toFixed(6), lat: lat.toFixed(6), zoom: map.getZoom().toFixed(4) },
      overlays: style.layers.map((layer) => layer.id).filter((id) => id.startsWith('sw-')),
      routeColor: map.getPaintProperty('sw-route', 'line-color'),
      roadsAboveRoute: style.layers
        .slice(style.layers.findIndex((layer) => layer.id === 'sw-route') + 1)
        .filter((layer) => layer.type !== 'symbol' && layer['source-layer'] === 'transportation')
        .map((layer) => layer.id),
      routePoints: style.sources['sw-route'].data.geometry.coordinates.length,
    };
  });
