// Thuisplanner P7c §6.3a, andersom: de NIEUWE sync tegen een database ZONDER de migratie 20261127120000 wordt niet
// ondersteund (uitrolvolgorde: eerst de migratie, dan de app). Deze test bevestigt dat een verkeerde volgorde direct opvalt:
// de nieuwe sync geeft een duidelijke fout en toont geen (verkeerde) lijsten. Alleen zinvol op een stack waarop de
// migratie nog NIET staat; daarom alleen met KG_P7C_VOOR_MIGRATIE=1 (anders overgeslagen).
//   KG_P7C_VOOR_MIGRATIE=1 node --test vakantietaken-oude-database.test.mjs   (met API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL)
import { psql } from './psql.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { maakSync, STATUS } from '../../../sync/thuisplanner-sync.js';

const AAN = process.env.KG_P7C_VOOR_MIGRATIE === '1';
const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL } = process.env;
if (AAN) for (const u of [API_URL, DB_URL]) {
  if (!u || !/\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(u)) throw new Error('Weigering: alleen een lokale Supabase');
}
const wacht = ms => new Promise(r => setTimeout(r, ms));
const run = randomUUID().slice(0, 8);
let admin, c, uid, h, s;

before(async () => {
  if (!AAN) return;
  const kolommen = psql(DB_URL, "select count(*) from information_schema.columns where table_schema = 'public' and column_name in ('task_visibility', 'trip_visibility')");
  assert.equal(kolommen, '0', 'deze test hoort bij een database zonder de migratie 20261127120000');
  admin = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `oud-${run}@test.invalid`, wachtwoord = 'Oud-' + randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true });
  assert.ifError(error);
  uid = data.user.id;
  c = createClient(API_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.ifError((await c.auth.signInWithPassword({ email, password: wachtwoord })).error);
  h = (await c.rpc('create_household', { p_name: 'Oude database ' + run, p_display_name: 'Anna' })).data;
  await c.from('trips').insert({ household_id: h, name: 'Frankrijk' });
});

after(async () => {
  if (!AAN) return;
  await Promise.race([s?.stop(), wacht(5000)]);
  psql(DB_URL, `delete from public.households where name like '%${run}%'`);
  await admin.auth.admin.deleteUser(uid);
  c.realtime.disconnect();
});

test('de nieuwe sync op een database zonder de kolommen: de melding "wordt bijgewerkt", geen stille verkeerde weergave', { skip: !AAN && 'alleen met KG_P7C_VOOR_MIGRATIE=1' }, async () => {
  // De oorzaak: de server kent de opgevraagde kolommen niet (42703, kolom bestaat niet).
  const r = await c.from('trips').select('id,task_visibility').eq('household_id', h);
  assert.equal(r.error?.code, '42703', 'de server zou de onbekende kolom moeten weigeren');
  s = maakSync({ supabase: c, huishoudenId: h, vangnetMs: 60000 });
  await s.start();
  await wacht(5000);
  // Wat de gebruiker ziet (aanvulling van Bas, 28 november 2026): de melding "Thuisplanner wordt bijgewerkt. Probeer het
  // later opnieuw.", de sync komt niet op "verbonden" en er staan geen lijsten, dus ook geen onvolledige of verkeerde. De
  // sync blijft het opnieuw proberen; zodra de migratie er staat, verdwijnt de melding (app/tests/sync-bijwerken.test.ts).
  assert.equal(s.toestand.status, STATUS.OFFLINE, 'de nieuwe sync deed alsof alles in orde was');
  assert.deepEqual(s.toestand.melding, { soort: 'bijwerken', tekst: 'Thuisplanner wordt bijgewerkt. Probeer het later opnieuw.' });
  assert.equal(s.toestand.vakanties.length, 0, 'er staat toch een (onvolledige) lijst vakanties');
  assert.equal(s.toestand.taken.length, 0, 'er staat toch een (onvolledige) lijst taken');
  assert.equal(s.toestand.laatstOpgehaald ?? null, null, 'er is toch iets opgehaald');
  console.log(`status: ${s.toestand.status}; melding: ${s.toestand.melding?.tekst ?? '(geen)'}`);
});
