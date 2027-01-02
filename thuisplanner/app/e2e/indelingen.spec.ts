import { expect, test, type Page } from '@playwright/test';

// UX-upgrade 2027, fase 2: vijf stijlen en vijf nieuwe indelingen van het Overzicht. Vaste demo-klok: een drukke zaterdag.
const DRUK = './?nu=2026-10-10T11:20#/vandaag';
const STIJLEN = [
  ['Samen', 'Gezinshub', 'Hoi Eva.'], ['Helder', 'Dagritme', 'Dagplanning'], ['Flow', 'Weekplanner', 'Goedemorgen, Eva'],
  ['Focus', 'Volgende actie', 'Jouw focus'], ['Blokken', 'Tegels', 'Ons overzicht.'],
] as const;

const menu = (p: Page) => p.getByRole('dialog', { name: 'Weergave' });
async function kies(p: Page, groep: string, naam: string) {
  await p.getByRole('button', { name: /^Weergave: / }).click();
  await menu(p).getByRole('group', { name: groep }).getByRole('radio', { name: new RegExp(`^${naam}`) }).check();
  await menu(p).getByRole('button', { name: 'Sluiten' }).click();
}
async function rustig(p: Page) {
  await p.goto('./?nu=2026-10-10T11:20#/meer');
  await p.getByRole('button', { name: 'Rustige dag' }).click();
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Overzicht' }).click();
}
// Tegen de ingestelde breedte: window.innerWidth groeit op een telefoon mee met te brede inhoud.
const past = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth).then(b => b - p.viewportSize()!.width);

for (const [stijl, indeling, kop] of STIJLEN) {
  for (const dag of ['druk', 'rustig'] as const) {
    test(`${stijl}, ${dag}: eigen indeling, past op het scherm, en alles is goed aan te tikken @screenshot`, async ({ page }, info) => {
      if (dag === 'druk') await page.goto(DRUK); else await rustig(page);
      await kies(page, 'Stijl', stijl);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(kop);
      await expect(page.getByRole('button', { name: `Weergave: stijl ${stijl}, indeling ${indeling}` })).toBeFocused();
      for (const breedte of [info.project.use.viewport!.width, 320]) {
        await page.setViewportSize({ width: breedte, height: 800 });
        expect(await past(page)).toBeLessThanOrEqual(0);
        const teLaag = await page.locator('.overzicht button:visible').evaluateAll(els => els
          .filter(e => e.getBoundingClientRect().height < (e.closest('.meedenker') ? 38 : 43.5)).map(e => e.textContent));
        expect(teLaag).toEqual([]);
      }
      if (process.env.KG_SCREENSHOTS && info.project.name !== 'mobiel-360') {
        // Zo hoog als het hele Overzicht, zodat de navigatie onderaan staat en niets bedekt.
        await page.setViewportSize(info.project.use.viewport!);
        await expect(page.locator('.melding')).toHaveCount(0, { timeout: 15_000 });
        await page.setViewportSize({ width: info.project.use.viewport!.width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
        await page.screenshot({ path: `screenshots/fase2/${stijl.toLowerCase()}-${dag}-${info.project.name}.png`, fullPage: true });
        if (dag === 'druk') {
          await page.emulateMedia({ colorScheme: 'dark' });
          await page.screenshot({ path: `screenshots/fase2/${stijl.toLowerCase()}-donker-${info.project.name}.png`, fullPage: true });
        }
      }
    });
  }
}

test('de bijzondere dag staat boven de begroeting; het menu past en is goed aan te tikken @screenshot', async ({ page }, info) => {
  await page.goto(DRUK);
  await page.locator('.nav-plus').click();
  const venster = page.getByRole('dialog');
  await venster.getByRole('button', { name: 'Formulier' }).click();
  await venster.getByLabel('Wat?').fill('Lotte is jarig!');
  await venster.getByRole('button', { name: 'Hele dag', exact: true }).click();
  await venster.getByRole('button', { name: 'Toevoegen', exact: true }).click();
  await kies(page, 'Stijl', 'Samen');
  await expect(page.getByRole('region', { name: 'Bijzondere dag' })).toContainText('Lotte is jarig!');
  if (process.env.KG_SCREENSHOTS) {
    await expect(page.locator('.melding')).toHaveCount(0, { timeout: 15_000 });
    await page.screenshot({ path: `screenshots/fase2/bijzonder-${info.project.name}.png` });
  }
  await page.getByRole('button', { name: /^Weergave: / }).click();
  for (const l of await menu(page).locator('label').all()) expect((await l.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  expect(await past(page)).toBeLessThanOrEqual(0);
  if (process.env.KG_SCREENSHOTS) await page.screenshot({ path: `screenshots/fase2/menu-${info.project.name}.png` });
});
