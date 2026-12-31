import { expect, test } from '@playwright/test';
import { kiesFilter, kiesWeergave, weergaveIs } from './hulp-agenda';

// Taken als weergave binnen de Agenda (besluit Bas, 10 november 2026): geen eigen hoofdknop en geen eigen lijst. Dezelfde
// taken als op Vandaag en in plannen, met hetzelfde vinkje. Vaste demo-klok: zaterdag 10 oktober 2026, 11:20.
const START = './?nu=2026-10-10T11:20';

test.beforeEach(async ({ page }) => {
  await page.goto(`${START}#/agenda`);
  await kiesWeergave(page, 'Taken');
});

test('Taken in de Agenda: te laat, vandaag en komende dagen; geen hoofdknop en geen datumnavigatie; past op het scherm', async ({ page }) => {
  await expect(page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Taken' })).toHaveCount(0);
  await weergaveIs(page, 'Taken');
  await expect(page.getByRole('list', { name: 'Te laat' })).toContainText('Toestemmingsformulier schoolreis');
  await expect(page.getByRole('list', { name: 'Vandaag' })).toContainText('Plantenbak water geven');
  await expect(page.getByRole('list', { name: 'Komende dagen' })).toContainText('Fietsband Lotte plakken');
  await expect(page.getByRole('button', { name: /^Volgende (dag|week|maand)$/ })).toHaveCount(0);
  const { breed, scherm } = await page.evaluate(() => ({ breed: document.documentElement.scrollWidth, scherm: window.innerWidth }));
  expect(breed, 'pagina is breder dan het scherm').toBeLessThanOrEqual(scherm);
});

test('één vinkje: afvinken in Taken is ook afgerond in de Dag van de Agenda, en terugzetten werkt overal', async ({ page }) => {
  await page.getByRole('list', { name: 'Vandaag' }).getByRole('checkbox', { name: /Plantenbak water geven/ }).click();
  await expect(page.getByRole('list', { name: 'Vandaag' })).not.toContainText('Plantenbak water geven');
  await kiesWeergave(page, 'Dag');
  await expect(page.getByRole('checkbox', { name: /Plantenbak water geven/ })).toHaveCount(0);   // afgerond staat ingeklapt
  await page.getByRole('button', { name: /afgerond · tonen/ }).first().click();
  const vink = page.getByRole('checkbox', { name: /Plantenbak water geven/ });
  await expect(vink).toBeChecked();
  await vink.click();
  await kiesWeergave(page, 'Taken');
  await expect(page.getByRole('list', { name: 'Vandaag' })).toContainText('Plantenbak water geven');
});

test('het gezinsfilter geldt ook in Taken', async ({ page }) => {
  await kiesFilter(page, 'Thomas');
  await expect(page.getByRole('list', { name: 'Komende dagen' })).toContainText('Fietsband Lotte plakken');
  await expect(page.getByText('Plantenbak water geven')).toHaveCount(0);
});

test('de tellers springen naar hun groep; typen en Enter zet een taak op vandaag', async ({ page }) => {
  const tellers = page.getByRole('group', { name: 'Naar een groep taken' });
  await expect(tellers.getByRole('button', { name: /^Te laat: 1 taak/ })).toBeVisible();
  await tellers.getByRole('button', { name: /^Komende dagen: / }).click();
  await expect(page.getByRole('heading', { name: 'Komende dagen' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Komende dagen' })).toBeInViewport();
  await page.getByRole('textbox', { name: 'Taak voor vandaag toevoegen' }).fill('Lamp vervangen');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Vandaag' })).toContainText('Lamp vervangen');
  await expect(page.getByRole('textbox', { name: 'Taak voor vandaag toevoegen' })).toHaveValue('');
});

test('het snelmenu verzet een taak: van te laat naar vandaag, en naar Zonder datum; persoon en vinkje blijven', async ({ page }) => {
  await page.getByRole('button', { name: 'Meer voor Toestemmingsformulier schoolreis' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Vandaag/ }).click();
  await expect(page.getByRole('list', { name: 'Vandaag' })).toContainText('Toestemmingsformulier schoolreis');
  await expect(page.getByRole('list', { name: 'Te laat' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Meer voor Plantenbak water geven' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Geen datum/ }).click();
  await expect(page.getByRole('list', { name: 'Vandaag' })).not.toContainText('Plantenbak water geven');
  await page.getByRole('button', { name: /^Zonder datum/ }).click();
  await expect(page.getByRole('list', { name: 'Taken zonder datum' }).getByRole('listitem').filter({ hasText: 'Plantenbak water geven' })).toContainText('Lotte');
});

test('de tellers en knoppen zijn minstens 44 px en alles past, ook op 320 px', async ({ page }) => {
  if (page.viewportSize()!.width < 960) await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator('.taken-teller')).toHaveCount(3);
  expect(await page.locator('.taken-teller, .taken-weergave .rij-meer, .taak-snel button').evaluateAll(els => els
    .map(e => e.getBoundingClientRect()).filter(v => v.width > 0 && Math.min(v.width, v.height) < 43.5).length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('alles afgevinkt: een vriendelijk leeg scherm, zonder lege groepen of tellers', async ({ page }) => {
  test.setTimeout(90_000);
  await page.getByRole('button', { name: /^Zonder datum/ }).click();
  await page.getByRole('button', { name: /^Taken uit plannen/ }).click();
  const open = page.locator('.taken-weergave .rij.taak:not(.klaar) .vink-knop');
  for (let n = await open.count(); n > 0; n--) {
    await open.first().click();
    await expect(open).toHaveCount(n - 1);
  }
  await expect(page.getByText('Geen open taken')).toBeVisible();
  await expect(page.locator('.taken-teller, .taken-groep')).toHaveCount(0);
});
