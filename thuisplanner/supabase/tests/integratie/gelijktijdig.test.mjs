// Thuisplanner KG-5B herstelronde 1: gelijktijdigheidstests met echte, aparte databaseverbindingen.
// Elk scenario zet twee transacties zo tegen elkaar dat de tweede de eerste "inhaalt" op het
// gevaarlijke moment, en controleert de toestand ná COMMIT met een derde verbinding.
//
//   DB_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres node --test gelijktijdig.test.mjs
//   KG_TEGENPROEF=1 ...   tegenproef: de vergrendelingen worden tijdelijk uitgezet (no-op) en dan MOET
//                         elk scenario de fout weer laten zien; anders meet de test niets.
//
// Alleen tegen een lokale database (127.0.0.1/localhost of een unix-socket). De test maakt
// synthetische accounts (@test.invalid) en huishoudens en ruimt ze na afloop op.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const DB_URL = process.env.DB_URL || '';
const TEGENPROEF = process.env.KG_TEGENPROEF === '1';
const lokaal = DB_URL
  ? /\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(DB_URL)
  : (process.env.PGHOST || '').startsWith('/');
if (!lokaal) throw new Error('Weigering: alleen een lokale database (DB_URL naar 127.0.0.1/localhost of PGHOST als socketmap)');

const verbinding = naam => new pg.Client(DB_URL ? { connectionString: DB_URL, application_name: naam } : { application_name: naam });
const wacht = ms => new Promise(r => setTimeout(r, ms));
const run = randomUUID().slice(0, 8);
let db;                       // derde verbinding: opzet en controle, als postgres
const accounts = [];
const huishoudens = [];
const bewaard = {};           // tegenproef: originele functiedefinities
let vorigHuishoudenOpen;      // de testpoort vóór deze test
let vorigeMailgrenzen;        // de grenzen per uitnodiger en ontvanger (R4) vóór deze test

// Binnen een transactie optreden als een ingelogde gebruiker (zoals PostgREST dat doet), na inloggen met een code: de
// toegangspoort (KG-5H deel 2) eist amr 'otp' en een bestaande sessie (session_id = het account-id, zie account()).
async function als(c, uid) {
  await c.query(`select set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify({ sub: uid, role: 'authenticated', amr: [{ method: 'otp', timestamp: 1 }], session_id: uid })]);
  await c.query('set local role authenticated');
}
async function alsDoe(uid, sql, params = []) {
  await db.query('begin');
  try {
    await als(db, uid);
    const r = await db.query(sql, params);
    await db.query('commit');
    return r.rows[0] ? Object.values(r.rows[0])[0] : undefined;
  } catch (e) { await db.query('rollback'); throw e; }
}
async function account(naam) {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${naam}-${run}@test.invalid`]);
  await db.query('insert into auth.sessions (id, user_id) values ($1, $1)', [id]);
  accounts.push(id);
  return id;
}
async function huishouden(eigenaar, naam) {
  const id = await alsDoe(eigenaar, 'select public.create_household($1, $2)', [naam + ' ' + run, naam]);
  huishoudens.push(id);
  return id;
}
async function lidMetAccount(h, eigenaar, uid, naam, rol) {
  const tok = await alsDoe(eigenaar, 'select public.create_invite($1, null, $2)', [h, rol]);
  await alsDoe(uid, 'select public.accept_invite($1, $2)', [tok, naam]);
  return (await db.query('select id from public.household_members where household_id = $1 and user_id = $2', [h, uid])).rows[0].id;
}
const eigenAantal = async uid => Number((await db.query(
  `select count(*) from public.household_members where user_id = $1 and status = 'active' and role = 'owner'`, [uid])).rows[0].count);

// Volgt een lopende query zonder dat een fout onafgehandeld blijft.
function volg(p) {
  const s = { klaar: false };
  s.p = p.then(r => { s.klaar = true; return { ok: true, r }; }, e => { s.klaar = true; return { ok: false, e }; });
  return s;
}
// Wacht tot verbinding c op een vergrendeling wacht, of tot haar query klaar is.
async function geblokkeerdOfKlaar(c, s) {
  for (let i = 0; i < 400; i++) {
    if (s.klaar) return 'klaar';
    const r = await db.query('select wait_event_type from pg_stat_activity where pid = $1', [c.processID]);
    if (r.rows[0]?.wait_event_type === 'Lock') return 'wacht';
    await wacht(25);
  }
  throw new Error('tweede verbinding na 10 s niet geblokkeerd en niet klaar');
}

// Verbinding 1 voert stap1 uit en houdt haar transactie open. Verbinding 2 start stap2. Is die
// meteen klaar (geen vergrendeling), dan laat ze ook haar uitgestelde controles nu lopen, vóór de
// COMMIT van verbinding 1: dat is wat er gebeurt als beide tegelijk committen. Dan COMMIT 1, daarna 2.
async function race(stap1, stap2) {
  const c1 = verbinding('kg-race-1'), c2 = verbinding('kg-race-2');
  await c1.connect(); await c2.connect();
  try {
    await c1.query('begin');
    await stap1(c1);
    await c2.query('begin');
    const s2 = await stap2(c2);
    const toestand = await geblokkeerdOfKlaar(c2, s2);
    if (toestand === 'klaar' && (await s2.p).ok) {
      await c2.query('set constraints all immediate').catch(() => {});
    }
    await c1.query('commit');
    const r2 = await s2.p;
    let fout2 = r2.ok ? null : r2.e;
    try {
      const tag = (await c2.query('commit')).command;
      if (tag !== 'COMMIT' && !fout2) fout2 = new Error('transactie 2 teruggedraaid');
    } catch (e) { fout2 = fout2 || e; }
    return { toestand, fout2 };
  } finally {
    await c1.end().catch(() => {}); await c2.end().catch(() => {});
  }
}

// Uitkomst toetsen: normaal moet de fout geblokkeerd zijn én moest verbinding 2 echt wachten
// (bewijs van serialisatie); in de tegenproef moet de fout juist optreden.
// weigering: de tweede transactie moet een fout geven (anders: ze mag slagen, maar zonder schade).
function toets(naam, geschonden, uitkomst, { weigering = true } = {}) {
  if (TEGENPROEF) {
    assert.equal(geschonden, true, `tegenproef ${naam}: zonder vergrendeling trad de fout niet op; de test meet niets`);
  } else {
    assert.equal(geschonden, false, `${naam}: fout niet geblokkeerd`);
    assert.equal(uitkomst.toestand, 'wacht', `${naam}: tweede transactie werd niet geserialiseerd`);
    if (weigering) assert.ok(uitkomst.fout2, `${naam}: tweede transactie had geweigerd moeten worden`);
    else assert.equal(uitkomst.fout2, null, `${naam}: tweede transactie faalde: ${uitkomst.fout2?.message}`);
  }
}
// Scenario's die niet op de huishoudvergrendeling leunen (maar op rijsloten of unieke sleutels)
// hebben geen tegenproef in deze vorm; hun sabotages staan in tegenproeven.txt.
const zonderTegenproef = { skip: TEGENPROEF ? 'beschermd door rijslot/unieke sleutel; tegenproef in tegenproeven.txt' : false };

before(async () => {
  db = verbinding('kg-controle');
  await db.connect();
  // De testpoort (G1, deel 2) laat buiten de seed niemand een huishouden maken; deze test zet hem tijdelijk open en
  // daarna terug (op een kale PostgreSQL draait seed.sql niet).
  vorigHuishoudenOpen = (await db.query('select huishouden_open from private.instellingen')).rows[0].huishouden_open;
  await db.query('update private.instellingen set huishouden_open = true');
  // De grenzen per uitnodiger en per ontvanger (R4, migratie 20261125120000; getoetst in besloten.test.mjs) hier ruim:
  // de claimtests maken tot 10 uitnodigingen per account en meten alleen de wachtrij.
  if ((await db.query(`select to_regclass('private.uitnodigingsmail_grenzen') is not null as er`)).rows[0].er) {
    vorigeMailgrenzen = (await db.query('select per_account, per_adres from private.uitnodigingsmail_grenzen')).rows[0];
    await db.query('update private.uitnodigingsmail_grenzen set per_account = 100, per_adres = 100');
  }
  if (TEGENPROEF) {
    for (const f of ['lock_household', 'lock_owner_count', 'lock_household_shared']) {
      bewaard[f] = (await db.query(`select pg_get_functiondef(p.oid) as d from pg_proc p
        where p.pronamespace = 'private'::regnamespace and p.proname = $1`, [f])).rows[0].d;
    }
    await db.query(`create or replace function private.lock_household(p_household uuid) returns void
      language plpgsql security definer set search_path = '' as $$ begin end $$`);
    await db.query(`create or replace function private.lock_owner_count(p_user uuid) returns void
      language plpgsql security definer set search_path = '' as $$ begin end $$`);
    await db.query(`create or replace function private.lock_household_shared(p_household uuid) returns void
      language plpgsql security definer set search_path = '' as $$ begin end $$`);
    // Sinds KG-5D herstelronde 1 neemt de kanaalwissel bij intrekking (upsert in private.household_channels)
    // toevallig ook een rijslot per huishouden. Dat hoort niet bij het vergrendelprotocol; om alleen dat
    // protocol te meten staat de kanaalwissel tijdens de tegenproef uit.
    await db.query('alter table public.household_members disable trigger household_members_rotate_channel');
    // Herstelronde (review): het slot per bericht-id van de bezorgmeldingen (alleen als de herstelmigratie er is).
    const slot = (await db.query(`select pg_get_functiondef(p.oid) as d from pg_proc p
      where p.pronamespace = 'private'::regnamespace and p.proname = 'uitnodigingsmail_slot'`)).rows[0]?.d;
    if (slot) {
      bewaard.uitnodigingsmail_slot = slot;
      await db.query(`create or replace function private.uitnodigingsmail_slot(p_bericht text) returns void
        language sql security definer set search_path = '' as $$ select $$`);
    }
  }
});

after(async () => {
  for (const d of Object.values(bewaard)) await db.query(d);
  if (TEGENPROEF) await db.query('alter table public.household_members enable trigger household_members_rotate_channel');
  if (huishoudens.length) await db.query('delete from public.households where id = any($1::uuid[])', [huishoudens]);
  if (accounts.length) await db.query('delete from auth.users where id = any($1::uuid[])', [accounts]);
  if (vorigHuishoudenOpen !== undefined) await db.query('update private.instellingen set huishouden_open = $1', [vorigHuishoudenOpen]);
  if (vorigeMailgrenzen) await db.query('update private.uitnodigingsmail_grenzen set per_account = $1, per_adres = $2', [vorigeMailgrenzen.per_account, vorigeMailgrenzen.per_adres]);
  await db.end();
});

test('P1 set_member_role: een oud-eigenaar kan na overdracht geen rol meer wijzigen', async () => {
  const a = await account('a1'), b = await account('b1'), c = await account('c1');
  const h = await huishouden(a, 'Rol');
  const mB = await lidMetAccount(h, a, b, 'B', 'admin');
  const mC = await lidMetAccount(h, a, c, 'C', 'member');
  const uitkomst = await race(
    async c1 => {                       // A draagt het eigendom over aan B (A wordt beheerder) ...
      await als(c1, a);
      await c1.query('select public.transfer_ownership($1, $2)', [h, mB]);
      await c1.query('reset role');     // ... en de rij van C is nog even in gebruik.
      await c1.query('select 1 from public.household_members where id = $1 for update', [mC]);
    },
    async c2 => { await als(c2, a); return volg(c2.query(`select public.set_member_role($1, $2, 'admin')`, [h, mC])); });
  const rol = (await db.query('select role from public.household_members where id = $1', [mC])).rows[0].role;
  toets('set_member_role', rol === 'admin', uitkomst);
});

test('P1 delete_household: een oud-eigenaar kan na overdracht het huishouden niet verwijderen', async () => {
  const a = await account('a2'), b = await account('b2');
  const h = await huishouden(a, 'Weg');
  const mB = await lidMetAccount(h, a, b, 'B', 'admin');
  const uitkomst = await race(
    async c1 => {
      await als(c1, a);
      await c1.query('select public.transfer_ownership($1, $2)', [h, mB]);
      await c1.query('reset role');
      await c1.query('select 1 from public.households where id = $1 for no key update', [h]);
    },
    async c2 => { await als(c2, a); return volg(c2.query('select public.delete_household($1)', [h])); });
  const bestaat = (await db.query('select count(*) from public.households where id = $1', [h])).rows[0].count === '1';
  toets('delete_household', !bestaat, uitkomst);
});

test('P3 twee eigenaars vertrekken tegelijk: er blijft altijd een eigenaar', async () => {
  const a = await account('a3'), b = await account('b3');
  const h = await huishouden(a, 'Samen');
  const mB = await lidMetAccount(h, a, b, 'B', 'admin');
  await db.query(`update public.household_members set role = 'owner' where id = $1`, [mB]);   // twee eigenaars
  const uitkomst = await race(
    async c1 => {
      await als(c1, a);
      await c1.query('select public.leave_household($1)', [h]);
      await c1.query('set constraints all immediate');
    },
    async c2 => { await als(c2, b); return volg(c2.query('select public.leave_household($1)', [h])); });
  const eigenaars = Number((await db.query(`select count(*) from public.household_members
    where household_id = $1 and role = 'owner' and status = 'active' and user_id is not null`, [h])).rows[0].count);
  toets('leave_household', eigenaars === 0, uitkomst);
});

test('P5 limiet: twee gelijktijdige overdrachten naar hetzelfde account', async () => {
  const t = await account('t5'), x = await account('x5'), y = await account('y5');
  for (let i = 1; i <= 9; i++) await huishouden(t, 'Eigen ' + i);
  const h1 = await huishouden(x, 'Een'), h2 = await huishouden(y, 'Twee');
  const m1 = await lidMetAccount(h1, x, t, 'T', 'admin');
  const m2 = await lidMetAccount(h2, y, t, 'T', 'admin');
  const uitkomst = await race(
    async c1 => { await als(c1, x); await c1.query('select public.transfer_ownership($1, $2)', [h1, m1]); },
    async c2 => { await als(c2, y); return volg(c2.query('select public.transfer_ownership($1, $2)', [h2, m2])); });
  toets('transfer_ownership', (await eigenAantal(t)) > 10, uitkomst);
});

test('P5 limiet: twee gelijktijdige nieuwe huishoudens van hetzelfde account', async () => {
  const t = await account('t6');
  for (let i = 1; i <= 9; i++) await huishouden(t, 'Eigen ' + i);
  const nieuw = async (c, naam) => {
    const r = await c.query('select public.create_household($1, $2) as id', [naam + ' ' + run, 'T']);
    huishoudens.push(r.rows[0].id);
    return r;
  };
  const uitkomst = await race(
    async c1 => { await als(c1, t); await nieuw(c1, 'Tiende'); },
    async c2 => { await als(c2, t); return volg(nieuw(c2, 'Elfde')); });
  toets('create_household', (await eigenAantal(t)) > 10, uitkomst);
});

// ============================== KG-5C: inhoud ==============================
const afspraakSql = `select public.save_event($1, $2, $3, $4, '09:00', null, '10:00', $5, $6, null, null, null, null, $7, null)`;
async function afspraak(uid, h, id, versie, dag, titel, zicht = 'household', freq = null) {
  return alsDoe(uid, afspraakSql, [h, id, versie, dag, zicht, titel, freq]);
}
async function huishoudenMetLeden(prefix) {
  const sam = await account(prefix + '-sam'), noa = await account(prefix + '-noa');
  const h = await huishouden(sam, 'Inhoud');
  const mNoa = await lidMetAccount(h, sam, noa, 'Noa', 'member');
  return { sam, noa, h, mNoa };
}

test('KG-5C archiveren tijdens een taakwijziging: een gearchiveerd lid schrijft niet langs de intrekking heen', async () => {
  const { sam, noa, h, mNoa } = await huishoudenMetLeden('c1');
  const taak = randomUUID();
  await alsDoe(sam, 'insert into public.tasks (id, household_id, title) values ($1, $2, $3)', [taak, h, 'Vuilnis']);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query('select public.archive_member($1, $2)', [h, mNoa]); },
    async c2 => { await als(c2, noa); return volg(c2.query(`update public.tasks set title = 'Na archiveren' where id = $1`, [taak])); });
  const titel = (await db.query('select title from public.tasks where id = $1', [taak])).rows[0].title;
  toets('taak na archiveren', titel === 'Na archiveren', uitkomst);
});

test('KG-5C privé maken terwijl een lid een voorkomen aanpast: het lid kan daarna niets meer', zonderTegenproef, async () => {
  const { sam, noa, h } = await huishoudenMetLeden('c2');
  const reeks = randomUUID();
  await afspraak(sam, h, reeks, null, '2026-10-03', 'Zwemles', 'household', 'weekly');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query(afspraakSql, [h, reeks, 1, '2026-10-03', 'private', 'Zwemles', 'weekly']); },
    async c2 => { await als(c2, noa); return volg(c2.query(`select public.edit_occurrence($1, '2026-10-10', $2, '2026-10-11', null, null, null, 'Van Noa', null, null, null, null)`, [reeks, randomUUID()])); });
  const los = Number((await db.query('select count(*) from public.events where series_id = $1', [reeks])).rows[0].count);
  const uitz = Number((await db.query('select count(*) from public.event_exceptions where series_id = $1', [reeks])).rows[0].count);
  toets('voorkomen na privé maken', los + uitz > 0, uitkomst);
});

test('KG-5C twee leden wijzigen tegelijk dezelfde versie: één wint, de ander krijgt een conflict', zonderTegenproef, async () => {
  const { sam, noa, h } = await huishoudenMetLeden('c3');
  const e = randomUUID();
  await afspraak(sam, h, e, null, '2026-10-12', 'Ouderavond');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query(afspraakSql, [h, e, 1, '2026-10-12', 'household', 'Van Sam', null]); },
    async c2 => { await als(c2, noa); return volg(c2.query(afspraakSql, [h, e, 1, '2026-10-12', 'household', 'Van Noa', null])); });
  const r = (await db.query('select e.version, d.title from public.events e join public.event_details d on d.event_id = e.id where e.id = $1', [e])).rows[0];
  toets('versieconflict', r.version !== 2 || r.title !== 'Van Sam', uitkomst);
  assert.equal(uitkomst.fout2?.code ?? 'PT409', 'PT409');
});

test('KG-5C twee leden maken tegelijk hetzelfde voorkomen los: er komt er één', zonderTegenproef, async () => {
  const { sam, noa, h } = await huishoudenMetLeden('c4');
  const reeks = randomUUID();
  await afspraak(sam, h, reeks, null, '2026-10-03', 'Zwemles', 'household', 'weekly');
  const los = (wie, c) => c.query(`select public.edit_occurrence($1, '2026-10-10', $2, '2026-10-11', null, null, null, $3, null, null, null, null)`, [reeks, randomUUID(), wie]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await los('Van Sam', c1); },
    async c2 => { await als(c2, noa); return volg(los('Van Noa', c2)); });
  const n = Number((await db.query(`select count(*) from public.events where series_id = $1 and original_date = '2026-10-10'`, [reeks])).rows[0].count);
  toets('dubbel voorkomen', n !== 1, uitkomst);
});

test('KG-5C dezelfde boodschap tegelijk toevoegen: één boodschap op de lijst', zonderTegenproef, async () => {
  const { sam, noa, h } = await huishoudenMetLeden('c5');
  const voeg = (c, naam) => c.query('select * from public.add_shopping_items($1, $2, $3)', [h, [randomUUID()], [naam]]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await voeg(c1, 'Melk'); },
    async c2 => { await als(c2, noa); return volg(voeg(c2, 'melk ')); });
  const n = Number((await db.query(`select count(*) from public.shopping_items where household_id = $1 and name_key = 'melk' and deleted_at is null`, [h])).rows[0].count);
  toets('dubbele boodschap', n !== 1, uitkomst, { weigering: false });
});


// ============================== KG-5C herstelronde 1 ==============================
// Twee losgemaakte voorkomens van dezelfde reeks: maak ze los en geef hun ids terug.
async function reeksMetTweeVoorkomens(prefix) {
  const { sam, noa, h } = await huishoudenMetLeden(prefix);
  const reeks = randomUUID(), o1 = randomUUID(), o2 = randomUUID();
  await afspraak(sam, h, reeks, null, '2026-10-03', 'Zwemles', 'household', 'weekly');
  const los = `select public.edit_occurrence($1, $2, $3, $4, '09:00', null, '10:00', 'Los', null, null, null, null)`;
  await alsDoe(sam, los, [reeks, '2026-10-10', o1, '2026-10-11']);
  await alsDoe(sam, los, [reeks, '2026-10-17', o2, '2026-10-18']);
  return { sam, noa, h, reeks, o1, o2 };
}
const verplaats = (c, h, id, dag) => c.query(afspraakSql.replace("'09:00', null, '10:00'", "null, null, null"), [h, id, 1, dag, 'household', 'Verplaatst', null]);

test('KG-5C herstel: twee voorkomens tegelijk naar dezelfde dag verplaatsen: er komt er één', zonderTegenproef, async () => {
  const { sam, noa, h, reeks, o1, o2 } = await reeksMetTweeVoorkomens('c6');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await verplaats(c1, h, o1, '2026-10-13'); },
    async c2 => { await als(c2, noa); return volg(verplaats(c2, h, o2, '2026-10-13')); });
  const n = Number((await db.query(`select count(*) from public.events where series_id = $1 and start_date = '2026-10-13' and deleted_at is null`, [reeks])).rows[0].count);
  toets('dubbele dag', n !== 1, uitkomst);
});

test('KG-5C herstel: voorkomen verplaatsen terwijl de reeks wordt verwijderd: geen deadlock', zonderTegenproef, async () => {
  const { sam, noa, h, reeks, o1 } = await reeksMetTweeVoorkomens('c7');
  const versie = (await db.query('select version from public.events where id = $1', [reeks])).rows[0].version;
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await verplaats(c1, h, o1, '2026-10-14'); },
    async c2 => { await als(c2, noa); return volg(c2.query('select public.delete_event($1, $2)', [reeks, versie])); });
  assert.notEqual(uitkomst.fout2?.code, '40P01', 'deadlock');
  const open = Number((await db.query('select count(*) from public.events where (id = $1 or series_id = $1) and deleted_at is null', [reeks])).rows[0].count);
  toets('verplaatsen en reeks verwijderen', open !== 0, uitkomst, { weigering: false });
});

// ============================== F8 Vakanties (V1.1) ==============================
async function vakantieMetPaklijst(prefix) {
  const { sam, noa, h, mNoa } = await huishoudenMetLeden(prefix);
  const bron = randomUUID(), doel = randomUUID();
  await alsDoe(sam, `insert into public.trips (id, household_id, name) values ($1, $3, 'Texel'), ($2, $3, 'Frankrijk')`, [bron, doel, h]);
  await alsDoe(sam, `insert into public.trip_packing_items (household_id, trip_id, member_id, name)
    select $1, $2, m, n from (values ($3::uuid, 'Sokken'), ($3::uuid, 'Knuffel'), (null::uuid, 'Zonnebrand')) b(m, n)`, [h, bron, mNoa]);
  return { sam, noa, h, mNoa, bron, doel };
}
const pakAantal = async (trip, extra = '') => Number((await db.query(
  `select count(*) from public.trip_packing_items where trip_id = $1 and deleted_at is null ${extra}`, [trip])).rows[0].count);

test('Vakanties: archiveren tijdens overnemen: een gearchiveerd lid neemt niets over', async () => {
  const { sam, noa, h, mNoa, bron, doel } = await vakantieMetPaklijst('v1');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query('select public.archive_member($1, $2)', [h, mNoa]); },
    async c2 => { await als(c2, noa); return volg(c2.query('select * from public.copy_packing_items($1, $2, $3, $4, null, true)', [h, randomUUID(), bron, doel])); });
  toets('overnemen na archiveren', (await pakAantal(doel)) > 0, uitkomst);
});

test('Vakanties: hetzelfde pakitem tegelijk toevoegen: één item', zonderTegenproef, async () => {
  const { sam, noa, h, mNoa, doel } = await vakantieMetPaklijst('v2');
  const voeg = (c, naam) => c.query('insert into public.trip_packing_items (household_id, trip_id, member_id, name) values ($1, $2, $3, $4)', [h, doel, mNoa, naam]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await voeg(c1, 'Sokken'); },
    async c2 => { await als(c2, noa); return volg(voeg(c2, ' sokken ')); });
  toets('dubbel pakitem', (await pakAantal(doel, `and name_key = 'sokken'`)) !== 1, uitkomst);
  assert.equal(uitkomst.fout2?.code, '23505');
});

test('Vakanties: twee keer tegelijk overnemen: niets dubbel', zonderTegenproef, async () => {
  const { sam, noa, h, bron, doel } = await vakantieMetPaklijst('v3');
  const neem = c => c.query('select * from public.copy_packing_items($1, $2, $3, $4)', [h, randomUUID(), bron, doel]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await neem(c1); },
    async c2 => { await als(c2, noa); return volg(neem(c2)); });
  toets('dubbel overnemen', (await pakAantal(doel)) !== 3, uitkomst, { weigering: false });
});

test('Vakanties: dezelfde boodschap tegelijk voor een vakantie: één boodschap, één actuele koppeling', zonderTegenproef, async () => {
  const { sam, noa, h, doel } = await vakantieMetPaklijst('v4');
  const voeg = (c, naam) => c.query('select * from public.add_shopping_items($1, $2, $3, $4)', [h, [randomUUID()], [naam], doel]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await voeg(c1, 'Zonnebrand'); },
    async c2 => { await als(c2, noa); return volg(voeg(c2, 'zonnebrand ')); });
  const items = Number((await db.query(`select count(*) from public.shopping_items where household_id = $1 and name_key = 'zonnebrand' and deleted_at is null`, [h])).rows[0].count);
  const links = Number((await db.query(`select count(*) from public.trip_shopping_links where trip_id = $1 and deleted_at is null and settled_at is null`, [doel])).rows[0].count);
  toets('boodschap met koppeling', items !== 1 || links !== 1, uitkomst, { weigering: false });
});


// ============================== F8 Vakanties: extra inpaklijsten (§20) ==============================
async function vakantieMetLijst(prefix) {
  const v = await vakantieMetPaklijst(prefix);
  v.lijst = randomUUID();
  await alsDoe(v.sam, `insert into public.trip_packing_lists (id, household_id, trip_id, name) values ($1, $2, $3, 'Paard')`, [v.lijst, v.h, v.doel]);
  await alsDoe(v.sam, `insert into public.trip_packing_items (household_id, trip_id, list_id, name) values ($1, $2, $3, 'Zadel')`, [v.h, v.doel, v.lijst]);
  return v;
}
const actiefInLijst = async lijst => Number((await db.query(
  `select count(*) from public.trip_packing_items p join public.trip_packing_lists l on l.id = p.list_id
   where p.list_id = $1 and p.deleted_at is null and l.deleted_at is not null`, [lijst])).rows[0].count);

test('Extra lijsten: een lijst verwijderen terwijl iemand een item toevoegt: nooit een item in een verwijderde lijst', async () => {
  const { sam, noa, h, doel, lijst } = await vakantieMetLijst('l1');
  // Tegenproef: de bewaking zonder gedeelde vergrendeling van de lijst (alleen de verwijzing blijft).
  let bewaking;
  if (TEGENPROEF) {
    bewaking = (await db.query(`select pg_get_functiondef('private.guard_trip_packing_item()'::regprocedure) as d`)).rows[0].d;
    await db.query(bewaking.replace(/\s+for share;/, ';').replace(/if not found then\s+raise exception 'Inpaklijst niet gevonden' using errcode = 'P0002';\s+end if;/, ''));
  }
  try {
    const uitkomst = await race(
      async c1 => { await als(c1, sam); await c1.query('select * from public.delete_packing_list($1, $2, 1)', [h, lijst]); },
      async c2 => { await als(c2, noa); return volg(c2.query(`insert into public.trip_packing_items (household_id, trip_id, list_id, name) values ($1, $2, $3, 'Cap')`, [h, doel, lijst])); });
    toets('item in verwijderde lijst', (await actiefInLijst(lijst)) > 0, uitkomst);
    if (!TEGENPROEF) assert.equal(uitkomst.fout2?.code, 'P0002');
  } finally {
    if (bewaking) await db.query(bewaking);
  }
});

test('Extra lijsten: tegelijk dezelfde naam aanmaken: één lijst', zonderTegenproef, async () => {
  const { sam, noa, h, doel } = await vakantieMetPaklijst('l2');
  const maak = (c, naam) => c.query('insert into public.trip_packing_lists (household_id, trip_id, name) values ($1, $2, $3)', [h, doel, naam]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await maak(c1, 'Hond'); },
    async c2 => { await als(c2, noa); return volg(maak(c2, ' hond ')); });
  const n = Number((await db.query(`select count(*) from public.trip_packing_lists where trip_id = $1 and name_key = 'hond' and deleted_at is null`, [doel])).rows[0].count);
  toets('dubbele lijst', n !== 1, uitkomst);
  assert.equal(uitkomst.fout2?.code, '23505');
});

test('Extra lijsten: herstellen terwijl iemand een lijst met dezelfde naam maakt: één actieve lijst', zonderTegenproef, async () => {
  const { sam, noa, h, doel, lijst } = await vakantieMetLijst('l3');
  await alsDoe(sam, 'select * from public.delete_packing_list($1, $2, 1)', [h, lijst]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query('select * from public.restore_packing_list($1, $2, 2)', [h, lijst]); },
    async c2 => { await als(c2, noa); return volg(c2.query(`insert into public.trip_packing_lists (household_id, trip_id, name) values ($1, $2, 'paard')`, [h, doel])); });
  const n = Number((await db.query(`select count(*) from public.trip_packing_lists where trip_id = $1 and name_key = 'paard' and deleted_at is null`, [doel])).rows[0].count);
  toets('twee actieve lijsten met dezelfde naam', n !== 1, uitkomst);
  assert.equal(uitkomst.fout2?.code, '23505');
});

test('Extra lijsten: hernoemen en verwijderen tegelijk: het verwijderen met de oude versie krijgt een conflict', zonderTegenproef, async () => {
  const { sam, noa, h, lijst } = await vakantieMetLijst('l4');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query(`update public.trip_packing_lists set name = 'Pony' where id = $1 and version = 1`, [lijst]); },
    async c2 => { await als(c2, noa); return volg(c2.query('select * from public.delete_packing_list($1, $2, 1)', [h, lijst])); });
  const weg = (await db.query('select deleted_at from public.trip_packing_lists where id = $1', [lijst])).rows[0].deleted_at;
  toets('verwijderen met een oude versie', weg !== null, uitkomst);
  assert.equal(uitkomst.fout2?.code, 'PT409');
});

test('Extra lijsten: twee keer tegelijk overnemen met lijsten: één lijst per naam, niets dubbel', zonderTegenproef, async () => {
  const { sam, noa, h, bron, doel } = await vakantieMetPaklijst('l5');
  const oma = randomUUID();
  await alsDoe(sam, `insert into public.trip_packing_lists (id, household_id, trip_id, name) values ($1, $2, $3, 'Oma')`, [oma, h, bron]);
  await alsDoe(sam, `insert into public.trip_packing_items (household_id, trip_id, list_id, name) values ($1, $2, $3, 'Pillen'), ($1, $2, $3, 'Bril')`, [h, bron, oma]);
  const neem = c => c.query('select * from public.copy_packing_items($1, $2, $3, $4, null, false, $5)', [h, randomUUID(), bron, doel, [oma]]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await neem(c1); },
    async c2 => { await als(c2, noa); return volg(neem(c2)); });
  const lijsten = Number((await db.query(`select count(*) from public.trip_packing_lists where trip_id = $1 and name_key = 'oma' and deleted_at is null`, [doel])).rows[0].count);
  const items = Number((await db.query(`select count(*) from public.trip_packing_items where trip_id = $1 and list_id is not null and deleted_at is null`, [doel])).rows[0].count);
  toets('dubbel overnemen met lijsten', lijsten !== 1 || items !== 2, uitkomst, { weigering: false });
});

// Herstelronde (review): een bezorgmelding en het opslaan van het verzendantwoord tegelijk. Beide nemen het slot per
// bericht-id (private.uitnodigingsmail_slot); de tweede moet wachten en daarna is de mail bezorgd, zonder achtergebleven
// vroege melding. In de tegenproef is het slot een no-op en blijft de melding hangen (de mail blijft "aangenomen").
async function mailInBehandeling(naam) {
  const sam = await account(`bez-${naam}`);
  const h = await huishouden(sam, `Bezorg ${naam}`);
  await alsDoe(sam, 'select public.create_invite($1, null, $2, 7, $3)', [h, 'member', `gast-${naam}-${run}@test.invalid`]);
  const id = (await db.query('select id from private.uitnodigingsmails where household_id = $1', [h])).rows[0].id;
  await db.query(`update private.uitnodigingsmails set status = 'bezig', pogingen = 1, bezig_tot = now() + interval '2 minutes' where id = $1`, [id]);
  return { id, bericht: `lm-${naam}-${run}` };
}
async function bezorgStand(id, bericht) {
  const status = (await db.query('select status from private.uitnodigingsmails where id = $1', [id])).rows[0].status;
  const vroeg = Number((await db.query('select count(*) from private.uitnodigingsmail_vroege_meldingen where bericht_id = $1', [bericht])).rows[0].count);
  await db.query('delete from private.uitnodigingsmail_vroege_meldingen where bericht_id = $1', [bericht]);
  return { status, vroeg };
}
const metHerstel = async () => (await db.query(`select to_regprocedure('private.uitnodigingsmail_slot(text)') is not null as er`)).rows[0].er;

test('Bezorgmelding houdt het slot terwijl het verzendantwoord wordt opgeslagen: daarna bezorgd, niets achtergebleven', async t => {
  if (!(await metHerstel())) return t.skip('herstelmigratie niet aanwezig');
  const { id, bericht } = await mailInBehandeling('b1');
  const uitkomst = await race(
    async c1 => { await c1.query('select public.uitnodigingsmail_bezorging($1, $2)', [bericht, 'bezorgd']); },
    async c2 => volg(c2.query('select public.uitnodigingsmail_klaar($1, $2, $3, null, false)', [id, 'aangenomen', bericht])));
  const s = await bezorgStand(id, bericht);
  toets('melding vóór het antwoord gemist', s.status !== 'bezorgd' || s.vroeg !== 0, uitkomst, { weigering: false });
});

test('Verzendantwoord houdt het slot terwijl de bezorgmelding binnenkomt: daarna bezorgd, niets achtergebleven', async t => {
  if (!(await metHerstel())) return t.skip('herstelmigratie niet aanwezig');
  const { id, bericht } = await mailInBehandeling('b2');
  const uitkomst = await race(
    async c1 => { await c1.query('select public.uitnodigingsmail_klaar($1, $2, $3, null, false)', [id, 'aangenomen', bericht]); },
    async c2 => volg(c2.query('select public.uitnodigingsmail_bezorging($1, $2)', [bericht, 'bezorgd'])));
  const s = await bezorgStand(id, bericht);
  toets('melding tijdens het antwoord gemist', s.status !== 'bezorgd' || s.vroeg !== 0, uitkomst, { weigering: false });
});

// Review PR #54, R2: gelijktijdige claims van uitnodigingsmails (migratie 20261116120000). Twee rondes met een eigen
// token pakken nooit dezelfde rij (FOR UPDATE SKIP LOCKED in uitnodigingsmail_pak); twee aanroepen met hetzelfde token
// (een herhaling na een tijdslimiet) lopen na elkaar en geven dezelfde claim (het slot per token); een te late
// vastlegging of teruggave raakt nooit de claim van een andere ronde. Zonder seintje en zonder pg_cron, en alleen de
// eigen rijen zijn aan de beurt, zodat niets anders de rijen pakt.
const metClaimronde = async () => (await db.query(`select to_regprocedure('private.uitnodigingsmail_pak_ronde(integer,boolean,uuid)') is not null as er`)).rows[0].er;
async function claimMails(naam, n) {
  const sam = await account(`claim-${naam}`);
  const h = await huishouden(sam, `Claim ${naam}`);
  await db.query('alter table private.uitnodigingsmails disable trigger uitnodigingsmails_seintje');
  try {
    for (let i = 0; i < n; i++) await alsDoe(sam, 'select public.create_invite($1, null, $2, 7, $3)', [h, 'member', `claim-${naam}-${i}-${run}@test.invalid`]);
  } finally {
    await db.query('alter table private.uitnodigingsmails enable trigger uitnodigingsmails_seintje');
  }
  return (await db.query('select id from private.uitnodigingsmails where household_id = $1 order by id', [h])).rows.map(r => r.id);
}
// Alleen deze rijen aan de beurt (de andere wachtende tijdelijk een dag later), zonder de geplande ronde; daarna terug.
async function alleenDeze(ids, f) {
  const cron = (await db.query(`select to_regclass('cron.job') is not null as er`)).rows[0].er;
  const job = `(select jobid from cron.job where jobname = 'thuisplanner-uitnodigingsmails-versturen')`;
  if (cron) await db.query(`select cron.alter_job(job_id := ${job}, active := false)`);
  const later = (await db.query(`update private.uitnodigingsmails set volgende = volgende + interval '1 day'
    where status = 'wacht' and id <> all($1::uuid[]) returning id`, [ids])).rows.map(r => r.id);
  try { await f(); } finally {
    await db.query(`update private.uitnodigingsmails set volgende = volgende - interval '1 day' where id = any($1::uuid[])`, [later]);
    if (cron) await db.query(`select cron.alter_job(job_id := ${job}, active := true)`);
  }
}
const pakSql = 'select id from public.uitnodigingsmail_pak_ronde(50, $1, $2)';
const losAlles = async rondes => { for (const r of rondes) await db.query('select public.uitnodigingsmail_los($1, null)', [r]); };
// Tegenproef: een functie tijdelijk vervangen (met de oorspronkelijke definitie terug, ook bij een fout).
async function gesaboteerd(naam, vervang, f) {
  const def = (await db.query(`select pg_get_functiondef(p.oid) as d from pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.proname = $1`, [naam])).rows[0].d;
  const nieuw = vervang(def);
  assert.notEqual(nieuw, def, `tegenproef ${naam}: niets vervangen`);
  await db.query(nieuw);
  try { await f(); } finally { await db.query(def); }
}

test('R2 claimronde: twee rondes tegelijk (eigen tokens): de tweede pakt nooit een rij die de eerste nog vasthoudt', async t => {
  if (!(await metClaimronde())) return t.skip('claimronde-migratie niet aanwezig');
  const ids = await claimMails('twee', 6);
  const a = randomUUID(), b = randomUUID();
  await alleenDeze(ids, async () => {
    const meet = async () => {
      let r1 = [], r2 = [];
      const uitkomst = await race(
        async c1 => { r1 = (await c1.query(pakSql, [false, a])).rows.map(r => r.id); },
        async c2 => { const s = volg(c2.query(pakSql, [false, b])); s.p.then(x => { if (x.ok) r2 = x.r.rows.map(r => r.id); }); return s; });
      await wacht(50);
      const dubbel = r1.filter(id => r2.includes(id));
      return { uitkomst, r1, r2, dubbel };
    };
    if (TEGENPROEF) {
      // Zonder FOR UPDATE SKIP LOCKED pakt de tweede ronde dezelfde rijen opnieuw.
      await gesaboteerd('uitnodigingsmail_pak', d => d.replace(/for update of m skip locked/i, ''), async () => {
        const m = await meet();
        assert.ok(m.dubbel.length > 0, 'tegenproef: zonder SKIP LOCKED werd geen rij dubbel geclaimd; de test meet niets');
      });
    } else {
      const m = await meet();
      assert.deepEqual(m.dubbel, [], 'een rij door twee rondes geclaimd');
      for (const id of ids) assert.ok(m.r1.includes(id), 'de eerste ronde pakte niet al haar rijen');
      assert.equal(m.r2.filter(id => ids.includes(id)).length, 0);
      const st = (await db.query('select status, pogingen, ronde from private.uitnodigingsmails where id = any($1::uuid[])', [ids])).rows;
      assert.ok(st.every(r => r.status === 'bezig' && r.pogingen === 1 && r.ronde === a), JSON.stringify(st));
    }
    await losAlles([a, b]);
  });
});

test('R2 claimronde: twee aanroepen met hetzelfde token tegelijk (herhaling na een tijdslimiet): de tweede wacht en krijgt dezelfde claim', async t => {
  if (!(await metClaimronde())) return t.skip('claimronde-migratie niet aanwezig');
  const ids = await claimMails('token', 4);
  const tok = randomUUID();
  await alleenDeze(ids, async () => {
    const meet = async () => {
      let r1 = [], r2 = [];
      const uitkomst = await race(
        async c1 => { r1 = (await c1.query(pakSql, [false, tok])).rows.map(r => r.id); },
        async c2 => { const s = volg(c2.query(pakSql, [false, tok])); s.p.then(x => { if (x.ok) r2 = x.r.rows.map(r => r.id); }); return s; });
      await wacht(50);
      const gehouden = (await db.query(`select id from private.uitnodigingsmails where ronde = $1 and status = 'bezig'`, [tok])).rows.map(r => r.id);
      return { uitkomst, r1: [...r1].sort(), r2: [...r2].sort(), gehouden: gehouden.sort() };
    };
    if (TEGENPROEF) {
      // Zonder het slot per token ziet de herhaling de lopende claim niet en geeft ze een andere (lege) uitkomst.
      await gesaboteerd('uitnodigingsmail_pak_ronde', d => d.replace(/perform pg_advisory_xact_lock\([^;]*\);/i, ''), async () => {
        const m = await meet();
        assert.notDeepEqual(m.r2, m.gehouden, 'tegenproef: zonder slot gaf de herhaling toch de hele claim; de test meet niets');
      });
    } else {
      const m = await meet();
      assert.equal(m.uitkomst.toestand, 'wacht', 'de herhaling wachtte niet op de eerste aanroep');
      assert.deepEqual(m.r2, m.r1, 'de herhaling kreeg niet dezelfde claim');
      assert.deepEqual(m.gehouden, m.r1, 'het token houdt andere rijen dan de aanroeper kent');
      const st = (await db.query('select pogingen from private.uitnodigingsmails where id = any($1::uuid[])', [ids])).rows;
      assert.ok(st.every(r => r.pogingen === 1), 'een herhaling telde als nieuwe poging');
    }
    await losAlles([tok]);
  });
});

test('R2 claimronde: zes werkers tegelijk tot de wachtrij leeg is: elke rij precies één keer geclaimd', zonderTegenproef, async t => {
  if (!(await metClaimronde())) return t.skip('claimronde-migratie niet aanwezig');
  const ids = [...await claimMails('zes-a', 10), ...await claimMails('zes-b', 10)];
  const rondes = [];
  await alleenDeze(ids, async () => {
    const werker = async n => {
      const c = verbinding('kg-werker-' + n); await c.connect();
      const gepakt = [];
      try {
        for (;;) {
          const r = randomUUID(); rondes.push(r);
          const rij = (await c.query('select id from public.uitnodigingsmail_pak_ronde(2, false, $1)', [r])).rows.map(x => x.id);
          if (!rij.length) break;
          gepakt.push(...rij);
        }
      } finally { await c.end(); }
      return gepakt;
    };
    const alle = (await Promise.all([0, 1, 2, 3, 4, 5].map(werker))).flat().filter(id => ids.includes(id));
    assert.equal(alle.length, ids.length, `${alle.length} claims voor ${ids.length} rijen`);
    assert.equal(new Set(alle).size, ids.length, 'een rij door twee werkers geclaimd');
    const st = (await db.query('select status, pogingen from private.uitnodigingsmails where id = any($1::uuid[])', [ids])).rows;
    assert.ok(st.every(r => r.status === 'bezig' && r.pogingen === 1), JSON.stringify(st));
    await losAlles(rondes);
  });
});

test('R2 claimronde: na het verlopen van de claim pakt een andere ronde de rij; de te late vastlegging en teruggave van de eerste raken haar niet', zonderTegenproef, async t => {
  if (!(await metClaimronde())) return t.skip('claimronde-migratie niet aanwezig');
  const ids = await claimMails('termijn', 1);
  const a = randomUUID(), b = randomUUID();
  await alleenDeze(ids, async () => {
    assert.deepEqual((await db.query(pakSql, [true, a])).rows.map(r => r.id), ids);
    await db.query(`update private.uitnodigingsmails set bezig_tot = now() - interval '1 second' where id = $1`, [ids[0]]);
    // Een idempotente aanbieder: de verlopen claim gaat terug naar "wacht" (met wachttijd); nu meteen aan de beurt.
    await db.query('select public.uitnodigingsmail_pak_ronde(50, true, $1)', [randomUUID()]);
    await db.query(`update private.uitnodigingsmails set volgende = now() - interval '1 second' where id = $1`, [ids[0]]);
    assert.deepEqual((await db.query(pakSql, [true, b])).rows.map(r => r.id), ids);
    assert.equal((await db.query(`select public.uitnodigingsmail_klaar_ronde($1, $2, 'aangenomen', 'te-laat') r`, [ids[0], a])).rows[0].r, false);
    assert.equal((await db.query('select public.uitnodigingsmail_los($1, null) n', [a])).rows[0].n, 0);
    assert.deepEqual((await db.query('select status, ronde, pogingen from private.uitnodigingsmails where id = $1', [ids[0]])).rows[0],
      { status: 'bezig', ronde: b, pogingen: 2 });
    assert.equal((await db.query(`select public.uitnodigingsmail_klaar_ronde($1, $2, 'aangenomen', 'op-tijd') r`, [ids[0], b])).rows[0].r, true);
    assert.equal((await db.query('select status from private.uitnodigingsmails where id = $1', [ids[0]])).rows[0].status, 'aangenomen');
  });
});

// ============================== Herhalende taken (besluit 15) ==============================
// Zonder migratie 20261216120000 bestaat dit niet: dan overslaan, zoals bij de claimronde.
const metTaakreeksen = async () => (await db.query(`select to_regprocedure('public.set_task_occurrence(uuid,date,text,integer,date)') is not null as ok`)).rows[0].ok;
async function taakreeks(prefix) {
  const { sam, noa, h } = await huishoudenMetLeden(prefix);
  const reeks = randomUUID();
  await alsDoe(sam, `insert into public.tasks (id, household_id, title, due_date, recurrence_freq) values ($1, $2, 'Stofzuigen', '2026-12-04', 'weekly')`, [reeks, h]);
  return { sam, noa, h, reeks };
}
const zetKeer = (c, reeks, staat, versie = null) => c.query(`select public.set_task_occurrence($1, '2026-12-04', $2, $3, '2026-12-04')`, [reeks, staat, versie]);
const kerenVan = async reeks => (await db.query('select state, version from public.task_occurrences where task_id = $1', [reeks])).rows;

test('Herhalende taken: twee telefoons vinken dezelfde keer tegelijk af: één vinkje, geen fout', zonderTegenproef, async t => {
  if (!(await metTaakreeksen())) return t.skip('migratie voor herhalende taken niet aanwezig');
  const { sam, noa, reeks } = await taakreeks('t1');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await zetKeer(c1, reeks, 'done'); },
    async c2 => { await als(c2, noa); return volg(zetKeer(c2, reeks, 'done')); });
  assert.ok(!uitkomst.fout2, uitkomst.fout2?.message);
  assert.deepEqual(await kerenVan(reeks), [{ state: 'done', version: 1 }]);
});

test('Herhalende taken: de één zet een keer weer open terwijl de ander hem verwijdert: één wint, de ander krijgt een conflict', zonderTegenproef, async t => {
  if (!(await metTaakreeksen())) return t.skip('migratie voor herhalende taken niet aanwezig');
  const { sam, noa, reeks } = await taakreeks('t2');
  await alsDoe(sam, `select public.set_task_occurrence($1, '2026-12-04', 'done', null, '2026-12-04')`, [reeks]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await zetKeer(c1, reeks, 'open', 1); },
    async c2 => { await als(c2, noa); return volg(zetKeer(c2, reeks, 'skipped', 1)); });
  assert.equal(uitkomst.fout2?.code, 'PT409');
  assert.deepEqual(await kerenVan(reeks), [{ state: 'open', version: 2 }]);
});

test('Herhalende taken: "alleen deze" tegelijk op twee telefoons: er komt één losse taak', zonderTegenproef, async t => {
  if (!(await metTaakreeksen())) return t.skip('migratie voor herhalende taken niet aanwezig');
  const { sam, noa, reeks } = await taakreeks('t3');
  const los = (c, titel) => c.query(`select public.edit_task_occurrence($1, '2026-12-04', $2, null, $3, '2026-12-05', null)`, [reeks, randomUUID(), titel]);
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await los(c1, 'Van Sam'); },
    async c2 => { await als(c2, noa); return volg(los(c2, 'Van Noa')); });
  assert.ok(uitkomst.fout2, 'de tweede krijgt een melding');
  assert.deepEqual((await db.query('select title from public.tasks where series_task_id = $1', [reeks])).rows, [{ title: 'Van Sam' }]);
});

test('Herhalende taken: afvinken terwijl de reeks wordt verwijderd: geen vinkje op een verwijderde reeks', zonderTegenproef, async t => {
  if (!(await metTaakreeksen())) return t.skip('migratie voor herhalende taken niet aanwezig');
  const { sam, noa, reeks } = await taakreeks('t4');
  const uitkomst = await race(
    async c1 => { await als(c1, sam); await c1.query('update public.tasks set deleted_at = now() where id = $1', [reeks]); },
    async c2 => { await als(c2, noa); return volg(zetKeer(c2, reeks, 'done')); });
  assert.ok(uitkomst.fout2, 'de tweede krijgt een melding');
  assert.deepEqual(await kerenVan(reeks), []);
});
