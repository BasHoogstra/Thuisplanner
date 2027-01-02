import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { kiesWeergave } from '../e2e/hulp-agenda';
import { alsEva, nav, SYNC, telefoon, venster } from './hulp';

// P7c (docs/thuisplanner-vakantietaken-zichtbaarheid.md §6.4 en §6.5, lokaal): wanneer een voorbereiding zonder datum in de
// Agenda staat, op de echte opslag met twee telefoons. Eva wijzigt de standaard van een vakantie of de keuze van één taak;
// bij Thomas verschuift het beeld na het seintje, zonder dat hij iets doet. Ongedaan maken is één schrijfactie terug. Fictief
// gezin (scripts/lokaal.mjs seed), op de echte klok: de vakanties vertrekken over 90 dagen.
test.beforeAll(() => { execFileSync('node', ['scripts/lokaal.mjs', 'seed'], { stdio: 'ignore' }); });

const over = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

async function zonderDatum(p: Page) {
  await nav(p, 'Agenda');
  await kiesWeergave(p, 'Taken');
  const kop = p.locator('.taken-weergave').getByRole('button', { name: /^Zonder datum/ });
  if (await kop.count() && (await kop.getAttribute('aria-expanded')) !== 'true') await kop.click();
  return p.locator('.taken-weergave');
}
async function naarVakantie(p: Page, naam: string) {
  await p.goto('./#/vakanties');
  await p.getByRole('button', { name: new RegExp(`^${naam},`) }).click();
  await expect(p.getByRole('heading', { level: 1, name: naam })).toBeVisible(SYNC);
}

test('twee telefoons: de standaard en de keuze per taak, met het seintje bij de ander', async ({ browser }) => {
  const eva = await alsEva();
  const moet = <T,>(r: { data: T | null; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
  const hh = moet(await eva.from('household_members').select('household_id').limit(1))[0].household_id as string;
  const nieuw = randomUUID(), bestaand = randomUUID(), oppas = randomUUID(), visum = randomUUID();
  // "Ver weg": zoals een nieuwe vakantie (standaard van de database: 2 weken). "Al lang gepland": zoals een vakantie van
  // vóór de migratie ('immediately').
  moet(await eva.from('trips').insert({ id: nieuw, household_id: hh, name: 'Ver weg', start_date: over(90) }).select('id'));
  moet(await eva.from('trips').insert({ id: bestaand, household_id: hh, name: 'Al lang gepland', start_date: over(90), task_visibility: 'immediately' }).select('id'));
  moet(await eva.from('tasks').insert([
    { id: oppas, household_id: hh, title: 'Huisdieroppas regelen', trip_id: nieuw },
    { id: visum, household_id: hh, title: 'Visum aanvragen', trip_id: bestaand },
  ]).select('id'));
  expect(moet(await eva.from('trips').select('task_visibility').eq('id', nieuw))[0].task_visibility).toBe('two_weeks');
  const db = async (id: string) => moet(await eva.from('tasks').select('trip_visibility').eq('id', id))[0].trip_visibility;

  const e = await telefoon(browser, 'Eva');
  const t = await telefoon(browser, 'Thomas');
  let bijThomas = await zonderDatum(t.p);
  await expect(bijThomas).toContainText('Visum aanvragen', SYNC);
  await expect(bijThomas).not.toContainText('Huisdieroppas regelen');

  // Eva: "Ver weg" op "Direct"; bij Thomas verschijnt de taak vanzelf. Ongedaan maken: weer weg.
  await naarVakantie(e.p, 'Ver weg');
  await expect(e.p.getByRole('button', { name: 'Huisdieroppas regelen openen' })).toContainText(/in Agenda vanaf \d+ \w+/);
  await e.p.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }).click();
  await e.p.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' }).getByRole('button', { name: 'Direct' }).click();
  await expect(e.p.getByRole('status')).toContainText('1 voorbereiding staat nu in de Agenda', SYNC);
  await expect(bijThomas).toContainText('Huisdieroppas regelen', SYNC);
  await e.p.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(e.p.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' })).toBeVisible(SYNC);
  await expect(bijThomas).not.toContainText('Huisdieroppas regelen', SYNC);
  expect(moet(await eva.from('trips').select('task_visibility').eq('id', nieuw))[0].task_visibility).toBe('two_weeks');

  // Eva: de bestaande vakantie van "Direct" naar "2 weken": bij Thomas verdwijnt Visum.
  await naarVakantie(e.p, 'Al lang gepland');
  await e.p.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · direct' }).click();
  await e.p.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' }).getByRole('button', { name: '2 weken' }).click();
  await expect(e.p.getByRole('status')).toContainText(/1 voorbereiding verschijnt vanaf \d+ \w+( \d{4})? in de Agenda/, SYNC);
  await expect(bijThomas).not.toContainText('Visum aanvragen', SYNC);

  // Eva: één taak toch "Direct" (afwijking per taak); bij Thomas staat ze er weer; in de database trip_visibility.
  await e.p.getByRole('button', { name: 'Visum aanvragen openen' }).click();
  await venster(e.p).getByRole('button', { name: /^In Agenda/ }).click();
  await venster(e.p).getByRole('group', { name: 'In Agenda vanaf' }).getByRole('button', { name: 'Direct' }).click();
  await venster(e.p).getByRole('button', { name: 'Opslaan' }).click();
  await expect.poll(() => db(visum), SYNC).toBe('immediately');
  await expect(bijThomas).toContainText('Visum aanvragen', SYNC);

  // "Ook op de standaard zetten": de afwijking weer leeg; bij Thomas weg.
  await e.p.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }).click();
  await e.p.getByRole('button', { name: 'Ook op de standaard zetten' }).click();
  await expect(e.p.getByRole('status')).toContainText('1 voorbereiding volgt weer de vakantie', SYNC);
  await expect.poll(() => db(visum), SYNC).toBe(null);
  bijThomas = await zonderDatum(t.p);
  await expect(bijThomas).not.toContainText('Visum aanvragen', SYNC);
  await expect(e.p.locator('.sync-status')).toHaveText('Verbonden');
  await expect(t.p.locator('.sync-status')).toHaveText('Verbonden');
  await e.ctx.close();
  await t.ctx.close();
});

test('de standaard blijft bewaard na opnieuw openen, en een voorbereiding mét datum volgt haar in de lijsten', async ({ browser }) => {
  const eva = await alsEva();
  const moet = <T,>(r: { data: T | null; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
  const hh = moet(await eva.from('household_members').select('household_id').limit(1))[0].household_id as string;
  const herfst = randomUUID();
  // Zoals op staging (30 nov): een vakantie over ruim een half jaar, nog op "Direct", met een voorbereiding 4 dagen vóór vertrek.
  moet(await eva.from('trips').insert({ id: herfst, household_id: hh, name: 'Herfst', start_date: over(200), end_date: over(207), task_visibility: 'immediately' }).select('id'));
  moet(await eva.from('tasks').insert({ household_id: hh, title: 'Regenjassen kopen', trip_id: herfst, due_date: over(196) }).select('id'));
  const e = await telefoon(browser, 'Eva');
  await expect(await zonderDatum(e.p)).toContainText('Regenjassen kopen', SYNC);
  await naarVakantie(e.p, 'Herfst');
  await e.p.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · direct' }).click();
  await e.p.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' }).getByRole('button', { name: '2 weken' }).click();
  await expect.poll(async () => moet(await eva.from('trips').select('task_visibility').eq('id', herfst))[0].task_visibility, SYNC).toBe('two_weeks');
  // Opnieuw openen (herladen): de keuze staat er nog, en de voorbereiding staat niet in de lijsten.
  await e.p.reload();
  await expect(e.p.locator('.sync-status')).toHaveText('Verbonden', SYNC);
  await naarVakantie(e.p, 'Herfst');
  await expect(e.p.getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' })).toBeVisible(SYNC);
  await expect(await zonderDatum(e.p)).not.toContainText('Regenjassen kopen', SYNC);
  await nav(e.p, 'Overzicht');
  await expect(e.p.locator('.overzicht')).not.toContainText('Regenjassen kopen');
  await e.ctx.close();
});
