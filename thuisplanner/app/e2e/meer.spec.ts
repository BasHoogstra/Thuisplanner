import { expect, test } from '@playwright/test';
import { naarMeer } from './hulp-meer';

const START = './?nu=2026-10-10T11:20';
const breed = (w: number) => w >= 960;

test('Meer: tegels met wat er speelt; Taken opent de takenlijst', async ({ page }) => {
  await page.goto(START);
  await naarMeer(page);
  const tegels = page.getByRole('list', { name: 'Onderdelen' });
  // Taken, Vakanties, Plannen, Notities (besluit 22) en Spullen.
  await expect(tegels.getByRole('button')).toHaveCount(5);
  await expect(tegels.getByRole('button', { name: /^Notities: / })).toBeVisible();
  await expect(tegels.getByRole('button', { name: /^Vakanties: Frankrijk · nog 9 dagen/ })).toBeVisible();
  await tegels.getByRole('button', { name: /^Taken: / }).click();
  await expect(page).toHaveURL(/#\/agenda$/);
  await expect(page.locator('.taken-weergave')).toBeVisible();
});

test('snelmenu: vanaf elk scherm op de telefoon; Escape geeft de knop de focus terug; past op 320 px', async ({ page }) => {
  test.skip(breed(page.viewportSize()!.width), 'op een groot scherm gaat Meer meteen naar de pagina');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(START + '#/boodschappen');
  const knop = page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Meer' });
  await knop.click();
  const menu = page.getByRole('dialog', { name: 'Snel naar' });
  await expect(menu.getByRole('button', { name: /^Plannen: / })).toBeVisible();
  const kader = (await menu.boundingBox())!;
  expect(kader.x).toBeGreaterThanOrEqual(0);
  expect(kader.x + kader.width).toBeLessThanOrEqual(320);
  expect(await menu.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  for (const b of await menu.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(knop).toBeFocused();
  await expect(page).toHaveURL(/#\/boodschappen$/);
  await knop.click();
  await menu.getByRole('button', { name: /^Spullen & documenten: / }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Spullen & documenten' })).toBeVisible();
});

test('snelmenu: de terugknop van de telefoon laat het niet over een ander scherm openstaan', async ({ page }) => {
  test.skip(breed(page.viewportSize()!.width), 'op een groot scherm is er geen snelmenu');
  await page.goto(START);
  const nav = page.getByRole('navigation', { name: 'Hoofdnavigatie' });
  await nav.getByRole('link', { name: 'Boodschappen' }).click();
  await nav.getByRole('link', { name: 'Meer' }).click();
  await expect(page.getByRole('dialog', { name: 'Snel naar' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Snel naar' })).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole('dialog', { name: 'Snel naar' })).toHaveCount(0);
});

test('Uiterlijk: met het toetsenbord zie je bij kleur en licht of donker waar je bent', async ({ page }) => {
  await page.goto(START + '#/instellingen/uiterlijk');
  for (const groep of ['Kleur', 'Licht of donker']) {
    const rondje = page.getByRole('group', { name: groep }).getByRole('radio', { checked: true });
    await rondje.focus();
    await page.keyboard.press('ArrowRight');
    const actief = page.getByRole('group', { name: groep }).locator('.keuze:has(input:focus)');
    await expect(actief).toHaveCSS('outline-style', 'solid');
    await expect(actief).toHaveCSS('outline-width', '2px');
  }
});
