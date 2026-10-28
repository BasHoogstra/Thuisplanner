#!/usr/bin/env node
// Thuisplanner-website: de ene lanceringsmail versturen en daarna alle adressen wissen (achterkant/lanceringsmail.mjs).
// Alleen op de lanceringsdag, na akkoord van de eigenaar. Standaard een proefronde: telt, toont de mail, verstuurt niets.
//
//   node lanceringsmail-versturen.mjs              proefronde (niets versturen, niets wijzigen)
//   node lanceringsmail-versturen.mjs --verstuur   echt versturen en wissen (weigert zolang de aanmelding openstaat)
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
import { verstuurLanceringsmail } from './achterkant/lanceringsmail.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const vlaggen = process.argv.slice(2);
const onbekend = vlaggen.filter(v => v !== '--verstuur');
if (onbekend.length) { console.error('Onbekend: ' + onbekend.join(' ')); process.exit(2); }
const proef = !vlaggen.includes('--verstuur');
const g = JSON.parse(readFileSync(path.join(HIER, 'gegevens.json'), 'utf8'));
const e = process.env;

try {
  const db = d1ViaApi({ accountId: e.CLOUDFLARE_ACCOUNT_ID, databaseId: e.D1_DATABASE_ID, token: e.CLOUDFLARE_API_TOKEN });
  const u = await verstuurLanceringsmail({
    db, proef, contact: g.bedrijf?.email ?? '', pauzeMs: 200, log: t => console.log('  ' + t),
    env: { BASIS_URL: g.basisUrl, LETTERMINT_TOKEN: e.LETTERMINT_TOKEN, MAIL_AFZENDER: e.MAIL_AFZENDER },
  });
  console.log(`Bevestigd: ${u.bevestigd} · onbevestigd: ${u.onbevestigd}`);
  if (proef) {
    console.log(`\nPROEFRONDE: niets verstuurd, niets gewijzigd.\n\nOnderwerp: ${u.voorbeeld.onderwerp}\n\n${u.voorbeeld.tekst}\n`);
    console.log('Echt versturen: zet eerst de aanmelding uit, en draai dan met --verstuur.');
  } else {
    console.log(`Verstuurd en gewist: ${u.verstuurd} · onbevestigd gewist: ${u.gewistOnbevestigd} · mislukt (blijven staan): ${u.mislukt.length}`);
    if (u.mislukt.length) console.log('Opnieuw draaien met --verstuur probeert alleen de mislukte adressen (geen dubbele mail).');
    process.exitCode = u.mislukt.length ? 1 : 0;
  }
} catch (fout) {
  console.error('Gestopt: ' + fout.message);
  process.exitCode = 1;
}
