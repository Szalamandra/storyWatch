import { expect, test } from 'vitest';
import { APPEARANCE_KEY, loadPreference, resolveTheme, savePreference } from '../../src/theme/appearance.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => (data[key] = value) };
}

test('the first launch is dark, whatever the device uses', () => {
  const preference = loadPreference(memoryStorage());
  expect(preference).toBe('dark');
  expect(resolveTheme(preference, false)).toBe('dark');
});

test('an unknown saved value falls back to dark', () => {
  expect(loadPreference(memoryStorage({ [APPEARANCE_KEY]: 'sepia' }))).toBe('dark');
});

test('only System follows the device', () => {
  expect(resolveTheme('system', true)).toBe('dark');
  expect(resolveTheme('system', false)).toBe('light');
  expect(resolveTheme('dark', false)).toBe('dark');
  expect(resolveTheme('light', true)).toBe('light');
});

test('System is saved as System, not as the theme it resolved to', () => {
  const storage = memoryStorage();
  savePreference(storage, 'system');
  expect(storage.data[APPEARANCE_KEY]).toBe('system');
});

test('blocked storage does not break the app', () => {
  const blocked = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  };
  expect(loadPreference(blocked)).toBe('dark');
  expect(() => savePreference(blocked, 'light')).not.toThrow();
});
