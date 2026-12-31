#!/usr/bin/env node
// Thuisplanner-website: een online versie controleren (alleen lezen, zonder afhankelijkheden). Voor de besloten
// testversie op pages.dev en voor de openbare site.
//
//   node controleer-online.mjs <basis-url> --test        besloten testversie: niet vindbaar, testbalk
//   node controleer-online.mjs <basis-url> --publicatie  openbare site: vindbaar, geen testbalk
//   ... --melding                                         de lanceringsmelding staat aan (anders: uit, geen functies)
//
// Controleert per pagina: status, CSP en de andere beveiligingsheaders, vindbaarheid, de testbalk, geen bronnen van
// buiten, geen script of formulier (op de homepage alleen website.js, en met de melding aan het formulier met zijn script);
// verder 404, robots.txt, de stijl (cache) en het lettertype. Met de melding uit: /api/lanceringsmelding bestaat niet.
// Met de melding aan: de functies antwoorden (alleen met ongeldige verzoeken, dus zonder iets op te slaan of te mailen),
// de meldingpagina's, de privacytekst en, op het echte domein, dat www doorstuurt naar het hoofddomein.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { csp } from './bouw.mjs';

const ROBOTS_NOINDEX = /<meta name="robots" content="noindex, nofollow">/;

/** Controleert een online versie; geeft { goed, fouten } (lijsten met teksten). */
export async function controleerOnline(basisUrl, { test = false, melding = false, fetcher = fetch } = {}) {
  const basis = basisUrl.replace(/\/+$/, '');
  const PAGINAS = ['/', '/toekomst', '/privacy', '/privacy-app', '/mails', '/voorwaarden', '/bedrijfsgegevens'];
  const fouten = [];
  const goed = [];
  const controleer = (ok, tekst) => (ok ? goed : fouten).push(tekst);
  const haal = async (pad, init = {}) => {
    const r = await fetcher(basis + pad, { redirect: 'manual', ...init });
    return { r, tekst: await r.text() };
  };

  for (const pad of PAGINAS) {
    const { r, tekst } = await haal(pad);
    controleer(r.status === 200, `${pad}: status ${r.status}`);
    const h = r.headers;
    const CSP = csp(pad !== '/' ? {} : melding ? { turnstile: true } : { demo: true });
    controleer(h.get('content-security-policy') === CSP, `${pad}: CSP ${h.get('content-security-policy') === CSP ? 'zoals verwacht' : 'wijkt af: ' + h.get('content-security-policy')}`);
    controleer(h.get('x-content-type-options') === 'nosniff', `${pad}: nosniff`);
    controleer(/max-age=\d+/.test(h.get('strict-transport-security') ?? ''), `${pad}: HSTS`);
    controleer((h.get('referrer-policy') ?? '') === 'strict-origin-when-cross-origin', `${pad}: Referrer-Policy`);
    controleer(h.get('set-cookie') === null, `${pad}: geen cookies`);
    const noindexHeader = /noindex/i.test(h.get('x-robots-tag') ?? '');
    const noindexMeta = ROBOTS_NOINDEX.test(tekst);
    if (test) controleer(noindexHeader && noindexMeta, `${pad}: niet vindbaar (header en meta)`);
    else controleer(!noindexHeader && /content="index, follow"/.test(tekst), `${pad}: vindbaar`);
    controleer(test === /class="testbalk"/.test(tekst), `${pad}: testbalk ${test ? 'aanwezig' : 'afwezig'}`);
    let rest = tekst.replace(/<script type="application\/ld\+json">[^<]*<\/script>/g, '');
    if (pad === '/') {
      // Alleen de eigen scripts, elk precies één keer: de voorbeelden, en met de melding aan ook de lanceringsmelding.
      const EIGEN = ['<script src="/website.js" defer>', ...(melding ? ['<script src="/lanceringsmelding.js" defer>'] : [])];
      const scripts = rest.match(/<script\b[^>]*>/g) ?? [];
      controleer(scripts.length === EIGEN.length && EIGEN.every(x => scripts.includes(x)), '/: alleen de eigen scripts');
      for (const x of EIGEN) rest = rest.replace(x + '</script>', '');
      if (melding) {
        // Precies één formulier, naar de eigen functie; Turnstile wordt pas bij gebruik geladen.
        const formulieren = rest.match(/<form\b[^>]*>/g) ?? [];
        controleer(formulieren.length === 1 && /id="lanceringsformulier" action="\/api\/lanceringsmelding" method="post"/.test(formulieren[0]), '/: alleen het formulier van de lanceringsmelding');
        rest = rest.replace(/<form\b[^>]*id="lanceringsformulier"[^>]*>/, '');
      }
      controleer(!/<script|<form|<iframe/i.test(rest), '/: verder geen script, formulier of frame');
    } else {
      controleer(!/<script|<form|<iframe/i.test(rest), `${pad}: geen script, formulier of frame`);
    }
    const buiten = [...tekst.matchAll(/\s(?:src|href)="(https?:\/\/[^"]+)"/g)].map(m => m[1]).filter(u => !/^https:\/\/(app\.)?mijnthuisplanner\.nl(\/|$)/.test(u));
    controleer(buiten.length === 0, `${pad}: niets van buiten${buiten.length ? ' (' + buiten.join(', ') + ')' : ''}`);
    if (pad === '/') {
      const stijl = tekst.match(/href="(\/stijl\.[0-9a-f]{10}\.css)"/)?.[1];
      controleer(!!stijl, '/: stijlbestand met hash');
      if (stijl) {
        const s = await fetcher(basis + stijl);
        controleer(s.status === 200 && /immutable/.test(s.headers.get('cache-control') ?? ''), `${stijl}: 200 en immutable`);
      }
    }
  }
  const f = await fetcher(basis + '/lettertypen/manrope-latin.woff2');
  controleer(f.status === 200 && /font\/woff2/.test(f.headers.get('content-type') ?? ''), `lettertype: ${f.status} ${f.headers.get('content-type')}`);
  const demo = await fetcher(basis + '/website.js');
  controleer(demo.status === 200 && /javascript/.test(demo.headers.get('content-type') ?? ''), `/website.js: ${demo.status}`);
  const n = await haal('/bestaat-niet-' + Date.now());
  controleer(n.r.status === 404 && /Deze pagina bestaat niet/.test(n.tekst), `404: status ${n.r.status}`);
  const robots = await haal('/robots.txt');
  controleer(test ? /Disallow: \/\s*$/m.test(robots.tekst) : /Allow: \//.test(robots.tekst), `robots.txt: ${test ? 'alles uitgesloten' : 'vindbaar'}`);

  if (!melding) {
    const api = await fetcher(basis + '/api/lanceringsmelding', { method: 'POST' });
    controleer(api.status === 404 || api.status === 405, `/api/lanceringsmelding: ${api.status} (geen functies online)`);
  } else {
    // Alleen verzoeken die niets opslaan en niets mailen.
    const get = await fetcher(basis + '/api/lanceringsmelding', { redirect: 'manual' });
    controleer(get.status === 405, `/api/lanceringsmelding (GET): ${get.status}${get.status === 503 ? ' (staat uit of instellingen ontbreken)' : ''}`);
    const vreemd = await fetcher(basis + '/api/lanceringsmelding', { method: 'POST', redirect: 'manual',
      headers: { origin: 'https://elders.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=x' });
    controleer(vreemd.status === 403, `/api/lanceringsmelding: andere herkomst geweigerd (${vreemd.status})`);
    for (const soort of ['bevestig', 'afmelden']) {
      const r = await fetcher(`${basis}/api/lanceringsmelding/${soort}?t=controle`, { redirect: 'manual' });
      const h = r.headers;
      controleer(r.status === 303 && /\/melding-link$/.test(h.get('location') ?? ''), `/api/lanceringsmelding/${soort}: ongeldige link naar /melding-link (${r.status})`);
      controleer(h.get('referrer-policy') === 'same-origin' && h.get('cache-control') === 'no-store' && /noindex/.test(h.get('x-robots-tag') ?? ''),
        `/api/lanceringsmelding/${soort}: headers (same-origin, no-store, noindex)`);
    }
    const js = await fetcher(basis + '/lanceringsmelding.js');
    controleer(js.status === 200 && /javascript/.test(js.headers.get('content-type') ?? ''), `/lanceringsmelding.js: ${js.status}`);
    for (const p of ['/melding-bijna', '/melding-bevestigd', '/melding-afgemeld', '/melding-fout', '/melding-link']) {
      const { r, tekst } = await haal(p);
      controleer(r.status === 200 && ROBOTS_NOINDEX.test(tekst), `${p}: 200 en niet vindbaar`);
    }
    const formulierPagina = await fetcher(basis + '/melding-bevestigen');
    controleer(formulierPagina.headers.get('content-security-policy') === csp({ formulier: true }), "/melding-bevestigen: CSP met form-action 'self'");
    const privacy = (await haal('/privacy')).tekst;
    controleer(/id="lanceringsmelding"/.test(privacy) && /24 maanden/.test(privacy), '/privacy: de lanceringsmelding met de bewaartermijn van 24 maanden');
    const host = new URL(basis).hostname;
    if (host === 'mijnthuisplanner.nl') {
      const www = await fetcher(`https://www.${host}/`, { redirect: 'manual' });
      const loc = www.headers.get('location') ?? '';
      controleer([301, 308].includes(www.status) && loc === `https://${host}/`, `www stuurt door naar https://${host}/ (${www.status} ${loc})`.trim());
    }
  }
  const markeer = await fetcher(basis + '/TESTVERSIE-NIET-OPENBAAR.txt');
  if (!test) controleer(markeer.status === 404, 'openbare site: geen testmarkering');
  return { goed, fouten };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [basisArg, ...vlaggen] = process.argv.slice(2);
  const test = vlaggen.includes('--test');
  const publicatie = vlaggen.includes('--publicatie');
  if (!basisArg || test === publicatie || vlaggen.some(v => !['--test', '--publicatie', '--melding'].includes(v))) {
    console.error('Gebruik: node controleer-online.mjs <basis-url> --test | --publicatie [--melding]');
    process.exit(2);
  }
  const { goed, fouten } = await controleerOnline(basisArg, { test, melding: vlaggen.includes('--melding') });
  console.log(`${goed.length} in orde, ${fouten.length} fout`);
  for (const x of fouten) console.log('FOUT: ' + x);
  process.exit(fouten.length ? 1 : 0);
}
