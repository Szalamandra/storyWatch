// Settings → About: the version and web page from package.json, and the licences inside the app.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { chooseLanguage, mockMapServer, openApp } from './helpers.js';

const { version, homepage } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

test('About shows the version, links the web page and opens the licences', async ({ page }) => {
  await mockMapServer(page);
  await openApp(page);
  await page.getByRole('button', { name: 'Settings' }).click();

  const about = page.locator('section', { has: page.getByRole('heading', { name: 'About StoryWatch' }) });
  await expect(about.getByText(`Version ${version}`)).toBeVisible();
  const link = about.getByRole('link', { name: /The web page/ });
  await expect(link).toHaveAttribute('href', homepage);
  await expect(link).toHaveAttribute('target', '_blank');

  const button = about.getByRole('button', { name: 'Software licences' });
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  const licences = about.locator('pre.licences');
  await expect(licences).toContainText('maplibre-gl');
  await expect(licences).toContainText('Licence: BSD-3-Clause');
  await expect(licences).toContainText('AndroidX');
  await expect(about.getByRole('button', { name: 'Hide the licences' })).toHaveAttribute('aria-expanded', 'true');

  await about.getByRole('button', { name: 'Hide the licences' }).click();
  await expect(licences).toHaveCount(0);
});

test('About in Hungarian', async ({ page }) => {
  await mockMapServer(page);
  await openApp(page);
  await chooseLanguage(page, 'Magyar');
  await page.getByRole('button', { name: 'Beállítások' }).click();

  const about = page.locator('section', { has: page.getByRole('heading', { name: 'A StoryWatchról' }) });
  await expect(about.getByText(`Verzió: ${version}`)).toBeVisible();
  await expect(about.getByRole('link', { name: /A weboldal/ })).toHaveAttribute('href', homepage);
  await about.getByRole('button', { name: 'Szoftverlicencek' }).click();
  await expect(about.locator('pre.licences')).toContainText('react-dom');
});

test('the licences are part of the build', async ({ request }) => {
  const response = await request.get('/licences.txt');
  expect(response.ok()).toBe(true);
  const text = await response.text();
  for (const name of ['maplibre-gl', 'react', '@capacitor/core', 'idb', 'zod']) expect(text).toContain(`\n${name} `);
});
