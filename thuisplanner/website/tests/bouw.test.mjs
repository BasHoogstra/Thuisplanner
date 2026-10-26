// Thuisplanner-website: de bouw (bouw.mjs). Zonder afhankelijkheden: node --test tests/
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { blokken, bouw, controleerVeilig, headers, instellingFouten } from '../bouw.mjs';
import { headersVoor, leesHeaders } from '../voorbeeld.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const ECHT = JSON.parse(readFileSync(path.resolve(HIER, '../gegevens.json'), 'utf8'));
const TOKENS = readFileSync(path.resolve(HIER, '../../ontwerp/v1/tokens.css'), 'utf8');
const STIJL = readFileSync(path.resolve(HIER, '../src/stijl.css'), 'utf8');
// Alleen voor de test: duidelijk verzonnen gegevens, nooit in gegevens.json.
const PROEF = { ...ECHT, bedrijf: { naam: 'Proefbedrijf & Zonen', kvk: '12345678', adres: 'Proefstraat 1, 1234 AB Proefstad', adresAfgeschermd: false, email: 'contact@test.invalid', btw: '' } };
const MET_MELDING = { ...PROEF, lanceringsmelding: { ...PROEF.lanceringsmelding, modus: 'aan', turnstileSitekey: '0x4AAAAAAAproefsleutel' } };
const tijdelijk = () => mkdtempSync(path.join(tmpdir(), 'tp-website-'));
const lees = (map, f) => readFileSync(path.join(map, f), 'utf8');
const paginas = map => readdirSync(map).filter(f => f.endsWith('.html'));

test('de echte gegevens.json bevat nog geen bedrijfsgegevens, en de publicatiebouw weigert dat', () => {
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk() }), /bedrijf\.naam is leeg[\s\S]*bedrijf\.email is leeg[\s\S]*bedrijf\.kvk is leeg/);
  for (const k of ['naam', 'kvk', 'adres', 'email', 'btw']) assert.equal(ECHT.bedrijf[k], '', k);
});

test('de lanceringsmelding staat in de repository uit, zonder sleutel', () => {
  assert.equal(ECHT.lanceringsmelding.modus, 'uit');
  assert.equal(ECHT.lanceringsmelding.turnstileSitekey, '');
});

test('voorbeeldbouw: lege gegevens zichtbaar als "nog in te vullen", niet vindbaar, en herkenbaar als voorbeeld', () => {
  const uit = tijdelijk();
  bouw({ uit });
  assert.match(lees(uit, 'bedrijfsgegevens.html'), /nog in te vullen/);
  assert.match(lees(uit, 'index.html'), /<meta name="robots" content="noindex, nofollow">/);
  assert.match(lees(uit, '_headers'), /X-Robots-Tag: noindex/);
  assert.match(lees(uit, 'robots.txt'), /Disallow: \//);
  assert.ok(existsSync(path.join(uit, 'VOORBEELD-NIET-PUBLICEREN.txt')));
});

test('publicatiebouw met volledige gegevens: vindbaar, geen plaatshouders, geen voorbeeldmarkering, gegevens ontsnapt', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: PROEF, uit });
  for (const p of paginas(uit)) assert.doesNotMatch(lees(uit, p), /nog in te vullen|\{\{|__TOKEN__/, p);
  assert.match(lees(uit, 'index.html'), /content="index, follow"/);
  assert.match(lees(uit, '404.html'), /content="noindex, nofollow"/);
  assert.doesNotMatch(lees(uit, '_headers'), /X-Robots-Tag/);
  assert.match(lees(uit, 'robots.txt'), /Disallow: \/api\/\nSitemap: https:\/\/mijnthuisplanner\.nl\/sitemap\.xml/);
  assert.ok(!existsSync(path.join(uit, 'VOORBEELD-NIET-PUBLICEREN.txt')));
  assert.match(lees(uit, 'bedrijfsgegevens.html'), /Proefbedrijf &amp; Zonen/);
  assert.match(lees(uit, 'bedrijfsgegevens.html'), /<dd>12345678<\/dd>/);
  assert.match(lees(uit, 'bedrijfsgegevens.html'), /Niet van toepassing/);
  const sitemap = lees(uit, 'sitemap.xml');
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort(),
    ['https://mijnthuisplanner.nl/', 'https://mijnthuisplanner.nl/bedrijfsgegevens', 'https://mijnthuisplanner.nl/mails', 'https://mijnthuisplanner.nl/privacy', 'https://mijnthuisplanner.nl/voorwaarden']);
});

test('SEO: titel, beschrijving, canonieke link, Open Graph, één h1 en gestructureerde gegevens op de homepage', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: PROEF, uit });
  for (const p of paginas(uit)) {
    const html = lees(uit, p);
    assert.match(html, /<html lang="nl">/, p);
    assert.match(html, /<title>[^<]{10,70}<\/title>/, p);
    assert.match(html, /<meta name="description" content="[^"]{30,}">/, p);
    assert.match(html, /<link rel="canonical" href="https:\/\/mijnthuisplanner\.nl\/[a-z0-9-]*">/, p);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${p}: één h1`);
  }
  const ld = JSON.parse(lees(uit, 'index.html').match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.deepEqual(ld['@graph'].map(x => x['@type']), ['WebSite', 'Organization']);
  assert.equal(ld['@graph'][1].name, 'Proefbedrijf & Zonen');
});

test('ongeldige instellingen worden geweigerd', () => {
  const met = (aanpassing) => ({ ...PROEF, ...aanpassing, bedrijf: { ...PROEF.bedrijf, ...(aanpassing.bedrijf ?? {}) } });
  assert.match(instellingFouten(met({ basisUrl: 'https://voorbeeld.nl' }), { publicatie: false }).join(), /basisUrl/);
  assert.match(instellingFouten(met({ start: { modus: 'app', appUrl: 'https://app.voorbeeld.nl' } }), { publicatie: false }).join(), /appUrl/);
  assert.match(instellingFouten(met({ bedrijf: { kvk: '1234' } }), { publicatie: false }).join(), /kvk/);
  assert.match(instellingFouten(met({ bedrijf: { email: 'geen-adres' } }), { publicatie: false }).join(), /email/);
  assert.match(instellingFouten(met({ bedrijf: { naam: '<script>' } }), { publicatie: false }).join(), /< of >/);
  assert.match(instellingFouten(met({ bedrijf: { btw: 'NL123' } }), { publicatie: false }).join(), /btw/);
  assert.match(instellingFouten(met({ bedrijf: { adresAfgeschermd: true } }), { publicatie: false }).join(), /afgeschermd/);
  assert.deepEqual(instellingFouten(met({ bedrijf: { adres: '', adresAfgeschermd: true } }), { publicatie: true }), []);
  // De lanceringsmelding: aan alleen met een geldige sitekey en een contactadres.
  assert.match(instellingFouten(met({ lanceringsmelding: { modus: 'aan', turnstileSitekey: '', toestemmingVersie: '2026-10-26' } }), { publicatie: false }).join(), /turnstileSitekey/);
  assert.match(instellingFouten({ ...MET_MELDING, bedrijf: { ...MET_MELDING.bedrijf, email: '' } }, { publicatie: false }).join(), /bedrijf\.email is verplicht/);
  assert.match(instellingFouten(met({ lanceringsmelding: { modus: 'misschien', toestemmingVersie: '2026-10-26' } }), { publicatie: false }).join(), /modus/);
  // De mogelijkheden: alleen bekende statussen, geen HTML.
  assert.match(instellingFouten(met({ functies: { lijst: [{ naam: 'X', status: 'binnenkort', tekst: 'Y' }] } }), { publicatie: false }).join(), /status/);
  assert.match(instellingFouten(met({ functies: { lijst: [{ naam: '<b>X</b>', status: 'beta', tekst: 'Y' }] } }), { publicatie: false }).join(), /< of >/);
});

test('de knop: nu naar "meedoen met de bèta", later met één instelling naar de app', () => {
  const nu = tijdelijk();
  bouw({ uit: nu });
  assert.match(lees(nu, 'index.html'), /<a class="knop knop-groot" href="\/#meedoen">Meedoen met de bèta<\/a>/);
  assert.match(lees(nu, 'index.html'), /id="meedoen"[\s\S]*voorlopig op uitnodiging/);
  const later = tijdelijk();
  bouw({ uit: later, gegevens: { ...PROEF, start: { modus: 'app', appUrl: 'https://app.mijnthuisplanner.nl' } } });
  assert.match(lees(later, 'index.html'), /<a class="knop knop-groot" href="https:\/\/app\.mijnthuisplanner\.nl">Naar de app<\/a>/);
});

test('de mogelijkheden komen uit gegevens.json, met het juiste statuslabel en ontsnapt', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  const lijst = ECHT.functies.lijst;
  assert.equal((html.match(/<li class="functie">/g) ?? []).length, lijst.length);
  for (const x of lijst) {
    const label = { beta: 'Klaar voor de bèta', ontwikkeling: 'In ontwikkeling', later: 'Later' }[x.status];
    assert.match(html, new RegExp(`${label}</span>\\s*<h3>${x.naam.replace(/[+]/g, '\\+')}</h3>`), x.naam);
  }
  // Wat nog niet gebouwd is, staat er niet als beschikbaar.
  assert.equal(lijst.find(x => x.naam === 'Herhalende taken').status, 'later');
  assert.equal(lijst.find(x => x.naam === 'Vakanties en paklijsten').status, 'ontwikkeling');
});

test('prijzen: alleen de afgesproken tekst, geen bedragen of abonnementsvormen', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  assert.match(html, /id="prijzen"[\s\S]*Tijdens de bèta gebruik je Thuisplanner gratis\. Over abonnementen en prijzen informeren we je ruim van tevoren\./);
  assert.doesNotMatch(html, /€|\beuro\b|per maand|per jaar|Premium|Gratis versie/i);
});

test('lanceringsmelding uit (standaard): geen formulier, geen invoerveld, geen script, geen Turnstile, geen meldingpagina\'s', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: PROEF, uit });
  for (const p of paginas(uit)) {
    const html = lees(uit, p).replace(/<script type="application\/ld\+json">[^<]*<\/script>/, '');
    assert.doesNotMatch(html, /<script|<iframe|<form|<input|<button|\son[a-z]+=|javascript:|challenges\.cloudflare/i, p);
    for (const [, attr, url] of html.matchAll(/\s(src|href|content)="(https?:\/\/[^"]+)"/g)) {
      assert.match(url, /^https:\/\/(app\.)?mijnthuisplanner\.nl(\/|$)/, `${p}: ${attr}=${url}`);
    }
  }
  assert.match(lees(uit, 'index.html'), /id="lancering"[\s\S]*Aanmelden kan binnenkort/);
  assert.ok(!existsSync(path.join(uit, 'lanceringsmelding.js')));
  assert.ok(!paginas(uit).some(p => p.startsWith('melding-')));
  assert.doesNotMatch(lees(uit, 'privacy.html'), /id="lanceringsmelding"/);
  assert.match(lees(uit, 'privacy.html'), /Geen cookies, geen analyse, geen formulieren/);
  assert.doesNotMatch(lees(uit, '_headers'), /challenges\.cloudflare|form-action 'self'/);
});

test('lanceringsmelding aan: formulier zonder vooraf aangevinkte toestemming, Turnstile alleen op de homepage, privacytekst erbij', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: MET_MELDING, uit });
  const html = lees(uit, 'index.html');
  assert.match(html, /<form class="melding-vlak" id="lanceringsformulier" action="\/api\/lanceringsmelding" method="post">/);
  assert.match(html, /<input id="lm-email" name="email" type="email"[^>]*required/);
  const vinkje = html.match(/<input id="lm-toestemming"[^>]*>/)[0];
  assert.match(vinkje, /type="checkbox"/);
  assert.match(vinkje, /required/);
  assert.doesNotMatch(vinkje, /checked/);
  assert.match(html, /<label for="lm-toestemming">[^<]*<strong>één e-mail<\/strong>/);
  assert.match(html, /name="versie" value="2026-10-26"/);
  assert.match(html, /name="website"[^>]*tabindex="-1"/);
  assert.match(html, /data-sitekey="0x4AAAAAAAproefsleutel"/);
  assert.match(html, /<script src="\/lanceringsmelding\.js" defer><\/script>/);
  // Turnstile staat niet in de pagina zelf: het eigen script laadt het pas bij gebruik van het formulier.
  assert.doesNotMatch(html, /challenges\.cloudflare\.com/);
  assert.match(lees(uit, 'lanceringsmelding.js'), /addEventListener\('focusin', laad\)/);
  for (const p of ['melding-bijna.html', 'melding-bevestigen.html', 'melding-afmelden.html', 'melding-bevestigd.html', 'melding-afgemeld.html', 'melding-link.html', 'melding-fout.html']) {
    assert.ok(existsSync(path.join(uit, p)), p);
    assert.match(lees(uit, p), /content="noindex, nofollow"/, p);
  }
  assert.equal(lees(uit, 'melding-bevestigen.html').split('__TOKEN__').length, 2);
  assert.doesNotMatch(lees(uit, 'sitemap.xml'), /melding-/);
  assert.match(lees(uit, 'privacy.html'), /id="lanceringsmelding"[\s\S]*grondslag is je toestemming[\s\S]*7 dagen/);
  assert.match(lees(uit, 'mails.html'), /De lanceringsmelding/);
});

test('beveiligingsheaders: strenge CSP overal; met de melding aan alleen de homepage met Turnstile, zonder dubbele CSP', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const h = lees(uit, '_headers');
  assert.match(h, /Content-Security-Policy: default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests/);
  for (const k of ['X-Content-Type-Options: nosniff', 'Referrer-Policy: strict-origin-when-cross-origin', 'Cross-Origin-Opener-Policy: same-origin', 'Strict-Transport-Security: max-age=15552000']) assert.ok(h.includes(k), k);
  assert.doesNotMatch(h, /includeSubDomains|preload/, 'HSTS geldt (nog) niet voor subdomeinen');
  const stijl = readdirSync(uit).find(f => /^stijl\.[0-9a-f]{10}\.css$/.test(f));
  assert.ok(stijl);
  assert.match(lees(uit, 'index.html'), new RegExp(`href="/${stijl.replace('.', '\\.')}"`));
  assert.ok(lees(uit, stijl).startsWith(TOKENS), 'Design System v1 staat er letterlijk in');
  assert.doesNotMatch(STIJL, /#[0-9a-f]{3,8}\b|rgba?\(/i, 'geen eigen kleurwaarden in de stijl');

  const kop = leesHeaders(headers({ publicatie: true, lancering: true }));
  const csp = pad => headersVoor(kop, pad)['Content-Security-Policy'];
  assert.match(csp('/'), /script-src 'self' https:\/\/challenges\.cloudflare\.com; frame-src https:\/\/challenges\.cloudflare\.com/);
  assert.match(csp('/'), /form-action 'self'/);
  assert.doesNotMatch(csp('/privacy'), /script-src|challenges/);
  assert.match(csp('/privacy'), /form-action 'none'/);
  assert.match(csp('/melding-bevestigen'), /form-action 'self'/);
  assert.doesNotMatch(csp('/melding-bevestigen'), /script-src/);
  assert.match(headersVoor(kop, '/stijl.0123456789.css')['Cache-Control'], /immutable/);
});

test('de veiligheidscontrole van de bouw houdt scripts, formulieren en invoervelden tegen zolang de melding uit staat', () => {
  assert.throws(() => controleerVeilig('x.html', '<script>alert(1)</script>', { lancering: false }), /script/);
  assert.throws(() => controleerVeilig('index.html', '<script src="/lanceringsmelding.js" defer></script>', { lancering: false }), /script/);
  assert.throws(() => controleerVeilig('x.html', '<form action="/api/lanceringsmelding" method="post">', { lancering: false }), /formulier/);
  assert.throws(() => controleerVeilig('x.html', '<input name="email">', { lancering: false }), /invoervelden/);
  assert.throws(() => controleerVeilig('x.html', '<a onclick="x()">', { lancering: false }), /event-handlers/);
  assert.throws(() => controleerVeilig('index.html', '<form action="https://elders.example/x" method="post">', { lancering: true }), /alleen naar/);
  assert.throws(() => controleerVeilig('privacy.html', '<script src="/lanceringsmelding.js" defer></script>', { lancering: true }), /script/);
  controleerVeilig('index.html', '<script type="application/ld+json">{}</script>', { lancering: false });
  assert.equal(blokken('a<!-- als:x -->b<!-- /als:x -->c<!-- als:y -->d<!-- /als:y -->', new Set(['x'])), 'abc');
});

test('links en ankers: elke interne link en elk anker bestaat (met de melding uit en aan)', () => {
  for (const gegevens of [PROEF, MET_MELDING]) {
    const uit = tijdelijk();
    bouw({ publicatie: true, gegevens, uit });
    for (const p of paginas(uit)) {
      const html = lees(uit, p);
      for (const [, url] of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
        if (/^(https:|mailto:)/.test(url)) continue;
        const [pad, anker] = url.split('#');
        const bestand = pad === '' ? p : pad === '/' ? 'index.html' : pad.replace(/^\//, '').replace(/^(?!.*\.[a-z0-9]+$)(.+)$/, '$1.html');
        assert.ok(existsSync(path.join(uit, bestand)), `${p}: ${url} bestaat niet`);
        if (anker) assert.match(lees(uit, bestand), new RegExp(`id="${anker}"`), `${p}: anker #${anker} ontbreekt`);
      }
    }
  }
});

test('prestaties: de homepage met stijl en lettertype blijft klein (zonder compressie)', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const grootte = f => readFileSync(path.join(uit, f)).length;
  const stijl = readdirSync(uit).find(f => /^stijl\./.test(f));
  const totaal = grootte('index.html') + grootte(stijl) + grootte('lettertypen/manrope-latin.woff2') + grootte('pictogram.svg');
  assert.ok(totaal < 100_000, `homepage ${totaal} bytes`);
  assert.match(lees(uit, 'index.html'), /<link rel="preload" href="\/lettertypen\/manrope-latin\.woff2" as="font" type="font\/woff2" crossorigin>/);
});
