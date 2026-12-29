import { execFileSync } from 'node:child_process';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { agendaVandaag, alsEva, nav, SYNC, telefoon, toevoegen, venster } from './hulp';

// Twee telefoons, één gezin: Eva en Thomas (fictief) in twee aparte browsercontexten, tegen de lokale
// Supabase-stack. Wat de een toevoegt, wijzigt of afvinkt, verschijnt bij de ander via de sync-module.

let eva: Page, thomas: Page;

const contexten: BrowserContext[] = [];

test.beforeEach(async ({ browser }) => {
  // Elk scenario begint met hetzelfde verzonnen gezin.
  execFileSync('node', ['scripts/lokaal.mjs', 'seed'], { stdio: 'ignore' });
  const e = await telefoon(browser, 'Eva');
  const t = await telefoon(browser, 'Thomas');
  contexten.push(e.ctx, t.ctx);
  eva = e.p; thomas = t.p;
});

test.afterEach(async () => {
  for (const c of contexten.splice(0)) await c.close();
});

test('privé: Eva ziet de privé-afspraak van Thomas alleen als bezet, Thomas ziet de details', async () => {
  // In de Agenda bij vandaag: op het Overzicht staan alleen de eerstvolgende afspraken (besluit 19).
  await agendaVandaag(thomas); await agendaVandaag(eva);
  await expect(thomas.getByText('Fysiotherapie').first()).toBeVisible();
  await expect(eva.getByRole('button', { name: /^Bezet, 15:00/ }).first()).toBeVisible();
  await expect(eva.locator('body')).not.toContainText('Fysiotherapie');
  await expect(eva.locator('body')).not.toContainText('Praktijk Oost');
  await eva.getByRole('button', { name: /^Bezet, 15:00/ }).first().click();
  await expect(venster(eva).getByRole('heading', { name: 'Bezet' })).toBeVisible();
  await expect(venster(eva).getByRole('button', { name: 'Opslaan' })).toHaveCount(0);
});

test('afspraak: toevoegen, aanpassen en één keer van een reeks verwijderen verschijnt op de andere telefoon', async () => {
  await toevoegen(eva, 'Afspraak', 'Kapper Lotte');
  await expect(thomas.getByText('Kapper Lotte')).toBeVisible(SYNC);

  // Zonder tijd is het een afspraak van de hele dag; op het Overzicht staan die samen op één regel (review PR #56).
  // Openen gaat via de Agenda bij vandaag.
  await agendaVandaag(thomas);
  await thomas.getByRole('button', { name: /^Kapper Lotte/ }).click();
  // W1: het detailvenster; de titel is direct te wijzigen, Opslaan verschijnt na de wijziging.
  await venster(thomas).getByLabel('Wat?').fill('Kapper Lotte en Daan');
  await venster(thomas).getByRole('button', { name: 'Opslaan' }).click();
  await agendaVandaag(eva);
  await expect(eva.getByText('Kapper Lotte en Daan')).toBeVisible(SYNC);

  // Herhalende afspraak: alleen het voorkomen van vandaag verwijderen.
  await agendaVandaag(eva); await agendaVandaag(thomas);
  await eva.getByRole('button', { name: /^Zwemles, 09:15/ }).first().click();
  await venster(eva).getByRole('button', { name: 'Verwijderen' }).click();
  await venster(eva).getByRole('button', { name: 'Alleen deze verwijderen' }).click();
  await expect(thomas.getByRole('button', { name: /^Zwemles, 09:15/ })).toHaveCount(0, SYNC);
  // De reeks zelf bestaat nog (volgende week).
  await nav(thomas, 'Agenda');
  await thomas.getByRole('button', { name: 'Volgende week' }).click();
  await expect(thomas.getByRole('button', { name: /^Zwemles, 09:15/ }).first()).toBeVisible();
});

test('taak: toevoegen bij Eva, afvinken bij Thomas, afgevinkt bij Eva', async () => {
  await toevoegen(eva, 'Taak', 'Fietspomp terugbrengen');
  const bijThomas = thomas.getByRole('checkbox', { name: 'Fietspomp terugbrengen' });
  await expect(bijThomas).toBeVisible(SYNC);
  await expect(bijThomas).toBeEnabled(SYNC);
  await bijThomas.click();
  await expect(eva.getByRole('checkbox', { name: 'Fietspomp terugbrengen', checked: false })).toHaveCount(0, SYNC);
  await eva.getByRole('button', { name: /afgerond vandaag/ }).click();
  await expect(eva.getByRole('checkbox', { name: 'Fietspomp terugbrengen', checked: true })).toBeVisible();
});

test('de centrale + in één zin (B2) en boodschappen per categorie (C1): Eva typt, Thomas ziet het', async () => {
  await eva.locator('.nav-plus').click();
  await venster(eva).getByLabel('Wat wil je toevoegen?').fill('vandaag om 19:00 met Lotte naar de bieb');
  await venster(eva).getByRole('button', { name: 'Toevoegen' }).click();
  // In de Agenda bij vandaag: het Overzicht toont hoogstens 3 komende afspraken, en hoe vol het is hangt af van de klok.
  await agendaVandaag(thomas);
  await expect(thomas.getByText('Naar de bieb').first()).toBeVisible(SYNC);
  await eva.locator('.nav-plus').click();
  await venster(eva).getByLabel('Wat wil je toevoegen?').fill('melk, bananen en luiers');
  await venster(eva).getByRole('button', { name: 'Toevoegen' }).click();
  await nav(thomas, 'Boodschappen');
  await expect(thomas.getByRole('region', { name: 'Baby & kind' }).getByRole('checkbox', { name: 'Luiers' })).toBeVisible(SYNC);
  await expect(thomas.getByRole('region', { name: 'Groente & fruit' }).getByRole('checkbox', { name: 'Bananen' })).toBeVisible(SYNC);
});

test('boodschappen: toevoegen bij Thomas, afvinken bij Eva, in het mandje bij Thomas', async () => {
  await nav(thomas, 'Boodschappen');
  await nav(eva, 'Boodschappen');
  await thomas.locator('#snel-boodschap').fill('hagelslag, pindakaas');
  await thomas.locator('form.snel').getByRole('button', { name: 'Toevoegen' }).click();
  await expect(eva.getByRole('checkbox', { name: 'Hagelslag' })).toBeEnabled(SYNC);
  await expect(eva.getByRole('checkbox', { name: 'Pindakaas' })).toBeVisible();

  await eva.getByRole('checkbox', { name: 'Hagelslag' }).click();
  await expect(thomas.getByRole('region', { name: /In het mandje/ }).getByText('Hagelslag')).toBeVisible(SYNC);

  // Opnieuw toevoegen wat al op de lijst staat: geen dubbele (server: al_op_lijst).
  await thomas.locator('#snel-boodschap').fill('Pindakaas');
  await thomas.locator('form.snel').getByRole('button', { name: 'Toevoegen' }).click();
  await expect(thomas.getByRole('status')).toContainText('Pindakaas');
  await expect(eva.getByRole('checkbox', { name: 'Pindakaas' })).toHaveCount(1);
});

test('versieconflict: een gelijktijdige wijziging wordt niet stil overschreven', async () => {
  await nav(eva, 'Boodschappen');
  await nav(thomas, 'Boodschappen');
  await eva.getByRole('button', { name: 'Melk aanpassen' }).click();
  await venster(eva).locator('#item-titel').fill('Melk (halfvol)');
  // Intussen past Thomas dezelfde boodschap aan.
  await thomas.getByRole('button', { name: 'Melk aanpassen' }).click();
  await venster(thomas).locator('#item-titel').fill('Melk (vol)');
  await venster(thomas).getByRole('button', { name: 'Opslaan' }).click();
  await expect(eva.getByRole('button', { name: 'Melk (vol) aanpassen' })).toBeVisible(SYNC);
  // Eva bewaart met de versie waarmee ze begon: geweigerd, met uitleg; die van Thomas blijft staan.
  await venster(eva).getByRole('button', { name: 'Opslaan' }).click();
  await expect(eva.locator('.sync-waarschuwing')).toContainText('Iemand anders heeft dit net aangepast', SYNC);
  await expect(eva.getByRole('button', { name: 'Melk (vol) aanpassen' })).toBeVisible();
  await expect(thomas.getByRole('button', { name: 'Melk (vol) aanpassen' })).toBeVisible();
  await expect(thomas.getByText('Melk (halfvol)')).toHaveCount(0);
});

// P1 (review PR #54): een venster bewaart met de versie van het moment waarop het openging. Past de partner intussen iets
// aan, dan wordt dat niet stil overschreven: het venster blijft open met je invoer en een uitleg. Opnieuw opslaan zet dan
// bewust jouw waarde door.
test('P1: een oud venster overschrijft geen nieuwere wijziging van de partner; je invoer blijft staan', async () => {
  await toevoegen(eva, 'Taak', 'Lampen vervangen');
  await expect(thomas.getByRole('button', { name: 'Lampen vervangen openen' })).toBeVisible(SYNC);
  // Eva opent de taak en begint te typen...
  await eva.getByRole('button', { name: 'Lampen vervangen openen' }).click();
  await venster(eva).getByLabel('Wat?').fill('Lampen vervangen in de gang');
  // ...intussen past Thomas dezelfde taak aan en bewaart.
  await thomas.getByRole('button', { name: 'Lampen vervangen openen' }).click();
  await venster(thomas).getByLabel('Wat?').fill('Lampen vervangen (LED)');
  await venster(thomas).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(venster(thomas)).toHaveCount(0);
  await expect(eva.getByRole('button', { name: 'Lampen vervangen (LED) openen' })).toBeAttached(SYNC);
  // Eva bewaart haar oude venster: geweigerd, het venster blijft open met haar tekst, en die van Thomas blijft staan.
  await venster(eva).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(venster(eva).getByRole('alert').filter({ hasText: 'Iemand anders heeft dit net aangepast' })).toBeVisible(SYNC);
  await expect(venster(eva).getByLabel('Wat?')).toHaveValue('Lampen vervangen in de gang');
  const db = await alsEva();
  const titel = async () => ((await db.from('tasks').select('title').ilike('title', 'Lampen vervangen%').is('deleted_at', null)).data ?? []).map(r => r.title as string);
  expect(await titel()).toEqual(['Lampen vervangen (LED)']);
  // Bewust opnieuw opslaan: nu gaat haar waarde voor.
  await venster(eva).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(venster(eva)).toHaveCount(0, SYNC);
  await expect.poll(titel, SYNC).toEqual(['Lampen vervangen in de gang']);
  await expect(thomas.getByRole('button', { name: 'Lampen vervangen in de gang openen' })).toBeAttached(SYNC);
});

// De verbinding valt weg tijdens het versturen. Met bereikt: de server voert het uit, maar het antwoord komt
// nooit aan; zonder: het verzoek komt niet aan. In beide gevallen weet de app niet of het is opgeslagen.
const TAKEN = '**/rest/v1/tasks*';
const BOODSCHAPPEN = '**/rest/v1/rpc/add_shopping_items*';
async function verbindingWeg(p: Page, { bereikt, pad = TAKEN }: { bereikt: boolean; pad?: string }) {
  const teller = { pogingen: 0 };
  await p.route(pad, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    teller.pogingen++;
    if (bereikt) await route.fetch();
    await route.abort('connectionreset');
  });
  return teller;
}

test('onbevestigd: maar wel aangekomen → bij de volgende ronde bevestigd, niet dubbel', async () => {
  const t = await verbindingWeg(eva, { bereikt: true });
  await toevoegen(eva, 'Taak', 'Zwemspullen wassen');
  await expect(eva.locator('.sync-waarschuwing')).toContainText('nog niet bevestigd', SYNC);
  await expect(eva.getByRole('checkbox', { name: 'Zwemspullen wassen' })).toBeEnabled(SYNC);
  expect(t.pogingen).toBe(1);
  await expect(thomas.getByRole('checkbox', { name: 'Zwemspullen wassen' })).toHaveCount(1, SYNC);
});

test('onbevestigd: niet aangekomen → "niet bevestigd" op de rij, herstelkeuze in Meer, opnieuw proberen maakt het niet dubbel', async () => {
  await verbindingWeg(eva, { bereikt: false });
  await toevoegen(eva, 'Taak', 'Regenjassen opruimen');
  await expect(eva.locator('.sync-waarschuwing')).toContainText('nog niet bevestigd', SYNC);
  await expect(eva.getByText('niet bevestigd', { exact: true })).toBeVisible();
  await expect(eva.getByRole('checkbox', { name: 'Regenjassen opruimen' })).toBeDisabled();
  await expect(thomas.getByRole('checkbox', { name: 'Regenjassen opruimen' })).toHaveCount(0);

  // Nog een keer hetzelfde toevoegen: niet stil dubbel, maar een keuze.
  await eva.getByRole('button', { name: 'Toevoegen' }).first().click();
  await venster(eva).getByRole('button', { name: 'Formulier', exact: true }).click();   // B2: de + opent de zin; dit gebruikt het formulier
  await venster(eva).getByRole('tab', { name: 'Taak' }).click();
  await venster(eva).locator('#item-titel').fill('Regenjassen opruimen');
  await venster(eva).getByRole('button', { name: 'Toevoegen', exact: true }).click();
  await expect(venster(eva).getByRole('heading', { name: 'Al eerder toegevoegd?' })).toBeVisible(SYNC);
  await venster(eva).getByRole('button', { name: 'Eerdere opnieuw versturen' }).click();
  await expect(eva.locator('.sync-waarschuwing')).toContainText('nog niet bevestigd', SYNC);

  await eva.unroute(TAKEN);
  await nav(eva, 'Meer');
  await expect(eva.getByRole('region', { name: 'Niet bevestigd' })).toContainText('Regenjassen opruimen');
  await eva.getByRole('button', { name: 'Opnieuw proberen' }).click();
  await expect(eva.getByRole('heading', { level: 1, name: 'Meer' })).toBeVisible();
  await expect(eva.getByRole('region', { name: 'Niet bevestigd' })).toHaveCount(0, SYNC);
  await expect(thomas.getByRole('checkbox', { name: 'Regenjassen opruimen' })).toHaveCount(1, SYNC);
});

test('onbevestigd + herladen (P1): alleen de identiteit op het toestel; daarna opnieuw invoeren onder dezelfde ID, één taak', async () => {
  await verbindingWeg(eva, { bereikt: false });
  await toevoegen(eva, 'Taak', 'Fietsverlichting kopen');
  await expect(eva.locator('.sync-waarschuwing')).toContainText('nog niet bevestigd', SYNC);
  const opslag = () => eva.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('thuisplanner-opdracht:')));
  const bewaard = async () => (await opslag()).length;
  expect(await bewaard()).toBe(1);
  // P1: de titel staat niet op het toestel, alleen de opdracht-ID.
  const [[sleutel, waarde]] = await opslag();
  expect(waarde).not.toContain('Fietsverlichting');
  const id = sleutel.split(':').pop()!;

  // Herladen: alle onderdelen unmounten en de pagina start opnieuw (zelfde tabblad, zelfde inlogsessie).
  await eva.unroute(TAKEN);
  await eva.reload();
  await expect(eva.locator('.sync-status')).toHaveText('Verbonden', SYNC);
  expect(await bewaard()).toBe(1);
  // Eerst serverbevestiging: de server heeft hem niet, dus "inhoud niet op dit toestel", zonder titel en niet af te vinken.
  await expect(eva.locator('body')).not.toContainText('Fietsverlichting');
  await nav(eva, 'Meer');
  const rij = eva.getByRole('region', { name: 'Niet bevestigd' });
  await expect(rij).toContainText('Taak (inhoud niet op dit toestel)', SYNC);
  await rij.getByRole('button', { name: 'Opnieuw invoeren' }).click();
  await expect(venster(eva).getByRole('heading', { name: 'Taak opnieuw invoeren' })).toBeVisible();
  await venster(eva).locator('#item-titel').fill('Fietsverlichting kopen');
  await venster(eva).getByRole('button', { name: 'Opslaan' }).click();
  await expect(eva.getByRole('heading', { level: 1, name: 'Meer' })).toBeVisible();
  await expect(eva.getByRole('region', { name: 'Niet bevestigd' })).toHaveCount(0, SYNC);
  await expect.poll(bewaard, SYNC).toBe(0);
  await expect(thomas.getByRole('checkbox', { name: 'Fietsverlichting kopen' })).toHaveCount(1, SYNC);
  // Dezelfde opdracht-ID als vóór het herladen: nooit een tweede taak.
  const { data, error } = await (await alsEva()).from('tasks').select('id').eq('title', 'Fietsverlichting kopen');
  expect(error).toBeNull();
  expect(data!.map(r => r.id)).toEqual([id]);
});

test('uitloggen met onbevestigde opdrachten (P2): eerst een keuze; nakijken laat je ingelogd, wissen haalt ze van het toestel', async () => {
  await verbindingWeg(eva, { bereikt: false, pad: BOODSCHAPPEN });
  await toevoegen(eva, 'Boodschap', 'Batterijen');
  await expect(eva.locator('.sync-waarschuwing')).toContainText('nog niet bevestigd', SYNC);
  const bewaard = () => eva.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('thuisplanner-opdracht:')).length);
  await nav(eva, 'Meer');
  await eva.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await expect(venster(eva)).toContainText('Eén toevoeging is op dit toestel nog niet door de server bevestigd');
  // Eerst laten nakijken: je blijft ingelogd, er is niets gewist.
  await venster(eva).getByRole('button', { name: 'Eerst laten nakijken' }).click();
  await expect(eva.getByRole('heading', { name: 'Meer' })).toBeVisible();
  expect(await bewaard()).toBe(1);
  // Wissen en uitloggen: het toestel is leeg; wat de server niet had, komt er ook niet meer.
  await eva.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await venster(eva).getByRole('button', { name: 'Van dit toestel wissen en uitloggen' }).click();
  await expect(eva.getByRole('heading', { name: 'Inloggen' })).toBeVisible();
  expect(await bewaard()).toBe(0);
  await eva.unroute(BOODSCHAPPEN);
  await nav(thomas, 'Boodschappen');
  await expect(thomas.getByText('Batterijen')).toHaveCount(0);
});

test('onbevestigd: "Vergeten op dit toestel" haalt hem alleen hier weg', async () => {
  await verbindingWeg(eva, { bereikt: false, pad: BOODSCHAPPEN });
  await toevoegen(eva, 'Boodschap', 'Koffiefilters');
  await nav(eva, 'Meer');
  await expect(eva.getByRole('region', { name: 'Niet bevestigd' })).toContainText('Koffiefilters', SYNC);
  await eva.getByRole('button', { name: 'Vergeten op dit toestel' }).click();
  await expect(eva.getByRole('heading', { level: 1, name: 'Meer' })).toBeVisible();
  await expect(eva.getByRole('region', { name: 'Niet bevestigd' })).toHaveCount(0);
  await nav(eva, 'Boodschappen');
  await expect(eva.getByText('Koffiefilters')).toHaveCount(0);
});

test('schermwissels en StrictMode stoppen de synchronisatie niet; uitloggen wel', async () => {
  for (const s of ['Agenda', 'Boodschappen', 'Meer', 'Overzicht']) await nav(eva, s);
  await toevoegen(thomas, 'Taak', 'Sleutels bijmaken');
  await expect(eva.getByRole('checkbox', { name: 'Sleutels bijmaken' })).toBeVisible(SYNC);

  await nav(eva, 'Meer');
  await eva.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await expect(eva.getByRole('heading', { name: 'Inloggen' })).toBeVisible();
  await expect(eva.locator('body')).not.toContainText('Sleutels bijmaken');
});

test('screenshots @screenshot', async () => {
  test.skip(!process.env.KG_SCREENSHOTS, 'alleen via npm run screenshots:lokaal');
  test.setTimeout(120_000);
  const pad = (s: string) => `screenshots/lokaal/${s}.png`;
  await eva.screenshot({ path: pad('01-eva-vandaag-bezet'), fullPage: true });
  await thomas.screenshot({ path: pad('02-thomas-vandaag-prive-details'), fullPage: true });

  // Eva voegt een afspraak, taak en boodschap toe; ze verschijnen bij Thomas.
  await toevoegen(eva, 'Afspraak', 'Kapper Lotte');
  await toevoegen(eva, 'Taak', 'Fietspomp terugbrengen');
  await toevoegen(eva, 'Boodschap', 'Appelsap');
  await expect(thomas.getByRole('checkbox', { name: 'Fietspomp terugbrengen' })).toBeEnabled(SYNC);
  await expect(thomas.getByText('Kapper Lotte')).toBeVisible(SYNC);
  await thomas.screenshot({ path: pad('03-thomas-ziet-toevoegingen-van-eva'), fullPage: true });
  await nav(thomas, 'Boodschappen');
  await expect(thomas.getByRole('checkbox', { name: 'Appelsap' })).toBeEnabled(SYNC);
  await thomas.getByRole('checkbox', { name: 'Appelsap' }).click();
  await nav(eva, 'Boodschappen');
  await expect(eva.getByRole('region', { name: /In het mandje/ }).getByText('Appelsap')).toBeVisible(SYNC);
  await eva.screenshot({ path: pad('04-eva-boodschappen-afgevinkt-door-thomas'), fullPage: true });

  await nav(eva, 'Agenda');
  await eva.screenshot({ path: pad('05-eva-agenda-week'), fullPage: true });

  // Versieconflict.
  await nav(eva, 'Boodschappen');
  await nav(thomas, 'Boodschappen');
  await eva.getByRole('button', { name: 'Melk aanpassen' }).click();
  await venster(eva).locator('#item-titel').fill('Melk (halfvol)');
  await thomas.getByRole('button', { name: 'Melk aanpassen' }).click();
  await venster(thomas).locator('#item-titel').fill('Melk (vol)');
  await venster(thomas).getByRole('button', { name: 'Opslaan' }).click();
  await expect(eva.getByRole('button', { name: 'Melk (vol) aanpassen' })).toBeVisible(SYNC);
  await venster(eva).getByRole('button', { name: 'Opslaan' }).click();
  await expect(eva.locator('.sync-waarschuwing')).toBeVisible(SYNC);
  await eva.screenshot({ path: pad('06-eva-versieconflict') });
  await eva.locator('.sync-waarschuwing').getByRole('button', { name: 'Sluiten' }).click();

  // Onbevestigd: verbinding weg tijdens het versturen.
  await nav(eva, 'Overzicht');
  await verbindingWeg(eva, { bereikt: false });
  await toevoegen(eva, 'Taak', 'Regenjassen opruimen');
  await expect(eva.getByText('niet bevestigd', { exact: true })).toBeVisible(SYNC);
  await eva.screenshot({ path: pad('07-eva-niet-bevestigd'), fullPage: true });
  await nav(eva, 'Meer');
  await eva.screenshot({ path: pad('08-eva-meer-herstelkeuzes'), fullPage: true });
  await eva.unroute(TAKEN);

  // Er staat nog een onbevestigde taak op het toestel: uitloggen vraagt eerst een keuze (P2).
  await eva.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await eva.screenshot({ path: pad('10-uitloggen-keuze'), fullPage: true });
  await venster(eva).getByRole('button', { name: 'Van dit toestel wissen en uitloggen' }).click();
  await expect(eva.getByRole('heading', { name: 'Inloggen' })).toBeVisible();
  await eva.screenshot({ path: pad('09-inloggen-fictieve-accounts'), fullPage: true });
});
