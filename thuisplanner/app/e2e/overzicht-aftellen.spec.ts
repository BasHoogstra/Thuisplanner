import { expect, test } from '@playwright/test';

// Premium-upgrade: aftellen naar een verjaardag en de vakantie, en hoe lang het nog duurt tot de volgende afspraak. De demo
// schuift mee met de klok, dus de dag zelf en "te ver weg" staan in tests/indelingen.test.tsx.
const START = './?nu=2026-10-10T11:20#/vandaag';

test('de verjaardag telt af en opent de afspraak; de volgende afspraak zegt hoe lang het nog duurt', async ({ page }) => {
  await page.goto(START);
  await expect(page.locator('.straks')).toContainText('over 1 u 40');
  const kaart = page.getByRole('region', { name: 'Om naar uit te kijken' });
  await expect(kaart).toContainText('5dagen');
  await kaart.getByRole('button', { name: 'Verjaardag Noor, over 5 dagen. Openen' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox').first()).toHaveValue('Verjaardag Noor');
});

test('de vakantiekaart telt af en past, ook op 320 px', async ({ page }) => {
  await page.goto(START);
  const vakantie = page.getByRole('region', { name: 'Vakantie', exact: true });
  await expect(vakantie.locator('.aftel')).toHaveText('9dagen');
  await expect(vakantie).toContainText('ingepakt 7/40');
  if (page.viewportSize()!.width < 960) await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
