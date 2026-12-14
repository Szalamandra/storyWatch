import { AttributionControl, Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import StopPin from '../components/StopPin.jsx';
import { readMapTokens } from '../theme/appearance.js';
import { loadBasemapStyles, TILE_SOURCE } from './basemap.js';
import { composeStyle } from './composeStyle.js';
import { emptyStyle, schematicStyle } from './schematicStyle.js';
import { walkBounds } from './walkMath.js';

setWorkerUrl(workerUrl);

const STOP_ZOOM = 16.5;
const PIN_HEIGHT = 56;
const WIDE_LAYOUT = '(min-width: 800px)'; // matches app.css

/**
 * Owns the single MapLibre instance. It is created once and stays mounted; theme, stop and
 * panel changes are applied to it and never recreate it.
 */
export default function MapView({
  walk,
  theme,
  text,
  language,
  highlightedStopId,
  sheetRef,
  basemapAttempt,
  onSelectStop,
  onBasemapChange,
  onReady,
  onUnavailable,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const cameraBeforeStop = useRef(null);
  const [pinHosts, setPinHosts] = useState([]);
  // 'loading', 'schematic', or { dark, light } street map styles
  const [basemap, setBasemap] = useState('loading');

  useEffect(() => {
    let map;
    try {
      const tokens = readMapTokens();
      map = new MapLibreMap({
        container: containerRef.current,
        style: composeStyle(emptyStyle(tokens), walk.route.geometry, tokens),
        bounds: walkBounds(walk),
        fitBoundsOptions: { padding: overviewPadding(containerRef.current, sheetRef.current) },
        maxZoom: 19,
        dragRotate: false,
        touchPitch: false,
        attributionControl: false,
      });
    } catch (error) {
      console.warn('Map unavailable.', error);
      onUnavailable();
      return undefined;
    }
    map.touchZoomRotate.disableRotation();
    // Top right, because the sheet covers the usual bottom corner.
    map.addControl(new AttributionControl({ compact: true }), 'top-right');
    mapRef.current = map;
    if (import.meta.env.DEV || import.meta.env.VITE_EXPOSE_MAP) window.__storywatchMap = map;

    setPinHosts(
      walk.stops.map((stop) => {
        const element = document.createElement('div');
        element.setAttribute('role', 'none'); // the button inside carries the meaning
        new Marker({ element, anchor: 'bottom' }).setLngLat(stop.location.coordinates).addTo(map);
        return element;
      }),
    );

    // The style can load while its tiles do not. Without a single tile there is no street map.
    let hasTiles = false;
    map.on('sourcedata', (event) => {
      if (event.sourceId === TILE_SOURCE && event.tile?.hasData?.()) hasTiles = true;
    });
    map.on('error', (event) => {
      console.warn('Map error.', event.error);
      if (event.sourceId === TILE_SOURCE && !hasTiles) setBasemap('schematic');
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setPinHosts([]);
    };
    // Created once on purpose: the walk does not change while the map is mounted.
  }, []);

  useEffect(() => {
    let current = true;
    setBasemap('loading');
    loadBasemapStyles().then((styles) => {
      if (current) setBasemap(styles ?? 'schematic');
    });
    return () => {
      current = false;
    };
  }, [basemapAttempt]);

  useEffect(() => {
    onBasemapChange(typeof basemap === 'string' ? basemap : 'street');
  }, [basemap, onBasemapChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const tokens = readMapTokens();
    let base = basemap[theme];
    if (basemap === 'loading') base = emptyStyle(tokens);
    if (basemap === 'schematic') base = schematicStyle(tokens);
    map.setStyle(composeStyle(base, walk.route.geometry, tokens));
    if (basemap === 'loading') return undefined;
    map.once('idle', onReady); // everything in view is drawn
    return () => map.off('idle', onReady);
  }, [basemap, theme, walk, onReady]);

  // Opening a stop remembers the view; closing it brings the view back.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!highlightedStopId) {
      if (cameraBeforeStop.current) map.easeTo({ ...cameraBeforeStop.current, animate });
      cameraBeforeStop.current = null;
      return;
    }
    cameraBeforeStop.current ??= { center: map.getCenter(), zoom: map.getZoom() };
    const stop = walk.stops.find(({ id }) => id === highlightedStopId);
    map.easeTo({
      center: stop.location.coordinates,
      zoom: Math.max(map.getZoom(), STOP_ZOOM),
      offset: clearAreaOffset(sheetRef.current),
      animate,
    });
  }, [highlightedStopId, sheetRef, walk]);

  // The selected pin is drawn above its neighbours.
  useEffect(() => {
    pinHosts.forEach((host, index) => {
      host.style.zIndex = walk.stops[index].id === highlightedStopId ? '1' : '';
    });
  }, [highlightedStopId, pinHosts, walk]);

  return (
    <>
      <div ref={containerRef} className="map" />
      {pinHosts.map((host, index) =>
        createPortal(
          <StopPin
            stop={walk.stops[index]}
            number={index + 1}
            selected={walk.stops[index].id === highlightedStopId}
            text={text}
            language={language}
            onSelect={onSelectStop}
          />,
          host,
          walk.stops[index].id,
        ),
      )}
    </>
  );
}

function overviewPadding(container, sheet) {
  // Pins stand above their point, so the top needs extra room.
  const padding = { top: PIN_HEIGHT + 40, right: 40, bottom: 56, left: 40 };
  if (matchMedia(WIDE_LAYOUT).matches) padding.left += sheet.offsetWidth;
  else padding.bottom += Math.min(sheet.offsetHeight, container.offsetHeight / 2);
  // On a phone held sideways the padding can be as high as the map, and MapLibre then fails.
  const shrink = Math.min(1, (container.offsetHeight * 0.7) / (padding.top + padding.bottom));
  return { ...padding, top: padding.top * shrink, bottom: padding.bottom * shrink };
}

/** Moves the stop to the middle of the part of the map the sheet leaves free. */
function clearAreaOffset(sheet) {
  return matchMedia(WIDE_LAYOUT).matches
    ? [sheet.offsetWidth / 2, PIN_HEIGHT / 2]
    : [0, PIN_HEIGHT / 2 - sheet.offsetHeight / 2];
}
