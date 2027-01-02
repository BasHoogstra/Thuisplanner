// Evenementen V1: voert de SQL van staging/evenement-import.mjs echt uit op een LOKALE database (Codex-review #127: de
// zelftest keek alleen naar de tekst, en de controle op het huishouden gebruikte een kolom die niet bestaat).
// Alleen verzonnen gegevens; het JSON-bestand staat in een tijdelijke map buiten de repository.
//   DB_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres node --test evenement-import.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DB_URL = process.env.DB_URL || '';
if (!/@(127\.0\.0\.1|localhost):/.test(DB_URL)) throw new Error('Weigering: alleen een lokale database (DB_URL naar 127.0.0.1/localhost)');
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../staging/evenement-import.mjs');
const VOORBEELD = {
  naam: "Verjaardag Daan 'feest'", datum: '2026-12-24', omschrijving: 'Fictief voorbeeld',
  lijsten: [{ naam: 'Traktatie', deadline: '2026-12-22', items: ["Bekers 'roze'", 'Rietjes', 'Servetten'] }, { naam: 'Spullen mee', items: ['Slingers'] }],
};
const h = randomUUID();
let db, tmp;
const maak = (huishouden, inhoud = VOORBEELD) => {
  const bestand = path.join(tmp, 'evenement.json');
  writeFileSync(bestand, JSON.stringify(inhoud));
  return execFileSync(process.execPath, [SCRIPT, '--bestand', bestand, '--project', 'lokaal', '--huishouden', huishouden], { encoding: 'utf8' });
};
const aantal = async huishouden => (await db.query('select count(*)::int as n from public.occasions where household_id = $1', [huishouden])).rows[0].n;

before(async () => {
  db = new pg.Client({ connectionString: DB_URL, application_name: 'evenement-import-test' });
  await db.connect();
  tmp = mkdtempSync(path.join(os.tmpdir(), 'thuisplanner-import-test-'));
  await db.query(`insert into public.households (id, name) values ($1, 'Importtest')`, [h]);
});
after(async () => {
  await db?.query('rollback').catch(() => {});
  await db?.query('delete from public.households where id = $1', [h]).catch(() => {});
  await db?.end();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

test('de gemaakte SQL zet het evenement, de lijsten en de items in het juiste huishouden, op volgorde', async () => {
  const uit = await db.query(maak(h));
  const overzicht = uit.find(r => r.command === 'SELECT');
  assert.deepEqual(overzicht.rows, [{ huishouden: 'Importtest', evenement: VOORBEELD.naam, lijsten: 2, items: 4 }]);
  const e = (await db.query('select id, name, occasion_date::text as datum, description, deleted_at from public.occasions where household_id = $1', [h])).rows;
  assert.deepEqual(e.map(({ id, ...r }) => r), [{ name: VOORBEELD.naam, datum: '2026-12-24', description: 'Fictief voorbeeld', deleted_at: null }]);
  const l = (await db.query('select id, name, due_date::text as deadline from public.occasion_lists where occasion_id = $1 order by position', [e[0].id])).rows;
  assert.deepEqual(l.map(x => [x.name, x.deadline]), [['Traktatie', '2026-12-22'], ['Spullen mee', null]]);
  // Dezelfde volgorde als in de app: created_at en dan id.
  const items = async id => (await db.query('select name from public.occasion_items where list_id = $1 and done_at is null order by created_at, id', [id])).rows.map(r => r.name);
  assert.deepEqual(await items(l[0].id), VOORBEELD.lijsten[0].items);
  assert.deepEqual(await items(l[1].id), ['Slingers']);
});

test('een onbekend huishouden: geweigerd met een duidelijke melding, en er is niets geschreven', async () => {
  const onbekend = randomUUID();
  const voor = await aantal(h);
  await assert.rejects(db.query(maak(onbekend)), /Huishouden niet gevonden/);
  await db.query('rollback');
  assert.equal(await aantal(onbekend), 0);
  assert.equal(await aantal(h), voor);
});
