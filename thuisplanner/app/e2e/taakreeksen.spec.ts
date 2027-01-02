import { expect, test, type Page } from '@playwright/test';
import { kiesWeergave } from './hulp-agenda';
import { inElkeStijl } from './hulp-stijl';

// Herhalende taken (besluit 15) in elke stijl en in de Agenda. Vraagt een demo die met VITE_HERHAALTAKEN=aan is gebouwd; de gewone
// demo heeft de schakelaar uit (dat controleren de andere tests). In CI dekken de componenttests (taakreeks-scherm) dit gedrag.
test.skip(process.env.VITE_HERHAALTAKEN !== 'aan', 'alleen met VITE_HERHAALTAKEN=aan in de build');

const open = (p: Page) => p.getByRole('main').getByRole('checkbox', { name: 'Stofzuigen', checked: false });
async function maak(page: Page, zin: string) {
  await page.goto('./?nu=2026-10-10T11:20#/vandaag');
  await page.locator('.nav-plus').click();
  const v = page.getByRole('dialog');
  await v.getByLabel('Wat wil je toevoegen?').fill(zin);
  await expect(v.locator('.kaart-regel')).toContainText(/Elke (dag|week op)/);
  await v.getByRole('button', { name: 'Toevoegen', exact: true }).click();
}

test('in elke stijl, licht en donker: de keer van vandaag staat er één keer en het past', async ({ page }) => {
  test.setTimeout(180_000);
  await maak(page, 'elke dag stofzuigen');
  await inElkeStijl(page, async naam => {
    const meer = page.getByRole('main').getByRole('button', { name: /^Daarna \d+ ta/ });
    if (await meer.count() && !(await open(page).count())) await meer.click();
    await expect(open(page), naam).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth) - page.viewportSize()!.width, naam).toBeLessThanOrEqual(0);
  });
});

test('Taken: afvinken geldt voor deze keer, daarna staat de volgende er; ongedaan zet hem terug', async ({ page }) => {
  await maak(page, 'elke dinsdag en donderdag stofzuigen');
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await kiesWeergave(page, 'Taken');
  await expect(open(page)).toHaveCount(1);
  await open(page).click();
  await expect(open(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(open(page)).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('checkbox', { name: 'Stofzuigen', checked: true })).toHaveCount(0);
});
