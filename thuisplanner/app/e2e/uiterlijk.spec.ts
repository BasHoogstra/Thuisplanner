import { expect, test } from '@playwright/test';

// Uiterlijk (Persoonlijke instellingen): kleur en licht/donker werken meteen op elk scherm. Vaste demo-klok.
const BEGIN = './?nu=2026-10-10T11:20#/instellingen/uiterlijk';
const achtergrond = (p: import('@playwright/test').Page) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('kiezen werkt meteen, blijft gelden op een ander scherm, en past op het scherm', async ({ page }) => {
  await page.goto(BEGIN);
  expect(await achtergrond(page)).toBe('rgb(242, 244, 241)');
  for (const rij of await page.locator('.instelling-regel').all()) expect((await rij.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole('radio', { name: 'Bordeaux' }).check();
  expect(await achtergrond(page)).toBe('rgb(250, 244, 233)');
  await page.getByRole('radio', { name: 'Donker', exact: true }).check();
  expect(await achtergrond(page)).toBe('rgb(42, 25, 35)');
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Overzicht' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Eva');
  expect(await achtergrond(page)).toBe('rgb(42, 25, 35)');
});

test('"Volgt je toestel" wisselt mee; Licht blijft licht op een donker toestel', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(BEGIN);
  expect(await achtergrond(page)).toBe('rgb(18, 22, 20)');
  await page.getByRole('radio', { name: 'Blauw' }).check();
  expect(await achtergrond(page)).toBe('rgb(20, 35, 72)');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await achtergrond(page)).toBe('rgb(237, 243, 255)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('radio', { name: 'Licht', exact: true }).check();
  expect(await achtergrond(page)).toBe('rgb(237, 243, 255)');
});
