#!/usr/bin/env node
// Thuisplanner: de verhuizing van staging naar de bèta: export (alleen lezen), terugzetten en vergelijken. Aangeroepen door
// beta-verhuizen.ps1 (verborgen vragen). Zie het draaiboek §4d. Het terugzetten zelf is herstelExport van export.mjs.
//
//   node beta-verhuizen.mjs vooraf            alleen lezen, op beide projecten
//   node beta-verhuizen.mjs uitvoeren         na de getypte bevestiging (KG_BEVESTIGING)
//   node beta-verhuizen.mjs verwijder-export  de tijdelijke export weg, alleen na een geslaagde vergelijking; geen verbinding
//
// Invoer alleen via de omgeving van dit proces: KG_REF (bèta), KG_IN_TOKEN, KG_IN_WW_STAGING, KG_IN_WW_BETA, KG_IN_MAP.
//
// Staging wordt nooit beschreven: de beheer-API en de opslag alleen met GET, de database alleen in transacties die de database
// zelf op alleen-lezen zet. Elke schrijffunctie krijgt uitsluitend het bètaproject mee.
// Opnieuw draaien na een stop: met dezelfde map wordt die export hergebruikt. Staan de rijen al gelijk in de bèta, dan gaat het
// verder met de bestanden; staat er iets anders, dan weigert het.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alleenLezend, maakExport, mapFouten, openProject, startProgramma, TECHNISCH, voerStappenUit } from './beta-gedeeld.mjs';
import { Stop } from './beta-inrichten.mjs';
import { bestandenLijst, controleerExport, herstelBestanden, herstelExport, leegFoutenVanProject, onlineDoelControle, schemaVorm, vergelijkBestanden, vergelijkExport } from './export.mjs';

export const leesInvoer = env => ({
  ref: env.KG_REF, token: env.KG_IN_TOKEN, wwStaging: env.KG_IN_WW_STAGING, wwBeta: env.KG_IN_WW_BETA, map: env.KG_IN_MAP, bevestiging: env.KG_BEVESTIGING ?? '',
});

const merkteken = map => path.resolve(map) + '.vergeleken.json';
const manifestSom = map => createHash('sha256').update(readFileSync(path.join(map, 'manifest.json'))).digest('hex');
/** Deze export niet meer gebruiken, en er is nog niets gewijzigd: beta-verhuizen.ps1 maakt dan vanzelf een verse (uitgang 3). */
const verouderd = reden => Object.assign(new Stop(reden), { uitgang: 3 });
const DAG_MS = 24 * 3600 * 1000;

/** Is dit een hele export van staging? Geeft het manifest, of gooit Stop. */
function stagingExport(map, omgevingen) {
  const { fouten, manifest } = controleerExport(map);
  if (fouten.length) throw new Stop('de export is niet in orde: ' + fouten.join('; '));
  if (manifest.omgeving !== 'staging' || manifest.ref !== omgevingen.staging.supabaseRef) throw new Stop(`dit is geen export van staging (${manifest.omgeving ?? 'onbekend'})`);
  return manifest;
}

/** Verschillen met de export; die in de technische tabellen (ruimen zichzelf op) alleen gemeld. */
async function rijenVerschil(ctx, db, map, manifest) {
  const meldingen = [];
  const alle = await alleenLezend(db, () => vergelijkExport(db, map, manifest, meldingen));
  const technisch = alle.filter(v => TECHNISCH.some(t => v.startsWith(t + ':')));
  for (const m of [...meldingen, ...technisch.map(v => v + ' (technische tabel, ruimt zichzelf op)')]) ctx.uit('  LET OP: ' + m);
  return alle.filter(v => !technisch.includes(v));
}

export async function maakPlan(ctx, invoer) {
  const hergebruik = !!invoer.map && existsSync(path.join(invoer.map, 'manifest.json'));
  const f = mapFouten(invoer.map, { nieuw: !hergebruik });
  if (f.length) throw new Stop(f.join('\n- '));
  const beta = await openProject(ctx, 'beta', { ref: invoer.ref, token: invoer.token, wachtwoord: invoer.wwBeta });
  const staging = await openProject(ctx, 'staging', { ref: ctx.omgevingen.staging.supabaseRef, token: invoer.token, wachtwoord: invoer.wwStaging });

  const vorm = p => alleenLezend(p.db, () => schemaVorm(p.db));
  if (JSON.stringify(await vorm(staging)) !== JSON.stringify(await vorm(beta))) throw new Stop('de vorm van het schema is op staging en de bèta niet gelijk');
  await alleenLezend(staging.db, async () => {
    const { rows: [r] } = await staging.db.query(`select (select count(*)::int from auth.users) as accounts, (select count(*)::int from public.households) as huishoudens,
      (select count(*)::int from private.uitnodigingsmails where status in ('wacht', 'bezig')) as wachtend, (select wachtwoordsessies_toegestaan from private.instellingen where id = 1) as ww`);
    // Een wachtende mail zou na het terugzetten door de bèta nog eens worden verstuurd.
    if (r.wachtend) throw new Stop(`op staging wachten nog ${r.wachtend} uitnodigingsmail(s); probeer het later opnieuw`);
    if (r.ww !== false) throw new Stop('op staging zijn wachtwoordsessies toegestaan; dat mag niet mee naar de bèta');
    ctx.uit(`te verhuizen van staging: ${r.accounts} account(s), ${r.huishoudens} huishouden(s), ${(await bestandenLijst(staging.db)).length} bestand(en)`);
  });

  let manifest = null, rijenStaanEr = false;
  if (hergebruik) {
    manifest = stagingExport(invoer.map, ctx.omgevingen);
    ctx.uit(`bestaande export hergebruikt, gemaakt op ${manifest.gemaakt} (UTC)`);
  }
  const leeg = await alleenLezend(beta.db, () => leegFoutenVanProject(beta.db));
  if (leeg.length) {
    if (!manifest) throw new Stop('de bèta is niet leeg. Er is niets gewijzigd:\n- ' + leeg.join('\n- '));
    const verschil = await rijenVerschil(ctx, beta.db, invoer.map, manifest);
    if (verschil.length) throw new Stop('de bèta is niet leeg en niet gelijk aan deze export. Er is niets gewijzigd:\n- ' + verschil.join('\n- '));
    rijenStaanEr = true;
    const later = await rijenVerschil(ctx, staging.db, invoer.map, manifest);
    if (later.length) ctx.uit('  LET OP: staging is gewijzigd sinds deze export, en dat gaat niet mee: ' + later.join('; '));
    ctx.uit('bèta: de rijen van deze export staan er al; alleen de bestanden en de controles volgen nog');
  } else {
    ctx.uit('bèta: leeg');
    if (manifest && Date.now() - Date.parse(manifest.gemaakt) > DAG_MS) throw verouderd('deze export is ouder dan een dag; maak een verse (nieuwe map)');
    // Wat na de export nog op staging is ingevoerd, zou anders stil achterblijven.
    if (manifest) {
      const verschil = await rijenVerschil(ctx, staging.db, invoer.map, manifest);
      if (verschil.length) throw verouderd('staging is gewijzigd sinds deze export. Er is niets gewijzigd; maak een verse (nieuwe map):\n- ' + verschil.join('\n- '));
    }
  }
  return { beta, staging, manifest, rijenStaanEr };
}

export async function uitvoeren(ctx, invoer) {
  if (invoer.bevestiging !== `verhuis staging naar beta ${invoer.ref}`) throw new Stop('geen bevestiging gegeven. Er is niets gewijzigd');
  const plan = await maakPlan(ctx, invoer);
  const { beta, staging, rijenStaanEr } = plan;
  const { map } = invoer;
  let manifest = plan.manifest;
  const opslag = { url: beta.opslag, sleutel: beta.beheer, haal: ctx.haal, online: true, omgevingen: ctx.omgevingen };
  const herstel = terugdraaien => herstelExport(beta.db, map, [], { controle: onlineDoelControle, waar: 'online', terugdraaien });
  const gelijk = async () => {
    const v = await rijenVerschil(ctx, beta.db, map, manifest);
    if (v.length) throw new Stop('de bèta is niet gelijk aan de export: ' + v.join('; '));
  };
  await voerStappenUit(ctx, [
    ['export van staging (alleen lezen)', manifest ? null : async () => { ({ manifest } = await maakExport(ctx, staging, map)); }],
    ['proef: terugzetten, vergelijken en terugdraaien', rijenStaanEr ? null : async () => {
      const v = await herstel(true);
      if (v.length) throw new Stop('verschillen in de proef (alles is teruggedraaid): ' + v.join('; '));
    }],
    ['de rijen terugzetten in de bèta', rijenStaanEr ? null : async () => { await herstel(false); await gelijk(); }],
    ['de bestanden terugzetten in de bèta', async () => { ctx.uit(`   ${await herstelBestanden(map, opslag)} nieuw bestand(en)`); }],
    ['alles vergelijken met de export', async () => {
      await gelijk();
      const v = await vergelijkBestanden(map, { ...opslag, client: beta.db });
      if (v.length) throw new Stop('de bestanden zijn niet gelijk aan de export: ' + v.join('; '));
    }],
    ['nacontrole van de bèta', () => ctx.nacontrole(beta)],
  ], () => [`de export blijft staan in ${map}`, 'staging is niet gewijzigd', 'Opnieuw draaien mag, na overleg, met dezelfde -ExportMap.']);
  // Buiten de exportmap (daar mag niets extra's staan), zonder persoonsgegevens: het bewijs dat deze export is vergeleken.
  writeFileSync(merkteken(map), JSON.stringify({ manifest: manifestSom(map), doel: beta.ref, vergeleken: new Date().toISOString() }) + '\n');
  ctx.uit(`\nVERHUISD en gelijk aan de export. Staging is niet gewijzigd.\nDe export staat nog in ${map}. Bewaar eerst de versleutelde kopie; verwijder hem daarna met -VerwijderExport.`);
}

/** De tijdelijke export weg: alleen een hele export van staging waarvan de vergelijking is geslaagd, en na bevestiging. */
export function verwijderExport(ctx, { map, bevestiging }) {
  const f = mapFouten(map, { nieuw: false });
  if (f.length) throw new Stop(f.join('\n- '));
  stagingExport(map, ctx.omgevingen);
  let bewijs = null;
  try { bewijs = JSON.parse(readFileSync(merkteken(map), 'utf8')); } catch { /* geen bewijs */ }
  if (bewijs?.manifest !== manifestSom(map)) throw new Stop('van deze export is geen geslaagde vergelijking bekend. Er is niets verwijderd');
  if (bevestiging !== `verwijder export ${path.basename(path.resolve(map))}`) throw new Stop('geen bevestiging gegeven. Er is niets verwijderd');
  rmSync(path.resolve(map), { recursive: true });
  rmSync(merkteken(map));
  if (existsSync(map)) throw new Stop('de map staat er nog');
  ctx.uit('De tijdelijke export is verwijderd.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const invoer = leesInvoer(process.env);
  const werk = { vooraf: maakPlan, uitvoeren, 'verwijder-export': async (ctx, i) => verwijderExport(ctx, i) }[process.argv[2]];
  if (!werk) { console.log('gebruik: vooraf | uitvoeren | verwijder-export (via beta-verhuizen.ps1)'); process.exitCode = 2; }
  else process.exitCode = await startProgramma([invoer.token, invoer.wwStaging, invoer.wwBeta], ctx => werk(ctx, invoer));
}
