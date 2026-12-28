import { expect, test, type Page } from '@playwright/test';

// Premium-upgrade, basis: logo en accountmenu bovenaan, en een onderbalk die in elke stijl past en goed aan te tikken is.
const START = './?nu=2026-10-10T11:20#/vandaag';
const STIJLEN = ['Standaard', 'Samen', 'Helder', 'Flow', 'Focus', 'Blokken'];
const nav = (p: Page) => p.getByRole('navigation', { name: 'Hoofdnavigatie' });

test('het accountmenu: past in beeld, sluit met Escape en gaat naar de instellingen', async ({ page }) => {
  await page.goto(START);
  const knop = page.getByRole('button', { name: 'Accountmenu' });
  await knop.click();
  const menu = page.getByRole('dialog', { name: 'Eva' });
  await expect(menu).toContainText('Fictief gezin');
  const v = (await menu.boundingBox())!, w = page.viewportSize()!;
  expect(v.x).toBeGreaterThanOrEqual(0);
  expect(v.x + v.width).toBeLessThanOrEqual(w.width);
  expect(v.y + v.height).toBeLessThanOrEqual(w.height);
  for (const r of await menu.locator('.menu-rij').all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(knop).toBeFocused();
  await knop.click();
  await menu.getByRole('button', { name: /^Persoonlijke instellingen/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Persoonlijke instellingen' })).toBeVisible();
});

test('het logo brengt je terug naar het Overzicht', async ({ page }) => {
  await page.goto('./?nu=2026-10-10T11:20#/boodschappen');
  const logo = page.getByRole('link', { name: 'Thuisplanner, naar het Overzicht' });
  if (page.viewportSize()!.width >= 960) { await expect(logo).toBeHidden(); return; }   // daar staat het in de zijbalk
  await logo.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Goedemorgen, Eva');
});

for (const stijl of STIJLEN) {
  test(`${stijl}: de onderbalk past op 320 px, de plus staat erin en alles is minstens 44 px`, async ({ page }) => {
    await page.goto(START);
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).check();
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    if (page.viewportSize()!.width >= 960) { await expect(nav(page).getByRole('link')).toHaveCount(4); return; }
    for (const width of [page.viewportSize()!.width, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const balk = (await page.locator('.nav').boundingBox())!, plus = (await page.locator('.nav-plus').boundingBox())!;
      expect(balk.x).toBeGreaterThanOrEqual(0);
      expect(balk.x + balk.width).toBeLessThanOrEqual(width);
      expect(plus.y).toBeGreaterThanOrEqual(balk.y);
      expect(plus.y + plus.height).toBeLessThanOrEqual(balk.y + balk.height);
      for (const k of [page.locator('.nav-plus'), ...(await nav(page).getByRole('link').all())]) {
        const v = (await k.boundingBox())!;
        expect(Math.min(v.width, v.height)).toBeGreaterThanOrEqual(43.5);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
