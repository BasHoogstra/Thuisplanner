// beta-afronden.mjs en beta-verhuizen.mjs van begin tot eind, op een eigen, losse lokale stack (beta-vervolg.sh). Dit script
// wist de database: het weigert zonder EIGEN_STACK=1. "De bèta" is de stack zelf (database, opslag en functies echt);
// "staging" is een kopie van de database op dezelfde server, die de server zelf op alleen-lezen zet. De beheer-API en de
// nacontrole zijn nagebootst: die bestaan alleen online. Alle gegevens zijn verzonnen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test, before, after } from 'node:test';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import * as afronden from '../../staging/beta-afronden.mjs';
import * as verhuizen from '../../staging/beta-verhuizen.mjs';
import { maakUit, Stop } from '../../staging/beta-inrichten.mjs';
import { leegFoutenVanProject, leesExport } from '../../staging/export.mjs';
import { databaseOpties, leesOmgevingen } from '../../staging/verbinding-controle.mjs';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL, DB_CONTAINER, WERKMAP, EIGEN_STACK } = process.env;
if (EIGEN_STACK !== '1') throw new Error('alleen via beta-vervolg.sh (eigen stack)');
for (const u of [API_URL, DB_URL]) if (!/\/\/([^@/]*@)?127\.0\.0\.1:/.test(u)) throw new Error('alleen een lokale stack');

const BETA = 'bbbbbbbbbbbbbbbbbbbb', O = leesOmgevingen(), STAGING = O.staging.supabaseRef;
const OMGEVINGEN = { ...O, beta: { ...O.beta, supabaseRef: BETA } };
const GEMAAKT = new Date(Date.now() - 3600 * 1000).toISOString(), OUD = '2026-11-01T10:00:00Z';
const TOKEN = 'sbp_' + 'a1'.repeat(20), WW = 'ww-beta-verzonnen', WWS = 'ww-staging-verzonnen';
// KG_PEPPER hoeft hier niet die van de functies te zijn: er zijn geen echte codes.
const PEPPER = Buffer.alloc(32, 7).toString('base64');
const ADRESSEN = ['test1@test.invalid', 'test2@test.invalid', 'genodigde@test.invalid'];
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const opties = { auth: { persistSession: false, autoRefreshToken: false } };
const ok = ({ data, error }) => { assert.ifError(error); return data; };
const kopieUrl = DB_URL.replace(/\/postgres$/, '/stagingkopie');
const map = naam => path.join(WERKMAP, naam);
const stagingBestanden = new Map();
const inContainer = opdracht => execFileSync('docker', ['exec', DB_CONTAINER, 'bash', '-c', opdracht]);
let db, kopie, stagingVoor, regels = [], verzoeken = [];

const verbind = async url => { const c = new pg.Client({ connectionString: url }); await c.connect(); return c; };
const n = async (c, sql, p) => (await c.query(sql, p)).rows[0].n;
const accounts = () => n(db, 'select count(*)::int as n from auth.users');
const somVan = async c => createHash('sha256').update(JSON.stringify((await leesExport(c)).tabellen)).digest('hex');

function maakCtx(o = {}) {
  regels = []; verzoeken = [];
  const u = maakUit(t => regels.push(t));
  u.geheim(TOKEN, WW, WWS, PEPPER);
  const ctx = { ...u, omgevingen: OMGEVINGEN, projecten: [], wachtMs: 30000, nacontrole: async () => { regels.push('(nacontrole nagebootst)'); },
    verbind: async (url, ww) => {
      const staging = url.includes(`postgres.${STAGING}@`);
      assert.equal(ww, staging ? WWS : WW, 'het wachtwoord van het andere project');
      assert.equal(new pg.Client(databaseOpties(url, ww, 'proef')).password, ww, 'node-postgres krijgt het wachtwoord, ook zonder PGPASSWORD');
      return verbind(staging ? kopieUrl : DB_URL);
    },
    haal: async (url, init = {}) => {
      const methode = init.method ?? 'GET', u2 = new URL(url);
      verzoeken.push(`${methode} ${url}`);
      const af = o.kapot?.(methode, url);
      if (af) return af;
      if (u2.hostname === 'api.supabase.com') {
        assert.equal(methode, 'GET', 'de beheer-API wordt alleen gelezen');
        const [, ref, rest] = u2.pathname.match(/^\/v1\/projects\/([a-z]{20})(.*)$/);
        assert.ok([BETA, STAGING].includes(ref));
        if (rest === '') return Response.json({ ref, name: ref === BETA ? 'beta' : 'staging', region: 'eu-central-1', status: 'ACTIVE_HEALTHY', created_at: GEMAAKT });
        if (rest === '/api-keys') return Response.json([{ type: 'publishable', name: 'default', api_key: ANON_KEY }, { type: 'secret', name: 'default', api_key: SERVICE_ROLE_KEY }]);
        if (rest === '/config/database/pooler') return Response.json([{ database_type: 'PRIMARY', db_host: 'aws-1-eu-central-1.pooler.supabase.com' }]);
      }
      if (u2.hostname === `${STAGING}.supabase.co`) {
        assert.equal(methode, 'GET', 'staging wordt nooit beschreven');
        return new Response(stagingBestanden.get(u2.pathname.split('/documenten/')[1]));
      }
      assert.equal(u2.hostname, `${BETA}.supabase.co`);
      return fetch(API_URL + u2.pathname, init);
    }, ...o.ctx };
  return ctx;
}
/** Draait een opdracht zoals het hoofdprogramma; geeft de foutmelding of null, en sluit de verbindingen. */
async function draai(werk, invoer, o) {
  const ctx = maakCtx(o);
  let fout = null;
  try { await werk(ctx, invoer); } catch (e) { if (!(e instanceof Stop)) { if (!o?.elkeFout) throw e; } fout = e.message; }
  for (const p of ctx.projecten) await p.db.end();
  for (const g of [TOKEN, WW, WWS, PEPPER, SERVICE_ROLE_KEY]) assert.ok(!(regels.join('\n') + fout).includes(g), 'een geheim in de uitvoer');
  assert.doesNotMatch(regels.join('\n') + fout, /[^\s@…(]{2,}@[a-z0-9-]+\.[a-z]+/i, 'een volledig e-mailadres in de uitvoer');
  assert.doesNotMatch(regels.join('\n') + fout, /Testgezin|Tweede gezin/, 'een huishoudnaam in de uitvoer');
  return fout;
}
const af = (o = {}) => ({ ref: BETA, token: TOKEN, wachtwoord: WW, pepper: PEPPER, adressen: ADRESSEN, map: map('backup-' + randomUUID().slice(0, 6)), bevestiging: `verwijder testaccounts beta ${BETA}`, ...o });
const ver = (o = {}) => ({ ref: BETA, token: TOKEN, wwStaging: WWS, wwBeta: WW, map: map('staging-' + randomUUID().slice(0, 6)), bevestiging: `verhuis staging naar beta ${BETA}`, ...o });

before(async () => {
  db = await verbind(DB_URL);
  assert.deepEqual(await leegFoutenVanProject(db), [], 'de stack moet leeg beginnen');
  const admin = createClient(API_URL, SERVICE_ROLE_KEY, opties), wachtwoord = 'Test-' + randomUUID();
  const account = async email => {
    ok(await admin.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true }));
    const c = createClient(API_URL, ANON_KEY, opties);
    ok(await c.auth.signInWithPassword({ email, password: wachtwoord }));
    return c;
  };
  const a = await account(ADRESSEN[0]), b = await account(ADRESSEN[1]);
  const h = ok(await a.rpc('create_household', { p_name: 'Testgezin', p_display_name: 'Test Een' }));
  ok(await b.rpc('accept_invite', { p_token: ok(await a.rpc('create_invite', { p_household: h })), p_display_name: 'Test Twee' }));
  ok(await b.rpc('create_household', { p_name: 'Tweede gezin', p_display_name: 'Test Twee' }));
  ok(await a.rpc('create_invite', { p_household: h, p_member: null, p_role: 'member', p_days: 7, p_email: ADRESSEN[2] }));
  const lid = ok(await a.rpc('my_memberships')).find(m => m.household_id === h).member_id;
  await db.query(`insert into public.tasks (household_id, title) values ($1, 'Verzonnen taak ☀')`, [h]);
  await db.query(`insert into public.events (household_id, owner_member_id, visibility, start_date) values ($1, $2, 'private', current_date)`, [h, lid]);
  for (const zicht of ['household', 'private']) {
    const doc = randomUUID(), pad = `${h}/${doc}/origineel`;
    ok(await a.from('documents').insert({ id: doc, household_id: h, title: 'Factuur', kind: 'factuur', owner_member_id: lid, mime: 'application/pdf', size_bytes: PDF.length, visibility: zicht }));
    ok(await a.storage.from('documenten').upload(pad, PDF, { contentType: 'application/pdf' }));
    const { data: { session } } = await a.auth.getSession();
    const r = await fetch(`${API_URL}/functions/v1/bevestig-upload`, { method: 'POST', headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ document_id: doc }) });
    assert.equal(r.status, 200);
    stagingBestanden.set(pad, PDF);
  }
  await db.query('insert into private.testers (email) values ($1)', [ADRESSEN[0]]);
  await db.query(`insert into private.k1_webhooks (id_hash) values (repeat('a', 64))`);
  // De kopie die "staging" speelt. pg_cron kan niet in een tweede database: die meldingen tellen niet; de vorm wordt hieronder getoetst.
  inContainer('psql -q -U supabase_admin -h 127.0.0.1 postgres -c "create database stagingkopie" && pg_dump -U supabase_admin -h 127.0.0.1 postgres | psql -q -U supabase_admin -h 127.0.0.1 stagingkopie >/dev/null 2>&1; true');
  kopie = await verbind(kopieUrl);
  await kopie.query('set session_replication_role = replica');
  await kopie.query('update auth.users set created_at = $1', [OUD]);
  await kopie.query(`update private.instellingen set wachtwoordsessies_toegestaan = false`);
  await kopie.query(`update private.uitnodigingsmails set status = 'wacht'`);
});
after(async () => { await kopie?.end(); await db?.end(); });

test('afronden: verkeerd doel, vreemd adres, verhuisde gegevens of geen bevestiging: niets verwijderd, geen back-up', async () => {
  assert.match(await draai(afronden.uitvoeren, af({ ref: STAGING, bevestiging: `verwijder testaccounts beta ${STAGING}` })), /staging/);
  assert.equal(verzoeken.length, 0);
  assert.match(await draai(afronden.uitvoeren, af({ bevestiging: 'ja' })), /geen bevestiging/);
  for (const weg of ADRESSEN) {
    const i = af({ adressen: ADRESSEN.filter(a => a !== weg) });
    assert.match(await draai(afronden.uitvoeren, i), /staat niet in je lijst/, weg);
    assert.ok(!existsSync(i.map));
  }
  const { rows } = await db.query('select id, created_at from auth.users');
  await db.query('update auth.users set created_at = $1 where id = $2', [OUD, rows[0].id]);
  assert.match(await draai(afronden.uitvoeren, af()), /ouder is dan het bètaproject/);
  await db.query('update auth.users set created_at = $1 where id = $2', [rows[0].created_at, rows[0].id]);
  assert.equal(await accounts(), 2);
  assert.equal(await n(db, 'select count(*)::int as n from public.households'), 2);
});

test('afronden: de proefstand leest alleen', async () => {
  const voor = await somVan(db), i = af();
  assert.equal(await draai(afronden.maakPlan, i), null);
  assert.equal(await somVan(db), voor);
  assert.ok(!existsSync(i.map));
  assert.match(regels.join('\n'), /huishouden \d+: 2 lid.*2 bestand/);
});

test('afronden: halverwege gestopt (opruimen van bestanden lukt niet), daarna opnieuw: alles weg en leeg', async () => {
  const { rows: [v] } = await db.query(`select id, decrypted_secret as w from vault.decrypted_secrets where name = 'thuisplanner_wachtrij_geheim'`);
  await db.query('select vault.update_secret($1, $2)', [v.id, 'x'.repeat(64)]);
  const i = af();
  const fout = await draai(afronden.uitvoeren, i, { ctx: { wachtMs: 2000 } });
  assert.match(fout, /nog 2 bestand/);
  assert.match(fout, /WEL gedaan: back-up.*\n- NIET of maar deels gedaan: testaccounts.*\n- NIET gedaan: de bèta is leeg/);
  assert.match(fout, /hersteltoets\.sh "[^"]+" [0-9a-f]{64}/, 'het commando voor de herstelproef, ook bij een stop');
  assert.ok(existsSync(path.join(i.map, 'manifest.json')), 'de back-up blijft staan');
  assert.equal(await accounts(), 2, 'de accounts staan er nog');
  await db.query('select vault.update_secret($1, $2)', [v.id, v.w]);
  writeFileSync(map('backup.txt'), `${i.map}\n${createHash('sha256').update(readFileSync(path.join(i.map, 'manifest.json'))).digest('hex')}\n`);

  assert.match(await draai(afronden.uitvoeren, i), /niet leeg/, 'een back-up wordt nooit overschreven');
  assert.equal(await draai(afronden.uitvoeren, af()), null);
  assert.match(regels.join('\n'), /klaar voor de verhuizing[\s\S]*hersteltoets\.sh/);
  assert.equal(await accounts(), 0);
  assert.deepEqual(await leegFoutenVanProject(db), []);
  // Nog eens, op een lege bèta: geen back-up, wel de bewijzen.
  const nog = af();
  assert.equal(await draai(afronden.uitvoeren, nog), null);
  assert.ok(!existsSync(nog.map));
});

test('verhuizen: verkeerd doel, wachtende mail, een bèta die niet leeg is of geen bevestiging: geweigerd zonder te schrijven', async () => {
  assert.match(await draai(verhuizen.uitvoeren, ver()), /wachten nog 1 uitnodigingsmail/);
  await kopie.query(`update private.uitnodigingsmails set status = 'bezorgd'`);
  inContainer('psql -q -U supabase_admin -h 127.0.0.1 postgres -c "alter database stagingkopie set default_transaction_read_only = on"');   // vanaf hier weigert de server elke schrijfactie
  const alleenLezen = await verbind(kopieUrl);
  await assert.rejects(alleenLezen.query('delete from public.tasks'), /read-only transaction/);
  await alleenLezen.end();
  stagingVoor = await somVan(kopie);
  assert.match(await draai(verhuizen.uitvoeren, ver({ ref: STAGING, bevestiging: `verhuis staging naar beta ${STAGING}` })), /staging/);
  assert.equal(verzoeken.length, 0);
  assert.match(await draai(verhuizen.uitvoeren, ver({ bevestiging: '' })), /geen bevestiging/);
  await db.query(`insert into private.testers (email) values ('ander@test.invalid')`);
  const i = ver();
  assert.match(await draai(verhuizen.uitvoeren, i), /niet leeg[\s\S]*private\.testers/);
  assert.ok(!existsSync(i.map));
  await db.query('delete from private.testers');
  // Een bezorgmelding van staging op de webhook van de bèta (één Lettermint-project) houdt de verhuizing niet tegen.
  await db.query(`insert into private.uitnodigingsmail_vroege_meldingen (bericht_id, uitkomst) values ('melding-van-staging', 'bezorgd')`);
  assert.equal(await draai(verhuizen.maakPlan, i), null, 'de proefstand');
  assert.ok(!existsSync(i.map));
  assert.deepEqual(await leegFoutenVanProject(db), []);
});

test('verhuizen: een verschil in de proef wordt teruggedraaid', async () => {
  // Een trigger die ook in replica-modus een taak verandert: de rijen wijken dan af van de export.
  await db.query(`create schema proefstoring; create function proefstoring.f() returns trigger language plpgsql as $$ begin new.title := 'anders'; return new; end $$;
    create trigger proefstoring before insert on public.tasks for each row execute function proefstoring.f(); alter table public.tasks enable always trigger proefstoring`);
  const i = ver();
  assert.match(await draai(verhuizen.uitvoeren, i), /verschillen in de proef[\s\S]*public\.tasks: inhoud wijkt af[\s\S]*WEL gedaan: export/);
  assert.deepEqual(await leegFoutenVanProject(db), []);
  assert.throws(() => verhuizen.verwijderExport(maakCtx(), { map: i.map, bevestiging: `verwijder export ${path.basename(i.map)}` }), /geen geslaagde vergelijking/);
  assert.ok(existsSync(i.map));
  await db.query('drop trigger proefstoring on public.tasks; drop schema proefstoring cascade');

  // Dezelfde export nog eens: mag, tenzij er op staging intussen iets is veranderd (uitgang 3: het script maakt een verse).
  assert.equal(await draai(verhuizen.maakPlan, i), null);
  assert.match(regels.join('\n'), /bestaande export hergebruikt/);
  await kopie.query(`update public.tasks set title = 'na de export'`);
  const ctx = maakCtx();
  await assert.rejects(verhuizen.uitvoeren(ctx, i), e => e instanceof Stop && e.uitgang === 3 && /staging is gewijzigd sinds deze export[\s\S]*public\.tasks/.test(e.message));
  for (const p of ctx.projecten) await p.db.end();
  await kopie.query(`update public.tasks set title = 'Verzonnen taak ☀'`);
  assert.deepEqual(await leegFoutenVanProject(db), []);
});

test('verhuizen: halverwege gestopt, hervat met dezelfde export, gelijk; dan pas mag de export weg; staging ongewijzigd', async () => {
  const i = ver();
  const fout = await draai(verhuizen.uitvoeren, i, { elkeFout: true, kapot: (m, u) => (m === 'POST' && u.includes('/storage/') ? new Response('stuk', { status: 500 }) : null) });
  assert.match(fout, /NIET of maar deels gedaan: de bestanden terugzetten/);
  assert.match(fout, /de export blijft staan/);
  assert.equal(await accounts(), 2, 'de rijen staan er');

  // Een ander bestand terug dan verstuurd: de vergelijking ziet het. De export blijft, zonder bewijs.
  let gelezen = 0;
  const anders = await draai(verhuizen.uitvoeren, i, { kapot: (m, u) => (m === 'GET' && u.includes(`${BETA}.supabase.co/storage/`) && ++gelezen > 2 ? new Response('iets anders') : null) });
  assert.match(anders, /bestanden zijn niet gelijk/);
  assert.ok(!existsSync(i.map + '.vergeleken.json'));

  // Staan de rijen er al, dan wordt een latere wijziging op staging gemeld; de bèta wordt niet overschreven.
  await kopie.query(`update public.tasks set title = 'na de export'`);
  assert.equal(await draai(verhuizen.maakPlan, i), null);
  assert.match(regels.join('\n'), /LET OP: staging is gewijzigd sinds deze export, en dat gaat niet mee: public\.tasks/);
  await kopie.query(`update public.tasks set title = 'Verzonnen taak ☀'`);

  assert.equal(await draai(verhuizen.uitvoeren, i), null);
  assert.match(regels.join('\n'), /bestaande export hergebruikt[\s\S]*VERHUISD en gelijk/);
  assert.equal(await n(db, `select count(*)::int as n from private.uitnodigingsmail_vroege_meldingen where bericht_id = 'melding-van-staging'`), 0);
  assert.equal(await n(db, `select count(*)::int as n from storage.objects where bucket_id = 'documenten'`), 2);
  assert.equal(await somVan(kopie), stagingVoor, 'staging is gewijzigd');

  // Afronden na de verhuizing: dat zijn nu echte gegevens, ook al staan de adressen in de lijst.
  assert.match(await draai(afronden.uitvoeren, af()), /ouder is dan het bètaproject/);
  assert.equal(await accounts(), 2);

  // Een gewijzigde bèta wordt nooit overschreven.
  await db.query(`update public.tasks set title = 'later gewijzigd'`);
  assert.match(await draai(verhuizen.uitvoeren, i), /niet leeg en niet gelijk/);
  assert.equal(await n(db, `select count(*)::int as n from public.tasks where title = 'later gewijzigd'`), 1);

  const naam = `verwijder export ${path.basename(i.map)}`;
  assert.throws(() => verhuizen.verwijderExport(maakCtx(), { map: i.map, bevestiging: 'ja' }), /geen bevestiging/);
  assert.ok(existsSync(i.map));
  verhuizen.verwijderExport(maakCtx(), { map: i.map, bevestiging: naam });
  assert.ok(!existsSync(i.map) && !existsSync(i.map + '.vergeleken.json'));
});
