// Notities (besluit 22, migratie 20261213120000): de sync-module met de optie notities tegen een echte, LOKALE
// Supabase-stack, met twee telefoons in één huishouden (Sara en Tim) en een buitenstaander (Bo).
// Gate 9 voor het domein notities: rls_tests.sql (KG-T110).
//   thuisplanner/supabase/tests/integratie/run.sh
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { maakSync } from '../../../sync/thuisplanner-sync.js';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!API_URL || !/\/\/(127\.0\.0\.1|localhost)[:/]/.test(API_URL)) throw new Error('Weigering: alleen een lokale Supabase');
const wacht = ms => new Promise(r => setTimeout(r, ms));
async function totdat(f, wat = 'voorwaarde', ms = 10000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) { if (await f()) return; await wacht(100); }
  throw new Error('Niet binnen ' + ms + ' ms: ' + wat);
}
const opties = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(API_URL, SERVICE_ROLE_KEY, opties);
const run = randomUUID().slice(0, 8);
const wachtwoord = 'No-' + randomUUID();
const ok = ({ data, error }) => { assert.ifError(error); return data; };
const personen = {}, syncs = [], huishoudens = [];

async function persoon(naam) {
  const email = `${naam}-${run}@test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true });
  assert.ifError(error);
  const c = createClient(API_URL, ANON_KEY, opties);
  ok(await c.auth.signInWithPassword({ email, password: wachtwoord }));
  personen[naam] = { id: data.user.id, c };
  return personen[naam];
}
async function startSync(naam, h) {
  const s = maakSync({ supabase: personen[naam].c, huishoudenId: h, vangnetMs: 60000, notities: true });
  syncs.push(s);
  await s.start();
  return s;
}

let ha, hb, mSara, mTim, sSara, sTim, sBo;
before(async () => {
  const sara = await persoon('sara'), tim = await persoon('tim'), bo = await persoon('bo');
  ha = ok(await sara.c.rpc('create_household', { p_name: 'Notities ' + run, p_display_name: 'Sara' }));
  hb = ok(await bo.c.rpc('create_household', { p_name: 'Buren ' + run, p_display_name: 'Bo' }));
  huishoudens.push(ha, hb);
  ok(await tim.c.rpc('accept_invite', { p_token: ok(await sara.c.rpc('create_invite', { p_household: ha })), p_display_name: 'Tim' }));
  const lid = async (p, h) => ok(await p.c.rpc('my_memberships')).find(m => m.household_id === h).member_id;
  mSara = await lid(sara, ha); mTim = await lid(tim, ha);
  sSara = await startSync('sara', ha);
  sTim = await startSync('tim', ha);
  sBo = await startSync('bo', hb);
});
after(async () => {
  for (const s of syncs) await s.stop();
  ok(await admin.from('households').delete().in('id', huishoudens));
  for (const p of Object.values(personen)) await admin.auth.admin.deleteUser(p.id);
});

const van = (s, id) => s.toestand.notities.find(n => n.id === id);
const regelsVan = (s, id) => s.toestand.notitieRegels.filter(r => r.note_id === id);

test('een gedeelde notitie met regels en koppeling komt op de andere telefoon; de buren zien niets', async () => {
  const id = randomUUID(), r1 = randomUUID(), r2 = randomUUID();
  assert.equal((await sSara.acties.notitieToevoegen(id, { title: 'Kerstdorp', owner_member_id: mSara })).ok, true);
  assert.equal((await sSara.acties.regelsToevoegen(id, [{ id: r1, name: 'Kerk', position: 1 }, { id: r2, name: 'Molen', position: 2 }])).ok, true);
  assert.equal((await sSara.acties.notitieKoppelen(id, { target: 'shopping' }, randomUUID())).ok, true);
  await totdat(() => van(sTim, id) && regelsVan(sTim, id).length === 2 && sTim.toestand.notitieKoppelingen.some(k => k.note_id === id), 'bij Tim');
  await sBo.vernieuw();
  assert.equal(sBo.toestand.notities.length, 0);
  assert.equal(sBo.toestand.notitieRegels.length, 0);

  // Tim vinkt af; de server zet moment en lid, en Sara ziet het.
  assert.equal((await sTim.acties.regelAfvinken(regelsVan(sTim, id).find(r => r.id === r1))).ok, true);
  await totdat(() => regelsVan(sSara, id).find(r => r.id === r1)?.checked_by_member_id === mTim, 'vinkje bij Sara');
});

test('een verouderde wijziging overschrijft niets', async () => {
  const id = randomUUID();
  await sSara.acties.notitieToevoegen(id, { title: 'Conflict', owner_member_id: mSara });
  await totdat(() => van(sTim, id), 'bij Tim');
  const oud = van(sTim, id);
  await sSara.vernieuw();
  assert.equal((await sSara.acties.notitieBijwerken(van(sSara, id), { body: 'van Sara' })).ok, true);
  const r = await sTim.acties.notitieBijwerken(oud, { body: 'van Tim' }, oud.version);
  assert.equal(r.ok, false);
  assert.equal(r.melding.soort, 'conflict');
  await sTim.vernieuw();
  assert.equal(van(sTim, id).body, 'van Sara');
});

test('privé: niet bij de ander, ook niet na omzetten; pinnen is persoonlijk', async () => {
  const prive = randomUUID(), gedeeld = randomUUID();
  await sSara.acties.notitieToevoegen(prive, { title: 'Cadeau', owner_member_id: mSara, visibility: 'private' });
  await sSara.acties.regelsToevoegen(prive, [{ id: randomUUID(), name: 'Boek', position: 1 }]);
  await sSara.acties.notitieToevoegen(gedeeld, { title: 'Eerst gedeeld', owner_member_id: mSara });
  await totdat(() => van(sTim, gedeeld), 'gedeelde bij Tim');
  await sTim.vernieuw();
  assert.equal(van(sTim, prive), undefined);
  assert.equal(regelsVan(sTim, prive).length, 0);

  await sSara.vernieuw();
  assert.equal((await sSara.acties.notitiePinnen(gedeeld, mSara, true, randomUUID())).ok, true);
  await sTim.vernieuw();
  assert.equal(sTim.toestand.notitiePins.length, 0);
  assert.equal(sSara.toestand.notitiePins.filter(p => p.note_id === gedeeld && p.pinned).length, 1);

  assert.equal((await sSara.acties.notitieBijwerken(van(sSara, gedeeld), { visibility: 'private' })).ok, true);
  await totdat(() => !van(sTim, gedeeld), 'verdwenen bij Tim zonder handmatig vernieuwen');
});

test('verwijderen en terugzetten komt overal aan', async () => {
  const id = randomUUID();
  await sSara.acties.notitieToevoegen(id, { title: 'Weg en terug', owner_member_id: mSara });
  await totdat(() => van(sTim, id), 'bij Tim');
  await sSara.vernieuw();
  assert.equal((await sSara.acties.notitieBijwerken(van(sSara, id), { deleted_at: new Date().toISOString() })).ok, true);
  await totdat(() => !!van(sTim, id)?.deleted_at, 'verwijderd bij Tim');
  assert.equal((await sTim.acties.notitieBijwerken(van(sTim, id), { deleted_at: null })).ok, true);
  await totdat(() => van(sSara, id) && !van(sSara, id).deleted_at, 'terug bij Sara');
});

test('opnieuw toevoegen: wat er al is blijft één keer, een verwijderde rij telt niet als geslaagd', async () => {
  const id = randomUUID(), r1 = randomUUID(), r2 = randomUUID();
  const notitie = { title: 'Opnieuw', owner_member_id: mSara };
  const regels = [{ id: r1, name: 'Een', position: 1 }, { id: r2, name: 'Twee', position: 2 }];
  assert.equal((await sSara.acties.notitieToevoegen(id, notitie)).ok, true);
  assert.equal((await sSara.acties.regelsToevoegen(id, regels)).ok, true);
  assert.equal((await sSara.acties.notitieToevoegen(id, notitie)).ok, true);
  assert.equal((await sSara.acties.regelsToevoegen(id, regels)).ok, true);
  await sSara.vernieuw();
  assert.equal(regelsVan(sSara, id).length, 2);
  // Een regel verwijderd: dezelfde invoer opnieuw geeft haar weer, onder een nieuwe UUID, zonder de andere te verdubbelen.
  await totdat(() => regelsVan(sTim, id).length === 2, 'regels bij Tim');
  assert.equal((await sTim.acties.regelVerwijderen(regelsVan(sTim, id).find(r => r.id === r2))).ok, true);
  assert.equal((await sSara.acties.regelsToevoegen(id, regels)).ok, true);
  await sSara.vernieuw();
  assert.deepEqual(regelsVan(sSara, id).map(r => r.name).sort(), ['Een', 'Twee']);
  assert.notEqual(regelsVan(sSara, id).find(r => r.name === 'Twee').id, r2);
  // De notitie verwijderd: toevoegen met dezelfde UUID meldt dat.
  await totdat(() => van(sTim, id), 'notitie bij Tim');
  assert.equal((await sTim.acties.notitieBijwerken(van(sTim, id), { deleted_at: new Date().toISOString() })).ok, true);
  const u = await sSara.acties.notitieToevoegen(id, notitie);
  assert.equal(u.ok, false);
  assert.equal(u.verwijderd, true);
});
