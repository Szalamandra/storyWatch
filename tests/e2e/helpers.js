import { expect } from '@playwright/test';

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
            openmaptiles: { type: 'vector', tiles: ['https://tiles.openfreemap.org/t/{z}/{x}/{y}'], maxzoom: 14 },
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

export async function openApp(page) {
  await page.goto('/');
  // The first page of a fresh browser can take 6 seconds to load the app's code on this PC.
  await expect(page.locator('.pin')).toHaveCount(5, { timeout: 15000 });
  await expect(loadingPage(page)).toBeHidden();
  await mapSettled(page);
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
