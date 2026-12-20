import { Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import StopPin, { FoundPin, OtherPin } from '../components/StopPin.jsx';
import { pickText } from '../i18n/story.js';
import { readMapTokens } from '../theme/appearance.js';
import { addFoldingAttribution } from './attribution.js';
import { loadBasemapStyles, TILE_SOURCE } from './basemap.js';
import { composeStyle } from './composeStyle.js';
import { addLocationMarker } from './locationMarker.js';
import { emptyStyle, schematicStyle } from './schematicStyle.js';
import { HOME, HOME_RADIUS_M, walkBounds } from './walkMath.js';

setWorkerUrl(workerUrl);

const STOP_ZOOM = 16.5;
const FOLLOW_ZOOM = 15.5;
const CLOSEST_OVERVIEW = 17; // for a walk with one stop, or stops side by side
const PIN_HEIGHT = 56;
const HIGHEST_PANEL = 0.62; // matches .dock in app.css
const BOTTOM_MARGIN = 16; // between the walk and the notices above the panel
const MOST_PADDING = 0.85; // of the map's height, so some map is left for the walk
const WIDE_LAYOUT = '(min-width: 800px)'; // matches app.css
export const CLOSE_ZOOM = 14; // from here on, stops beside the walk show (app.css)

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
  choosingPlace,
  placeRef,
  sheetRef,
  basemapAttempt,
  otherStops = [],
  selectedOtherId = null,
  area = null,
  onSelectStop,
  onSelectOther,
  onView,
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
  const [pinTip, setPinTip] = useState(null); // where the pin for a new stop points, in pixels
  const [pins, setPins] = useState([]); // { stop, host }
  const [otherPins, setOtherPins] = useState([]); // { stop, kind, place, host }
  const reportView = useRef(onView);
  reportView.current = onView;
  // 'loading', 'schematic', or { dark, light } street map styles
  const [basemap, setBasemap] = useState('loading');

  useEffect(() => {
    let map;
    try {
      const tokens = readMapTokens();
      const padding = overviewPadding(containerRef.current, sheetRef.current);
      map = new MapLibreMap({
        container: containerRef.current,
        style: composeStyle(emptyStyle(tokens), walk.route?.geometry, tokens),
        bounds: overviewBounds(walk, padding, containerRef.current),
        fitBoundsOptions: { padding, maxZoom: CLOSEST_OVERVIEW },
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
    // Top right, because the sheet covers the usual bottom corner. It folds into its ⓘ after a while.
    const stopFolding = addFoldingAttribution(map);
    mapRef.current = map;
    walkInView.current = walk;
    showLocation.current = addLocationMarker(map);
    map.on('dragstart', onUserMove);
    // What is in view: the app reads its stops for this area. Close up, stops beside the walk show.
    const viewChanged = () => {
      const zoom = map.getZoom();
      containerRef.current.classList.toggle('is-close', zoom >= CLOSE_ZOOM);
      reportView.current?.({ bounds: map.getBounds().toArray().flat(), zoom });
    };
    viewChanged();
    map.on('moveend', viewChanged);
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
      stopFolding();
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

  // Stops beside the walk, or places found on Wikipedia (kind 'found', with `place`). Added after the
  // pins of the walk; those are drawn above them (zIndex below). The stops the planner left out and
  // the found places show at every zoom (app.css).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const placed = otherStops.map(({ stop, kind, place }) => {
      const host = document.createElement('div');
      host.setAttribute('role', 'none');
      host.className = ['leftOut', 'found'].includes(kind) ? 'other-host is-always' : 'other-host';
      const marker = new Marker({ element: host, anchor: 'bottom' });
      marker.setLngLat(stop.location.coordinates).addTo(map);
      return { stop, kind, place, host, marker };
    });
    setOtherPins(placed);
    return () => placed.forEach(({ marker }) => marker.remove());
  }, [otherStops]);

  // A planned walk starts where the person chose. Their live position is never part of a walk.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !walk.start) return undefined;
    const element = document.createElement('div');
    element.className = 'start-mark';
    element.textContent = text.startMark;
    const marker = new Marker({ element }).setLngLat(walk.start.coordinates).addTo(map);
    return () => marker.remove();
  }, [walk, text]);

  // Another walk, or other stops: show all of it, and forget the view that belonged to the last one.
  // At a stop, the map stays there and shows the whole walk when the stop is closed.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || walkInView.current === walk) return;
    walkInView.current = walk;
    const view = {
      padding: overviewPadding(containerRef.current, sheetRef.current),
      maxZoom: CLOSEST_OVERVIEW,
    };
    if (highlightedStopId) {
      cameraBeforeStop.current = map.cameraForBounds(overviewBounds(walk, view.padding, containerRef.current), view) ?? null;
      return;
    }
    cameraBeforeStop.current = null;
    map.fitBounds(overviewBounds(walk, view.padding, containerRef.current), { ...view, linear: true, animate: motionAllowed() });
  }, [walk, highlightedStopId, sheetRef]);

  // An area to look at, such as where Discover looked: shown whole, once each time it changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !area) return;
    map.fitBounds(area, { padding: overviewPadding(containerRef.current, sheetRef.current), animate: motionAllowed() });
  }, [area, sheetRef]);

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

  // An opened stop beside the walk moves to where the panel leaves it free, close enough for its pin
  // to show: it may come from the Places screen, far from the map's view.
  useEffect(() => {
    const map = mapRef.current;
    const stop = otherStops.find((other) => other.stop.id === selectedOtherId)?.stop;
    if (!map || !stop) return;
    map.easeTo({
      center: stop.location.coordinates,
      zoom: Math.max(map.getZoom(), CLOSE_ZOOM + 1),
      offset: clearAreaOffset(sheetRef.current),
      animate: motionAllowed(),
    });
    // Only when another stop is opened, not when the list around it changes.
  }, [selectedOtherId, sheetRef]);

  // The pins of the walk are drawn above the others, and the selected pin above all.
  useEffect(() => {
    for (const { stop, host } of pins) host.style.zIndex = stop.id === highlightedStopId ? '2' : '1';
    for (const { stop, host } of otherPins) host.style.zIndex = stop.id === selectedOtherId ? '2' : '';
  }, [highlightedStopId, pins, selectedOtherId, otherPins]);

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

  // The pin for a new stop stays still while the map moves under it. It stands where the map also
  // puts the device's position, so one tap on the location button chooses the place you are at.
  useLayoutEffect(() => {
    const map = mapRef.current;
    if (!map || !choosingPlace) return undefined;
    const place = () => {
      const { offsetWidth, offsetHeight } = containerRef.current;
      const [x, y] = clearAreaOffset(sheetRef.current);
      const tip = [offsetWidth / 2 + x, offsetHeight / 2 + y];
      setPinTip(tip);
      placeRef.current = () => map.unproject(tip).toArray().map((degrees) => Number(degrees.toFixed(6)));
    };
    place();
    map.on('resize', place);
    return () => {
      map.off('resize', place);
      setPinTip(null);
    };
  }, [choosingPlace, placeRef, sheetRef]);

  // Coming back to move the pin: start from the place already chosen.
  useEffect(() => {
    if (!choosingPlace?.coordinates) return;
    mapRef.current?.easeTo({
      center: choosingPlace.coordinates,
      zoom: Math.max(mapRef.current.getZoom(), STOP_ZOOM),
      offset: clearAreaOffset(sheetRef.current),
      animate: false,
    });
  }, [choosingPlace, sheetRef]);

  return (
    <>
      <div ref={containerRef} className="map" />
      {pinTip && (
        <div className="new-pin" style={{ left: pinTip[0], top: pinTip[1] }} aria-hidden="true">
          <span className="arch arch-selected">
            <span className="arch-number">+</span>
          </span>
        </div>
      )}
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
      {otherPins.map(({ stop, kind, place, host }) =>
        createPortal(
          kind === 'found' ? (
            <FoundPin
              id={stop.id}
              name={pickText(place.titles, storyLanguage)}
              selected={stop.id === selectedOtherId}
              text={text}
              onSelect={onSelectOther}
            />
          ) : (
            <OtherPin
              stop={stop}
              selected={stop.id === selectedOtherId}
              text={text}
              storyLanguage={storyLanguage}
              onSelect={onSelectOther}
            />
          ),
          host,
          `${kind}-${stop.id}`,
        ),
      )}
    </>
  );
}

const motionAllowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * What the overview shows: the whole walk, or with no walk a box around Krisztina tér. On a small screen the
 * box shrinks to what still fits at CLOSE_ZOOM, so the stops of the app show there too.
 */
function overviewBounds(walk, padding, container) {
  const fit = Math.min(container.offsetWidth - padding.left - padding.right, container.offsetHeight - padding.top - padding.bottom);
  // MapLibre's world is 512 pixels wide at zoom 0.
  const metersPerPixel = (40075017 * Math.cos((HOME[1] * Math.PI) / 180)) / (512 * 2 ** (CLOSE_ZOOM + 0.25));
  return walkBounds(walk, Math.min(HOME_RADIUS_M, Math.max(100, (fit / 2) * metersPerPixel)));
}

function overviewPadding(container, sheet) {
  // Pins stand above their point, and the map credit can take two lines, so the top needs extra room.
  const padding = { top: PIN_HEIGHT + 60, right: 40, bottom: 72, left: 40 };
  if (matchMedia(WIDE_LAYOUT).matches) padding.left += sheet.offsetWidth;
  // The panel with the notices and the location button above it (.dock), as high as it can grow.
  else padding.bottom = BOTTOM_MARGIN + Math.min(sheet.parentElement.offsetHeight, container.offsetHeight * HIGHEST_PANEL);
  // MapLibre fails when the padding is as high as the map, as on a phone held sideways. The top gives
  // way first, down to the height of a pin, so the walk stays out from under the panel.
  const most = container.offsetHeight * MOST_PADDING;
  padding.top = Math.max(PIN_HEIGHT + 8, Math.min(padding.top, most - padding.bottom));
  const shrink = Math.min(1, most / (padding.top + padding.bottom));
  return { ...padding, top: padding.top * shrink, bottom: padding.bottom * shrink };
}

/** Moves the stop to the middle of the part of the map the sheet leaves free. */
function clearAreaOffset(sheet) {
  if (matchMedia(WIDE_LAYOUT).matches) return [sheet.offsetWidth / 2, PIN_HEIGHT / 2];
  // A form covers the whole map for a while. The panel after it is never higher than this.
  const height = Math.min(sheet.offsetHeight, sheet.closest('.stage').offsetHeight * HIGHEST_PANEL);
  return [0, PIN_HEIGHT / 2 - height / 2];
}
