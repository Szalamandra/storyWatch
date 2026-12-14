import { Marker } from 'maplibre-gl';

const EARTH_CIRCUMFERENCE_M = 40_075_017;

/**
 * The dot for the device's position, with a ring as wide as its accuracy. It is a marker like the
 * pins and not a map layer, so a theme switch cannot drop it. Returns a function that moves it;
 * null hides it.
 */
export function addLocationMarker(map) {
  const element = document.createElement('div');
  element.className = 'location';
  element.setAttribute('aria-hidden', 'true'); // the location button says whether it is on
  const ring = element.appendChild(document.createElement('div'));
  ring.className = 'location-ring';
  element.appendChild(document.createElement('div')).className = 'location-dot';
  element.hidden = true;

  const marker = new Marker({ element }).setLngLat([0, 0]).addTo(map);
  let position = null;

  const sizeRing = () => {
    if (!position) return;
    const metersPerPixel = (EARTH_CIRCUMFERENCE_M * Math.cos((position.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
    ring.style.width = `${(2 * position.accuracy) / metersPerPixel}px`;
  };
  map.on('zoom', sizeRing);

  return (next) => {
    position = next;
    element.hidden = !next;
    if (next) marker.setLngLat([next.lng, next.lat]);
    sizeRing();
  };
}
