// Thuisplanner F-2: online terugzetten in het bètaproject (staging/export.mjs, herstel-online). Zonder database en zonder
// netwerk: de controles zijn zuivere functies, de transactie draait tegen een nagebootste client, en de opdracht zelf
// moet weigeren vóór er verbinding is (pg staat hier niet eens klaar). De Huisplan-kenmerken komen uit de Huisplan-README.
//   node --experimental-strip-types --test thuisplanner/supabase/tests/functies/herstel-online.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  bevestigingFouten, doelLeegFouten, herstelExport, kenmerkUitDbUrl, migratieFouten, onlineDoelFouten, opslagUrlFouten,
  proefFouten, schrijfExport, SEED_TABELLEN,
} from '../../staging/export.mjs';
import { leegFouten } from '../../staging/verbinding-controle.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const EXPORT = path.join(HIER, '../../staging/export.mjs');
const O = JSON.parse(readFileSync(path.join(HIER, '../../../omgevingen.json'), 'utf8'));
const STAGING = O.staging.supabaseRef;
const HUISPLAN = [...readFileSync(path.join(HIER, '../../../../supabase/README.md'), 'utf8').matchAll(/`([a-z]{20})`/g)].map(m => m[1]);
// Verzonnen kenmerken (bij geen enkele omgeving), en een omgevingen-variant waarin de bèta er een heeft.
const BETA = 'b'.repeat(20), ANDER = 'q'.repeat(20);
const MET_BETA = { ...O, beta: { ...O.beta, supabaseRef: BETA } };
// Een verzonnen bètakenmerk wordt altijd geweigerd: zolang er geen kenmerk vastligt, en daarna omdat het afwijkt.
const NIET_BETA = O.beta.supabaseRef ? /wijkt af van het kenmerk van beta/ : /Voor beta staat nog geen projectkenmerk/;
const WW = ['test', 'wachtwoord'].join('-');
const pooler = ref => `postgresql://postgres.${ref}@aws-1-eu-central-1.pooler.supabase.com:5432/postgres`;
const direct = ref => `postgresql://postgres@db.${ref}.supabase.co:5432/postgres`;

const tmp = mkdtempSync(path.join(os.tmpdir(), 'thuisplanner-herstel-online-test-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

test('kenmerk uit DB_URL: directe host of pooler-gebruiker; een andere vorm geeft null', () => {
  assert.deepEqual(kenmerkUitDbUrl(direct(BETA)), { ref: BETA, vorm: 'direct' });
  assert.deepEqual(kenmerkUitDbUrl(pooler(BETA)), { ref: BETA, vorm: 'pooler' });
  for (const u of ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', `postgresql://admin@db.${BETA}.supabase.co:5432/postgres`,
    `postgresql://postgres.${BETA}@pooler.voorbeeld.nl:5432/postgres`, `postgresql://postgres@db.${BETA}.supabase.co.voorbeeld.nl:5432/postgres`,
    `mysql://postgres@db.${BETA}.supabase.co:5432/postgres`, `https://${BETA}.supabase.co`, 'geen url', '', undefined]) {
    assert.equal(kenmerkUitDbUrl(u), null, String(u));
  }
});

test('met de echte omgevingen.json (met of zonder bètakenmerk): een verzonnen bètakenmerk geweigerd', () => {
  for (const u of [pooler(BETA), direct(BETA)]) assert.match(onlineDoelFouten(u, WW).fouten.join(), NIET_BETA);
});

test('straks (met een bètakenmerk): alleen dat project, beide vormen', () => {
  for (const u of [pooler(BETA), direct(BETA)]) assert.deepEqual(onlineDoelFouten(u, WW, { omgevingen: MET_BETA }), { ref: BETA, fouten: [] }, u);
  assert.deepEqual(onlineDoelFouten(pooler(BETA), WW, { omgevingen: MET_BETA, verwacht: BETA }).fouten, []);
});

test('weigering: het stagingkenmerk, nu en straks', () => {
  for (const om of [undefined, MET_BETA]) {
    for (const u of [pooler(STAGING), direct(STAGING)]) assert.match(onlineDoelFouten(u, WW, { omgevingen: om }).fouten.join(), /hoort bij de omgeving staging/);
  }
});

test('weigering: een Huisplan-project', () => {
  assert.ok(HUISPLAN.length > 0);
  for (const r of HUISPLAN) for (const u of [pooler(r), direct(r)]) assert.match(onlineDoelFouten(u, WW, { omgevingen: MET_BETA }).fouten.join(), /Huisplan/);
});

test('weigering: een ander kenmerk, een onbekende vorm, een wachtwoord in de URL, geen wachtwoord, of een afwijkende -Ref', () => {
  assert.match(onlineDoelFouten(pooler(ANDER), WW, { omgevingen: MET_BETA }).fouten.join(), /wijkt af van het kenmerk van beta/);
  assert.match(onlineDoelFouten('postgresql://postgres:postgres@127.0.0.1:54322/postgres', WW, { omgevingen: MET_BETA }).fouten.join(), /onbekende vorm/);
  assert.match(onlineDoelFouten(`postgresql://postgres.${BETA}:${WW}@aws-1-eu-central-1.pooler.supabase.com:5432/postgres`, WW, { omgevingen: MET_BETA }).fouten.join(), /wachtwoord in/);
  assert.match(onlineDoelFouten(`postgresql://postgres:${WW}@db.${BETA}.supabase.co:5432/postgres`, WW, { omgevingen: MET_BETA }).fouten.join(), /wachtwoord in DB_URL/);
  assert.match(onlineDoelFouten(pooler(BETA), '', { omgevingen: MET_BETA }).fouten.join(), /PGPASSWORD/);
  assert.match(onlineDoelFouten(direct(BETA), '', { omgevingen: MET_BETA }).fouten.join(), /PGPASSWORD/);
  assert.match(onlineDoelFouten(pooler(BETA).replace(':5432', ':6543'), WW, { omgevingen: MET_BETA }).fouten.join(), /6543/);
  assert.match(onlineDoelFouten(direct(BETA) + '?sslmode=disable', WW, { omgevingen: MET_BETA }).fouten.join(), /extra parameters/);
  assert.match(onlineDoelFouten(pooler(BETA), WW, { omgevingen: MET_BETA, verwacht: ANDER }).fouten.join(), /KG_REF/);
});

test('OPSLAG_URL online: precies https://<bèta-kenmerk>.supabase.co; lokaal ongewijzigd', () => {
  assert.deepEqual(opslagUrlFouten(`https://${BETA}.supabase.co`, { online: true, omgevingen: MET_BETA }), []);
  assert.match(opslagUrlFouten(`https://${BETA}.supabase.co`, { online: true }).join(), NIET_BETA);
  assert.match(opslagUrlFouten(`https://${STAGING}.supabase.co`, { online: true, omgevingen: MET_BETA }).join(), /hoort bij de omgeving staging/);
  for (const r of HUISPLAN) assert.match(opslagUrlFouten(`https://${r}.supabase.co`, { online: true, omgevingen: MET_BETA }).join(), /Huisplan/);
  for (const u of [`http://${BETA}.supabase.co`, `https://${BETA}.supabase.co/storage/v1`, `https://${BETA}.supabase.co.voorbeeld.nl`, 'http://127.0.0.1:54321', '', undefined]) {
    assert.match(opslagUrlFouten(u, { online: true, omgevingen: MET_BETA }).join(), /precies https/, String(u));
  }
  assert.match(opslagUrlFouten(`https://${BETA}.supabase.co`, { online: true, omgevingen: MET_BETA, verwacht: ANDER }).join(), /KG_REF/);
  assert.deepEqual(opslagUrlFouten('http://127.0.0.1:54321'), []);
  assert.match(opslagUrlFouten(`https://${BETA}.supabase.co`).join(), /op deze computer/);
});

test('weigering: een verschil in migraties', () => {
  const m = { migraties: ['20261009120000', '20261010120000'] };
  assert.deepEqual(migratieFouten(['20261009120000', '20261010120000'], m, 'online'), []);
  for (const v of [['20261009120000'], ['20261009120000', '20261010120000', '20261011120000'], ['20261010120000', '20261009120000'], []]) {
    assert.match(migratieFouten(v, m, 'online').join(), /online migraties .* zijn niet die van de export/, JSON.stringify(v));
  }
  assert.ok(migratieFouten([], {}).length);
});

const MANIFEST = { tabellen: ['auth.users', 'auth.identities', 'private.instellingen', 'private.k1_grenzen', 'public.households'].map(naam => ({ naam })) };
const leeg = { 'auth.users': 0, 'auth.identities': 0, 'private.instellingen': 1, 'private.k1_grenzen': 0, 'public.households': 0, 'storage.objects': 0 };

test('weigering: een doel dat niet leeg is (alleen de instellingenrij van de migraties mag er staan)', () => {
  assert.deepEqual(doelLeegFouten(leeg, MANIFEST), []);
  for (const [naam, n, tekst] of [['public.households', 1, /public\.households: 1/], ['auth.users', 3, /auth\.users: 3/], ['auth.identities', 1, /auth\.identities/],
    ['private.instellingen', 2, /private\.instellingen: 2/], ['storage.objects', 1, /storage\.objects: 1/], ['public.households', undefined, /niet geteld/]]) {
    assert.match(doelLeegFouten({ ...leeg, [naam]: n }, MANIFEST).join(), tekst, `${naam}=${n}`);
  }
  // Zonder auth-tabellen in de export kan de controle niet volledig zijn: geweigerd.
  // Een bezorgmelding van staging (één gedeeld Lettermint-project) telt niet; niet geteld of een andere tabel wel.
  const vroeg = 'private.uitnodigingsmail_vroege_meldingen', met = { tabellen: [...MANIFEST.tabellen.filter(t => t.naam !== vroeg), { naam: vroeg }] };
  assert.deepEqual(doelLeegFouten({ ...leeg, [vroeg]: 3 }, met), []);
  assert.match(doelLeegFouten({ ...leeg, [vroeg]: undefined }, met).join(), /vroege_meldingen: niet geteld/);
  assert.match(doelLeegFouten(leeg, { tabellen: MANIFEST.tabellen.filter(t => t.naam !== 'auth.users') }).join(), /auth\.users staat niet in de export/);
});

test('de instellingentabellen: precies de tabellen die de migraties zelf vullen', () => {
  const map = path.join(HIER, '../../migrations');
  const gevuld = new Set();
  for (const f of readdirSync(map).filter(f => f.endsWith('.sql'))) {
    for (const m of readFileSync(path.join(map, f), 'utf8').matchAll(/^insert into (private|public)\.([a-z0-9_]+)/gm)) gevuld.add(`${m[1]}.${m[2]}`);
  }
  assert.deepEqual([...gevuld].sort(), [...SEED_TABELLEN].sort());
});

test('weigering: een ontbrekende of verkeerde bevestiging', () => {
  assert.deepEqual(bevestigingFouten(`herstel beta ${BETA}`, BETA), []);
  assert.deepEqual(bevestigingFouten(`herstel beta ${BETA}\r\n`, BETA), []);
  for (const a of ['', undefined, 'ja', `herstel beta ${ANDER}`, `herstel staging ${BETA}`, `HERSTEL BETA ${BETA}`, `push beta ${BETA}`, `herstel beta ${BETA} nu`]) {
    assert.match(bevestigingFouten(a, BETA).join(), /geen bevestiging/, String(a));
  }
  assert.match(bevestigingFouten(`herstel beta ${BETA}`, null).join(), /geen kenmerk/);
});

/** Een kleine, verzonnen export (geen persoonsgegevens) in een tijdelijke map. */
function maakExport(naam, { bestanden = [] } = {}) {
  const map = path.join(tmp, naam);
  const tabellen = ['auth.users', 'auth.identities', 'private.instellingen', 'public.households'].map(t => ({ naam: t, kolommen: ['id'], rijenTekst: '[]', aantal: 0 }));
  tabellen[3] = { ...tabellen[3], rijenTekst: '[{"id":"00000000-0000-4000-8000-000000000001"}]', aantal: 1 };
  const exp = { versie: '17', moment: new Date(0).toISOString(), versies: ['20261009120000'], schema: { tellingen: [{ schema: 'public', relaties: 1 }], kolommen: [] }, tabellen, bestanden };
  if (bestanden.length) exp.bestandenInhoud = new Map(bestanden.map(b => [b.pad, Buffer.alloc(b.grootte)]));
  schrijfExport(map, exp, { omgeving: 'test' });
  return map;
}

test('in de transactie: weigert de controle, dan geen enkel delete of insert, en een rollback', async () => {
  const map = maakExport('transactie');
  const gezien = [];
  const client = { query: async sql => {
    gezien.push(sql.trim().split(/\s+/).slice(0, 2).join(' '));
    if (/schema_migrations/.test(sql)) return { rows: [{ version: '20261009120000' }] };
    if (/as relaties/.test(sql)) return { rows: [{ schema: 'public', relaties: 1 }] };
    if (/string_agg/.test(sql)) return { rows: [] };
    return { rows: [] };
  } };
  const weigerend = async () => { gezien.push('controle'); return ['public.households: 1 rij(en) in het doel; het doel moet leeg zijn']; };
  await assert.rejects(herstelExport(client, map, [], { controle: weigerend, waar: 'online' }), /geweigerd in de transactie, er is niets geschreven/);
  assert.ok(!gezien.some(s => /^(delete|insert)/i.test(s)), gezien.join(' | '));
  // Volgorde: replica en de wachttijd voor een slot, dan de doeltabellen vergrendelen, en pas dan de controle op een leeg doel
  // (review Codex #120: anders kan er tussen controle en delete een rij bijkomen).
  assert.deepEqual(gezien.filter(s => /^(begin|set|lock|controle|rollback|commit)/.test(s)), ['begin', 'set local', 'set local', 'lock table', 'controle', 'rollback']);
  // Een ander migratieverschil stopt nog vóór de transactie.
  gezien.length = 0;
  client.query = async sql => { gezien.push(sql); return { rows: /schema_migrations/.test(sql) ? [{ version: '20261010120000' }] : [] }; };
  await assert.rejects(herstelExport(client, map, [], { controle: weigerend, waar: 'online' }), /online migraties/);
  assert.equal(gezien.length, 1);
});

test('de opdracht zelf: geweigerd vóór er verbinding is (staging, Huisplan, bèta zonder kenmerk, onbekende vorm, opslag)', () => {
  const map = maakExport('opdracht');
  const draai = (opdracht, env) => spawnSync(process.execPath, [EXPORT, opdracht, map], { encoding: 'utf8', input: '', env: { ...process.env, DB_URL: '', PGPASSWORD: '', OPSLAG_URL: '', OPSLAG_SLEUTEL: '', KG_REF: '', ...env } });
  const gevallen = [
    ['herstel-online', { DB_URL: pooler(STAGING), PGPASSWORD: WW }, /hoort bij de omgeving staging/],
    ['herstel-online', { DB_URL: direct(BETA), PGPASSWORD: WW }, NIET_BETA],
    ['herstel-online', { DB_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' }, /onbekende vorm/],
    ['vergelijk-online', { DB_URL: pooler(STAGING), PGPASSWORD: WW }, /hoort bij de omgeving staging/],
    ['vergelijk-bestanden-online', { DB_URL: pooler(BETA), PGPASSWORD: WW }, NIET_BETA],
    ['herstel-bestanden-online', { OPSLAG_URL: `https://${STAGING}.supabase.co`, OPSLAG_SLEUTEL: 'x' }, /hoort bij de omgeving staging/],
    ['herstel-bestanden-online', { OPSLAG_URL: 'http://127.0.0.1:54321', OPSLAG_SLEUTEL: 'x' }, /precies https/],
    ...HUISPLAN.map(r => ['herstel-online', { DB_URL: pooler(r), PGPASSWORD: WW }, /Huisplan/]),
  ];
  for (const [opdracht, env, tekst] of gevallen) {
    const r = draai(opdracht, env);
    assert.equal(r.status, 2, `${opdracht} ${JSON.stringify(env)}: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /GEWEIGERD, er is niets geschreven/);
    assert.match(r.stdout, tekst);
    assert.doesNotMatch(r.stdout, /verbonden met/);
  }
  // Een export die niet klopt: geweigerd vóór er naar een verbinding wordt gekeken.
  const r = spawnSync(process.execPath, [EXPORT, 'herstel-online', path.join(tmp, 'bestaat-niet')], { encoding: 'utf8', input: '' });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /export is niet in orde/);
});

test('proef: alleen een proefexport, en een proefexport nooit in herstel-online', () => {
  assert.deepEqual(proefFouten({ omgeving: 'proef' }, true), []);
  assert.deepEqual(proefFouten({ omgeving: 'staging' }, false), []);
  for (const m of [{ omgeving: 'staging' }, {}, undefined]) assert.match(proefFouten(m, true).join(), /alleen een proefexport/);
  assert.match(proefFouten({ omgeving: 'proef' }, false).join(), /verzonnen gegevens/);
  assert.deepEqual(bevestigingFouten(`proef beta ${BETA}`, BETA, 'proef'), []);
  assert.ok(bevestigingFouten(`herstel beta ${BETA}`, BETA, 'proef').length);
  assert.ok(bevestigingFouten(`proef beta ${BETA}`, BETA).length);
  // De opdracht zelf: een gewone export wordt geweigerd vóór er naar een verbinding wordt gekeken.
  const r = spawnSync(process.execPath, [EXPORT, 'proef-online', maakExport('geen-proef')], { encoding: 'utf8', input: '', env: { ...process.env, DB_URL: '' } });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /alleen een proefexport/);
  const l = spawnSync(process.execPath, [EXPORT, 'proefexport', path.join(tmp, 'px')], { encoding: 'utf8', input: '', env: { ...process.env, DB_URL: pooler(STAGING) } });
  assert.equal(l.status, 2);
  assert.match(l.stdout, /op deze computer/);
});

test('een nieuw project met de automatische RLS van Supabase telt niet als leeg', () => {
  const s = { migraties: 0, publiek: 0, privaat: false, pgCron: { beschikbaar: true }, wie: { alleen_lezen: 'on' }, publiekeFuncties: [] };
  assert.deepEqual(leegFouten(s), []);
  assert.match(leegFouten({ ...s, publiekeFuncties: ['rls_auto_enable'] }).join(), /automatische RLS/);
  assert.match(leegFouten({ ...s, publiekeFuncties: ['iets'] }).join(), /functies in public: iets/);
});

test('herstel-online.ps1: verborgen prompts, niets in argumenten, en alles gewist na afloop', () => {
  const ps = readFileSync(path.join(HIER, '../../staging/herstel-online.ps1'), 'utf8');
  assert.match(ps, /Read-Host \$vraag -AsSecureString/);
  assert.match(ps, /ZeroFreeBSTR/);
  assert.match(ps, /finally \{\s*Remove-Item Env:PGPASSWORD, Env:DB_URL, Env:KG_REF, Env:OPSLAG_URL, Env:OPSLAG_SLEUTEL/);
  assert.doesNotMatch(ps, /param\([^)]*(Wachtwoord|Password|Sleutel)/i);
});
