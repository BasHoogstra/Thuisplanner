import { expect, test, type Page } from '@playwright/test';
import { kiesWeergave } from './hulp-agenda';
import { inElkeStijl, leesbaarOpGlas } from './hulp-stijl';

// De centrale + (Plus Designlab, variant B): maten, snelacties, één item in meerdere weergaven, ongedaan maken en alle stijlen.
// Vaste demo-klok: zaterdag 10 oktober 2026, 11:20.
const START = './?nu=2026-10-10T11:20';
const venster = (p: Page) => p.locator('.snel-vel');
const veld = (p: Page) => venster(p).getByLabel('Wat wil je toevoegen?');
const knop = (p: Page, naam: string) => venster(p).getByRole('button', { name: naam, exact: true });
const smal = (p: Page) => (p.viewportSize()?.width ?? 0) < 960;
const open = (p: Page) => p.locator('.nav-plus').click();

test.beforeEach(async ({ page }) => { await page.goto(START); });

test('compact en zwevend: rondom vrij, hooguit driekwart van het scherm, alles groot genoeg om te raken', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(350);
  const r = (await venster(page).boundingBox())!, s = page.viewportSize()!;
  if (smal(page)) { expect(Math.round(r.x)).toBe(10); expect(Math.round(s.height - r.y - r.height)).toBe(12); }
  expect(r.height).toBeLessThanOrEqual(s.height * .76 + 1);
  for (const naam of ['Boodschappen', 'Agenda', 'Taken', 'Spullen', 'Documenten', 'Verjaardagen', 'Aanpassen', 'Toevoegen', 'Formulier', 'Bijlage: foto of PDF', 'Luiers halen vanmiddag']) {
    expect((await knop(page, naam).boundingBox())!.height, naam).toBeGreaterThanOrEqual(44);
  }
});

test('omlaag vegen sluit; een klein stukje niet', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(350);
  const g = (await venster(page).locator('.plus-greepvlak').boundingBox())!, x = g.x + g.width / 2, y = g.y + 8;
  const sleep = async (dy: number) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + dy, { steps: 8 }); await page.waitForTimeout(120); await page.mouse.up(); };
  await sleep(25);
  await expect(venster(page)).toBeVisible();
  await sleep(130);
  await expect(venster(page)).toHaveCount(0);
});

test('één taak, in Overzicht en Taken; afvinken op de ene plek werkt door op de andere', async ({ page }) => {
  await open(page);
  await veld(page).fill('band plakken vandaag');
  await knop(page, 'Toevoegen').click();
  await expect(venster(page)).toHaveCount(0);
  const vink = page.getByRole('checkbox', { name: 'Band plakken' });
  await expect(vink).toHaveCount(1);
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await kiesWeergave(page, 'Taken');
  await expect(vink).toHaveCount(1);
  await vink.click();
  await expect(page.getByRole('list', { name: 'Vandaag' })).not.toContainText('Band plakken');
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Overzicht' }).click();
  await expect(page.getByRole('checkbox', { name: 'Band plakken', checked: false })).toHaveCount(0);
});

test('een voorbereiding staat bij de vakantie en bij de taken, als één item', async ({ page }) => {
  await open(page);
  await venster(page).getByRole('button', { name: /^Vignet regelen voor/ }).click();
  await expect(venster(page).locator('.kaart-titel')).toHaveText('Vignet regelen');
  await knop(page, 'Toevoegen').click();
  await expect(page.getByRole('status')).toContainText('staat bij de voorbereidingen van');
  await page.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(page.getByRole('status')).toContainText('Teruggezet');
});

test('de snelacties Spullen en Documenten openen hun eigen invoer', async ({ page }) => {
  await open(page);
  await knop(page, 'Spullen').click();
  await expect(page.getByRole('dialog', { name: 'Nieuw spul' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.nav-plus')).toBeFocused();
  await open(page);
  await knop(page, 'Documenten').click();
  await expect(venster(page).getByRole('heading', { name: 'Documenten' })).toBeVisible();
  await knop(page, 'Terug').click();
  await expect(veld(page)).toBeFocused();
});

test('past op 320 px en liggend, zonder horizontaal scrollen; de knop blijft in beeld', async ({ page }) => {
  test.skip(!smal(page), 'smal scherm');
  for (const [width, height] of [[320, 568], [667, 375]]) {
    await page.setViewportSize({ width, height });
    await open(page);
    await veld(page).fill('Luiers halen vanmiddag');
    await expect(knop(page, 'Toevoegen')).toBeInViewport({ ratio: 1 });
    await knop(page, 'Taak voor vandaag').click();
    await expect(knop(page, 'Toevoegen')).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
  }
});

test('elke stijl, licht en donker: tekst in het venster van de + is leesbaar', async ({ page }) => {
  test.setTimeout(120_000);
  await inElkeStijl(page, async naam => {
    await open(page);
    await leesbaarOpGlas(venster(page), 'h2, h3, .plus-link, .plus-tegel, .plus-tegel span, .plus-voorbeeld span', naam);
    await veld(page).fill('kapper morgen om 15:00');
    await leesbaarOpGlas(venster(page), '.kaart-titel, .kaart-regel, .kaart-delen, .kaart-aanpassen, .kaart-icoon, .plus-verstuur, .plus-hulpknop', naam);
    await page.keyboard.press('Escape');
  });
});
