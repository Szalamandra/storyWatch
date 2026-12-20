import { expect, test } from '@playwright/test';
import { corner, walkFile } from '../fixtures/walks.js';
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

test('while reading, a tap on a sentence or a heading reads on from there; a tap on a sign only opens its note', async ({ page }) => {
  await openWithVoices(page, [EN]);
  const marked = corner();
  marked.story.en = {
    title: 'Test corner',
    whatToLookFor: 'First made-up detail. Second made-up detail (to be checked). Third one.',
    whyItMatters: 'A made-up reason. Another made-up reason.',
  };
  await page.getByRole('button', { name: 'My walks', exact: true }).click();
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'walk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(walkFile({ stops: [marked] }))),
  });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await openFirstStop(page);
  const texts = async () => (await spoken(page)).map(({ text }) => text);

  // Not reading: a tap on the text does nothing, and there is no hint.
  await page.getByText('Third one.').click();
  expect(await texts()).toEqual([]);
  await expect(page.getByText('Tap a sentence to read on from there.')).toHaveCount(0);

  await listen(page).click();
  await expect(page.getByText('Tap a sentence to read on from there.')).toBeVisible();
  await expect.poll(async () => (await texts())[0]).toBe('Test corner');

  await page.getByText('Third one.').click();
  await expect.poll(texts).toEqual(['Third one.', 'Why it matters', 'A made-up reason.', 'Another made-up reason.']);
  await expect(stop(page)).toBeVisible();

  // A sentence with a sign is read without the words of the sign.
  await page.getByText('First made-up detail.').click();
  await expect.poll(async () => (await texts()).slice(0, 3)).toEqual(['First made-up detail.', 'Second made-up detail.', 'Third one.']);

  await page.getByRole('heading', { name: 'Why it matters' }).click();
  await expect.poll(texts).toEqual(['Why it matters', 'A made-up reason.', 'Another made-up reason.']);

  // The sign opens its note, and the reading goes on where it was.
  const sign = page.getByRole('button', { name: 'Only one source' });
  await sign.click();
  await expect(sign).toHaveAttribute('aria-expanded', 'true');
  expect((await texts())[0]).toBe('Why it matters');

  await stop(page).click();
  await expect(page.getByText('Tap a sentence to read on from there.')).toHaveCount(0);
});
