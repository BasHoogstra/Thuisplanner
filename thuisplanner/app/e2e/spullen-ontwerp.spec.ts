import { expect, test, type Page } from '@playwright/test';

// Spullen & documenten volgens het goedgekeurde ontwerp van 29 december 2026: elke knop en keuze doet echt iets.
const START = './?nu=2026-10-10T11:20#/spullen';
const kaarten = (p: Page) => p.locator('.sp-kaart .sp-naam');
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function spul(p: Page, naam: string, ruimte = '', tot = '', foto = false) {
  await p.getByRole('button', { name: 'Nieuw spul toevoegen' }).click();
  const v = p.getByRole('dialog', { name: 'Nieuw spul' });
  await v.getByRole('textbox', { name: 'Naam' }).fill(naam);
  await v.getByLabel(/^Ruimte/).fill(ruimte);
  if (foto) { await p.getByTestId('foto-kiezen').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: FOTO }); await expect(v.getByAltText('Gekozen foto')).toBeVisible(); }
  if (tot) { await v.getByRole('button', { name: /^Meer details/ }).click(); await v.getByLabel(/^Garantie tot/).fill(tot); }
  await v.getByRole('button', { name: 'Bewaren', exact: true }).click();
  await expect(p.getByRole('heading', { level: 1, name: naam })).toBeVisible();
  await p.getByRole('button', { name: 'Spullen', exact: true }).click();
}

test('garantiemelding, ruimtefilter, volgorde en zoeken werken op de echte lijst', async ({ page }) => {
  await page.goto(START);
  // Zonder aflopende garantie is er geen melding.
  await expect(page.locator('.sp-melding')).toHaveCount(0);
  await spul(page, 'Wasmachine', 'Bijkeuken', '2026-10-28', true);
  await spul(page, 'Koffiemachine', 'keuken ', '2026-10-20');
  await expect(page.locator('.sp-groep h2')).toHaveText([/^Bijkeuken 1/, /^Garage 1/, /^Keuken 2/]);
  const was = page.getByRole('button', { name: /^Wasmachine/ });
  await expect(was).toContainText('Nog 18 dagen garantie');
  await expect(was).toContainText('0 documenten');
  await expect(was.locator('img')).toBeVisible();

  const melding = page.getByRole('button', { name: /^2 garanties binnen 30 dagen/ });
  await melding.click();
  await expect(kaarten(page)).toHaveText(['Wasmachine', 'Koffiemachine']);
  await expect(page.getByText(/wettelijke garantie/)).toBeVisible();
  await melding.click();
  await expect(kaarten(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'Volgorde: Per ruimte' }).click();
  await page.getByRole('dialog', { name: 'Volgorde' }).getByRole('button', { name: 'Op garantie' }).click();
  await expect(kaarten(page).first()).toHaveText('Koffiemachine');
  await expect(kaarten(page).nth(1)).toHaveText('Wasmachine');

  await page.getByRole('button', { name: 'Ruimte: Alle ruimtes' }).click();
  await page.getByRole('dialog', { name: 'Ruimte' }).getByRole('button', { name: /^Bijkeuken/ }).click();
  await expect(kaarten(page)).toHaveText(['Wasmachine']);
  await expect(page.getByRole('button', { name: 'Ruimte: Bijkeuken' })).toBeFocused();
  await page.getByRole('button', { name: 'Ruimte: Bijkeuken' }).click();
  await page.getByRole('dialog', { name: 'Ruimte' }).getByRole('button', { name: /^Alle ruimtes/ }).click();
  await page.getByRole('searchbox', { name: 'Zoeken' }).fill('garage');
  await expect(kaarten(page)).toHaveText(['Stadsfiets Lotte (voorbeeld)']);
});

test('de balk bovenaan: zoeken, weergave en account; ook vanuit een dossier', async ({ page }) => {
  await page.goto(START);
  // De zoekknop opent het centrale zoekvenster (e2e/zoeken.spec.ts); het zoekveld in de lijst blijft voor de lijst zelf.
  const knop = page.getByRole('button', { name: 'Zoeken', exact: true }), venster = page.getByRole('dialog', { name: 'Zoeken' });
  await page.getByRole('button', { name: /^Afwasser 3000/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Afwasser/ })).toBeVisible();
  await knop.click();
  await expect(venster).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(venster).toHaveCount(0);
  await expect(knop).toBeFocused();
  await page.getByRole('button', { name: 'Weergave', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Weergave' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Accountmenu' }).click();
  await expect(page.getByRole('dialog', { name: 'Eva' })).toBeVisible();
});

test('de maten uit het ontwerp, en op 320 px past alles', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 960, 'het ontwerp is voor de telefoon');
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(START);
  // Een korte naam, zoals in het ontwerp: een lange naam loopt door op een tweede regel en maakt de kaart hoger.
  await spul(page, 'Oven', 'Bijkeuken');
  const maat = async (k: string) => { const v = (await page.locator(k).first().boundingBox())!; return [Math.round(v.x), Math.round(v.width), Math.round(v.height)]; };
  expect(await maat('.sp-zoek input')).toEqual([18, 357, 45]);
  expect(await maat('.vak-tabs')).toEqual([18, 357, 51]);
  await expect(kaarten(page).first()).toHaveText('Oven');
  expect(await maat('.sp-kaart')).toEqual([18, 357, 87]);
  expect((await maat('.sp-foto')).slice(1)).toEqual([62, 62]);
  expect((await maat('.balk-pil'))[2]).toBe(44);
  await spul(page, 'Een heel lange naam voor een apparaat in de bijkeuken', 'Bijkeuken naast de achterdeur', '2026-10-28');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
