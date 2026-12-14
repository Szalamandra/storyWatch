import { useEffect, useLayoutEffect, useState } from 'react';
import { setSystemBars } from '../platform/android.js';

// index.html repeats this key and these rules so the first paint is right.
export const APPEARANCE_KEY = 'storywatch.appearance';
export const PREFERENCES = ['dark', 'light', 'system'];

const OS_DARK = '(prefers-color-scheme: dark)';

export function loadPreference(storage) {
  try {
    const saved = storage.getItem(APPEARANCE_KEY);
    return PREFERENCES.includes(saved) ? saved : 'dark';
  } catch {
    return 'dark';
  }
}

export function savePreference(storage, preference) {
  try {
    storage.setItem(APPEARANCE_KEY, preference);
  } catch {
    // Storage can be blocked. The choice still applies until the app closes.
  }
}

export function resolveTheme(preference, osPrefersDark) {
  if (preference === 'system') return osPrefersDark ? 'dark' : 'light';
  return preference === 'light' ? 'light' : 'dark';
}

/** The saved preference plus the theme derived from it. The theme is never stored. */
export function useAppearance() {
  const [preference, setPreference] = useState(() => loadPreference(localStorage));
  const [osPrefersDark, setOsPrefersDark] = useState(() => matchMedia(OS_DARK).matches);
  const theme = resolveTheme(preference, osPrefersDark);

  useEffect(() => {
    const query = matchMedia(OS_DARK);
    const update = () => setOsPrefersDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // Layout effect: the attribute must be set before the map reads the tokens.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', readToken('--sw-surface'));
    setSystemBars(theme);
  }, [theme]);

  const choosePreference = (next) => {
    savePreference(localStorage, next);
    setPreference(next);
  };

  return { preference, choosePreference, theme };
}

function readToken(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Token values for MapLibre, which cannot read CSS variables itself. */
export function readMapTokens() {
  return {
    route: readToken('--sw-route'),
    routeCasing: readToken('--sw-route-casing'),
    background: readToken('--sw-map-background'),
    block: readToken('--sw-map-block'),
    park: readToken('--sw-map-park'),
    street: readToken('--sw-map-street'),
    label: readToken('--sw-map-label'),
  };
}
