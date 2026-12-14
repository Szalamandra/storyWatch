import { expect, test } from '@playwright/test';
import { blockMapServer, chooseAppearance, openApp } from './helpers.js';

const EN = { voiceURI: 'en', lang: 'en-GB', localService: true };
const HU = { voiceURI: 'hu', lang: 'hu-HU', localService: true };

/** Replaces the voices of this computer. `window.spoken` collects what is read, nothing ever ends by itself. */
async function openWithVoices(page, voices) {
  await blockMapServer(page);
  await page.addInitScript((list) => {
    window.spoken = [];
    window.voices = list;
    const fake = new EventTarget();
    const cancelled = () => window.spoken.splice(0).forEach((one) => one.onerror?.({ error: 'canceled' }));
    Object.assign(fake, {
      getVoices: () => window.voices,
      speak: (utterance) => window.spoken.push(utterance),
      cancel: cancelled,
    });
    Object.defineProperty(window, 'speechSynthesis', { value: fake });
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
  }, voices);
  await openApp(page);
}

const spoken = (page) => page.evaluate(() => window.spoken.map(({ text, voice }) => ({ text, voice: voice.voiceURI })));
const listen = (page) => page.getByRole('button', { name: 'Listen', exact: true });
const stop = (page) => page.getByRole('button', { name: 'Stop', exact: true });
const openFirstStop = (page) => page.locator('[id^="pin-"]').first().click();

test('Listen reads the stop with a voice in its language, and Stop ends it', async ({ page }) => {
  await openWithVoices(page, [HU, EN]);
  await openFirstStop(page);
  await listen(page).click();
  await expect(stop(page)).toBeVisible();
  const sentences = await spoken(page);
  expect(sentences[0].text).toBe(await page.locator('#panel-title').innerText());
  expect(sentences.length).toBeGreaterThan(4);
  expect(new Set(sentences.map(({ voice }) => voice))).toEqual(new Set(['en']));

  await stop(page).click();
  await expect(listen(page)).toBeVisible();
  expect(await spoken(page)).toEqual([]);

  // Reading to the end brings the button back as well.
  await listen(page).click();
  await page.evaluate(() => window.spoken.at(-1).onend());
  await expect(listen(page)).toBeVisible();
});

test('reading goes on when the theme changes, and stops when the card closes or the language changes', async ({ page }) => {
  await openWithVoices(page, [EN, HU]);
  await openFirstStop(page);
  await listen(page).click();
  await chooseAppearance(page, 'Light');
  await expect(stop(page)).toBeVisible();
  expect((await spoken(page)).length).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(stop(page)).toHaveCount(0);
  expect(await spoken(page)).toEqual([]);

  await page.getByRole('button', { name: 'About this walk' }).click();
  await listen(page).click();
  expect((await spoken(page)).length).toBeGreaterThan(0);
  await page.getByRole('button', { name: /Magyar/ }).click();
  const hungarian = page.getByRole('button', { name: 'Meghallgatás' });
  await expect(hungarian).toBeVisible();
  expect(await spoken(page)).toEqual([]);
  await hungarian.click();
  expect((await spoken(page))[0].voice).toBe('hu');
});

test('without a Hungarian voice Listen is off and says why, until a voice is installed', async ({ page }) => {
  await openWithVoices(page, [EN]);
  await page.getByRole('button', { name: /Magyar/ }).click();
  await openFirstStop(page);
  const button = page.getByRole('button', { name: 'Meghallgatás' });
  await expect(page.getByText('nincs magyar hang')).toBeVisible();
  await expect(button).toBeDisabled();

  await page.evaluate((voice) => {
    window.voices.push(voice);
    document.dispatchEvent(new Event('visibilitychange'));
  }, HU);
  await expect(button).toBeEnabled();
  await expect(page.getByText('nincs magyar hang')).toHaveCount(0);
});

test('an online voice is labelled, and says what to do when it fails', async ({ page }) => {
  await openWithVoices(page, [{ ...EN, localService: false }]);
  await openFirstStop(page);
  await expect(page.getByText('Uses an online voice')).toBeVisible();
  await listen(page).click();
  await page.evaluate(() => window.spoken[0].onerror({ error: 'network' }));
  await expect(page.getByText('The online voice did not work.')).toBeVisible();
  await expect(listen(page)).toBeEnabled();
});
