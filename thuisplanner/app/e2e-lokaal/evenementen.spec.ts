import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { nav, SYNC, telefoon } from './hulp';

// Evenementen online (migratie 20261211120000), alleen met VITE_EVENEMENTEN=aan in de build: Eva maakt op haar telefoon
// een evenement met een lijst; Thomas ziet het op zijn eigen telefoon, vult aan en vinkt af; Eva ziet dat vanzelf (via de
// server en de seintjes), ook na herladen. Fictief gezin (scripts/lokaal.mjs); nooit echte gegevens.
test.skip(process.env.VITE_EVENEMENTEN !== 'aan', 'Evenementen staat uit (VITE_EVENEMENTEN)');
test.beforeAll(() => { execFileSync('node', ['scripts/lokaal.mjs', 'seed'], { stdio: 'ignore' }); });

test('twee telefoons: een evenement met een lijst, aanvullen en afvinken bij de ander, en de één ziet het meteen', async ({ browser }) => {
  const naam = `Feest ${Date.now().toString(36)}`;
  const eva = await telefoon(browser, 'Eva');
  const thomas = await telefoon(browser, 'Thomas');

  await nav(eva.p, 'Meer');
  await eva.p.getByRole('button', { name: /^Evenementen:/ }).click();
  await eva.p.getByRole('button', { name: 'Nieuw evenement' }).click();
  await eva.p.getByLabel('Naam').fill(naam);
  await eva.p.getByLabel('Datum').fill('2026-12-20');
  await eva.p.getByRole('dialog').getByRole('button', { name: 'Evenement maken' }).click();
  await expect(eva.p.getByRole('heading', { level: 1, name: naam })).toBeVisible(SYNC);
  await eva.p.getByRole('button', { name: 'Lijst toevoegen' }).click();
  await eva.p.getByRole('dialog').getByLabel('Naam').fill('Boodschappen');
  await eva.p.getByRole('dialog').getByRole('button', { name: 'Lijst toevoegen' }).click();
  const veld = eva.p.getByLabel('Item toevoegen aan Boodschappen');
  await expect(veld).toBeVisible(SYNC);
  await veld.fill('Chips kopen');
  await veld.press('Enter');
  const chipsEva = eva.p.getByRole('checkbox', { name: 'Chips kopen' });
  await expect(chipsEva).toBeVisible(SYNC);
  await expect(chipsEva).toHaveAttribute('aria-checked', 'false');

  await nav(thomas.p, 'Meer');
  await thomas.p.getByRole('button', { name: /^Evenementen:/ }).click();
  await thomas.p.getByRole('button', { name: new RegExp(`^${naam},`) }).click();
  const chipsThomas = thomas.p.getByRole('checkbox', { name: 'Chips kopen' });
  await expect(chipsThomas).toBeVisible(SYNC);
  const veldThomas = thomas.p.getByLabel('Item toevoegen aan Boodschappen');
  await veldThomas.fill('Taart ophalen');
  await veldThomas.press('Enter');
  await chipsThomas.click();
  await expect(thomas.p.getByText('1 van 2 klaar')).toBeVisible(SYNC);

  // Bij Eva vanzelf (seintje van de server): het nieuwe item, en het vinkje van Thomas.
  await expect(eva.p.getByRole('checkbox', { name: 'Taart ophalen' })).toBeVisible(SYNC);
  await expect(chipsEva).toHaveAttribute('aria-checked', 'true', SYNC);
  await expect(eva.p.getByText('1 van 2 klaar')).toBeVisible(SYNC);
  // Na herladen staat alles er nog.
  await eva.p.reload();
  await expect(eva.p.getByRole('checkbox', { name: 'Chips kopen' })).toHaveAttribute('aria-checked', 'true', SYNC);
  await eva.ctx.close();
  await thomas.ctx.close();
});
