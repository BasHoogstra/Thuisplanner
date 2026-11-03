#!/usr/bin/env node
// Thuisplanner-website: beheer van de lanceringsmelding (achterkant/beheer.mjs). Alleen voor de eigenaar, vanaf de eigen
// computer. Er is geen webadres dat adressen toont.
//
//   node lanceringsmelding-beheer.mjs tel                              aantallen (geen adressen)
//   node lanceringsmelding-beheer.mjs export --bestand <pad>.csv      bevestigde adressen naar een nieuw bestand buiten git
//   node lanceringsmelding-beheer.mjs verwijder <e-mailadres> --ja    één adres wissen (bijvoorbeeld op verzoek per mail)
//   node lanceringsmelding-beheer.mjs opruimen --ja                   nu opruimen (7 dagen onbevestigd, 24 maanden bevestigd)
//   node lanceringsmelding-beheer.mjs herstel-vastleggen <UTC-tijdstip|nu> --ja   na een herstel van de database:
//                                                                     bevestigingen tot en met dat punt blokkeren voor verzending
//   node lanceringsmelding-beheer.mjs lancering-controle              lanceringsmails die handmatig gecontroleerd moeten worden
//   node lanceringsmelding-beheer.mjs lancering-afhandelen <id> bezorgd|niet-bezorgd --ja   na controle in Lettermint
//   node lanceringsmelding-beheer.mjs journaal-overnemen --ja         een nieuw journaal beginnen vanaf de huidige database
//   --journaal <pad>   het journaal buiten de database (standaard ~/.thuisplanner/lanceringsmelding-<database-id>.jsonl)
//
// Uit de omgeving (nooit in een bestand of in git): CLOUDFLARE_ACCOUNT_ID, D1_DATABASE_ID en CLOUDFLARE_API_TOKEN (een
// token met alleen D1-rechten; trek het na gebruik in). Een export bevat persoonsgegevens: bewaar het bestand niet langer
// dan nodig en deel het niet.
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exporteer, handelControleAf, lanceringControle, legHerstelpuntVast, ruimNuOp, tel, veiligExportPad, verwijder } from './achterkant/beheer.mjs';
import { d1ViaApi } from './achterkant/d1-api.mjs';
import { bestandsJournaal, neemJournaalOver, standaardJournaalPad } from './achterkant/journaal.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [opdracht, ...rest] = process.argv.slice(2);
const optie = naam => { const i = rest.indexOf(naam); return i >= 0 ? rest[i + 1] : undefined; };
const e = process.env;

try {
  const db = d1ViaApi({ accountId: e.CLOUDFLARE_ACCOUNT_ID, databaseId: e.D1_DATABASE_ID, token: e.CLOUDFLARE_API_TOKEN });
  const journaal = bestandsJournaal(optie('--journaal') ?? standaardJournaalPad(e.D1_DATABASE_ID));
  if (opdracht === 'tel') {
    const t = await tel(db);
    console.log(`Bevestigd: ${t.bevestigd} · onbevestigd: ${t.onbevestigd}${t.herstelpunt ? ` · geblokkeerd na herstel (punt ${t.herstelpunt}): ${t.geblokkeerd}` : ''}`);
    console.log(`Bevestigingsmails van de website: ${t.mailsLaatste24uur} in de laatste 24 uur, ${t.mailsDezeMaand} deze maand (de app en de lanceringsmail tellen hier niet mee; het totale verbruik staat in het dashboard van Lettermint)`);
    console.log(`Oudste bevestiging: ${t.oudsteBevestiging ?? '–'} (wordt ${t.bewaartermijnMaanden} maanden na bevestiging automatisch gewist)`);
    if (t.lanceringOnzeker || t.lanceringControle) console.log(`Lanceringsmail: ${t.lanceringOnzeker} onzeker of bezig, ${t.lanceringControle} handmatig te controleren`);
  } else if (opdracht === 'export') {
    const vol = veiligExportPad(optie('--bestand'), { repo: REPO, bestaat: existsSync });
    const { aantal, csv } = await exporteer(db);
    writeFileSync(vol, csv, { flag: 'wx', mode: 0o600 });
    console.log(`${aantal} bevestigde adressen geëxporteerd naar ${vol}. Persoonsgegevens: verwijder het bestand als je het niet meer nodig hebt.`);
  } else if (opdracht === 'verwijder') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    const n = await verwijder(db, rest[0]);
    console.log(n ? 'Verwijderd.' : 'Niet gevonden (niets gewist).');
  } else if (opdracht === 'herstel-vastleggen') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    const nu = new Date();
    const punt = rest[0] === 'nu' ? nu.toISOString() : rest[0];
    console.log(`Herstelpunt vastgelegd: ${await legHerstelpuntVast(db, punt, nu, { journaal })}, ook in het journaal (${journaal.pad}). Bevestigingen tot en met dat punt krijgen geen lanceringsmail meer.`);
  } else if (opdracht === 'lancering-controle') {
    const lijst = await lanceringControle(db);
    if (!lijst.length) console.log('Niets te controleren.');
    for (const r of lijst) console.log(`aanmelding ${r.id} · sleutel ${r.sleutel} · eerste poging ${r.eerste_poging_op} · laatste ${r.laatste_poging_op} · ${r.pogingen} poging(en)`);
  } else if (opdracht === 'lancering-afhandelen') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    await handelControleAf(db, Number(rest[0]), rest[1]);
    console.log(rest[1] === 'bezorgd' ? 'Afgehandeld als bezorgd: het adres is gewist.' : 'Afgehandeld als niet bezorgd: de volgende ronde verstuurt met een nieuwe sleutel.');
  } else if (opdracht === 'journaal-overnemen') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    const r = await neemJournaalOver(db, journaal);
    console.log(`Journaal begonnen in ${journaal.pad}: volgnummer ${r.log}, herstelpunt ${r.herstelpunt ?? 'geen'}.`);
  } else if (opdracht === 'opruimen') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    console.log(`Opgeruimd: ${await ruimNuOp(db)} aanmelding(en).`);
  } else {
    console.error('Gebruik: node lanceringsmelding-beheer.mjs tel | export --bestand <pad>.csv | verwijder <e-mailadres> --ja | opruimen --ja | herstel-vastleggen <UTC-tijdstip|nu> --ja | lancering-controle | lancering-afhandelen <id> bezorgd|niet-bezorgd --ja | journaal-overnemen --ja');
    process.exitCode = 2;
  }
} catch (fout) {
  console.error('Gestopt: ' + fout.message);
  process.exitCode = 1;
}
