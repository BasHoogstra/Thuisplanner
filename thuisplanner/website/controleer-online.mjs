#!/usr/bin/env node
// Thuisplanner-website: een online versie controleren (alleen lezen, zonder afhankelijkheden). Voor de besloten
// testversie op pages.dev en later voor de openbare site.
//
//   node controleer-online.mjs <basis-url> --test        besloten testversie: niet vindbaar, testbalk, geen functies
//   node controleer-online.mjs <basis-url> --publicatie  openbare site: vindbaar, geen testbalk, geen functies
//
// Controleert per pagina: status, CSP en de andere beveiligingsheaders, vindbaarheid, de testbalk, geen bronnen van
// buiten, geen script of formulier zolang de lanceringsmelding uit staat; verder 404, robots.txt, de stijl (cache) en het
// lettertype, en dat /api/lanceringsmelding niet bestaat (geen functies geüpload).
const [basisArg, ...vlaggen] = process.argv.slice(2);
const test = vlaggen.includes('--test');
const publicatie = vlaggen.includes('--publicatie');
if (!basisArg || test === publicatie) {
  console.error('Gebruik: node controleer-online.mjs <basis-url> --test | --publicatie');
  process.exit(2);
}
const basis = basisArg.replace(/\/+$/, '');
const PAGINAS = ['/', '/toekomst', '/privacy', '/mails', '/voorwaarden', '/bedrijfsgegevens'];
const CSP = "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests";
const fouten = [];
const goed = [];
const controleer = (ok, tekst) => (ok ? goed : fouten).push(tekst);

async function haal(pad) {
  const r = await fetch(basis + pad, { redirect: 'manual' });
  return { r, tekst: await r.text() };
}

for (const pad of PAGINAS) {
  const { r, tekst } = await haal(pad);
  controleer(r.status === 200, `${pad}: status ${r.status}`);
  const h = r.headers;
  controleer(h.get('content-security-policy') === CSP, `${pad}: CSP ${h.get('content-security-policy') === CSP ? 'zoals verwacht' : 'wijkt af: ' + h.get('content-security-policy')}`);
  controleer(h.get('x-content-type-options') === 'nosniff', `${pad}: nosniff`);
  controleer(/max-age=\d+/.test(h.get('strict-transport-security') ?? ''), `${pad}: HSTS`);
  controleer((h.get('referrer-policy') ?? '') === 'strict-origin-when-cross-origin', `${pad}: Referrer-Policy`);
  controleer(h.get('set-cookie') === null, `${pad}: geen cookies`);
  const noindexHeader = /noindex/i.test(h.get('x-robots-tag') ?? '');
  const noindexMeta = /<meta name="robots" content="noindex, nofollow">/.test(tekst);
  if (test) controleer(noindexHeader && noindexMeta, `${pad}: niet vindbaar (header en meta)`);
  else controleer(!noindexHeader && /content="index, follow"/.test(tekst), `${pad}: vindbaar`);
  controleer(test === /class="testbalk"/.test(tekst), `${pad}: testbalk ${test ? 'aanwezig' : 'afwezig'}`);
  const zonderLd = tekst.replace(/<script type="application\/ld\+json">[^<]*<\/script>/g, '');
  controleer(!/<script|<form|<iframe/i.test(zonderLd), `${pad}: geen script, formulier of frame`);
  const buiten = [...tekst.matchAll(/\s(?:src|href)="(https?:\/\/[^"]+)"/g)].map(m => m[1]).filter(u => !/^https:\/\/(app\.)?mijnthuisplanner\.nl(\/|$)/.test(u));
  controleer(buiten.length === 0, `${pad}: niets van buiten${buiten.length ? ' (' + buiten.join(', ') + ')' : ''}`);
  if (pad === '/') {
    const stijl = tekst.match(/href="(\/stijl\.[0-9a-f]{10}\.css)"/)?.[1];
    controleer(!!stijl, '/: stijlbestand met hash');
    if (stijl) {
      const s = await fetch(basis + stijl);
      controleer(s.status === 200 && /immutable/.test(s.headers.get('cache-control') ?? ''), `${stijl}: 200 en immutable`);
    }
  }
}
const f = await fetch(basis + '/lettertypen/manrope-latin.woff2');
controleer(f.status === 200 && /font\/woff2/.test(f.headers.get('content-type') ?? ''), `lettertype: ${f.status} ${f.headers.get('content-type')}`);
const n = await haal('/bestaat-niet-' + Date.now());
controleer(n.r.status === 404 && /Deze pagina bestaat niet/.test(n.tekst), `404: status ${n.r.status}`);
const robots = await haal('/robots.txt');
controleer(test ? /Disallow: \/\s*$/m.test(robots.tekst) : /Allow: \//.test(robots.tekst), `robots.txt: ${test ? 'alles uitgesloten' : 'vindbaar'}`);
const api = await fetch(basis + '/api/lanceringsmelding', { method: 'POST' });
controleer(api.status === 404 || api.status === 405, `/api/lanceringsmelding: ${api.status} (geen functies online)`);
const markeer = await fetch(basis + '/TESTVERSIE-NIET-OPENBAAR.txt');
if (!test) controleer(markeer.status === 404, 'openbare site: geen testmarkering');

console.log(`${goed.length} in orde, ${fouten.length} fout`);
for (const x of fouten) console.log('FOUT: ' + x);
process.exit(fouten.length ? 1 : 0);
