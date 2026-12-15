import { expect, test, type Locator, type Page } from '@playwright/test';
import { kiesWeergave } from './hulp-agenda';

// P7c (docs/thuisplanner-vakantietaken-zichtbaarheid.md §6.4) in de demo, op 360 px, 390 px en desktop (de projecten), plus
// 320 px: wanneer een voorbereiding zonder datum in de Agenda en op het Overzicht staat. Vaste demo-klok: woensdag 21 oktober
// 2026. Kerst op Texel vertrekt op 24 december (over 64 dagen) en heeft "Fietsen reserveren" zonder datum; de standaard is
// 2 weken, dus in de Agenda vanaf 10 december. De demo leeft in het geheugen: binnen een test alleen via de app navigeren.
const START = './?nu=2026-10-21T10:00';
const isDesktop = (p: Page) => (p.viewportSize()?.width ?? 0) >= 960;

async function naarVakantie(p: Page, naam: string) {
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Meer' }).click();
  await p.getByRole('button', { name: /^Vakanties:/ }).click();
  const eerder = p.getByRole('button', { name: /^Eerder/ });
  if (!(await p.getByRole('button', { name: new RegExp(`^${naam},`) }).count()) && await eerder.count()) await eerder.click();
  await p.getByRole('button', { name: new RegExp(`^${naam},`) }).click();
  await expect(p.getByRole('heading', { level: 1, name: naam })).toBeVisible();
}
/** Agenda → Taken, met "Zonder datum" uitgeklapt. Geeft de sectie Zonder datum (of de hele weergave als die er niet is). */
async function agendaTaken(p: Page): Promise<Locator> {
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await kiesWeergave(p, 'Taken');
  const kop = p.locator('.taken-weergave').getByRole('button', { name: /^Zonder datum/ });
  if (await kop.count() && (await kop.getAttribute('aria-expanded')) !== 'true') await kop.click();
  return p.locator('.taken-weergave');
}
async function overzicht(p: Page): Promise<Locator> {
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Overzicht' }).click();
  return p.locator('.overzicht');
}
const rij = (p: Page, titel: string) => p.getByRole('button', { name: `${titel} openen` });
async function taakVenster(p: Page, titel: string) {
  await rij(p, titel).first().click();
  return p.getByRole('dialog', { name: 'Taak' });
}
async function verwijderTexel(p: Page) {
  await p.getByRole('button', { name: 'Kerst op Texel aanpassen' }).click();
  const v = p.getByRole('dialog', { name: 'Vakantie aanpassen' });
  await v.getByRole('button', { name: 'Vakantie verwijderen' }).click();
  await v.getByRole('button', { name: 'Ja, verwijderen' }).click();
}
async function geenHorizontaleScroll(p: Page, wat: string) {
  const { breed, scherm } = await p.evaluate(() => ({ breed: document.documentElement.scrollWidth, scherm: window.innerWidth }));
  expect(breed, `${wat}: pagina is breder dan het scherm`).toBeLessThanOrEqual(scherm);
}
/** Alle keuzeknoppen binnen het scherm, minstens 44 px hoog, en de groep schuift niet opzij. */
async function knoppenPassen(p: Page, groep: Locator, aantal: number) {
  const knoppen = groep.getByRole('button');
  await expect(knoppen).toHaveCount(aantal);
  const breedte = p.viewportSize()!.width;
  for (const b of await knoppen.all()) {
    await expect(b).toBeVisible();
    const box = (await b.boundingBox())!;
    expect(box.height, 'knop lager dan 44 px').toBeGreaterThanOrEqual(44);
    expect(box.x, 'knop links buiten beeld').toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, 'knop rechts buiten beeld').toBeLessThanOrEqual(breedte);
  }
  expect(await groep.evaluate(e => e.scrollWidth > e.clientWidth), 'keuzes schuiven horizontaal').toBe(false);
}

test.beforeEach(async ({ page }) => {
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !['data:', 'file:'].includes(u.protocol)) throw new Error('Externe aanvraag: ' + r.url());
  });
  await page.goto(START + '#/vandaag');
});

test('ver weg: bij de vakantie met "in Agenda vanaf …", niet in Agenda → Taken en niet op het Overzicht; vertrek over tien dagen: wel', async ({ page }) => {
  await naarVakantie(page, 'Kerst op Texel');
  await expect(rij(page, 'Fietsen reserveren')).toContainText('in Agenda vanaf 10 dec');
  await expect(await agendaTaken(page)).not.toContainText('Fietsen reserveren');
  const ov = await overzicht(page);
  await expect(ov).not.toContainText('Fietsen reserveren');
  // De 5 plekken van het Overzicht zijn vol (besluit 19): een taak zonder datum telt dan mee in de telregel.
  const zonderDatum = async () => Number((/(\d+) zonder datum/.exec(await ov.innerText()) ?? [0, 0])[1]);
  const voor = await zonderDatum();
  // Het vertrek verplaatsen naar over tien dagen: de taak staat er, zonder dat de taak zelf iets hoeft.
  await naarVakantie(page, 'Kerst op Texel');
  await page.getByRole('button', { name: 'Kerst op Texel aanpassen' }).click();
  const v = page.getByRole('dialog', { name: 'Vakantie aanpassen' });
  await v.getByLabel(/^Vertrek/).fill('2026-10-31');
  await v.getByRole('button', { name: 'Opslaan' }).click();
  await expect(rij(page, 'Fietsen reserveren')).not.toContainText('in Agenda');
  await expect((await agendaTaken(page)).getByRole('button', { name: 'Fietsen reserveren openen' })).toContainText('Kerst op Texel');
  await overzicht(page);
  expect(await zonderDatum(), 'de voorbereiding telt nu mee bij zonder datum').toBe(voor + 1);
});

test('per taak: "Direct" toont meteen, "Zoals de vakantie" verbergt weer; een datum zet haar op die dag, zonder datum geldt de afwijking weer', async ({ page }) => {
  await naarVakantie(page, 'Kerst op Texel');
  let d = await taakVenster(page, 'Fietsen reserveren');
  await expect(d.getByRole('button', { name: /^In Agenda/ })).toContainText('Zoals de vakantie (vanaf 10 dec)');
  await d.getByRole('button', { name: /^In Agenda/ }).click();
  await d.getByRole('group', { name: 'In Agenda vanaf' }).getByRole('button', { name: 'Direct' }).click();
  await d.getByRole('button', { name: 'Opslaan' }).click();
  await expect(await agendaTaken(page)).toContainText('Fietsen reserveren');
  // Vanuit de Agenda terug naar "Zoals de vakantie".
  d = await taakVenster(page, 'Fietsen reserveren');
  await d.getByRole('button', { name: /^In Agenda/ }).click();
  await d.getByRole('group', { name: 'In Agenda vanaf' }).getByRole('button', { name: 'Zoals de vakantie' }).click();
  await d.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.locator('.taken-weergave')).not.toContainText('Fietsen reserveren');
  // Weer "Direct", dan een datum (morgen): de taak staat op die dag; de rij "In Agenda" verdwijnt.
  await naarVakantie(page, 'Kerst op Texel');
  d = await taakVenster(page, 'Fietsen reserveren');
  await d.getByRole('button', { name: /^In Agenda/ }).click();
  await d.getByRole('group', { name: 'In Agenda vanaf' }).getByRole('button', { name: 'Alleen bij de vakantie' }).click();
  await d.getByRole('button', { name: /^Dag/ }).click();
  await d.getByRole('button', { name: 'Morgen', exact: true }).click();
  // Besluit 30 november: ook met een datum blijft de keuze staan; morgen valt binnen het vangnet (7 dagen).
  await expect(d.getByRole('button', { name: /^In Agenda/ })).toContainText('Alleen bij de vakantie');
  await d.getByRole('button', { name: 'Opslaan' }).click();
  await expect((await agendaTaken(page)).getByRole('list', { name: 'Komende dagen' })).toContainText('Fietsen reserveren');
  // De datum weer weg: de afwijking ("alleen hier") geldt weer.
  d = await taakVenster(page, 'Fietsen reserveren');
  await d.getByRole('button', { name: /^Dag/ }).click();
  await d.getByRole('button', { name: 'Geen datum', exact: true }).click();
  await expect(d.getByRole('button', { name: /^In Agenda/ })).toContainText('Alleen bij de vakantie');
  await d.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.locator('.taken-weergave')).not.toContainText('Fietsen reserveren');
  await naarVakantie(page, 'Kerst op Texel');
  await expect(rij(page, 'Fietsen reserveren')).toContainText('alleen hier');
});

test('de vakantie verwijderen: de taak wordt een gewone taak; ongedaan maken: weer verborgen', async ({ page }) => {
  await naarVakantie(page, 'Kerst op Texel');
  await verwijderTexel(page);
  await expect(page.getByRole('status')).toContainText('Kerst op Texel verwijderd');
  await page.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(await agendaTaken(page)).not.toContainText('Fietsen reserveren');
  // Nogmaals verwijderen en nu kijken: een gewone taak zonder datum, zonder vakantielabel.
  await naarVakantie(page, 'Kerst op Texel');
  await verwijderTexel(page);
  const zd = await agendaTaken(page);
  await expect(zd.getByRole('button', { name: 'Fietsen reserveren openen' })).toBeVisible();
  await expect(zd.getByRole('button', { name: 'Fietsen reserveren openen' })).not.toContainText('Kerst op Texel');
});

test('een afgelopen vakantie (B8): zonder datum niet in Zonder datum en niet op het Overzicht, wel bij de vakantie; met een datum in het verleden bij Te laat', async ({ page }) => {
  await naarVakantie(page, 'Italië');
  await page.getByRole('textbox', { name: 'Voorbereiding toevoegen' }).fill('Foto\'s ordenen');
  await page.getByRole('textbox', { name: 'Voorbereiding toevoegen' }).press('Enter');
  await page.getByRole('textbox', { name: 'Voorbereiding toevoegen' }).fill('Declaratie indienen');
  await page.getByRole('textbox', { name: 'Voorbereiding toevoegen' }).press('Enter');
  await expect(page.getByRole('list', { name: 'Open voorbereidingen' })).toContainText('Foto\'s ordenen');
  // Declaratie krijgt een datum in het verleden.
  const d = await taakVenster(page, 'Declaratie indienen');
  await d.getByRole('button', { name: /^Dag/ }).click();
  await d.getByLabel('Andere datum').fill('2026-10-15');
  await d.getByRole('button', { name: 'Opslaan' }).click();
  const taken = await agendaTaken(page);
  await expect(taken).not.toContainText('Foto\'s ordenen');
  await expect(taken.getByRole('list', { name: 'Te laat' })).toContainText('Declaratie indienen');
  await expect(await overzicht(page)).not.toContainText('Foto\'s ordenen');
  await naarVakantie(page, 'Italië');
  await expect(page.getByRole('list', { name: 'Open voorbereidingen' })).toContainText('Foto\'s ordenen');
});

test('alles tegelijk (B3): "Direct" → "2 weken" haalt alle volgende taken uit de Agenda, Ongedaan maken zet ze terug; "Ook op de standaard zetten" neemt afwijkingen mee', async ({ page }) => {
  await naarVakantie(page, 'Kerst op Texel');
  await page.getByRole('textbox', { name: 'Voorbereiding toevoegen' }).fill('Veerboot boeken');
  await page.getByRole('textbox', { name: 'Voorbereiding toevoegen' }).press('Enter');
  const kies = async (huidig: string, knop: string) => {
    await page.getByRole('button', { name: `Vakantietaken in Agenda en Overzicht · ${huidig}` }).click();
    await page.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' }).getByRole('button', { name: knop }).click();
  };
  // Eerst op "Direct" (zoals een bestaande vakantie na de migratie): beide staan in de Agenda.
  await kies('2 weken vóór vertrek', 'Direct');
  await expect(page.getByRole('status')).toContainText('2 voorbereidingen staan nu in de Agenda');
  let zd = await agendaTaken(page);
  await expect(zd).toContainText('Fietsen reserveren');
  await expect(zd).toContainText('Veerboot boeken');
  // Dan "2 weken": beide tegelijk weg, met één melding; Ongedaan maken zet ze terug.
  await naarVakantie(page, 'Kerst op Texel');
  await kies('direct', '2 weken');
  await expect(page.getByRole('status')).toContainText('2 voorbereidingen verschijnen vanaf 10 dec in de Agenda');
  await page.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(page.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · direct' })).toBeVisible();
  await kies('direct', '2 weken');
  zd = await agendaTaken(page);
  await expect(zd).not.toContainText('Fietsen reserveren');
  await expect(zd).not.toContainText('Veerboot boeken');
  // Een afwijking ("Direct") op één taak, en daarna "Ook op de standaard zetten".
  await naarVakantie(page, 'Kerst op Texel');
  const d = await taakVenster(page, 'Veerboot boeken');
  await d.getByRole('button', { name: /^In Agenda/ }).click();
  await d.getByRole('group', { name: 'In Agenda vanaf' }).getByRole('button', { name: 'Direct' }).click();
  await d.getByRole('button', { name: 'Opslaan' }).click();
  await expect(await agendaTaken(page)).toContainText('Veerboot boeken');
  await naarVakantie(page, 'Kerst op Texel');
  await page.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }).click();
  await expect(page.getByText('1 voorbereiding heeft een eigen keuze')).toBeVisible();
  await page.getByRole('button', { name: 'Ook op de standaard zetten' }).click();
  await expect(page.getByRole('status')).toContainText('1 voorbereiding volgt weer de vakantie');
  await expect(await agendaTaken(page)).not.toContainText('Veerboot boeken');
});

test('op 320 px passen alle keuzes (minstens 44 px), in het blok Voorbereidingen en in het taakvenster, ook donker', async ({ page }) => {
  test.skip(isDesktop(page), 'smalle schermen');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await naarVakantie(page, 'Kerst op Texel');
  await page.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }).click();
  await knoppenPassen(page, page.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' }), 7);
  await geenHorizontaleScroll(page, 'blok Voorbereidingen 320 px');
  const kop = page.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' });
  expect((await kop.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await kop.click();
  const d = await taakVenster(page, 'Fietsen reserveren');
  await d.getByRole('button', { name: /^In Agenda/ }).click();
  await knoppenPassen(page, d.getByRole('group', { name: 'In Agenda vanaf' }), 8);
  await geenHorizontaleScroll(page, 'taakvenster 320 px');
});

test('regressie acceptatietest 30 nov (mobiel en desktop): een voorbereiding mét eigen datum wacht in de lijsten op het moment van de vakantie', async ({ page }) => {
  await naarVakantie(page, 'Kerst op Texel');
  const d = await taakVenster(page, 'Fietsen reserveren');
  await d.getByRole('button', { name: /^Dag/ }).click();
  await d.getByLabel('Andere datum').fill('2026-12-20');
  await expect(d.getByRole('button', { name: /^In Agenda/ })).toContainText('Zoals de vakantie (vanaf 10 dec)');
  await d.getByRole('button', { name: 'Opslaan' }).click();
  await expect(rij(page, 'Fietsen reserveren')).toContainText('20 dec');
  await expect(await agendaTaken(page)).not.toContainText('Fietsen reserveren');
  await expect(await overzicht(page)).not.toContainText('Fietsen reserveren');
  // "Direct" bij de vakantie: dan staat ze er wel (later dan 7 dagen: in Komende dagen).
  await naarVakantie(page, 'Kerst op Texel');
  await page.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }).click();
  await page.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' }).getByRole('button', { name: 'Direct' }).click();
  await expect((await agendaTaken(page)).getByRole('list', { name: 'Komende dagen' })).toContainText('Fietsen reserveren');
});
