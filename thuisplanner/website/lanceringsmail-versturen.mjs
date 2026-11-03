#!/usr/bin/env node
// Thuisplanner-website: de ene lanceringsmail versturen en daarna alle adressen wissen (achterkant/lanceringsmail.mjs).
// Alleen op de lanceringsdag, na akkoord van de eigenaar. Standaard een proefronde: telt, toont de mail, verstuurt niets.
//
//   node lanceringsmail-versturen.mjs              proefronde (niets versturen, niets wijzigen)
//   node lanceringsmail-versturen.mjs --verstuur   echt versturen en wissen (weigert zolang de aanmelding openstaat)
//   --journaal <pad>   het journaal buiten de database (standaard ~/.thuisplanner/lanceringsmelding-<database-id>.jsonl);
//                      altijd dezelfde computer en hetzelfde journaal gebruiken (achterkant/journaal.mjs)
//
// Uit de omgeving (nooit in een bestand of in git):
//   CLOUDFLARE_ACCOUNT_ID, D1_DATABASE_ID   de productiedatabase van de lanceringsmelding
//   CLOUDFLARE_API_TOKEN                    een token met alleen D1-rechten (na afloop intrekken)
//   LETTERMINT_TOKEN, MAIL_AFZENDER         alleen nodig met --verstuur
// BASIS_URL en het contactadres komen uit gegevens.json.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { d1ViaApi } from './achterkant/d1-api.mjs';
import { bestandsJournaal, standaardJournaalPad } from './achterkant/journaal.mjs';
import { verstuurLanceringsmail } from './achterkant/lanceringsmail.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const vlaggen = process.argv.slice(2);
const ji = vlaggen.indexOf('--journaal');
const journaalPad = ji >= 0 ? vlaggen.splice(ji, 2)[1] : undefined;
const onbekend = vlaggen.filter(v => v !== '--verstuur');
if (onbekend.length) { console.error('Onbekend: ' + onbekend.join(' ')); process.exit(2); }
const proef = !vlaggen.includes('--verstuur');
const g = JSON.parse(readFileSync(path.join(HIER, 'gegevens.json'), 'utf8'));
const e = process.env;

try {
  const db = d1ViaApi({ accountId: e.CLOUDFLARE_ACCOUNT_ID, databaseId: e.D1_DATABASE_ID, token: e.CLOUDFLARE_API_TOKEN });
  const u = await verstuurLanceringsmail({
    db, proef, contact: g.bedrijf?.email ?? '', pauzeMs: 200, log: t => console.log('  ' + t),
    journaal: bestandsJournaal(journaalPad ?? standaardJournaalPad(e.D1_DATABASE_ID)),
    env: { BASIS_URL: g.basisUrl, LETTERMINT_TOKEN: e.LETTERMINT_TOKEN, MAIL_AFZENDER: e.MAIL_AFZENDER },
  });
  console.log(`Bevestigd: ${u.bevestigd} · onbevestigd: ${u.onbevestigd}`);
  if (proef) {
    console.log(`\nPROEFRONDE: niets verstuurd, niets gewijzigd.\n\nOnderwerp: ${u.voorbeeld.onderwerp}\n\n${u.voorbeeld.tekst}\n`);
    console.log('Echt versturen: zet eerst de aanmelding uit, en draai dan met --verstuur.');
  } else {
    console.log(`Verstuurd en gewist: ${u.verstuurd} · onbevestigd gewist: ${u.gewistOnbevestigd} · geweigerd: ${u.mislukt.length} · onzeker: ${u.onzeker.length} · handmatig controleren: ${u.controle.length} · elders bezig: ${u.bezig.length}`);
    if (u.mislukt.length || u.onzeker.length) console.log('Opnieuw draaien met --verstuur: geweigerd met een nieuwe sleutel; onzeker alleen binnen 23 uur na de eerste poging (zelfde sleutel, geen dubbele mail).');
    if (u.controle.length) console.log('Handmatig controleren: lanceringsmelding-beheer.mjs lancering-controle (zie docs/thuisplanner-website.md, sectie 7).');
    process.exitCode = u.mislukt.length || u.onzeker.length || u.controle.length || u.bezig.length ? 1 : 0;
  }
} catch (fout) {
  console.error('Gestopt: ' + fout.message);
  process.exitCode = 1;
}
