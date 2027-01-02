import { expect, test, type Page } from '@playwright/test';
import { naarMeer } from './hulp-meer';
import { inElkeStijl, leesbaarOpGlas } from './hulp-stijl';

// De persoonlijke indeling van de Agenda (agenda.stijl), kiezen in Persoonlijke instellingen, samen met de eigen weergaven van
// Vandaag, Taken en Boodschappen. Vaste demo-klok.
const naar = (p: Page, naam: string) => p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: naam }).click();
const breder = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const uren = (p: Page) => p.getByRole('radio', { name: /^Maand en uren/ });
async function naarKeuze(p: Page) {
  await naarMeer(p);
  await p.getByRole('button', { name: /Persoonlijke instellingen/ }).click();
  await p.getByRole('button', { name: /^Agenda en taken:/ }).click();
}
async function kies(p: Page, naam: string) {
  await p.getByRole('button', { name: /^Weergave: / }).click();
  await p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
}

test.beforeEach(async ({ page }) => { await page.goto('./?nu=2026-10-10T11:20#/vandaag'); });

test('zonder keuze de weeklijst; kiezen past op elk scherm en verandert de andere weergaven niet', async ({ page }) => {
  await page.getByRole('button', { name: /^Weergave: / }).click();
  const menu = page.getByRole('dialog', { name: 'Weergave' });
  await menu.getByRole('radio', { name: /^Mijn Vandaag/ }).evaluate((e: HTMLElement) => e.click());
  await menu.getByRole('button', { name: 'Sluiten' }).click();
  await naar(page, 'Boodschappen');
  await kies(page, 'Winkelroute');
  await naar(page, 'Agenda');
  await expect(page.locator('.agenda-a')).toHaveCount(0);
  await naarKeuze(page);
  await expect(uren(page)).not.toBeChecked();
  for (const breedte of [320, 360, 390, 768, 1280]) {
    await page.setViewportSize({ width: breedte, height: 800 });
    expect(await breder(page), `instellingen ${breedte}`).toBeLessThanOrEqual(0);
    for (const regel of await page.getByRole('group', { name: 'Indeling van de agenda' }).locator('label').all()) expect((await regel.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await uren(page).check();
  for (const breedte of [320, 360, 390, 768, 1280]) {
    await page.setViewportSize({ width: breedte, height: 800 });
    await naar(page, 'Agenda');
    await expect(page.locator('.agenda-a')).toHaveCount(1);
    expect(await breder(page), `agenda ${breedte}`).toBeLessThanOrEqual(0);
  }
  await naar(page, 'Boodschappen');
  await expect(page.getByRole('button', { name: 'Weergave: Winkelroute' })).toBeVisible();
  await naar(page, 'Overzicht');
  await expect(page.getByRole('button', { name: /^Weergave: .*indeling Mijn Vandaag$/ })).toBeVisible();
});

test('de keuze is leesbaar in elke stijl, licht en donker', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobiel-390', 'één breedte is genoeg voor kleur');
  test.setTimeout(240_000);
  await inElkeStijl(page, async stijl => {
    await naarKeuze(page);
    await leesbaarOpGlas(page.getByRole('group', { name: 'Indeling van de agenda' }), 'legend, .rij-titel, .plek', stijl, false);
    await naar(page, 'Overzicht');
  });
});
