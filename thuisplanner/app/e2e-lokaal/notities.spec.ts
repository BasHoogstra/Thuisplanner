import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { nav, SYNC, telefoon } from './hulp';

// Notities online (besluit 22, migratie 20261213120000), alleen met VITE_NOTITIES=aan in de build: Eva maakt een gedeelde
// en een privénotitie; Thomas ziet alleen de gedeelde, vinkt een regel af en Eva ziet dat vanzelf. Fictief gezin.
test.skip(process.env.VITE_NOTITIES !== 'aan', 'Notities staan uit (VITE_NOTITIES)');
test.beforeAll(() => { execFileSync('node', ['scripts/lokaal.mjs', 'seed'], { stdio: 'ignore' }); });

test('twee telefoons: gedeelde notitie met afvinklijst, en privé blijft privé', async ({ browser }) => {
  const stempel = Date.now().toString(36);
  const gedeeld = `Bouwmarkt ${stempel}`, prive = `Cadeau ${stempel}`;
  const eva = await telefoon(browser, 'Eva');
  const thomas = await telefoon(browser, 'Thomas');

  // Privé via de centrale +.
  await nav(eva.p, 'Meer');
  await eva.p.getByRole('button', { name: /^Notities:/ }).click();
  await eva.p.getByRole('button', { name: 'Toevoegen', exact: true }).first().click();
  const plus = eva.p.getByRole('dialog', { name: 'Toevoegen' });
  await plus.getByLabel('Wat wil je regelen?').fill(prive);
  await plus.getByRole('button', { name: 'Gedeeld met het huishouden' }).click();
  await plus.getByRole('button', { name: 'Toevoegen', exact: true }).click();
  await expect(eva.p.getByRole('button', { name: new RegExp(`^${prive},`) })).toBeVisible(SYNC);

  // Vallen de regels weg nadat de notitie zelf is opgeslagen, dan blijft de invoer staan; opnieuw proberen vult aan.
  const half = `Tuin ${stempel}`;
  await eva.p.route('**/rest/v1/note_items*', r => (r.request().method() === 'POST' ? r.abort() : r.continue()));
  await eva.p.getByRole('button', { name: 'Toevoegen', exact: true }).first().click();
  await plus.getByLabel('Wat wil je regelen?').fill(`${half}: aarde, zaad`);
  await plus.getByRole('button', { name: 'Toevoegen', exact: true }).click();
  await expect(eva.p.getByText(/nog niet helemaal opgeslagen/)).toBeVisible(SYNC);
  await expect(plus.getByLabel('Wat wil je regelen?')).toHaveValue(`${half}: aarde, zaad`);
  await eva.p.unroute('**/rest/v1/note_items*');
  await plus.getByRole('button', { name: 'Toevoegen', exact: true }).click();
  await expect(plus).toHaveCount(0, SYNC);
  await expect(eva.p.getByRole('button', { name: new RegExp(`^${half},`) })).toHaveCount(1, SYNC);
  await expect(eva.p.getByRole('button', { name: new RegExp(`^${half},.*0 van 2`) })).toBeVisible(SYNC);

  // Gedeeld, met regels en een aantekening.
  await eva.p.getByRole('button', { name: /^(Nieuwe notitie|Notitie maken)$/ }).click();
  await eva.p.getByRole('dialog').getByLabel('Titel').fill(gedeeld);
  await eva.p.getByRole('dialog').getByRole('button', { name: 'Notitie maken' }).click();
  await expect(eva.p.getByRole('textbox', { name: 'Titel' })).toHaveValue(gedeeld, SYNC);
  const invoer = eva.p.getByRole('textbox', { name: 'Regel toevoegen' });
  await invoer.fill('verf, kwast');
  await invoer.press('Enter');
  await expect(eva.p.getByRole('button', { name: 'kwast afvinken' })).toBeVisible(SYNC);
  const tekstEva = eva.p.getByRole('textbox', { name: 'Aantekening' });
  await tekstEva.fill('eerste regel');
  await expect(eva.p.getByText('Bewaard', { exact: true })).toBeVisible(SYNC);
  // Nog een wijziging direct erna: de nieuwe versie wordt goed doorgegeven (geen vals conflict).
  await tekstEva.fill('eerste regel, aangevuld');
  await expect(eva.p.getByText('Bewaard', { exact: true })).toBeVisible(SYNC);
  await expect(eva.p.getByRole('alert')).toHaveCount(0);

  await nav(thomas.p, 'Meer');
  await thomas.p.getByRole('button', { name: /^Notities:/ }).click();
  await expect(thomas.p.getByRole('button', { name: new RegExp(`^${gedeeld},`) })).toBeVisible(SYNC);
  await expect(thomas.p.getByText(prive)).toHaveCount(0);
  await thomas.p.getByRole('button', { name: new RegExp(`^${gedeeld},`) }).click();
  await expect(thomas.p.getByRole('textbox', { name: 'Aantekening' })).toHaveValue('eerste regel, aangevuld', SYNC);
  await thomas.p.getByRole('button', { name: 'kwast afvinken' }).click();
  await expect(eva.p.getByRole('button', { name: /Afgevinkt \(1\)/ })).toBeVisible(SYNC);

  // Verwijderen en ongedaan maken, bij Thomas zichtbaar.
  await eva.p.getByRole('button', { name: 'Meer over deze notitie' }).click();
  await eva.p.getByRole('button', { name: 'Notitie verwijderen' }).click();
  await expect(thomas.p.getByRole('textbox', { name: 'Aantekening' })).toHaveCount(0, SYNC);
  await eva.p.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(eva.p.getByRole('button', { name: new RegExp(`^${gedeeld},`) })).toBeVisible(SYNC);
  await eva.ctx.close();
  await thomas.ctx.close();
});
