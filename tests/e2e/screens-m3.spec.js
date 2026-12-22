import { expect, test } from '@playwright/test';
import { church, corner, square, walkFile } from '../fixtures/walks.js';
import { chooseAppearance, chooseLanguage, mapSettled, openApp } from './helpers.js';

// Pictures of the Milestone 3 screens on the real map, for a person to look at. Writes to screenshots/.
//   LIVE_BASEMAP=1 npx playwright test screens-m3
test.skip(!process.env.LIVE_BASEMAP, 'set LIVE_BASEMAP=1 to use the real map server');
test.setTimeout(120_000);

const button = (page, name) => page.getByRole('button', { name, exact: true });
const asFile = (content) => ({ name: 'walk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });

async function shot(page, name, { map = true } = {}) {
  if (map) {
    await mapSettled(page);
    await page.waitForFunction(() => window.__storywatchMap.areTilesLoaded());
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: `screenshots/m3-${name}.png` });
}

async function plan(page, words) {
  await button(page, words.myWalks).click();
  await page.locator('dialog input[type=file]').setInputFiles(asFile(walkFile({ stops: [corner(), square(), church()] })));
  await page.getByRole('checkbox', { name: words.tick }).check();
  await button(page, words.save).click();
  await mapSettled(page);
  await button(page, words.myWalks).click();
  await button(page, words.plan).click();
  await page.getByRole('checkbox', { name: words.drafts }).check();
  await button(page, words.choose).click();
}

const ENGLISH = {
  myWalks: 'My walks',
  tick: /Use these stops in planned walks/,
  save: 'Save',
  plan: 'Plan a walk',
  drafts: /Also use drafts/,
  choose: 'Choose on the map',
  here: 'Put it here',
  find: 'Find a walk',
  leave: 'Leave out Test church',
};

for (const theme of ['Dark', 'Light']) {
  test(`planner, ${theme}`, async ({ page }) => {
    await openApp(page);
    if (theme === 'Light') await chooseAppearance(page, 'Light');
    await plan(page, ENGLISH);
    await shot(page, `${theme}-start`.toLowerCase());
    await button(page, ENGLISH.here).click();
    await shot(page, `${theme}-form`.toLowerCase(), { map: false });
    await page.getByLabel('I have').selectOption({ label: '30 min' });
    await button(page, ENGLISH.find).click();
    await expect(page.getByText(/stops fit in/)).toBeVisible();
    await shot(page, `${theme}-result`.toLowerCase());
    await page.locator('.sheet').evaluate((sheet) => (sheet.scrollTop = sheet.scrollHeight));
    await shot(page, `${theme}-result-end`.toLowerCase());
    await button(page, 'Save walk').click();
    await shot(page, `${theme}-saved`.toLowerCase());
    await button(page, 'Stops').click();
    await page.locator('.sheet .row-title').first().click();
    await page.locator('.sheet').evaluate((sheet) => (sheet.scrollTop = sheet.scrollHeight));
    await shot(page, `${theme}-checked`.toLowerCase());
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.locator('dialog').evaluate((dialog) => dialog.querySelector('.dialog-body')?.scrollIntoView(false));
    await page.getByText('About the map data').scrollIntoViewIfNeeded();
    await shot(page, `${theme}-settings`.toLowerCase(), { map: false });
  });
}

test.describe('small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  test('planner in Hungarian', async ({ page }) => {
    await openApp(page);
    await chooseLanguage(page, 'Magyar');
    await plan(page, {
      myWalks: 'Sétáim',
      tick: /Ezek a megállók használhatók tervezett sétákban/,
      save: 'Mentés',
      plan: 'Séta tervezése',
      drafts: /Vázlatok is/,
      choose: 'Kiválasztás a térképen',
    });
    await button(page, 'Ide kerüljön').click();
    await shot(page, 'hu-small-form', { map: false });
    await button(page, 'Séta keresése').click();
    await expect(page.getByText(/megállóból/)).toBeVisible();
    await shot(page, 'hu-small-result');
    await button(page, 'Kihagyás: Próba corner').click();
    await expect(page.getByText(/3 megállóból 2/)).toBeVisible();
    await page.locator('.sheet').evaluate((sheet) => (sheet.scrollTop = sheet.scrollHeight));
    await shot(page, 'hu-small-result-end');
  });
});
