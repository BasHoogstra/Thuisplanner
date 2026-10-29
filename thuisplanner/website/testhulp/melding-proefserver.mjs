#!/usr/bin/env node
// Lokale proef van de lanceringsmelding voor de browsertests (thuisplanner/app/e2e-website-melding) en voor de test van
// controleer-online.mjs. Alleen lokaal, zonder netwerk: de site gebouwd met de melding aan, de echte achterkant
// (achterkant/lanceringsmelding.mjs) op een SQLite in het geheugen, en nagebootste Turnstile en Lettermint. Er gaat geen
// mail weg en er worden geen echte gegevens bewaard. Komt nooit in een upload (dist bevat alleen de gebouwde pagina's).
//
// De achterkant accepteert alleen https://mijnthuisplanner.nl; deze server gedraagt zich daarom als dat domein: het adres
// en de Origin gaan als https://mijnthuisplanner.nl naar binnen, en verwijzingen (Location) komen terug als dit adres.
//
// Alleen voor de tests: /__proef/mails, /__proef/rijen, /__proef/reset, /__proef/mailstatus?s=500.
//   node testhulp/melding-proefserver.mjs [poort]   (standaard 5186)
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aanmelden, afmelden, bevestigen } from '../achterkant/lanceringsmelding.mjs';
import { bouw } from '../bouw.mjs';
import { startVoorbeeld } from '../voorbeeld.mjs';
import { d1, nieuweDatabase } from './d1-sqlite.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const BASIS = 'https://mijnthuisplanner.nl';
const VERSIE = '2026-10-26';

/**
 * Start de proef. publicatie: true bouwt de openbare versie (vindbaar), met duidelijk verzonnen bedrijfsgegevens.
 * Geeft { server, eigen, reset, mails, rijen } terug.
 */
export async function startProef({ poort = 5186, publicatie = false } = {}) {
  const EIGEN = `http://127.0.0.1:${poort}`;
  const echt = JSON.parse(readFileSync(path.resolve(HIER, '../gegevens.json'), 'utf8'));
  const DIST = mkdtempSync(path.join(tmpdir(), 'tp-melding-proef-'));
  bouw({ uit: DIST, publicatie, gegevens: { ...echt, publicatieVrijgegeven: publicatie,
    bedrijf: { ...echt.bedrijf, naam: 'Proefpersoon', email: 'contact@test.invalid' },
    lanceringsmelding: { ...echt.lanceringsmelding, modus: 'aan', turnstileSitekey: '0x4AAAAAAAproefsleutel', toestemmingVersie: VERSIE } } });

  let sqlite, mails, mailStatus;
  function reset() { sqlite = nieuweDatabase(); mails = []; mailStatus = 202; }
  reset();

  const nep = async (url, init) => {
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      const ok = new URLSearchParams(init.body).get('response') === 'proef-turnstile-token';
      return Response.json({ success: ok, action: 'lanceringsmelding', hostname: 'mijnthuisplanner.nl' });
    }
    if (url === 'https://api.lettermint.co/v1/send') {
      mails.push(JSON.parse(init.body));
      return new Response('{}', { status: mailStatus });
    }
    throw new Error('onverwacht verzoek naar ' + url);
  };

  const env = () => ({
    LANCERINGSMELDING_AAN: 'ja', DB: d1(sqlite), TURNSTILE_SECRET: 'proef-geheim', LETTERMINT_TOKEN: 'proef-token',
    MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>', BASIS_URL: BASIS, TOESTEMMING_VERSIE: VERSIE,
    ASSETS: { fetch: async req => new Response(readFileSync(path.join(DIST, new URL(req.url).pathname.slice(1) + '.html'), 'utf8')) },
  });

  /** Het verzoek zoals het op het echte domein binnenkomt, en het antwoord terug naar dit adres. */
  function alsDomein(request) {
    const u = new URL(request.url);
    const headers = new Headers(request.headers);
    if (headers.get('origin') === EIGEN) headers.set('origin', BASIS);
    return new Request(BASIS + u.pathname + u.search, { method: request.method, headers, body: request.body, duplex: 'half' });
  }
  function terug(antwoord) {
    const loc = antwoord.headers.get('location');
    if (!loc?.startsWith(BASIS)) return antwoord;
    const h = new Headers(antwoord.headers);
    h.set('location', EIGEN + loc.slice(BASIS.length));
    return new Response(antwoord.body, { status: antwoord.status, headers: h });
  }

  async function api(request) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/__proef/mails') return Response.json(mails);
    if (pathname === '/__proef/rijen') return Response.json(sqlite.prepare('SELECT email, status, toestemming_versie FROM aanmelding ORDER BY id').all());
    if (pathname === '/__proef/reset') { reset(); return new Response('ok'); }
    if (pathname === '/__proef/mailstatus') { mailStatus = Number(searchParams.get('s')); return new Response('ok'); }
    const r = alsDomein(request);
    if (pathname === '/api/lanceringsmelding') return terug(await aanmelden(r, env(), { fetcher: nep }));
    if (pathname === '/api/lanceringsmelding/bevestig') return terug(await bevestigen(r, env()));
    if (pathname === '/api/lanceringsmelding/afmelden') return terug(await afmelden(r, env()));
    return null;
  }

  const server = await startVoorbeeld(poort, DIST, { api });
  return { server, eigen: EIGEN, reset, mails: () => mails, rijen: () => sqlite.prepare('SELECT * FROM aanmelding').all() };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { eigen } = await startProef({ poort: Number(process.argv[2] ?? 5186) });
  console.log(`Proef lanceringsmelding op ${eigen}/ (geen netwerk, geen echte mail)`);
}
