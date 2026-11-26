// Thuisplanner P7c (wanneer vakantietaken zichtbaar worden; docs/thuisplanner-vakantietaken-zichtbaarheid.md §6.2, §6.3 en
// §6.3a) tegen een echte, LOKALE Supabase-stack met de migratie 20261127120000. Twee accounts in één huishouden (Anna en
// Bram).
//  - De nieuwe sync vervoert task_visibility en trip_visibility alleen (ophalen, toevoegen, bijwerken, optimistisch en
//    terugdraaien bij een conflict); een patch zonder het veld laat de waarde staan.
//  - §6.3a (B6): de sync-module van thuisplanner-staging 4288909 (uit git, niet aangepast) tegen de nieuwe database:
//    ophalen, toevoegen, wijzigen, afvinken en weer openzetten slagen; een nieuwe vakantie krijgt two_weeks; de keuzes
//    van bestaande rijen blijven na elke oude schrijfactie staan; de versiecontrole werkt zoals voorheen; gemengd gebruik
//    (nieuw zet een keuze, oud wijzigt titel en datum) laat de keuzes staan.
//  - Verbergen is geen afscherming: een taak met trip_only is voor het andere lid gewoon leesbaar.
//   thuisplanner/supabase/tests/integratie/run.sh  (of: node --test vakantietaken-sync.test.mjs met API_URL, ANON_KEY,
//   SERVICE_ROLE_KEY en DB_URL van de lokale stack; KG_OUDE_SYNC=/pad/naar/oude/thuisplanner-sync.mjs om een eigen oude
//   module te gebruiken)
import { psql } from './psql.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const NIEUW = await import('../../../sync/thuisplanner-sync.js');
// De oude app (§6.3a): de sync-module zoals die op 4288909 staat, rechtstreeks uit git (niet aangepast).
// thuisplanner-staging 4288909 (de volledige hash, zodat hij ook in een ondiepe CI-checkout op te halen is).
const OUD_REF = '4288909e22d81a2ff86b47b34f3d1a27b01706b8';
function oudeModule() {
  if (process.env.KG_OUDE_SYNC) return path.resolve(process.env.KG_OUDE_SYNC);
  const toon = () => execFileSync('git', ['show', `${OUD_REF}:thuisplanner/sync/thuisplanner-sync.js`], { cwd: HIER, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  let bron;
  try { bron = toon(); } catch {
    // Ondiepe checkout (CI): alleen die ene commit ophalen, alleen lezend.
    execFileSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', OUD_REF], { cwd: HIER, stdio: 'ignore' });
    bron = toon();
  }
  const f = path.join(mkdtempSync(path.join(tmpdir(), 'p7c-oude-sync-')), 'thuisplanner-sync.mjs');
  writeFileSync(f, bron);
  return f;
}
const OUD = await import(pathToFileURL(oudeModule()).href);

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL } = process.env;
for (const u of [API_URL, DB_URL]) {
  if (!u || !/\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(u)) throw new Error('Weigering: alleen een lokale Supabase');
}
const sql = q => psql(DB_URL, q);
const wacht = ms => new Promise(r => setTimeout(r, ms));
async function totdat(f, ms = 10000, wat = 'voorwaarde') {
  const eind = Date.now() + ms;
  while (Date.now() < eind) { if (await f()) return; await wacht(100); }
  throw new Error('Niet binnen ' + ms + ' ms: ' + wat);
}

const admin = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const run = randomUUID().slice(0, 8);
const wachtwoord = 'P7c-' + randomUUID();
const personen = {};
const syncs = [];

async function persoon(naam) {
  const email = `${naam}-${run}@test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true });
  assert.ifError(error);
  const c = createClient(API_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.ifError((await c.auth.signInWithPassword({ email, password: wachtwoord })).error);
  personen[naam] = { id: data.user.id, c };
}
const actief = {};
async function startSync(module, naam) {
  // Eén sync per account tegelijk (zoals één app per toestel): de vorige eerst stoppen.
  if (actief[naam]) await actief[naam].stop();
  const s = actief[naam] = module.maakSync({ supabase: personen[naam].c, huishoudenId: h, vangnetMs: 60000 });
  syncs.push(s);
  await s.start();
  await totdat(() => s.toestand.status === module.STATUS.VERBONDEN, 30000, `${naam} verbonden`);
  return s;
}
const rijTrip = id => JSON.parse(sql(`select to_jsonb(t) from public.trips t where id = '${id}'`));
const rijTaak = id => JSON.parse(sql(`select to_jsonb(t) from public.tasks t where id = '${id}'`));
const vakantie = (s, id) => s.toestand.vakanties.find(x => x.id === id);
const taak = (s, id) => s.toestand.taken.find(x => x.id === id);

let h;
before(async () => {
  for (const n of ['anna', 'bram']) await persoon(n);
  h = (await personen.anna.c.rpc('create_household', { p_name: 'Vakantietaken ' + run, p_display_name: 'Anna' })).data;
  const tok = (await personen.anna.c.rpc('create_invite', { p_household: h, p_member: null, p_role: 'member' })).data;
  assert.ifError((await personen.bram.c.rpc('accept_invite', { p_token: tok, p_display_name: 'Bram' })).error);
});

after(async () => {
  await Promise.race([Promise.allSettled(syncs.map(s => s.stop())), wacht(5000)]);
  sql(`delete from public.households where name like '%${run}%'`);
  for (const p of Object.values(personen)) { await admin.auth.admin.deleteUser(p.id); p.c.realtime.disconnect(); }
});

test('Z1 de nieuwe sync vervoert de velden: ophalen, toevoegen (standaard van de database), bijwerken met versie, en het seintje komt bij de ander', { timeout: 90000 }, async () => {
  const a = await startSync(NIEUW, 'anna'), b = await startSync(NIEUW, 'bram');
  // Zonder veld: de standaard van de database (two_weeks); met veld: precies dat.
  const r1 = await a.acties.vakantieToevoegen({ name: 'Frankrijk', start_date: '2027-07-12', end_date: '2027-07-26' });
  const r2 = await a.acties.vakantieToevoegen({ name: 'Texel', task_visibility: 'week' });
  assert.ok(r1.ok && r2.ok);
  assert.equal(rijTrip(r1.id).task_visibility, 'two_weeks');
  assert.equal(rijTrip(r2.id).task_visibility, 'week');
  await totdat(() => vakantie(a, r1.id)?.task_visibility === 'two_weeks' && vakantie(b, r2.id)?.task_visibility === 'week', 10000, 'beide zien de keuze');
  // Een taak met en zonder afwijking.
  const t1 = await a.acties.taakToevoegen('Oppas regelen', { trip_id: r1.id });
  const t2 = await a.acties.taakToevoegen('Fietsen huren', { trip_id: r1.id, trip_visibility: 'trip_only' });
  assert.ok(t1.ok && t2.ok);
  assert.equal(rijTaak(t1.id).trip_visibility, null);
  assert.equal(rijTaak(t2.id).trip_visibility, 'trip_only');
  await totdat(() => taak(b, t2.id)?.trip_visibility === 'trip_only' && taak(b, t1.id) && taak(b, t1.id).trip_visibility === null, 10000, 'Bram ziet de afwijking');
  // De standaard wijzigen: één schrijfactie op de vakantie, met de nieuwe versie terug (voor Ongedaan maken).
  const v = vakantie(a, r1.id);
  const u = await a.acties.vakantieBijwerken(v, { task_visibility: 'immediately' });
  assert.ok(u.ok);
  assert.equal(u.data?.[0]?.version, v.version + 1, 'de nieuwe versie komt terug');
  assert.equal(rijTrip(r1.id).task_visibility, 'immediately');
  assert.equal(rijTrip(r1.id).name, 'Frankrijk');
  await totdat(() => vakantie(b, r1.id)?.task_visibility === 'immediately', 10000, 'Bram ziet de nieuwe standaard (seintje)');
  // Terugzetten met die versie.
  assert.ok((await a.acties.vakantieBijwerken({ ...v, version: u.data[0].version }, { task_visibility: 'two_weeks' })).ok);
  assert.equal(rijTrip(r1.id).task_visibility, 'two_weeks');
  // Een patch zonder het veld (alleen de titel) laat de afwijking staan.
  await totdat(() => taak(a, t2.id)?.version === rijTaak(t2.id).version, 10000, 'Anna kent de laatste versie');
  assert.ok((await a.acties.taakBijwerken(taak(a, t2.id), { title: 'Fietsen reserveren' })).ok);
  assert.equal(rijTaak(t2.id).trip_visibility, 'trip_only');
  assert.equal(rijTaak(t2.id).title, 'Fietsen reserveren');
});

test('Z2 optimistisch tonen en terugdraaien bij een conflict', { timeout: 60000 }, async () => {
  const a = await startSync(NIEUW, 'anna'), b = await startSync(NIEUW, 'bram');
  const r = await a.acties.vakantieToevoegen({ name: 'Conflict' });
  const t = await a.acties.taakToevoegen('Conflicttaak', { trip_id: r.id });
  await totdat(() => taak(b, t.id)?.version === rijTaak(t.id).version && vakantie(b, r.id)?.version === rijTrip(r.id).version
    && taak(a, t.id)?.version === rijTaak(t.id).version && vakantie(a, r.id)?.version === rijTrip(r.id).version, 10000, 'beide kennen de serverversies');
  const oudeTaak = taak(a, t.id), oudeVakantie = vakantie(a, r.id);
  // Bram wijzigt eerst; daarna probeert Anna het met haar (nu verouderde) versie.
  assert.ok((await b.acties.taakBijwerken(taak(b, t.id), { trip_visibility: 'week' })).ok);
  assert.ok((await b.acties.vakantieBijwerken(vakantie(b, r.id), { task_visibility: 'day' })).ok);
  const p = a.acties.taakBijwerken(oudeTaak, { trip_visibility: 'trip_only' });
  assert.equal(taak(a, t.id).trip_visibility, 'trip_only', 'optimistisch getoond');
  const u = await p;
  assert.equal(u.ok, false);
  assert.equal(u.melding?.soort, 'conflict');
  const w = await a.acties.vakantieBijwerken(oudeVakantie, { task_visibility: 'trip_only' });
  assert.equal(w.ok, false);
  assert.equal(rijTaak(t.id).trip_visibility, 'week');
  assert.equal(rijTrip(r.id).task_visibility, 'day');
  await totdat(() => taak(a, t.id)?.trip_visibility === 'week' && vakantie(a, r.id)?.task_visibility === 'day', 10000, 'Anna ziet de stand van de server');
});

test('Z3 §6.3a: de sync van 4288909 tegen de nieuwe database: alles slaagt en de keuzes blijven staan', { timeout: 120000 }, async () => {
  const nieuw = await startSync(NIEUW, 'anna');
  // Bestaande rijen met een keuze (gezet door de nieuwe app).
  const bv = await nieuw.acties.vakantieToevoegen({ name: 'Bestaand', start_date: '2027-08-01', task_visibility: 'month' });
  const bt = await nieuw.acties.taakToevoegen('Bestaande taak', { trip_id: bv.id, trip_visibility: 'departure' });
  assert.ok(bv.ok && bt.ok);
  const oud = await startSync(OUD, 'bram');
  // Ophalen: de oude sync kent de kolommen niet en vraagt ze ook niet op.
  await totdat(() => vakantie(oud, bv.id) && taak(oud, bt.id), 10000, 'de oude sync haalt op');
  assert.equal('task_visibility' in vakantie(oud, bv.id), false);
  assert.equal('trip_visibility' in taak(oud, bt.id), false);
  const keuzesStaan = (wat) => {
    assert.equal(rijTrip(bv.id).task_visibility, 'month', `task_visibility na ${wat}`);
    assert.equal(rijTaak(bt.id).trip_visibility, 'departure', `trip_visibility na ${wat}`);
  };
  // Toevoegen: een nieuwe vakantie krijgt two_weeks, een nieuwe taak null.
  const ov = await oud.acties.vakantieToevoegen({ name: 'Oud toegevoegd', start_date: '2027-09-01' });
  assert.ok(ov.ok, JSON.stringify(ov.melding));
  assert.equal(rijTrip(ov.id).task_visibility, 'two_weeks');
  const ot = await oud.acties.taakToevoegen('Oude taak', { trip_id: ov.id });
  assert.ok(ot.ok, JSON.stringify(ot.melding));
  assert.equal(rijTaak(ot.id).trip_visibility, null);
  keuzesStaan('toevoegen');
  // Wijzigen: titel, datum, vertrek en de vakantiekoppeling; afvinken en weer open.
  const stap = async (wat, f) => {
    await totdat(() => taak(oud, bt.id)?.version === rijTaak(bt.id).version && vakantie(oud, bv.id)?.version === rijTrip(bv.id).version, 10000, `de oude sync kent de laatste versie (${wat})`);
    const r = await f();
    assert.ok(r.ok, `${wat}: ${JSON.stringify(r.melding)}`);
    keuzesStaan(wat);
  };
  await stap('titel', () => oud.acties.taakBijwerken(taak(oud, bt.id), { title: 'Bestaande taak (oud)' }));
  await stap('datum', () => oud.acties.taakBijwerken(taak(oud, bt.id), { due_date: '2027-07-20' }));
  await stap('datum weg', () => oud.acties.taakBijwerken(taak(oud, bt.id), { due_date: null }));
  await stap('vertrek', () => oud.acties.vakantieBijwerken(vakantie(oud, bv.id), { name: 'Bestaand', start_date: '2027-08-08', end_date: null, destination: null, notes: null }));
  await stap('koppeling', () => oud.acties.taakBijwerken(taak(oud, bt.id), { title: 'Bestaande taak (oud)', due_date: null, assignee_member_id: null, trip_id: ov.id }));
  await stap('koppeling terug', () => oud.acties.taakBijwerken(taak(oud, bt.id), { trip_id: bv.id }));
  await stap('afvinken', () => oud.acties.taakAfvinken(taak(oud, bt.id), '2027-07-01'));
  await stap('weer open', () => oud.acties.taakAfvinken(taak(oud, bt.id), '2027-07-01'));
  assert.equal(rijTaak(bt.id).done_on, null);
  assert.equal(rijTrip(bv.id).start_date, '2027-08-08');
  // De versiecontrole werkt zoals voorheen: een oude versie geeft een conflict en wijzigt niets.
  const verouderd = { ...taak(oud, bt.id), version: taak(oud, bt.id).version - 1 };
  const c = await oud.acties.taakBijwerken(verouderd, { title: 'Te laat' });
  assert.equal(c.ok, false);
  assert.equal(c.melding?.soort, 'conflict');
  assert.equal(rijTaak(bt.id).title, 'Bestaande taak (oud)');
  keuzesStaan('een conflict');
});

test('Z4 gemengd gebruik: de nieuwe app zet een afwijking en een standaard, de oude wijzigt dezelfde taak en vakantie', { timeout: 90000 }, async () => {
  const nieuw = await startSync(NIEUW, 'anna');
  const oud = await startSync(OUD, 'bram');
  const v = await nieuw.acties.vakantieToevoegen({ name: 'Gemengd', start_date: '2027-10-01' });
  const t = await nieuw.acties.taakToevoegen('Gemengde taak', { trip_id: v.id });
  await totdat(() => vakantie(nieuw, v.id)?.version === rijTrip(v.id).version && taak(nieuw, t.id)?.version === rijTaak(t.id).version, 10000, 'de nieuwe sync kent de serverversies');
  assert.ok((await nieuw.acties.vakantieBijwerken(vakantie(nieuw, v.id), { task_visibility: 'day' })).ok);
  assert.ok((await nieuw.acties.taakBijwerken(taak(nieuw, t.id), { trip_visibility: 'immediately' })).ok);
  await totdat(() => taak(oud, t.id)?.version === rijTaak(t.id).version && vakantie(oud, v.id)?.version === rijTrip(v.id).version, 10000, 'de oude sync kent de laatste versies');
  assert.ok((await oud.acties.taakBijwerken(taak(oud, t.id), { title: 'Gemengd (oud)', due_date: '2027-09-20' })).ok);
  assert.ok((await oud.acties.vakantieBijwerken(vakantie(oud, v.id), { name: 'Gemengd (oud)', start_date: '2027-10-03', end_date: null, destination: null, notes: null })).ok);
  assert.equal(rijTaak(t.id).trip_visibility, 'immediately');
  assert.equal(rijTrip(v.id).task_visibility, 'day');
  await totdat(() => taak(nieuw, t.id)?.title === 'Gemengd (oud)' && taak(nieuw, t.id)?.trip_visibility === 'immediately'
    && vakantie(nieuw, v.id)?.task_visibility === 'day' && vakantie(nieuw, v.id)?.start_date === '2027-10-03', 10000, 'de nieuwe sync ziet beide');
});

test('Z5 verbergen is geen afscherming: een taak met trip_only is voor het andere lid gewoon leesbaar', { timeout: 60000 }, async () => {
  const a = await startSync(NIEUW, 'anna');
  const v = await a.acties.vakantieToevoegen({ name: 'Privacy', task_visibility: 'trip_only' });
  const t = await a.acties.taakToevoegen('Alleen hier', { trip_id: v.id, trip_visibility: 'trip_only' });
  assert.ok(v.ok && t.ok);
  const r = await personen.bram.c.from('tasks').select('*').eq('id', t.id);
  assert.ifError(r.error);
  assert.equal(r.data.length, 1);
  assert.equal(r.data[0].title, 'Alleen hier');
  assert.equal(r.data[0].trip_visibility, 'trip_only');
  const b = await startSync(NIEUW, 'bram');
  assert.equal(taak(b, t.id)?.title, 'Alleen hier');
});
