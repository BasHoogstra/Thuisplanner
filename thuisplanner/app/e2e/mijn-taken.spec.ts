import { expect, test, type Page } from '@playwright/test';
import { kiesWeergave } from './hulp-agenda';
import { inElkeStijl, leesbaarOpGlas } from './hulp-stijl';

// Mijn taken (Taken Designlab, variant D; 30 december 2026). Vaste demo-klok: een drukke zaterdag.
const venster = (p: Page) => p.getByRole('dialog', { name: 'Mijn taken aanpassen' });
const namen = (p: Page) => venster(p).locator('.mijn-keuze label > span:first-of-type').allTextContents();
const kaarten = (p: Page) => p.locator('.mijn-raster > section').evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
const breder = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth).then(b => b - p.viewportSize()!.width);
// De sluitknop is 32 px met een tikvlak van 44 px eromheen (.plus-rond::after).
const teKlein = (p: Page, waar: string) => p.locator(`${waar} button:not(.plus-rond):visible`).evaluateAll(els => els
  .filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(e => e.getAttribute('aria-label') ?? e.textContent));
const buiten = (p: Page, waar: string) => p.locator(waar).evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));

async function kies(p: Page, naam: string) {
  await p.getByRole('button', { name: /^Taken tonen als/ }).click();
  await p.getByRole('dialog', { name: 'Taken tonen als' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
  await expect(p.getByRole('dialog')).toHaveCount(0);
}
async function pasAan(p: Page) {
  await p.getByRole('button', { name: 'Aanpassen' }).click();
  await p.waitForTimeout(350);
  return venster(p);
}

test.beforeEach(async ({ page }) => {
  await page.goto('./?nu=2026-10-10T11:20#/agenda');
  await kiesWeergave(page, 'Taken');
  await kies(page, 'Mijn taken');
});

test('past op elk scherm, als kaarten en compact, en alles is goed aan te tikken', async ({ page }, info) => {
  test.setTimeout(120_000);
  for (const vorm of ['Kaarten', 'Compact']) {
    const v = await pasAan(page);
    await v.getByRole('button', { name: vorm }).click();
    for (const c of await v.getByRole('checkbox').all()) await c.check();
    for (const breedte of [info.project.use.viewport!.width, 320]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      expect(await breder(page)).toBeLessThanOrEqual(0);
      expect(await teKlein(page, '.snel-vel')).toEqual([]);
      await expect(v.getByRole('button', { name: 'Klaar' })).toBeInViewport({ ratio: 1 });
    }
    await v.getByRole('button', { name: 'Klaar' }).click();
    for (const breedte of [info.project.use.viewport!.width, 320]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      expect(await breder(page)).toBeLessThanOrEqual(0);
      expect(await teKlein(page, '.taken-weergave')).toEqual([]);
      await page.addStyleTag({ content: '.breed, .breed * { font-family: Verdana, sans-serif !important; }' });
      await page.evaluate(() => document.documentElement.classList.add('breed'));
      expect(await breder(page)).toBeLessThanOrEqual(0);
      expect(await buiten(page, '.mijn-kaart .dag-tekst, .mijn-kaart h3')).toEqual([]);
      await page.evaluate(() => document.documentElement.classList.remove('breed'));
    }
    await page.setViewportSize(info.project.use.viewport!);
  }
});

test('slepen, ook tussen hoge en lage regels; daarna de pijltjes en herstellen', async ({ page }) => {
  const v = await pasAan(page);
  const begin = await namen(page);
  const greep = (naam: string) => v.locator('.mijn-keuze').filter({ hasText: naam }).locator('.mijn-greep');
  const sleep = async (wat: string, op: string, extra: number) => {
    const van = (await greep(wat).boundingBox())!, naar = (await greep(op).boundingBox())!;
    await page.mouse.move(van.x + 22, van.y + 24);
    await page.mouse.down();
    await page.mouse.move(van.x + 22, (van.y + naar.y) / 2 + 24, { steps: 4 });
    await page.mouse.move(naar.x + 22, naar.y + 24 + extra, { steps: 4 });
    expect(await namen(page)).toEqual(voor);          // pas bij loslaten
    await page.mouse.up();
  };
  let voor = begin;
  await sleep('Vandaag', 'Snel toevoegen', -6);        // hoog over laag
  expect((await namen(page)).slice(0, 3)).toEqual(['Vandaag', 'Snel toevoegen', 'Te laat']);
  voor = await namen(page);
  await sleep('Snel toevoegen', 'Te laat', 30);        // laag over hoog
  expect((await namen(page)).slice(0, 3)).toEqual(['Vandaag', 'Te laat', 'Snel toevoegen']);
  await v.getByRole('button', { name: 'Verplaats Snel toevoegen omhoog' }).click();
  await v.getByRole('button', { name: 'Klaar' }).click();
  expect((await kaarten(page)).slice(0, 3)).toEqual(['Vandaag', 'Snel toevoegen', 'Te laat']);
  await pasAan(page);
  await v.getByRole('button', { name: 'Herstel standaard' }).click();
  expect(await namen(page)).toEqual(begin);
});

test('toevoegen, verzetten, filter en afvinken werken als in de andere weergaven', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Taak voor vandaag toevoegen' }).fill('Lamp vervangen');
  await page.keyboard.press('Enter');
  const vandaag = page.getByRole('region', { name: 'Vandaag' });
  await expect(vandaag).toContainText('Lamp vervangen');
  await expect(vandaag).toContainText('4 nog te doen');
  await page.getByRole('button', { name: 'Meer voor Lamp vervangen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Morgen/ }).click();
  await expect(page.getByRole('region', { name: 'Binnenkort' })).toContainText('Lamp vervangen');
  await page.getByRole('region', { name: 'Te laat' }).getByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' }).click();
  await expect(vandaag.getByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' })).toBeChecked();
  await expect(page.getByRole('region', { name: 'Te laat' })).toContainText('Niets hier');
  await page.getByRole('group', { name: 'Wiens taken' }).getByRole('button', { name: 'Lotte' }).click();
  await expect(vandaag.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Alle taken bekijken/ }).click();
  await expect(page.getByRole('list', { name: 'Vandaag', exact: true })).toContainText('Plantenbak water geven');
  await expect(page.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Terug naar Mijn taken' }).click();
  await expect(page.getByRole('button', { name: /^Alle taken bekijken/ })).toBeFocused();
});

test('alles leesbaar in elke stijl, licht en donker', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobiel-390', 'één breedte is genoeg voor kleur');
  test.setTimeout(240_000);
  const v = await pasAan(page);
  for (const n of ['Plannen', 'Gewone taken']) await v.getByRole('checkbox', { name: new RegExp(`^${n}`) }).check();
  await v.getByRole('group', { name: 'Breedte Plannen' }).getByRole('button', { name: 'Breed' }).click();
  await v.getByRole('button', { name: 'Inklappen Binnenkort' }).click();
  await v.getByRole('button', { name: 'Klaar' }).click();
  const naar = (naam: string) => page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: naam }).click();
  await naar('Overzicht');
  await inElkeStijl(page, async stijl => {
    await naar('Agenda');
    await leesbaarOpGlas(page.locator('.taken-weergave'), '.mijn-kop h2, .mijn-aanpassen, .mijn-kaart h3, .mt-tel, .mt-alles span, .mt-alles b, .dag-eerst > span:not(.tv-balk), .dag-rij b, .dag-rij small > span:not(.te-laat), .te-laat, .dag-link', stijl, false);
    await pasAan(page);
    await leesbaarOpGlas(page.locator('.snel-vel'), 'h2, .plus-uitleg, .mt-vorm b, .segment-knop, .mijn-keuze label span, .mt-dicht, .mijn-herstel, .plus-verstuur', `venster ${stijl}`);
    await v.getByRole('button', { name: 'Klaar' }).click();
    await naar('Overzicht');
  });
});

test('alles afgevinkt: één rustige tekst, geen lege kaarten', async ({ page }) => {
  test.setTimeout(120_000);
  await kies(page, 'Voortgang');
  const open = page.locator('.taken-weergave .tv-rij:not(.klaar) .vink-knop');
  await expect(open.first()).toBeVisible();
  for (let n = 0; n < 60; n++) {
    const meer = page.locator('.tv-baan:not(.klaar) .dag-link[aria-expanded="false"]');
    if (await meer.count()) { await meer.first().click(); continue; }
    const over = await open.count();
    if (!over) break;
    await open.first().click();
    await expect(open).toHaveCount(over - 1);
  }
  await kies(page, 'Mijn taken');
  await expect(page.getByText('Klaar voor vandaag')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bezig' })).toContainText('Niets hier');
  await expect(page.getByRole('button', { name: /^Alle taken bekijken/ })).toContainText('De hele lijst van het gezin');
});
