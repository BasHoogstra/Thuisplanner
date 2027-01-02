// Evenementen V1 (migratie 20261222120000): de sync-module met de optie evenementen tegen een echte, LOKALE
// Supabase-stack, met twee telefoons in één huishouden (Sara en Tim) en een buitenstaander (Bo). Elk item is een eigen
// rij: gelijktijdig afvinken overschrijft niets. Gate 9 voor het domein evenementen: rls_tests.sql (KG-T102).
//   thuisplanner/supabase/tests/integratie/run.sh
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { maakSync } from '../../../sync/thuisplanner-sync.js';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!API_URL || !/\/\/(127\.0\.0\.1|localhost)[:/]/.test(API_URL)) throw new Error('Weigering: alleen een lokale Supabase');
const wacht = ms => new Promise(r => setTimeout(r, ms));
async function totdat(f, ms = 10000, wat = 'voorwaarde') {
  const eind = Date.now() + ms;
  while (Date.now() < eind) { if (await f()) return; await wacht(100); }
  throw new Error('Niet binnen ' + ms + ' ms: ' + wat);
}
const opties = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(API_URL, SERVICE_ROLE_KEY, opties);
const run = randomUUID().slice(0, 8);
const wachtwoord = 'Ev-' + randomUUID();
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
  const s = maakSync({ supabase: personen[naam].c, huishoudenId: h, vangnetMs: 60000, evenementen: true });
  syncs.push(s);
  await s.start();
  return s;
}

let ha, hb, sara, tim, bo, mSara, mTim, sSara, sTim, sBo;
before(async () => {
  sara = await persoon('sara'); tim = await persoon('tim'); bo = await persoon('bo');
  ha = ok(await sara.c.rpc('create_household', { p_name: 'Evenementen ' + run, p_display_name: 'Sara' }));
  huishoudens.push(ha);
  hb = ok(await bo.c.rpc('create_household', { p_name: 'Buren ' + run, p_display_name: 'Bo' }));
  huishoudens.push(hb);
  ok(await tim.c.rpc('accept_invite', { p_token: ok(await sara.c.rpc('create_invite', { p_household: ha })), p_display_name: 'Tim' }));
  const lid = async (p, h) => ok(await p.c.rpc('my_memberships')).find(m => m.household_id === h).member_id;
  mSara = await lid(sara, ha); mTim = await lid(tim, ha);
  sSara = await startSync('sara', ha);
  sTim = await startSync('tim', ha);
  sBo = await startSync('bo', hb);
});
after(async () => {
  const fouten = [];
  const probeer = async (wat, f) => { try { await f(); } catch (e) { fouten.push(`${wat}: ${e.message}`); } };
  for (const s of syncs) await probeer('sync stoppen', () => s.stop());
  await probeer('huishoudens', async () => ok(await admin.from('households').delete().in('id', huishoudens)));
  for (const { id } of Object.values(personen)) await probeer('gebruiker', async () => ok(await admin.auth.admin.deleteUser(id)));
  if (fouten.length) throw new Error('Opruimen niet volledig gelukt: ' + fouten.join('; '));
});

const evenement = (s, id) => s.toestand.evenementen.find(x => x.id === id);
const lijst = (s, id) => s.toestand.evenementLijsten.find(x => x.id === id);
const item = (s, id) => s.toestand.evenementItems.find(x => x.id === id);

/** Een evenement met één lijst en de gegeven items (ids), door Sara. */
async function maak(naam, items) {
  const e = randomUUID(), l = randomUUID();
  assert.ok((await sSara.acties.evenementToevoegen(e, { name: naam + ' ' + run, occasion_date: '2026-12-20' })).ok);
  assert.ok((await sSara.acties.evenementLijstToevoegen(l, { occasion_id: e, name: 'Boodschappen', due_date: '2026-12-18', position: 1 })).ok);
  const ids = [];
  for (const n of items) {
    const i = randomUUID();
    assert.ok((await sSara.acties.evenementItemToevoegen(i, { occasion_id: e, list_id: l, name: n })).ok);
    ids.push(i);
  }
  await sSara.vernieuw();
  await sTim.vernieuw();
  return { e, l, ids };
}

test('zonder de optie evenementen: precies de oude zoekopdrachten (geen evenementtabellen)', async () => {
  const gevraagd = [];
  const c = createClient(API_URL, ANON_KEY, { ...opties, global: { fetch: (u, o) => { gevraagd.push(String(u)); return fetch(u, o); } } });
  ok(await c.auth.signInWithPassword({ email: `tim-${run}@test.invalid`, password: wachtwoord }));
  const s = maakSync({ supabase: c, huishoudenId: ha, vangnetMs: 60000 });
  syncs.push(s);
  // Eerst echt starten (review PR #103): zonder start() doet vernieuw() niets, en bewijst de controle hieronder niets.
  await s.start();
  await s.vernieuw();
  assert.ok(gevraagd.some(u => u.includes('/rest/v1/tasks')), 'er is geen gewone ophaalronde gedaan');
  assert.ok(!gevraagd.some(u => /\/rest\/v1\/occasion/.test(u)), 'evenementtabellen gevraagd zonder de optie');
  assert.deepEqual(s.toestand.evenementen, []);
  assert.equal((await s.acties.evenementToevoegen(randomUUID(), { name: 'x', occasion_date: '2026-12-20' })).ok, false);
});

test('Sara maakt een evenement met een lijst; Tim ziet alles en kan aanvullen; Bo ziet en raakt niets', async () => {
  const { e, l, ids } = await maak('Verjaardag', ['Chips', 'Taart']);
  assert.equal(evenement(sTim, e).occasion_date, '2026-12-20');
  assert.equal(lijst(sTim, l).due_date, '2026-12-18');
  assert.deepEqual(ids.map(i => item(sTim, i).name), ['Chips', 'Taart']);
  const i3 = randomUUID();
  assert.ok((await sTim.acties.evenementItemToevoegen(i3, { occasion_id: e, list_id: l, name: 'Kaarsjes' })).ok);
  await sSara.vernieuw();
  assert.equal(item(sSara, i3).name, 'Kaarsjes');
  // De items zijn geen taken.
  assert.ok(!sSara.toestand.taken.some(t => ['Chips', 'Taart', 'Kaarsjes'].includes(t.title)));
  await sBo.vernieuw();
  assert.equal(sBo.toestand.evenementen.length, 0);
  assert.equal(sBo.toestand.evenementItems.length, 0);
  const r = await bo.c.from('occasion_items').insert({ id: randomUUID(), household_id: ha, occasion_id: e, list_id: l, name: 'Indringer' });
  assert.ok(r.error, 'Bo kon een item toevoegen in een ander huishouden');
  const u = await bo.c.from('occasion_items').update({ name: 'Weg' }).eq('id', ids[0]).select('id');
  assert.equal(u.data?.length ?? 0, 0, 'Bo kon een item wijzigen in een ander huishouden');
});

test('gelijktijdig afvinken: verschillende items beide bewaard; hetzelfde item één keer, en wie het eerst deed blijft staan', async () => {
  const { ids: [a, b, c] } = await maak('Feest', ['Bekers', 'Rietjes', 'Popcorn']);
  // Tegelijk twee verschillende items.
  const [ra, rb] = await Promise.all([sSara.acties.evenementItemAfvinken(item(sSara, a), true), sTim.acties.evenementItemAfvinken(item(sTim, b), true)]);
  assert.ok(ra.ok && rb.ok);
  await sSara.vernieuw();
  await sTim.vernieuw();
  assert.ok(item(sSara, a).done_at && item(sSara, b).done_at, 'een gelijktijdige afvinking ging verloren');
  assert.equal(item(sTim, a).done_by_member_id, mSara);
  assert.equal(item(sTim, b).done_by_member_id, mTim);
  // Hetzelfde item: Sara eerst; Tim (met een oude stand) vinkt daarna ook af. Geen conflict, geen overschrijving.
  const oudTim = item(sTim, c);
  assert.ok((await sSara.acties.evenementItemAfvinken(item(sSara, c), true)).ok);
  await sSara.vernieuw();
  const eerst = item(sSara, c);
  const r = await sTim.acties.evenementItemAfvinken(oudTim, true);
  assert.ok(r.ok, 'dubbel afvinken gaf een fout');
  await sTim.vernieuw();
  assert.equal(item(sTim, c).done_by_member_id, mSara);
  assert.equal(item(sTim, c).done_at, eerst.done_at);
  // Heropenen door Tim: leeg, ook wie het deed.
  assert.ok((await sTim.acties.evenementItemAfvinken(item(sTim, c), false)).ok);
  await sSara.vernieuw();
  assert.deepEqual([item(sSara, c).done_at, item(sSara, c).done_by_member_id], [null, null]);
});

test('hernoemen met versiecontrole: de tweede krijgt een conflict, niets gaat stil verloren', async () => {
  const { ids: [a] } = await maak('Sinterklaas', ['Cadeau']);
  const oudSara = item(sSara, a), oudTim = item(sTim, a);
  assert.ok((await sSara.acties.evenementItemBijwerken(oudSara, { name: 'Cadeau kopen' })).ok);
  const r = await sTim.acties.evenementItemBijwerken(oudTim, { name: 'Cadeau inpakken' });
  assert.equal(r.ok, false);
  assert.equal(r.melding?.soort, 'conflict');
  await sTim.vernieuw();
  assert.equal(item(sTim, a).name, 'Cadeau kopen');
  // Afvinken na een hernoeming (andere versie) lukt gewoon: een gewenste stand, geen versie.
  assert.ok((await sTim.acties.evenementItemAfvinken(oudTim, true)).ok);
  await sSara.vernieuw();
  assert.ok(item(sSara, a).done_at);
});

test('archiveren, verwijderen en terugzetten: lijsten en items komen mee terug', async () => {
  const { e, l, ids: [a] } = await maak('Verhuizing', ['Dozen']);
  assert.ok((await sSara.acties.evenementBijwerken(evenement(sSara, e), { archived_on: '2026-12-21' })).ok);
  await sTim.vernieuw();
  assert.equal(evenement(sTim, e).archived_on, '2026-12-21');
  await sSara.vernieuw();
  const weg = await sSara.acties.evenementBijwerken(evenement(sSara, e), { deleted_at: new Date().toISOString() });
  assert.ok(weg.ok);
  await sTim.vernieuw();
  assert.equal(evenement(sTim, e), undefined);
  assert.equal(lijst(sTim, l), undefined);
  assert.equal(item(sTim, a), undefined);
  assert.ok((await sSara.acties.evenementBijwerken({ id: e }, { deleted_at: null }, weg.data[0].version)).ok);
  await sTim.vernieuw();
  assert.ok(evenement(sTim, e) && lijst(sTim, l) && item(sTim, a));
  // Een lijst verwijderen: haar items verdwijnen mee; het evenement blijft.
  assert.ok((await sTim.acties.evenementLijstBijwerken(lijst(sTim, l), { deleted_at: new Date().toISOString() })).ok);
  await sSara.vernieuw();
  assert.ok(evenement(sSara, e));
  assert.equal(item(sSara, a), undefined);
});

test('realtime: een afvinking bereikt de partner via een seintje (zonder ophaalronde van de partner zelf)', async () => {
  const { ids: [a] } = await maak('Seintje', ['Ballonnen']);
  assert.ok((await sSara.acties.evenementItemAfvinken(item(sSara, a), true)).ok);
  await totdat(() => !!item(sTim, a)?.done_at, 15000, 'afvinking bij Tim via het kanaal');
});

test('opnieuw toevoegen met dezelfde UUID: staat het er nog, dan geslaagd; verwijderde de partner het, dan niet (zoals Plannen)', async () => {
  const { e, l, ids: [a] } = await maak('Opnieuw', ['Slingers']);
  const ev = { name: 'Opnieuw ' + run, occasion_date: '2026-12-20' }, li = { occasion_id: e, name: 'Boodschappen', position: 1 }, it = { occasion_id: e, list_id: l, name: 'Slingers' };
  const weg = () => ({ deleted_at: new Date().toISOString() });
  assert.ok((await sSara.acties.evenementToevoegen(e, ev)).ok);
  assert.ok((await sSara.acties.evenementLijstToevoegen(l, li)).ok);
  assert.ok((await sSara.acties.evenementItemToevoegen(a, it)).ok);
  // Een nieuw item op een lijst die er nog is: het oude is door de partner verwijderd.
  assert.ok((await sTim.acties.evenementItemBijwerken(item(sTim, a), weg())).ok);
  assert.deepEqual(await sSara.acties.evenementItemToevoegen(a, it), { ok: false, verwijderd: true });
  assert.ok((await sTim.acties.evenementLijstBijwerken(lijst(sTim, l), weg())).ok);
  assert.deepEqual(await sSara.acties.evenementLijstToevoegen(l, li), { ok: false, verwijderd: true });
  assert.ok((await sTim.acties.evenementBijwerken(evenement(sTim, e), weg())).ok);
  assert.deepEqual(await sSara.acties.evenementToevoegen(e, ev), { ok: false, verwijderd: true });
});
