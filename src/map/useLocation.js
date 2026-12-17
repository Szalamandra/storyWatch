import { useCallback, useEffect, useState } from 'react';

const DENIED = 1; // GeolocationPositionError.PERMISSION_DENIED

/**
 * The device's position, from the first tap on the location button (or on `Nearest to me` in
 * Places) until it is turned off.
 * It stays in memory: it is never stored and never sent anywhere.
 *
 * mode: 'off', 'on' (shown), or 'following' (the map also stays centred on it)
 * problem: null, 'denied' or 'unavailable'
 */
export function useLocation() {
  const [mode, setMode] = useState('off');
  const [position, setPosition] = useState(null);
  const [problem, setProblem] = useState(null);
  const active = mode !== 'off';

  useEffect(() => {
    if (!active) return undefined;
    let watch = null;

    const found = ({ coords }) => {
      setPosition({ lng: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy });
      setProblem(null);
    };
    const failed = ({ code }) => {
      setProblem(code === DENIED ? 'denied' : 'unavailable');
      if (code === DENIED) setMode('off');
    };
    const pause = () => {
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      watch = null;
    };
    // Nobody looks at the map while the app is in the background, so GPS rests too.
    const matchVisibility = () => {
      pause();
      if (document.hidden) return;
      watch = navigator.geolocation.watchPosition(found, failed, {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 20_000,
      });
    };

    matchVisibility();
    document.addEventListener('visibilitychange', matchVisibility);
    return () => {
      document.removeEventListener('visibilitychange', matchVisibility);
      pause();
      setPosition(null);
    };
  }, [active]);

  const press = () => {
    setProblem(null);
    if (!navigator.geolocation) setProblem('unavailable');
    else setMode(mode === 'following' ? 'off' : 'following');
  };

  /** Shows the position without moving the map: for `Nearest to me` on the Places screen. */
  const turnOn = () => {
    setProblem(null);
    if (!navigator.geolocation) setProblem('unavailable');
    else setMode((now) => (now === 'off' ? 'on' : now));
  };

  /** The map moved somewhere else on purpose. */
  const stopFollowing = useCallback(() => setMode((now) => (now === 'following' ? 'on' : now)), []);
  const dismiss = () => setProblem(null);

  return { mode, position, problem, press, turnOn, stopFollowing, dismiss };
}
