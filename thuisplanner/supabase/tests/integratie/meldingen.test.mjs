// Thuisplanner · pushmeldingen fase 1 (spoor 1a): idempotentie met echte, aparte databaseverbindingen (ontwerp §6.1,
// §8 fase 1 acceptatie 3), en het voorkeurencontract met de database (contract §2).
//
//   DB_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres node --test meldingen.test.mjs
//   KG_TEGENPROEF=1 ...   tegenproef: de beveiligingen (unieke sleutel, rondeslot, rijslot) worden tijdelijk uitgezet en
//                         dan MOET elk racescenario dubbel claimen of dubbel uitgeven; anders meet de test niets.
//
// Alleen tegen een lokale database (127.0.0.1/localhost of een unix-socket). De test maakt synthetische accounts
// (@test.invalid) en een huishouden, zet meldingen_config alleen voor die accounts aan en zet alles na afloop terug.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const DB_URL = process.env.DB_URL || '';
const TEGENPROEF = process.env.KG_TEGENPROEF === '1';
const lokaal = DB_URL
  ? /\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(DB_URL)
  : (process.env.PGHOST || '').startsWith('/');
if (!lokaal) throw new Error('Weigering: alleen een lokale database (DB_URL naar 127.0.0.1/localhost of PGHOST als socketmap)');

const HERHALINGEN = 1000;     // ontwerp §8 fase 1: twee rondes tegelijk, 1000 herhalingen, 0 dubbele claims
const verbinding = naam => new pg.Client(DB_URL ? { connectionString: DB_URL, application_name: naam } : { application_name: naam });
const run = randomUUID().slice(0, 8);
let db, c1, c2;
const accounts = [];
let huishouden;
let vorigeConfig;
const bewaard = [];           // tegenproef: SQL om terug te zetten
// De vaste klok: woensdag 10 maart 2027, 15:00 in Amsterdam (de afspraak van 15:30, 30 min vooraf).
const NU = '2027-03-10 15:00:00+01';

before(async () => {
  db = verbinding('meldingen-opzet'); c1 = verbinding('meldingen-ronde-1'); c2 = verbinding('meldingen-ronde-2');
  await Promise.all([db.connect(), c1.connect(), c2.connect()]);
  vorigeConfig = (await db.query('select actief, soorten_aan, alleen_accounts from private.meldingen_config where id = 1')).rows[0];
  for (const naam of ['anna', 'bert', 'cas']) {
    const id = randomUUID();
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${naam}-${run}@test.invalid`]);
    accounts.push(id);
  }
  huishouden = randomUUID();
  await db.query(`insert into public.households (id, name, timezone) values ($1, $2, 'Europe/Amsterdam')`, [huishouden, 'Meldingen ' + run]);
  const leden = [];
  for (const [i, uid] of accounts.entries()) {
    const lid = randomUUID(); leden.push(lid);
    await db.query(`insert into public.household_members (id, household_id, user_id, display_name, role, linked_at)
                    values ($1, $2, $3, $4, $5, now())`, [lid, huishouden, uid, ['Anna', 'Bert', 'Cas'][i], i === 0 ? 'owner' : 'member']);
    // Twee toestellen per account: elk toestel krijgt elke melding één keer.
    for (const t of [1, 2]) {
      const ep = `https://fcm.googleapis.com/fcm/send/meldingen-${run}-${i}-${t}`;
      await db.query(`insert into private.push_devices (user_id, endpoint, endpoint_hash, p256dh, auth, label, timezone)
                      values ($1, $2, encode(sha256(convert_to($2, 'UTF8')), 'hex'), $3, $4, 'Android', 'Europe/Amsterdam')`,
        [uid, ep, 'B'.repeat(87), 'A'.repeat(22)]);
    }
  }
  // Vijf afspraken om 15:30 (gedeeld, zonder deelnemers: iedereen): 3 accounts × 2 toestellen × 5 = 30 claims per ronde.
  for (let i = 0; i < 5; i++) {
    const e = randomUUID();
    await db.query(`insert into public.events (id, household_id, owner_member_id, owner_user_id, start_date, start_time)
                    values ($1, $2, $3, $4, '2027-03-10', '15:30')`, [e, huishouden, leden[0], accounts[0]]);
    await db.query(`insert into public.event_details (event_id, household_id, title) values ($1, $2, $3)`, [e, huishouden, 'Afspraak ' + i]);
  }
  await db.query(`update private.meldingen_config set actief = true, soorten_aan = array['s1','s2','s3','s4','s5'], alleen_accounts = $1::uuid[] where id = 1`,
    [accounts]);
  if (TEGENPROEF) {
    // Alle beveiligingen tegen dubbel claimen en dubbel uitgeven uit: de unieke sleutel, het rondeslot en het rijslot.
    const def = async f => (await db.query('select pg_get_functiondef($1::regprocedure) as d', [f])).rows[0].d;
    const claimen = await def('private.meldingen_claimen(timestamptz)');
    const pak = await def('private.meldingen_pak_op(uuid, integer, timestamptz)');
    const index = (await db.query(`select indexdef from pg_indexes where schemaname = 'private' and indexname = 'notification_log_sleutel'`)).rows[0].indexdef;
    bewaard.push(claimen, pak, index);
    await db.query('drop index private.notification_log_sleutel');
    await db.query(claimen.replace(`perform pg_advisory_xact_lock(hashtextextended('thuisplanner:meldingen_claimen', 0));`, `perform pg_sleep(0.01);`));
    await db.query(pak.replace('for update of l skip locked', ''));
  }
});

after(async () => {
  for (const d of bewaard) await db.query(d);
  if (vorigeConfig) {
    await db.query('update private.meldingen_config set actief = $1, soorten_aan = $2, alleen_accounts = $3 where id = 1',
      [vorigeConfig.actief, vorigeConfig.soorten_aan, vorigeConfig.alleen_accounts]);
  }
  if (huishouden) await db.query('delete from public.households where id = $1', [huishouden]);
  if (accounts.length) await db.query('delete from auth.users where id = any($1::uuid[])', [accounts]);
  await Promise.all([db.end(), c1.end(), c2.end()]);
});

const ruimLogOp = () => db.query('delete from private.notification_log where user_id = any($1::uuid[])', [accounts]);
const dubbeleSleutels = async () => Number((await db.query(`select count(*) from (
    select 1 from private.notification_log where user_id = any($1::uuid[])
    group by device_id, soort, item_id, voorkomen, variant having count(*) > 1) x`, [accounts])).rows[0].count);

test(`M-race 1: twee rondes tegelijk claimen nooit dubbel (${HERHALINGEN} herhalingen)`, async () => {
  let dubbel = 0; let rijen = 0;
  for (let i = 0; i < HERHALINGEN; i++) {
    await ruimLogOp();
    const [a, b] = await Promise.all([c1.query('select private.meldingen_claimen($1) as n', [NU]),
                                      c2.query('select private.meldingen_claimen($1) as n', [NU])]);
    const n = (await db.query('select count(*) from private.notification_log where user_id = any($1::uuid[])', [accounts])).rows[0].count;
    rijen = Number(n);
    if (await dubbeleSleutels() > 0 || a.rows[0].n + b.rows[0].n !== 30 || rijen !== 30) { dubbel++; if (TEGENPROEF) break; }
  }
  if (TEGENPROEF) assert.ok(dubbel > 0, 'tegenproef: zonder unieke sleutel en rondeslot claimen twee rondes toch nooit dubbel (de test meet niets)');
  else assert.equal(dubbel, 0, `${dubbel} van ${HERHALINGEN} herhalingen met een dubbele claim of een verkeerd aantal (laatste: ${rijen} rijen)`);
});

test('M-race 2: twee functie-aanroepen tegelijk geven een rij nooit twee keer uit (200 herhalingen)', async () => {
  let dubbel = 0;
  for (let i = 0; i < 200; i++) {
    await ruimLogOp();
    await db.query('select private.meldingen_claimen($1)', [NU]);
    const [a, b] = await Promise.all([
      c1.query('select id from private.meldingen_pak_op($1, 200, $2)', [randomUUID(), NU]),
      c2.query('select id from private.meldingen_pak_op($1, 200, $2)', [randomUUID(), NU])]);
    const ids = [...a.rows, ...b.rows].map(r => r.id);
    if (new Set(ids).size !== ids.length || ids.length !== 30) { dubbel++; if (TEGENPROEF) break; }
  }
  if (TEGENPROEF) assert.ok(dubbel > 0, 'tegenproef: zonder rijslot geven twee aanroepen toch nooit dubbel uit (de test meet niets)');
  else assert.equal(dubbel, 0, `${dubbel} van 200 herhalingen met een dubbel uitgegeven rij`);
});

// Het voorkeurencontract (contract §2): de sleutels en waarden van de app (lib/voorkeuren.ts, SLEUTELS) zijn geldig in de
// database. De statische helft (sleutels, ook zonder database) staat in tests/voorkeuren-contract.js.
test('M-contract: elke waarde uit SLEUTELS van de app is geldig in private.voorkeur_geldig', { skip: TEGENPROEF ? 'geen race' : false }, async () => {
  const { leesAppSleutels } = await import('../voorkeuren-contract.js');
  const app = leesAppSleutels();
  assert.ok(Object.keys(app).length >= 7, 'SLEUTELS niet gevonden in app/src/lib/voorkeuren.ts');
  for (const [sleutel, waarden] of Object.entries(app)) {
    // De momenten vooraf zijn een lijst van deze keuzes; een los getal hoort juist geweigerd te worden.
    const lijst = sleutel.startsWith('meldingen.') && sleutel.endsWith('.vooraf');
    for (const w of waarden ?? []) {
      const ok = (await db.query('select private.voorkeur_geldig($1, $2::jsonb) as ok', [sleutel, JSON.stringify(lijst ? [w] : w)])).rows[0].ok;
      assert.equal(ok, true, `app-waarde ${sleutel} = ${JSON.stringify(w)} wordt door de database geweigerd`);
    }
  }
  // En de database weigert wat de app niet kent.
  const los = (await db.query(`select private.voorkeur_geldig('meldingen.agenda.vooraf', '30') as ok`)).rows[0].ok;
  assert.equal(los, false);
  const nee = (await db.query(`select private.voorkeur_geldig('meldingen.onbekend', 'true') as ok`)).rows[0].ok;
  assert.equal(nee, false);
});
