import { expect, test } from '@playwright/test';

// Een nieuwe build op de server, terwijl de telefoon nog de oude pagina toont. Het adres en de keuzes blijven staan.
test('een oude pagina haalt zelf de nieuwe versie op, precies één keer, en blijft op hetzelfde scherm', async ({ page }) => {
  let geladen = 0, nieuw = false;
  await page.route(u => u.pathname === '/', async route => {
    if (route.request().resourceType() === 'document') { geladen++; return route.continue(); }
    const r = await route.fetch();
    const html = await r.text();
    await route.fulfill({ response: r, body: nieuw ? html.replace(/assets\/index-[\w-]+\.js/, 'assets/index-NIEUW.js') : html });
  });
  await page.goto('./?nu=2026-10-10T11:20#/boodschappen');
  await expect(page.getByRole('heading', { level: 1, name: 'Boodschappen' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(geladen).toBe(1);
  await expect(page.getByText('Er is een nieuwe versie van Thuisplanner.')).toHaveCount(0);

  nieuw = true;
  await page.reload();
  // De server blijft "nieuw" zeggen: na één keer vanzelf herladen komt er een regel, geen lus.
  await expect(page.getByText('Er is een nieuwe versie van Thuisplanner.')).toBeVisible();
  expect(geladen).toBe(3);
  await expect(page.getByRole('heading', { level: 1, name: 'Boodschappen' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
