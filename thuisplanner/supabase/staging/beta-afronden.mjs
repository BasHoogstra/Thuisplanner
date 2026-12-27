#!/usr/bin/env node
// Thuisplanner: de bèta na het testen afronden: back-up, testaccounts weg, bewijzen dat de bèta leeg is en dat een verhuizing
// erop kan. Aangeroepen door beta-afronden.ps1 (verborgen vragen). Zie het draaiboek §4c.
//
//   node beta-afronden.mjs vooraf      alleen lezen: wat staat er, en hoort alles bij de genoemde testadressen?
//   node beta-afronden.mjs uitvoeren   na de getypte bevestiging (KG_BEVESTIGING)
//
// Invoer alleen via de omgeving van dit proces: KG_REF, KG_IN_TOKEN, PGPASSWORD, KG_IN_PEPPER (K1_PEPPER van de bèta),
// KG_IN_ADRESSEN (met komma's), KG_IN_MAP (nieuwe map voor de back-up).
//
// Er wordt niets verwijderd als er iets in de bèta staat dat niet bij een genoemd testadres hoort, of als er een account in staat
// dat ouder is dan het bètaproject: dan is het verhuisde, echte data.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alleenLezend, maakExport, mapFouten, openProject, startProgramma, TECHNISCH, verberg, voerStappenUit } from './beta-gedeeld.mjs';
import { proefverhuizing, Stop } from './beta-inrichten.mjs';
import { BUCKET, herstelExport, leegFoutenVanProject, onlineDoelControle } from './export.mjs';
import { controleer, leesVerzoek, schoonAdres, voerUit } from './verwijderen.mjs';

export const leesInvoer = env => ({
  ref: env.KG_REF, token: env.KG_IN_TOKEN, wachtwoord: env.PGPASSWORD, pepper: env.KG_IN_PEPPER, map: env.KG_IN_MAP, bevestiging: env.KG_BEVESTIGING ?? '',
  adressen: [...new Set(String(env.KG_IN_ADRESSEN ?? '').split(/[,;\s]+/).map(schoonAdres).filter(Boolean))],
});

export function invoerFouten(i) {
  const f = mapFouten(i.map);
  if (!/^[A-Za-z0-9+/]{43}=$/.test(i.pepper ?? '')) f.push('K1_PEPPER heeft niet de vorm die het inrichtingsscript maakte');
  if (!i.adressen.length) f.push('noem minstens één testadres');
  if (i.adressen.some(a => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a))) f.push('een van de testadressen is geen e-mailadres');
  return f;
}

/** Een testadres op het scherm: het nummer in de ingevoerde lijst, nooit het hele adres (de uitvoer gaat soms naar de chat). */
const noem = (adressen, a) => `testadres ${adressen.indexOf(a) + 1} (${verberg(a)})`;

/** Alles wat niet aantoonbaar bij de genoemde testadressen hoort. Leeg = in orde. */
export async function vreemd(db, adressen, aangemaakt) {
  const f = [];
  const rijen = async (sql, p = [adressen]) => (await db.query(sql, p)).rows;
  for (const r of await rijen(`select email from auth.users where lower(coalesce(email, '')) <> all($1::text[])
    or (coalesce(email_change, '') <> '' and lower(email_change) <> all($1::text[]))`)) f.push(`account ${verberg(r.email)} (of een lopende adreswijziging) staat niet in je lijst`);
  for (const r of await rijen('select email from private.testers where lower(email) <> all($1::text[])')) f.push(`tester ${verberg(r.email)} staat niet in je lijst`);
  for (const r of await rijen('select invited_email from public.household_invites where invited_email is not null and lower(invited_email) <> all($1::text[])')) f.push(`een uitnodiging aan ${verberg(r.invited_email)} staat niet in je lijst`);
  for (const r of await rijen(`select h.id from public.households h where not exists (select 1 from public.household_members m
    join auth.users u on u.id = m.user_id where m.household_id = h.id)`, [])) f.push(`huishouden ${r.id} hoort bij geen enkel account`);
  // Een verhuisd account is ouder dan het bètaproject. Dit houdt ook als het echte adres per ongeluk als testadres is genoemd.
  if (!aangemaakt || Number.isNaN(Date.parse(aangemaakt))) f.push('de aanmaakdatum van het bètaproject is niet te lezen');
  else if ((await rijen('select 1 from auth.users where created_at is null or created_at < $1 limit 1', [aangemaakt])).length) f.push('er staat een account in dat ouder is dan het bètaproject: dit zijn verhuisde, echte gegevens');
  return f;
}

/** Alleen lezen. Geeft het project en of er iets te verwijderen is. */
export async function maakPlan(ctx, invoer) {
  const fouten = invoerFouten(invoer);
  if (fouten.length) throw new Stop(fouten.join('\n- '));
  const p = await openProject(ctx, 'beta', invoer);
  return alleenLezend(p.db, async () => {
    const f = await vreemd(p.db, invoer.adressen, p.aangemaakt);
    if (f.length) throw new Stop('er staat iets in de bèta dat niet bij de genoemde testadressen hoort. Er is niets verwijderd:\n- ' + f.join('\n- '));
    const { rows: accounts } = await p.db.query('select lower(email) as email, created_at from auth.users order by 1');
    const { rows: huishoudens } = await p.db.query(`select h.id, (select count(*)::int from public.household_members m where m.household_id = h.id) as leden,
      (select count(*)::int from storage.objects o where o.bucket_id = $1 and split_part(o.name, '/', 1) = h.id::text) as bestanden from public.households h order by h.created_at`, [BUCKET]);
    const leeg = !(await leegFoutenVanProject(p.db)).length;
    ctx.uit(['\nTe verwijderen:', ...accounts.map(a => `  account van ${noem(invoer.adressen, a.email)}, gemaakt ${a.created_at.toISOString().slice(0, 10)}`),
      ...huishoudens.map((h, n) => `  huishouden ${n + 1}: ${h.leden} lid/leden, ${h.bestanden} bestand(en), met alles erin`),
      ...invoer.adressen.filter(a => !accounts.some(x => x.email === a)).map(a => `  ${noem(invoer.adressen, a)}: geen account, alleen eventuele resten`),
      ...(leeg ? ['  niets: de bèta is al leeg. Back-up en verwijderen worden overgeslagen.'] : [])].join('\n'));
    return { p, leeg };
  });
}

/**
 * Zonder huishoudens zijn alle bestanden wezen. De bestaande opruimronde (dezelfde als de dagelijkse) wist ze; hier wachten tot
 * de bucket leeg is. Ook wezen van een eerdere, afgebroken poging gaan zo mee.
 */
async function ruimBestandenOp(ctx, db) {
  const over = async () => (await db.query('select count(*)::int as n from storage.objects where bucket_id = $1', [BUCKET])).rows[0].n;
  let n = await over();
  if (!n) return;
  if ((await db.query('select private.documenten_opruimen_ronde() as r')).rows[0].r !== true) throw new Stop('de opruimronde voor de bestanden kon niet starten (pg_net of Vault)');
  for (const eind = Date.now() + (ctx.wachtMs ?? 60000); n && Date.now() < eind; n = await over()) await new Promise(r => setTimeout(r, 1000));
  if (n) throw new Stop(`er staan nog ${n} bestand(en) in de bucket`);
  ctx.uit('   alle bestanden verwijderd');
}

/** Verwijdert alle huishoudens en de genoemde accounts; pas na een nieuwe controle op vreemde gegevens, onder slot. */
export async function verwijderTest(ctx, p, { adressen, pepper }) {
  const { db } = p;
  const ids = (await db.query('select id::text from public.households order by id')).rows.map(r => r.id);
  await db.query('begin');
  try {
    for (const h of ids) await db.query('select private.lock_household($1)', [h]);
    const f = await vreemd(db, adressen, p.aangemaakt);
    if (f.length) throw new Stop('sinds het overzicht is er iets bijgekomen. Er is niets verwijderd: ' + f.join('; '));
    await db.query('delete from public.households where id = any($1::uuid[])', [ids]);
    await db.query('commit');
  } catch (e) { await db.query('rollback'); throw e; }
  ctx.uit(`   ${ids.length} huishouden(s) verwijderd`);
  await ruimBestandenOp(ctx, db);
  // De accounts en alle resten bij het adres: de bestaande verwijderprocedure, met haar eigen controle.
  for (const adres of adressen) {
    const plan = await leesVerzoek(db, { soort: 'account', adres }, pepper);
    if (plan.weigeringen.length) throw new Stop(`${noem(adressen, adres)}: ${plan.weigeringen.join('; ').replace(/"[^"]*"/g, '(naam)')}`);
    await voerUit(db, plan, pepper);
    const c = await controleer(db, plan);
    if (c.fouten.length) throw new Stop(`${noem(adressen, adres)}: niet alles is weg: ${c.fouten.join('; ')}`);
    ctx.uit(`   ${noem(adressen, adres)}: niets meer aanwezig (${c.tabellen} tabellen doorzocht)`);
  }
  // Alleen nog tellers en hashes zonder account: pas weg als er echt geen account of huishouden meer is.
  await db.query('begin');
  try {
    await db.query('lock table auth.users, public.households in share row exclusive mode');
    const { rows: [r] } = await db.query('select (select count(*) from auth.users)::int + (select count(*) from public.households)::int as n');
    if (r.n) throw new Stop('er is intussen een nieuw account of huishouden');
    for (const t of TECHNISCH) await db.query(`delete from ${t}`);
    await db.query('commit');
  } catch (e) { await db.query('rollback'); throw e; }
}

async function bewijsLeeg({ db }) {
  const f = await leegFoutenVanProject(db);
  if (f.length) throw new Stop('de bèta is niet leeg: ' + f.join('; '));
}

/** Een terugzetting die altijd wordt teruggedraaid, met de net gemaakte back-up (echte vorm), anders met verzonnen gegevens. */
async function proef(ctx, p, map) {
  const meldingen = [];
  if (map) {
    const verschil = await herstelExport(p.db, map, meldingen, { controle: onlineDoelControle, waar: 'online', terugdraaien: true });
    if (verschil.length) throw new Stop('het proefterugzetten gaf verschillen (alles is teruggedraaid): ' + verschil.join('; '));
  } else meldingen.push(...await proefverhuizing(p.db));
  for (const m of meldingen) ctx.uit('  LET OP: ' + m);
  await bewijsLeeg(p);
}

export async function uitvoeren(ctx, invoer) {
  if (invoer.bevestiging !== `verwijder testaccounts beta ${invoer.ref}`) throw new Stop('geen bevestiging gegeven. Er is niets gewijzigd');
  const { p, leeg } = await maakPlan(ctx, invoer);
  let backup = null;
  // Ook bij een stop: een volgende poging op een lege bèta maakt geen nieuwe back-up.
  const herstelproef = () => `Herstelproef van de back-up, lokaal (Docker, in Git Bash vanuit de projectmap):\n  bash thuisplanner/supabase/staging/hersteltoets.sh "${invoer.map.replace(/\\/g, '/')}" ${backup.sha256Manifest}`;
  const alsVol = doe => (leeg ? null : doe);
  await voerStappenUit(ctx, [
    ['back-up van de bèta (alleen lezen)', alsVol(async () => { backup = await maakExport(ctx, p, invoer.map); })],
    ['testaccounts verwijderen', alsVol(() => verwijderTest(ctx, p, invoer))],
    ['de bèta is leeg', () => bewijsLeeg(p)],
    ['een verhuizing kan erop (proef, teruggedraaid)', () => proef(ctx, p, backup && invoer.map)],
    ['nacontrole', () => ctx.nacontrole(p)],
  ], () => [backup ? `de back-up staat in ${invoer.map}. ${herstelproef()}` : 'er is geen back-up gemaakt', 'Opnieuw draaien mag, na overleg (met een nieuwe map).']);
  ctx.uit('\nALLES GESLAAGD: de bèta is leeg en klaar voor de verhuizing.');
  if (backup) ctx.uit('\n' + herstelproef());
  return backup;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const invoer = leesInvoer(process.env), opdracht = process.argv[2];
  if (!['vooraf', 'uitvoeren'].includes(opdracht)) { console.log('gebruik: vooraf | uitvoeren (via beta-afronden.ps1)'); process.exitCode = 2; }
  else process.exitCode = await startProgramma([invoer.token, invoer.wachtwoord, invoer.pepper], ctx => (opdracht === 'vooraf' ? maakPlan(ctx, invoer) : uitvoeren(ctx, invoer)));
}
