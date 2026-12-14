import { AttributionControl, Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import StopPin from '../components/StopPin.jsx';
import { readMapTokens } from '../theme/appearance.js';
import { loadBasemapStyles, TILE_SOURCE } from './basemap.js';
import { composeStyle } from './composeStyle.js';
import { addLocationMarker } from './locationMarker.js';
import { emptyStyle, schematicStyle } from './schematicStyle.js';
import { walkBounds } from './walkMath.js';

setWorkerUrl(workerUrl);

const STOP_ZOOM = 16.5;
const FOLLOW_ZOOM = 15.5;
const CLOSEST_OVERVIEW = 17; // for a walk with one stop, or stops side by side
const PIN_HEIGHT = 56;
const WIDE_LAYOUT = '(min-width: 800px)'; // matches app.css

/**
 * Owns the single MapLibre instance. It is created once and stays mounted; changes of theme,
 * walk, stop and panel are applied to it and never recreate it.
 */
export default function MapView({
  walk,
  theme,
  text,
  storyLanguage,
  highlightedStopId,
  position,
  follow,
  sheetRef,
  basemapAttempt,
  onSelectStop,
  onUserMove,
  onBasemapChange,
  onReady,
  onUnavailable,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const cameraBeforeStop = useRef(null);
  const walkInView = useRef(null);
  const showLocation = useRef(null);
  const [pins, setPins] = useState([]); // { stop, host }
  // 'loading', 'schematic', or { dark, light } street map styles
  const [basemap, setBasemap] = useState('loading');

  useEffect(() => {
    let map;
    try {
      const tokens = readMapTokens();
      map = new MapLibreMap({
        container: containerRef.current,
        style: composeStyle(emptyStyle(tokens), walk.route?.geometry, tokens),
        bounds: walkBounds(walk),
        fitBoundsOptions: {
          padding: overviewPadding(containerRef.current, sheetRef.current),
          maxZoom: CLOSEST_OVERVIEW,
        },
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
    walkInView.current = walk;
    showLocation.current = addLocationMarker(map);
    map.on('dragstart', onUserMove);
    if (import.meta.env.DEV || import.meta.env.VITE_EXPOSE_MAP) window.__storywatchMap = map;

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
    };
    // Created once on purpose. The effects below apply every later change.
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const placed = walk.stops.map((stop) => {
      const host = document.createElement('div');
      host.setAttribute('role', 'none'); // the button inside carries the meaning
      const marker = new Marker({ element: host, anchor: 'bottom' });
      marker.setLngLat(stop.location.coordinates).addTo(map);
      return { stop, host, marker };
    });
    setPins(placed);
    return () => placed.forEach(({ marker }) => marker.remove());
  }, [walk]);

  // Another walk: show all of it, and forget the view that belonged to the last one.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || walkInView.current === walk) return;
    walkInView.current = walk;
    cameraBeforeStop.current = null;
    map.fitBounds(walkBounds(walk), {
      padding: overviewPadding(containerRef.current, sheetRef.current),
      maxZoom: CLOSEST_OVERVIEW,
      linear: true,
      animate: motionAllowed(),
    });
  }, [walk, sheetRef]);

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
    map.setStyle(composeStyle(base, walk.route?.geometry, tokens));
    if (basemap === 'loading') return undefined;
    map.once('idle', onReady); // everything in view is drawn
    return () => map.off('idle', onReady);
  }, [basemap, theme, walk, onReady]);

  // Opening a stop remembers the view; closing it brings the view back.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const animate = motionAllowed();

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
    for (const { stop, host } of pins) host.style.zIndex = stop.id === highlightedStopId ? '1' : '';
  }, [highlightedStopId, pins]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    showLocation.current(position);
    if (!position || !follow) return;
    map.easeTo({
      center: [position.lng, position.lat],
      zoom: Math.max(map.getZoom(), FOLLOW_ZOOM),
      offset: clearAreaOffset(sheetRef.current),
      animate: motionAllowed(),
    });
  }, [position, follow, sheetRef]);

  return (
    <>
      <div ref={containerRef} className="map" />
      {pins.map(({ stop, host }, index) =>
        createPortal(
          <StopPin
            stop={stop}
            number={index + 1}
            selected={stop.id === highlightedStopId}
            text={text}
            storyLanguage={storyLanguage}
            onSelect={onSelectStop}
          />,
          host,
          stop.id,
        ),
      )}
    </>
  );
}

const motionAllowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

function overviewPadding(container, sheet) {
  // Pins stand above their point, and the map credit can take two lines, so the top needs extra room.
  const padding = { top: PIN_HEIGHT + 60, right: 40, bottom: 72, left: 40 };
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
