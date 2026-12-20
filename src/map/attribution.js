// The credit of the map (OpenFreeMap, OpenMapTiles, OpenStreetMap) shows when the map first appears and then
// folds into its ⓘ in the corner: 5 seconds after the map is drawn, or at the first touch of the map. The
// attribution guidelines of OpenStreetMap allow exactly this (1.5.2, interactive maps), as the licence stays one
// tap away. After that, only the ⓘ opens and closes it. Settings has the full credits.
import { AttributionControl } from 'maplibre-gl';

const FOLD_AFTER_MS = 5000;
const TOUCHES = ['mousedown', 'touchstart', 'wheel', 'dragstart'];
const SHOWN = 'maplibregl-compact-show';

/** Adds the credit to the top right of `map`. Returns a function that stops the folding, for map.remove(). */
export function addFoldingAttribution(map) {
  map.addControl(new AttributionControl({ compact: true }), 'top-right');
  const credit = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  let timer = null;

  // MapLibre opens the credit the first time the style names a source, which may come after the fold.
  const foldOnceCompact = () => {
    if (!credit.classList.contains('maplibregl-compact')) return;
    credit.classList.remove(SHOWN);
    map.off('styledata', foldOnceCompact);
    map.off('sourcedata', foldOnceCompact);
  };
  const fold = () => {
    clearTimeout(timer);
    map.off('idle', wait);
    TOUCHES.forEach((type) => map.off(type, fold));
    map.on('styledata', foldOnceCompact);
    map.on('sourcedata', foldOnceCompact);
    foldOnceCompact();
  };
  const wait = () => {
    timer = setTimeout(fold, FOLD_AFTER_MS);
  };
  map.once('idle', wait);
  TOUCHES.forEach((type) => map.on(type, fold));

  return () => clearTimeout(timer);
}
