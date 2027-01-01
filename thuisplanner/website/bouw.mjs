#!/usr/bin/env node
// Thuisplanner: de publieke website (mijnthuisplanner.nl) bouwen. Zonder afhankelijkheden: Node leest de pagina's in
// src/, vult kop, voet en instellingen in (gegevens.json), kopieert Design System v1 (thuisplanner/ontwerp/v1) en
// schrijft dist/ met de beveiligingsheaders voor Cloudflare Pages.
//
//   node bouw.mjs                voorbeeldbouw: lege bedrijfsgegevens zichtbaar als "nog in te vullen", niet
//                                vindbaar (noindex); alleen om lokaal te bekijken en te testen
//   node bouw.mjs --publicatie   publicatiebouw: weigert bij lege of onvolledige bedrijfsgegevens of een ongeldige
//                                instelling; alleen deze bouw mag online
//   node bouw.mjs --test         besloten testbouw voor een afgeschermde testomgeving (pages.dev): geen bedrijfsgegevens
//                                nodig (ontbrekende gegevens: "volgt vóór de openbare publicatie"), een balk "Besloten
//                                testversie", niet vindbaar, lanceringsmelding uit
//   De publicatiebouw vraagt daarnaast publicatieVrijgegeven: true in gegevens.json (pas na beoordeling door de eigenaar).
//
// De site heeft geen cookies, geen analyse en geen verzoeken naar andere sites; de CSP dwingt dat af. Alleen de homepage
// heeft JavaScript: website.js voor de voorbeelden (alles in het geheugen van de pagina; de velden hebben geen naam en geen
// formulier, dus er kan niets worden verstuurd). Een formulier is er alleen als de lanceringsmelding aan staat
// (gegevens.json, lanceringsmelding.modus 'aan'): dan ook lanceringsmelding.js, dat Turnstile pas laadt bij gebruik.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const ONTWERP = path.resolve(HIER, '../ontwerp/v1');
const TURNSTILE = 'https://challenges.cloudflare.com';
const EIGEN_SCRIPT = '<script src="/lanceringsmelding.js" defer>';
const DEMO_SCRIPT = '<script src="/website.js" defer>';
const STATUS = {
  beta: { tekst: 'Gebouwd, in test', klasse: 'status-beta' },
  ontwikkeling: { tekst: 'In ontwikkeling', klasse: 'status-ontwikkeling' },
  toekomst: { tekst: 'Toekomstplan', klasse: 'status-toekomst' },
};

/** Controleert de instellingen. Geeft een lijst fouten (leeg = in orde). */
export function instellingFouten(g, { publicatie, test = false }) {
  const f = [];
  if (publicatie && test) f.push('kies een publicatiebouw of een besloten testbouw, niet allebei');
  // De openbare publicatie heeft een eigen slot: pas als de eigenaar de juridische en contactgegevens heeft beoordeeld.
  if (publicatie && g.publicatieVrijgegeven !== true) f.push('publicatieVrijgegeven staat niet op true: de juridische en contactgegevens zijn nog niet beoordeeld (publicatie geweigerd)');
  if (g.basisUrl !== 'https://mijnthuisplanner.nl') f.push('basisUrl moet https://mijnthuisplanner.nl zijn');
  if (!['beta', 'app'].includes(g.start?.modus)) f.push("start.modus moet 'beta' of 'app' zijn");
  if (g.start?.modus === 'app' && !/^https:\/\/app\.mijnthuisplanner\.nl\/?$/.test(g.start.appUrl ?? '')) f.push('start.appUrl moet https://app.mijnthuisplanner.nl zijn');
  const b = g.bedrijf ?? {};
  const leeg = v => typeof v !== 'string' || !v.trim();
  if (!leeg(b.email) && !/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(b.email)) f.push('bedrijf.email is geen e-mailadres');
  if (!leeg(b.kvk) && !/^\d{8}$/.test(b.kvk)) f.push('bedrijf.kvk moet 8 cijfers zijn');
  if (!leeg(b.btw) && !/^NL[0-9A-Z]{9}B[0-9]{2}$/.test(b.btw)) f.push('bedrijf.btw is geen Nederlands btw-id (NL…B..)');
  if (b.adresAfgeschermd && !leeg(b.adres)) f.push('bedrijf.adres moet leeg zijn als het adres is afgeschermd');
  for (const [k, v] of Object.entries(b)) if (typeof v === 'string' && /[<>]/.test(v)) f.push(`bedrijf.${k} bevat < of >`);
  if (typeof b.ingeschreven !== 'boolean') f.push('bedrijf.ingeschreven moet true of false zijn');
  if (b.ingeschreven === false && (!leeg(b.kvk) || !leeg(b.btw))) f.push('bedrijf.kvk en bedrijf.btw horen leeg te zijn zolang bedrijf.ingeschreven false is');
  if (publicatie) {
    // Altijd nodig, ook voor een aankondigingsversie zonder inschrijving: wie verantwoordelijk is en een contactadres.
    if (leeg(b.naam)) f.push('bedrijf.naam (de verantwoordelijke) is leeg (publicatie geweigerd)');
    if (leeg(b.email)) f.push('bedrijf.email (het contactadres) is leeg (publicatie geweigerd)');
    // Alleen na inschrijving bij de KvK: KvK-nummer en vestigingsadres (of afgeschermd).
    if (b.ingeschreven === true) {
      if (leeg(b.kvk)) f.push('bedrijf.kvk is leeg (publicatie geweigerd)');
      if (leeg(b.adres) && !b.adresAfgeschermd) f.push('bedrijf.adres is leeg en niet afgeschermd (publicatie geweigerd)');
    }
  }
  const l = g.lanceringsmelding ?? {};
  if (!['uit', 'aan'].includes(l.modus)) f.push("lanceringsmelding.modus moet 'uit' of 'aan' zijn");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(l.toestemmingVersie ?? '')) f.push('lanceringsmelding.toestemmingVersie moet een datum zijn (JJJJ-MM-DD)');
  if (test && l.modus === 'aan') f.push('in een besloten testbouw staat de lanceringsmelding uit');
  if (l.modus === 'aan') {
    // Geen formulier zonder spamcontrole of zonder contactadres: aanmeldingen mogen niet verloren gaan of vastlopen.
    if (!/^0x[0-9A-Za-z_-]{10,}$/.test(l.turnstileSitekey ?? '')) f.push('lanceringsmelding.turnstileSitekey ontbreekt of is ongeldig (verplicht als de melding aan staat)');
    if (leeg(b.email)) f.push('bedrijf.email is verplicht als de lanceringsmelding aan staat (afmelden en vragen)');
  }
  const lijst = g.functies?.lijst;
  if (!Array.isArray(lijst) || !lijst.length) f.push('functies.lijst ontbreekt');
  else for (const [i, x] of lijst.entries()) {
    if (!STATUS[x?.status]) f.push(`functies.lijst[${i}].status moet 'beta', 'ontwikkeling' of 'toekomst' zijn`);
    if (leeg(x?.naam) || leeg(x?.tekst)) f.push(`functies.lijst[${i}] mist naam of tekst`);
    for (const v of [x?.naam, x?.tekst]) if (typeof v === 'string' && /[<>]/.test(v)) f.push(`functies.lijst[${i}] bevat < of >`);
  }
  return f;
}

const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const OPEN = '<span class="nog-invullen">nog in te vullen</span>';

/** De Content-Security-Policy. Standaard niets van buiten, geen scripts en geen formulieren; `demo`: de homepage zonder
 *  formulier, met alleen het eigen script (en zonder connect-src: dat script kan nergens verbinding mee maken). */
export function csp({ turnstile = false, formulier = false, demo = false } = {}) {
  if (turnstile) return `default-src 'none'; script-src 'self' ${TURNSTILE}; frame-src ${TURNSTILE}; connect-src 'self' ${TURNSTILE}; style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`;
  return `default-src 'none'; ${demo ? "script-src 'self'; " : ''}style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; base-uri 'none'; form-action ${formulier ? "'self'" : "'none'"}; frame-ancestors 'none'; upgrade-insecure-requests`;
}

/** De beveiligingsheaders (Cloudflare Pages, _headers). */
export function headers({ publicatie, lancering = false }) {
  const regels = [
    '/*',
    `  Content-Security-Policy: ${csp()}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=(), browsing-topics=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Cross-Origin-Resource-Policy: same-origin',
    '  Strict-Transport-Security: max-age=15552000',
    ...(publicatie ? [] : ['  X-Robots-Tag: noindex']),
    '',
    // De stijl heeft zijn inhoud in de naam (stijl.<hash>.css): een nieuwe versie is een nieuw bestand.
    '/stijl.*.css',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/lettertypen/*',
    '  Cache-Control: public, max-age=2592000',
    '',
    '/media/*',
    '  Cache-Control: public, max-age=2592000',
    '',
  ];
  // De homepage heeft een eigen script, en met de lanceringsmelding aan ook Turnstile. "! Naam" haalt de header van /*
  // eerst weg, zodat er niet twee CSP's tegelijk gelden. De pagina's voor bevestigen en afmelden posten alleen naar /api,
  // zonder script.
  const thuis = lancering ? { turnstile: true } : { demo: true };
  for (const [pad, opties] of [['/', thuis], ['/index.html', thuis], ...(lancering ? [
    ['/melding-bevestigen', { formulier: true }], ['/melding-bevestigen.html', { formulier: true }],
    ['/melding-afmelden', { formulier: true }], ['/melding-afmelden.html', { formulier: true }]] : [])]) {
    regels.push(pad, '  ! Content-Security-Policy', `  Content-Security-Policy: ${csp(opties)}`, '');
  }
  return regels.join('\n');
}

/** Toont of verbergt de blokken <!-- als:NAAM -->…<!-- /als:NAAM --> in een pagina. */
export function blokken(html, aan) {
  return html.replace(/<!--\s*als:([a-z-]+)\s*-->([\s\S]*?)<!--\s*\/als:\1\s*-->/g, (m, naam, inhoud) => (aan.has(naam) ? inhoud : ''));
}

/** Het statusoverzicht (toekomstpagina): per status een kolom met de onderdelen uit gegevens.json. */
function statusoverzichtHtml(lijst) {
  return Object.entries(STATUS).map(([sleutel, s]) => {
    const items = lijst.filter(x => x.status === sleutel)
      .map(x => `              <li><strong>${escape(x.naam)}</strong> <span>${escape(x.tekst)}</span></li>`).join('\n');
    return `          <div class="status-kolom">\n            <span class="status ${s.klasse}">${s.tekst}</span>\n            <ul>\n${items}\n            </ul>\n          </div>`;
  }).join('\n');
}

/** Wat een pagina aan scripts en formulieren mag bevatten. Met de lanceringsmelding uit: alleen de voorbeelden op de homepage. */
export function controleerVeilig(naam, html, { lancering }) {
  const zonderLd = html.replace(/<script type="application\/ld\+json">[^<]*<\/script>/g, '');
  for (const [s] of zonderLd.matchAll(/<script\b[^>]*>/gi)) {
    if (!(naam === 'index.html' && (s === DEMO_SCRIPT || (lancering && s === EIGEN_SCRIPT)))) throw new Error(`${naam}: script niet toegestaan (${s})`);
  }
  if (/<iframe|javascript:|\son[a-z]+=/i.test(html)) throw new Error(`${naam}: geen frames of event-handlers toegestaan`);
  for (const [f] of html.matchAll(/<form\b[^>]*>/gi)) {
    if (!lancering) throw new Error(`${naam}: geen formulier zolang de lanceringsmelding uit staat`);
    if (!/\saction="\/api\/lanceringsmelding(\/bevestig|\/afmelden)?"/.test(f) || !/\smethod="post"/.test(f)) throw new Error(`${naam}: formulier alleen naar /api/lanceringsmelding (${f})`);
  }
  // De voorbeelden op de homepage: tekstvelden zonder naam (die kan een formulier niet versturen) en gewone knoppen.
  const zonderDemo = naam === 'index.html'
    ? html.replace(/<input id="[a-z]+" type="text"(?:(?!\sname=)[^>])*>/g, '').replace(/<button\b(?=[^>]*\stype="button")(?:(?!\s(?:name|form[a-z]*)=)[^>])*>/g, '') : html;
  if (!lancering && /<input|<textarea|<select|<button/i.test(zonderDemo)) throw new Error(`${naam}: geen invoervelden zolang de lanceringsmelding uit staat`);
}

export function bouw({ publicatie = false, test = false, gegevens = JSON.parse(readFileSync(path.join(HIER, 'gegevens.json'), 'utf8')), uit = path.join(HIER, 'dist') } = {}) {
  const fouten = instellingFouten(gegevens, { publicatie, test });
  if (fouten.length) throw new Error('Website niet gebouwd:\n- ' + fouten.join('\n- '));
  const b = gegevens.bedrijf;
  const lancering = gegevens.lanceringsmelding.modus === 'aan';
  // Een besloten testbouw toont ontbrekende gegevens als "volgt", niet als werk in uitvoering. Niets wordt verzonnen.
  const leegTekst = test ? '<span class="nog-invullen">volgt vóór de openbare publicatie</span>' : OPEN;
  const veld = v => (v && String(v).trim() ? escape(v) : leegTekst);
  const mail = b.email ? `<a href="mailto:${escape(b.email)}">${escape(b.email)}</a>` : leegTekst;
  const start = gegevens.start.modus === 'app'
    ? { href: gegevens.start.appUrl, tekst: 'Naar de app' }
    : { href: '/#meedoen', tekst: 'Over de besloten test' };
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: 'Thuisplanner', url: gegevens.basisUrl + '/', inLanguage: 'nl-NL' },
      { '@type': 'Organization', name: (b.ingeschreven && b.naam?.trim()) || 'Thuisplanner', url: gegevens.basisUrl + '/', logo: gegevens.basisUrl + '/logo.svg' },
    ],
  }).replace(/</g, '\\u003c');
  const waarden = {
    START_HREF: escape(start.href),
    START_TEKST: escape(start.tekst),
    BASIS_URL: gegevens.basisUrl,
    JAAR: String(new Date().getFullYear()),
    BEDRIJF_NAAM: veld(b.naam),
    // In de voettekst geen persoonsnaam zolang Thuisplanner een privéproject is (de naam staat waar de AVG die vraagt).
    BEDRIJF_NAAM_TEKST: b.ingeschreven && b.naam ? escape(b.naam) : 'Thuisplanner',
    BEDRIJF_KVK: veld(b.kvk),
    BEDRIJF_ADRES: b.adresAfgeschermd ? 'Afgeschermd in het Handelsregister' : veld(b.adres),
    BEDRIJF_BTW: b.btw ? escape(b.btw) : (publicatie ? 'Niet van toepassing' : leegTekst),
    TESTBALK: test ? '\n  <p class="testbalk" role="note">Besloten testversie · niet openbaar · inhoud en gegevens kunnen nog veranderen</p>' : '',
    CONTACT_MAIL: mail,
    STATUSOVERZICHT: statusoverzichtHtml(gegevens.functies.lijst),
    // De hoofdactie is altijd iets wat werkt: de aanmelding, of zolang die uit staat het voorbeeld op de homepage.
    HOOFDACTIE_HREF: lancering ? '/#lancering' : '/#ontdek',
    HOOFDACTIE_TEKST: lancering ? 'Houd mij op de hoogte' : 'Ontdek de app',
    TURNSTILE_SITEKEY: escape(gegevens.lanceringsmelding.turnstileSitekey),
    TOESTEMMING_VERSIE: escape(gegevens.lanceringsmelding.toestemmingVersie),
  };
  const src = path.join(HIER, 'src');
  const deel = n => readFileSync(path.join(src, 'delen', n), 'utf8');
  const vul = (html, extra = {}) => html.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
    const v = { ...waarden, ...extra }[k];
    if (v === undefined) throw new Error(`Onbekende plaatshouder ${m}`);
    return v;
  });
  const aan = new Set([lancering ? 'lancering-aan' : 'lancering-uit', b.ingeschreven ? 'ingeschreven' : 'niet-ingeschreven']);

  // Design System v1, de gedeelde stijl en de vernieuwde website in één bestand, in die volgorde.
  // Zonder commentaar: dat is voor de ontwikkelaar, niet voor de bezoeker.
  const stijl = (readFileSync(path.join(ONTWERP, 'tokens.css'), 'utf8') + '\n' + readFileSync(path.join(src, 'stijl.css'), 'utf8') + '\n' + readFileSync(path.join(src, 'website.css'), 'utf8'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const stijlNaam = `stijl.${createHash('sha256').update(stijl).digest('hex').slice(0, 10)}.css`;
  waarden.STIJL = '/' + stijlNaam;
  if (existsSync(uit)) rmSync(uit, { recursive: true, force: true });
  mkdirSync(path.join(uit, 'lettertypen'), { recursive: true });
  // melding-*.html zijn de pagina's van de lanceringsmelding (bevestigen, afmelden, uitkomsten): alleen als die aan staat.
  const paginas = readdirSync(src).filter(f => f.endsWith('.html') && (lancering || !f.startsWith('melding-'))).sort();
  for (const p of paginas) {
    const bron = readFileSync(path.join(src, p), 'utf8');
    const [, titel = 'Thuisplanner', beschrijving = ''] = bron.match(/^<!--\s*titel:\s*(.*?)\s*\|\s*beschrijving:\s*(.*?)\s*-->/) ?? [];
    const pad = p === 'index.html' ? '' : p.replace(/\.html$/, '');
    const vindbaar = publicatie && !p.startsWith('melding-') && p !== '404.html';
    const html = blokken(
      vul(deel('kop.html'), {
        TITEL: escape(titel), BESCHRIJVING: escape(beschrijving), CANONIEK: `${gegevens.basisUrl}/${pad}`,
        ROBOTS: vindbaar ? 'index, follow' : 'noindex, nofollow',
        LD: p === 'index.html' ? `\n  <script type="application/ld+json">${ld}</script>` : '',
        SCRIPT: p === 'index.html' ? `\n  ${DEMO_SCRIPT}</script>${lancering ? `\n  ${EIGEN_SCRIPT}</script>` : ''}` : '',
        BODY_KLASSE: p === 'index.html' ? ' class="thuis"' : '',
      })
      + vul(bron.replace(/^<!--[\s\S]*?-->\s*/, ''))
      + vul(deel('voet.html')),
      aan);
    if (/\{\{|<!--\s*\/?als:/.test(html)) throw new Error(`${p}: plaatshouder of blok niet verwerkt`);
    controleerVeilig(p, html, { lancering });
    writeFileSync(path.join(uit, p), html);
  }
  writeFileSync(path.join(uit, stijlNaam), stijl);
  copyFileSync(path.join(ONTWERP, 'lettertypen', 'manrope-latin.woff2'), path.join(uit, 'lettertypen', 'manrope-latin.woff2'));
  copyFileSync(path.join(ONTWERP, 'lettertypen', 'OFL.txt'), path.join(uit, 'lettertypen', 'OFL.txt'));
  for (const f of ['pictogram.svg', 'logo.svg', 'logo-donker.svg']) copyFileSync(path.join(ONTWERP, f), path.join(uit, f));
  copyFileSync(path.join(src, 'beeldmerk.svg'), path.join(uit, 'beeldmerk.svg'));
  copyFileSync(path.join(src, 'website.js'), path.join(uit, 'website.js'));
  // De beelden, alleen van de eigen site. Die van de vorige homepage blijven op hun adres bestaan.
  mkdirSync(path.join(uit, 'media'), { recursive: true });
  for (const f of readdirSync(path.join(src, 'media'))) copyFileSync(path.join(src, 'media', f), path.join(uit, 'media', f));
  if (lancering) copyFileSync(path.join(src, 'lanceringsmelding.js'), path.join(uit, 'lanceringsmelding.js'));
  writeFileSync(path.join(uit, '_headers'), headers({ publicatie, lancering }));
  // Een voorbeeld- of testbouw is herkenbaar: een markeerbestand in dist/, en nooit vindbaar.
  if (test) writeFileSync(path.join(uit, 'TESTVERSIE-NIET-OPENBAAR.txt'), 'Besloten testbouw: niet vindbaar, zonder bedrijfsgegevens, lanceringsmelding uit. Alleen voor een afgeschermde testomgeving (pages.dev).\n');
  else if (!publicatie) writeFileSync(path.join(uit, 'VOORBEELD-NIET-PUBLICEREN.txt'), 'Voorbeeldbouw: bedrijfsgegevens kunnen ontbreken. Publiceer alleen een bouw met --publicatie.\n');
  writeFileSync(path.join(uit, 'robots.txt'), publicatie ? `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${gegevens.basisUrl}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  const urls = paginas.filter(p => p !== '404.html' && !p.startsWith('melding-')).map(p => `  <url><loc>${gegevens.basisUrl}/${p === 'index.html' ? '' : p.replace(/\.html$/, '')}</loc></url>`);
  writeFileSync(path.join(uit, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
  return { uit, paginas };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const publicatie = process.argv.includes('--publicatie');
  const test = process.argv.includes('--test');
  const meldingUit = process.argv.includes('--melding-uit');
  try {
    const g = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'gegevens.json'), 'utf8'));
    const { uit, paginas } = bouw({ publicatie, test, ...(meldingUit ? { gegevens: { ...g, lanceringsmelding: { ...g.lanceringsmelding, modus: 'uit' } } } : {}) });
    const soort = test ? 'Besloten testbouw (niet vindbaar, zonder bedrijfsgegevens)' : publicatie ? 'Publicatiebouw' : 'Voorbeeldbouw (niet publiceren)';
    console.log(`${soort}: ${paginas.length} pagina's in ${path.relative(process.cwd(), uit) || uit}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
