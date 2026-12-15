import { savedStyle, throughSavedMap } from './offlineMap.js';

export const STYLE_URLS = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  light: 'https://tiles.openfreemap.org/styles/positron',
};

/** The tile source inside the OpenFreeMap styles. If it fails, there is no street map. */
export const TILE_SOURCE = 'openmaptiles';

/**
 * Loads both theme styles together, so switching theme never waits for the network.
 * Returns null when there is no street map to use; the caller then shows the schematic.
 */
export async function loadBasemapStyles({
  mode = import.meta.env.VITE_BASEMAP,
  fetchStyle = fetch,
  timeoutMs = 8000,
} = {}) {
  if (mode === 'schematic') return null;
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    // Without internet, the style saved with a map of a walk; see offlineMap.js.
    const load = async (url) => {
      try {
        const response = await fetchStyle(url, { signal });
        if (!response.ok) throw new Error(`Basemap style returned ${response.status}`);
        return throughSavedMap(await response.json());
      } catch (error) {
        const saved = await savedStyle(url);
        if (!saved) throw error;
        return throughSavedMap(saved);
      }
    };
    const [dark, light] = await Promise.all([load(STYLE_URLS.dark), load(STYLE_URLS.light)]);
    return { dark, light };
  } catch (error) {
    console.warn('Street map unavailable, using the schematic.', error);
    return null;
  }
}
