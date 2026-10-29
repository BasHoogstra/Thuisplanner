#!/usr/bin/env node
// Thuisplanner-website: beheer van de lanceringsmelding (achterkant/beheer.mjs). Alleen voor de eigenaar, vanaf de eigen
// computer. Er is geen webadres dat adressen toont.
//
//   node lanceringsmelding-beheer.mjs tel                              aantallen (geen adressen)
//   node lanceringsmelding-beheer.mjs export --bestand <pad>.csv      bevestigde adressen naar een nieuw bestand buiten git
//   node lanceringsmelding-beheer.mjs verwijder <e-mailadres> --ja    één adres wissen (bijvoorbeeld op verzoek per mail)
//   node lanceringsmelding-beheer.mjs opruimen --ja                   nu opruimen (7 dagen onbevestigd, 24 maanden bevestigd)
//
// Uit de omgeving (nooit in een bestand of in git): CLOUDFLARE_ACCOUNT_ID, D1_DATABASE_ID en CLOUDFLARE_API_TOKEN (een
// token met alleen D1-rechten; trek het na gebruik in). Een export bevat persoonsgegevens: bewaar het bestand niet langer
// dan nodig en deel het niet.
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exporteer, ruimNuOp, tel, veiligExportPad, verwijder } from './achterkant/beheer.mjs';
import { d1ViaApi } from './achterkant/d1-api.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [opdracht, ...rest] = process.argv.slice(2);
const optie = naam => { const i = rest.indexOf(naam); return i >= 0 ? rest[i + 1] : undefined; };
const e = process.env;

try {
  const db = d1ViaApi({ accountId: e.CLOUDFLARE_ACCOUNT_ID, databaseId: e.D1_DATABASE_ID, token: e.CLOUDFLARE_API_TOKEN });
  if (opdracht === 'tel') {
    const t = await tel(db);
    console.log(`Bevestigd: ${t.bevestigd} · onbevestigd: ${t.onbevestigd}`);
    console.log(`Bevestigingsmails deze maand: minstens ${t.mailsDezeMaandMinstens} (Lettermint gratis: 300 per maand, gedeeld met de app; zie het dashboard voor het echte verbruik)`);
    console.log(`Oudste bevestiging: ${t.oudsteBevestiging ?? '–'} (wordt ${t.bewaartermijnMaanden} maanden na bevestiging automatisch gewist)`);
  } else if (opdracht === 'export') {
    const vol = veiligExportPad(optie('--bestand'), { repo: REPO, bestaat: existsSync });
    const { aantal, csv } = await exporteer(db);
    writeFileSync(vol, csv, { flag: 'wx', mode: 0o600 });
    console.log(`${aantal} bevestigde adressen geëxporteerd naar ${vol}. Persoonsgegevens: verwijder het bestand als je het niet meer nodig hebt.`);
  } else if (opdracht === 'verwijder') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    const n = await verwijder(db, rest[0]);
    console.log(n ? 'Verwijderd.' : 'Niet gevonden (niets gewist).');
  } else if (opdracht === 'opruimen') {
    if (!rest.includes('--ja')) throw new Error('Bevestig met --ja');
    console.log(`Opgeruimd: ${await ruimNuOp(db)} aanmelding(en).`);
  } else {
    console.error('Gebruik: node lanceringsmelding-beheer.mjs tel | export --bestand <pad>.csv | verwijder <e-mailadres> --ja | opruimen --ja');
    process.exitCode = 2;
  }
} catch (fout) {
  console.error('Gestopt: ' + fout.message);
  process.exitCode = 1;
}
