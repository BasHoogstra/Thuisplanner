import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { nav, SYNC, telefoon } from './hulp';

// Notities online (besluit 22, migratie 20261213120000), alleen met VITE_NOTITIES=aan in de build: Eva maakt een gedeelde
// en een privénotitie; Thomas ziet alleen de gedeelde, vinkt een regel af en Eva ziet dat vanzelf. Fictief gezin.
test.skip(process.env.VITE_NOTITIES !== 'aan', 'Notities staan uit (VITE_NOTITIES)');
test.setTimeout(120_000);   // twee telefoons en een trage laptop: ruim genoeg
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

// Slechte verbinding (review #112): invoer gaat niet verloren en niets wordt dubbel opgeslagen.
async function eigenNotitie(browser: Parameters<typeof telefoon>[0], titel: string) {
  const eva = await telefoon(browser, 'Eva');
  await nav(eva.p, 'Meer');
  await eva.p.getByRole('button', { name: /^Notities:/ }).click();
  await eva.p.getByRole('button', { name: /^(Nieuwe notitie|Notitie maken)$/ }).click();
  await eva.p.getByRole('dialog').getByLabel('Titel').fill(titel);
  await eva.p.getByRole('dialog').getByRole('button', { name: 'Notitie maken' }).click();
  await expect(eva.p.getByRole('textbox', { name: 'Titel' })).toHaveValue(titel, SYNC);
  return { ...eva, titel };
}

test('regel toevoegen mislukt terwijl je al verder typt: die nieuwe tekst blijft', async ({ browser }) => {
  const eva = await eigenNotitie(browser, `Traag ${Date.now().toString(36)}`);
  let vrij!: () => void;
  const poort = new Promise<void>(r => { vrij = r; });
  await eva.p.route('**/rest/v1/note_items*', async r => { if (r.request().method() === 'POST') { await poort; await r.abort(); } else await r.continue(); });
  const invoer = eva.p.getByRole('textbox', { name: 'Regel toevoegen' });
  await invoer.fill('eerste');
  await invoer.press('Enter');
  await expect(invoer).toHaveValue('');
  await invoer.fill('tweede');
  vrij();
  await expect(eva.p.getByText('Niet opgeslagen: eerste')).toBeVisible(SYNC);
  await expect(invoer).toHaveValue('tweede');
  await eva.p.unroute('**/rest/v1/note_items*');
  await eva.p.getByRole('button', { name: 'Opnieuw proberen' }).click();
  await expect(eva.p.getByRole('button', { name: 'eerste afvinken' })).toHaveCount(1, SYNC);
  await expect(eva.p.getByText(/^Niet opgeslagen/)).toHaveCount(0);
  await expect(invoer).toHaveValue('tweede');
  await eva.ctx.close();
});

test('regel toevoegen: het antwoord komt niet aan maar de server bewaarde ze: opnieuw proberen maakt niets dubbel', async ({ browser }) => {
  const eva = await eigenNotitie(browser, `Dubbel ${Date.now().toString(36)}`);
  let eerste = true, pogingen = 0;
  await eva.p.route('**/rest/v1/note_items*', async r => {
    if (r.request().method() === 'POST') pogingen++;
    if (r.request().method() === 'POST' && eerste) { eerste = false; await r.fetch(); await r.abort(); } else await r.continue();
  });
  const invoer = eva.p.getByRole('textbox', { name: 'Regel toevoegen' });
  await invoer.fill('verf, kwast');
  await invoer.press('Enter');
  await expect(eva.p.getByText('Niet opgeslagen: verf, kwast')).toBeVisible(SYNC);
  await eva.p.getByRole('button', { name: 'Opnieuw proberen' }).click();
  await expect(eva.p.getByText(/^Niet opgeslagen/)).toHaveCount(0, SYNC);
  await expect.poll(() => pogingen, SYNC).toBeGreaterThan(1);
  await expect(eva.p.getByRole('button', { name: 'kwast afvinken' })).toHaveCount(1, SYNC);
  await eva.p.waitForTimeout(1500);
  await expect(eva.p.getByRole('button', { name: 'kwast afvinken' })).toHaveCount(1);
  await eva.ctx.close();
});

test('wegnavigeren terwijl bewaren mislukt: het concept en de herstelknop komen terug', async ({ browser }) => {
  const eva = await eigenNotitie(browser, `Weg ${Date.now().toString(36)}`);
  await eva.p.route('**/rest/v1/notes*', r => (r.request().method() === 'PATCH' ? r.abort() : r.continue()));
  await eva.p.getByRole('textbox', { name: 'Aantekening' }).fill('onderweg');
  await eva.p.getByRole('button', { name: 'Notities', exact: true }).click();
  await expect(eva.p.getByRole('textbox', { name: 'Aantekening' })).toHaveCount(0);
  await eva.p.waitForTimeout(500);
  await eva.p.getByRole('button', { name: new RegExp(`^${eva.titel},`) }).click();
  await expect(eva.p.getByRole('textbox', { name: 'Aantekening' })).toHaveValue('onderweg', SYNC);
  await expect(eva.p.locator('.notitie-dubbel')).toContainText('Niet opgeslagen');
  await eva.p.unroute('**/rest/v1/notes*');
  await eva.p.getByRole('button', { name: 'Opnieuw proberen' }).click();
  await expect(eva.p.getByText('Bewaard', { exact: true })).toBeVisible(SYNC);
  await eva.ctx.close();
});

test('nieuwe notitie via de +: vallen de regels weg, dan blijft de invoer staan en vult opnieuw proberen aan', async ({ browser }) => {
  const stempel = Date.now().toString(36);
  const eva = await telefoon(browser, 'Eva');
  await nav(eva.p, 'Meer');
  await eva.p.getByRole('button', { name: /^Notities:/ }).click();
  const plus = eva.p.getByRole('dialog', { name: 'Toevoegen' });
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

  await eva.ctx.close();
});
