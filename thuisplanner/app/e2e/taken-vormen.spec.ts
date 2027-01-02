import { expect, test, type Page } from '@playwright/test';
import { kiesWeergave } from './hulp-agenda';
import { inElkeStijl, leesbaarOpGlas } from './hulp-stijl';

// De drie weergaven van het Taken Designlab (30 december 2026). Vaste demo-klok: een drukke zaterdag.
const START = './?nu=2026-10-10T11:20';
const DRIE = ['Focus', 'Per onderwerp', 'Voortgang'] as const;

async function kies(p: Page, naam: string) {
  await p.getByRole('button', { name: /^Taken tonen als/ }).click();
  await p.getByRole('dialog', { name: 'Taken tonen als' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await expect(p.getByRole('button', { name: `Taken tonen als: ${naam}` })).toBeVisible();
}
const breder = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth).then(b => b - p.viewportSize()!.width);
const teKlein = (p: Page) => p.locator('.taken-weergave button:visible, .agenda-titelrij button:visible').evaluateAll(els => els
  .filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(e => e.getAttribute('aria-label') ?? e.textContent));

test.beforeEach(async ({ page }) => {
  await page.goto(`${START}#/agenda`);
  await kiesWeergave(page, 'Taken');
});

test('zonder keuze de bestaande lijst, met daarnaast de knop voor een andere weergave', async ({ page }) => {
  await expect(page.getByRole('group', { name: 'Naar een groep taken' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Taken tonen als: Lijst' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Wiens taken' })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await breder(page)).toBeLessThanOrEqual(0);
});

for (const naam of DRIE) test(`${naam}: past op elk scherm en alles is goed aan te tikken`, async ({ page }, info) => {
  await kies(page, naam);
  await expect(page.getByRole('checkbox', { name: 'Plantenbak water geven' })).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Taak voor vandaag toevoegen' })).toBeVisible();
  for (const breedte of [info.project.use.viewport!.width, 320]) {
    await page.setViewportSize({ width: breedte, height: 800 });
    expect(await breder(page)).toBeLessThanOrEqual(0);
    expect(await teKlein(page)).toEqual([]);
    // Een breder lettertype (zoals op Android of met grotere tekst) mag niets uit beeld duwen.
    await page.addStyleTag({ content: '.breed, .breed * { font-family: Verdana, sans-serif !important; }' });
    await page.evaluate(() => document.documentElement.classList.add('breed'));
    expect(await breder(page)).toBeLessThanOrEqual(0);
    await page.evaluate(() => document.documentElement.classList.remove('breed'));
  }
});

test('alles leesbaar in elke stijl, licht en donker', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobiel-390', 'één breedte is genoeg voor kleur');
  test.setTimeout(240_000);
  await kies(page, 'Voortgang');
  await page.getByRole('button', { name: 'Start taak: Plantenbak water geven' }).click();
  // De stijl kies je op het Overzicht; daarna is de Agenda nog waar je was.
  const naar = (naam: string) => page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: naam }).click();
  await naar('Overzicht');
  await inElkeStijl(page, async stijl => {
    await naar('Agenda');
    for (const naam of DRIE) {
      await kies(page, naam);
      await leesbaarOpGlas(page.locator('.taken-weergave'), '.wie-chip > span, .dag-eerst > span:not(.tv-balk), .dag-sectie-kop > *, .dag-rij b, .dag-rij small > span:not(.te-laat), .te-laat, .tv-wie i, .tv-kop b, .tv-kop small, .tv-tellers li, .tv-tellers strong, .dag-leegte, .dag-link, .tv-stap > span', `${naam} ${stijl}`, false);
    }
    await naar('Overzicht');
  });
});

test('één lijst taken: starten, afvinken, verzetten en toevoegen gelden in elke weergave', async ({ page }) => {
  await kies(page, 'Voortgang');
  await page.getByRole('button', { name: 'Start taak: Plantenbak water geven' }).click();
  await expect(page.getByRole('list', { name: 'Bezig', exact: true })).toContainText('Plantenbak water geven');
  await kies(page, 'Focus');
  await expect(page.getByRole('list', { name: 'Vandaag', exact: true }).getByRole('listitem').filter({ hasText: 'Plantenbak water geven' })).toContainText('Bezig');
  await page.getByRole('checkbox', { name: 'Plantenbak water geven' }).click();
  await expect(page.getByRole('list', { name: 'Afgerond', exact: true })).toContainText('Plantenbak water geven');
  await page.getByRole('button', { name: 'Meer voor Toestemmingsformulier schoolreis' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Vandaag/ }).click();
  await expect(page.getByRole('list', { name: 'Vandaag', exact: true })).toContainText('Toestemmingsformulier schoolreis');
  await expect(page.getByRole('list', { name: 'Te laat' })).toHaveCount(0);
  await kies(page, 'Per onderwerp');
  await page.getByRole('textbox', { name: 'Taak voor vandaag toevoegen' }).fill('Lamp vervangen');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Gewone taken' })).toContainText('Lamp vervangen');
  await kies(page, 'Lijst');
  await expect(page.getByRole('list', { name: 'Vandaag', exact: true })).toContainText('Lamp vervangen');
});

test('het gezinsfilter is hetzelfde als in de rest van de Agenda', async ({ page }) => {
  await kies(page, 'Focus');
  const lotte = page.getByRole('group', { name: 'Wiens taken' }).getByRole('button', { name: 'Lotte' });
  await lotte.click();
  await expect(lotte).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' })).toHaveCount(0);
  await kies(page, 'Lijst');
  await expect(page.getByRole('checkbox', { name: 'Plantenbak water geven' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' })).toHaveCount(0);
});

test('alles afgevinkt en later leeg: rustige teksten, geen lege kaarten', async ({ page }) => {
  test.setTimeout(120_000);
  await kies(page, 'Per onderwerp');
  const open = page.locator('.taken-weergave .tv-rij:not(.klaar) .vink-knop');
  await expect(open.first()).toBeVisible();
  for (let n = 0; n < 60; n++) {
    const meer = page.locator('.taken-weergave .dag-link[aria-expanded="false"]');
    if (await meer.count()) { await meer.first().click(); continue; }
    const over = await open.count();
    if (!over) break;
    await open.first().click();
    await expect(open).toHaveCount(over - 1);
  }
  await expect(open).toHaveCount(0);
  await expect(page.getByText('Niets meer open').first()).toBeVisible();
  await kies(page, 'Focus');
  await expect(page.getByText('Klaar voor vandaag')).toBeVisible();
  await kies(page, 'Voortgang');
  await expect(page.getByText('Niets meer te doen')).toBeVisible();
  await expect(page.getByText('Nog niets begonnen')).toBeVisible();
});
