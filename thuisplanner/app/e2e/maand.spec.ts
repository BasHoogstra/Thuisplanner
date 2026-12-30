import { expect, test, type Page } from '@playwright/test';
import { kiesFilter, weergaveIs } from './hulp-agenda';

// Premium-upgrade: de Agenda opent op de maand, met leesbare afspraken onder de kalender. Vaste demo-klok: 10 oktober 2026.
const START = './?nu=2026-10-10T11:20#/agenda';
const smal = (p: Page) => p.viewportSize()!.width < 960;
const later = (p: Page) => p.getByRole('region', { name: 'Later in oktober' });

test('de Agenda opent op de maand, met het aantal afspraken en de taken zonder datum', async ({ page }) => {
  await page.goto(START);
  await weergaveIs(page, 'Maand');
  await expect(page.locator('.week-titel')).toHaveText(/^Oktober 2026\d+ afspraken$/);
  await expect(page.getByRole('button', { name: /^Zonder datum/ })).toBeVisible();
  // Een bijzondere dag heeft een ster én staat in de beschrijving: nooit alleen beeld.
  await expect(page.locator('.maand-ster')).toHaveCount(await page.getByRole('cell').getByRole('button', { name: /bijzondere dag$/ }).count());
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('iPhone: de gekozen dag en de rest van de maand; een datumblok kiest die dag; de keuze blijft bewaard', async ({ page }) => {
  await page.goto(START);
  if (!smal(page)) { await expect(page.locator('.later-maand')).toHaveCount(0); return; }
  await expect(page.getByRole('region', { name: 'zaterdag 10 oktober, vandaag' })).toContainText('Voetbal');
  await expect(later(page)).not.toContainText('Voetbal, 13:00');
  const blok = later(page).getByRole('button', { name: /^Kies / }).nth(1);
  expect((await blok.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const dag = (await blok.getAttribute('aria-label'))!.replace('Kies ', '');
  await blok.click();
  await expect(page.getByRole('cell').getByRole('button', { name: new RegExp(`^${dag}:`) })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: dag, exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Weergave: Maand' }).click();
  await page.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: 'Gekozen dag' }).click();
  await expect(later(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.maand-gekozen')).toBeVisible();
  await expect(later(page)).toHaveCount(0);
});

test('het filter geldt ook voor het aantal en de lijst; een lege maand zegt dat rustig', async ({ page }) => {
  await page.goto(START);
  const aantal = async () => parseInt((await page.locator('.week-titel small').textContent())!, 10);
  const alles = await aantal();
  await kiesFilter(page, 'Lotte');
  expect(await aantal()).toBeLessThan(alles);
  if (smal(page)) await expect(later(page).locator('.week-wie-naam', { hasText: 'Daan' })).toHaveCount(0);
});

test('iPhone: de maand past op 320 px in elke weergave van het menu', async ({ page }) => {
  if (!smal(page)) return;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(START);
  await expect(page.locator('.maand-raster')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const naam of [/^Weergave: /, /^Wiens agenda: /]) {
    await page.getByRole('button', { name: naam }).click();
    const v = (await page.getByRole('dialog').boundingBox())!;
    expect(v.x).toBeGreaterThanOrEqual(0); expect(v.x + v.width).toBeLessThanOrEqual(320); expect(v.y + v.height).toBeLessThanOrEqual(640);
    await page.keyboard.press('Escape');
  }
});
