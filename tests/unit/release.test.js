// The release: one version in package.json, the User-Agent, the key file and the licences.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { readPackage, syncUserAgent, userAgent, versionCode } from '../../scripts/appInfo.js';
import { licenceText, productionPackages } from '../../scripts/licences.js';
import { keyProperties } from '../../scripts/release-key.js';

test('the version code grows with every version', () => {
  expect(versionCode('1.0.0')).toBe(10000);
  expect(versionCode('1.2.3')).toBe(10203);
  expect(versionCode('2.0.0')).toBeGreaterThan(versionCode('1.99.99'));
  for (const wrong of ['1.0', '1.0.0-beta', 'v1.0.0', '1.100.0', '1.0.100']) {
    expect(() => versionCode(wrong)).toThrow();
  }
});

test('build.gradle works out the version code the same way', () => {
  const gradle = readFileSync(new URL('../../android/app/build.gradle', import.meta.url), 'utf8');
  expect(gradle).toContain('versionCode versionMajor * 10000 + versionMinor * 100 + versionPatch');
  expect(gradle).toContain('versionName appVersion');
});

test('the User-Agent names the app, its version and its web page', () => {
  expect(userAgent({ version: '1.2.3', homepage: 'https://example.org/sw/' })).toBe('StoryWatch/1.2.3 (+https://example.org/sw/)');
});

test('capacitor.config.json follows package.json', () => {
  const config = JSON.parse(readFileSync(new URL('../../capacitor.config.json', import.meta.url), 'utf8'));
  expect(config.appendUserAgent).toBe(userAgent(readPackage()));
  expect(config.appId).toBe('szalamandra.storywatch');
});

test('syncUserAgent writes only when the version changed', () => {
  const folder = mkdtempSync(join(tmpdir(), 'storywatch-ua-'));
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ version: '2.0.0', homepage: 'https://example.org/' }));
  writeFileSync(join(folder, 'capacitor.config.json'), JSON.stringify({ appId: 'x', appendUserAgent: 'StoryWatch/1.0.0' }));
  expect(syncUserAgent(folder)).toBe(true);
  const config = JSON.parse(readFileSync(join(folder, 'capacitor.config.json'), 'utf8'));
  expect(config).toEqual({ appId: 'x', appendUserAgent: 'StoryWatch/2.0.0 (+https://example.org/)' });
  expect(syncUserAgent(folder)).toBe(false);
});

test('the key file uses forward slashes and one password', () => {
  const text = keyProperties({ storeFile: 'C:\\Users\\someone\\.storywatch\\release.jks', password: 'secret-123' });
  expect(text).toContain('storeFile=C:/Users/someone/.storywatch/release.jks');
  expect(text).toContain('storePassword=secret-123');
  expect(text).toContain('keyPassword=secret-123');
  expect(text).toContain('keyAlias=storywatch');
});

test('the licences cover every production dependency, and the Android libraries', () => {
  const own = Object.keys(readPackage().dependencies);
  const packages = productionPackages();
  const names = packages.map(({ name }) => name);
  for (const name of own) expect(names).toContain(name);
  // What MapLibre and React bring is bundled too.
  expect(names).toContain('earcut');
  expect(names).toContain('scheduler');
  expect(names.some((name) => name.startsWith('@types/'))).toBe(false);

  const text = licenceText();
  for (const { name, version } of packages) expect(text).toContain(`${name} ${version}`);
  expect(text).toContain('Licence: BSD-3-Clause'); // MapLibre
  expect(text).toMatch(/AndroidX.*\nLicence: Apache-2.0\n\n\s*Apache License\s+Version 2.0/);
});
