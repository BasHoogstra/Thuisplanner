// Thuisplanner-website: de bouw (bouw.mjs). Zonder afhankelijkheden: node --test tests/
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { blokken, bouw as bouwMetGegevens, controleerVeilig, headers, instellingFouten } from '../bouw.mjs';
import { headersVoor, leesHeaders } from '../voorbeeld.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
// Sinds 10 november 2026 staat de melding in de repository aan. De tests kiezen hun stand zelf: zonder gegevens bouwen
// ze de stand zonder melding (ECHT), met MET_MELDING de stand met melding.
const REPO = JSON.parse(readFileSync(path.resolve(HIER, '../gegevens.json'), 'utf8'));
const ECHT = { ...REPO, lanceringsmelding: { ...REPO.lanceringsmelding, modus: 'uit' } };
const bouw = (opties = {}) => bouwMetGegevens({ gegevens: ECHT, ...opties });
const TOKENS = readFileSync(path.resolve(HIER, '../../ontwerp/v1/tokens.css'), 'utf8');
const STIJL = readFileSync(path.resolve(HIER, '../src/stijl.css'), 'utf8');
// Alleen voor de test: duidelijk verzonnen gegevens, nooit in gegevens.json.
const PROEF = { ...ECHT, publicatieVrijgegeven: true, bedrijf: { ingeschreven: true, naam: 'Proefbedrijf & Zonen', kvk: '12345678', adres: 'Proefstraat 1, 1234 AB Proefstad', adresAfgeschermd: false, email: 'contact@test.invalid', btw: '' } };
const MET_MELDING = { ...PROEF, lanceringsmelding: { ...PROEF.lanceringsmelding, modus: 'aan', turnstileSitekey: '0x4AAAAAAAproefsleutel' } };
// De echte instellingen zonder bedrijfsgegevens en met het slot dicht: om de bouw zonder gegevens te testen.
const LEEG = { ...ECHT, publicatieVrijgegeven: false, bedrijf: { ...ECHT.bedrijf, naam: '', email: '' } };
const tijdelijk = () => mkdtempSync(path.join(tmpdir(), 'tp-website-'));
const lees = (map, f) => readFileSync(path.join(map, f), 'utf8');
const paginas = map => readdirSync(map).filter(f => f.endsWith('.html'));

test('de echte gegevens.json: niet ingeschreven, geen verzonnen gegevens, en zonder het slot van de eigenaar weigert de publicatiebouw', () => {
  // Het slot (publicatieVrijgegeven) zet alleen de eigenaar; tot dan weigert de publicatiebouw, wat er verder ook staat.
  if (ECHT.publicatieVrijgegeven !== true) assert.throws(() => bouw({ publicatie: true, uit: tijdelijk() }), /publicatieVrijgegeven staat niet op true/);
  // Een privéproject: geen KvK, adres of btw zolang er geen inschrijving is.
  assert.equal(ECHT.bedrijf.ingeschreven, false);
  for (const k of ['kvk', 'adres', 'btw']) assert.equal(ECHT.bedrijf[k], '', k);
  // Het contactadres: leeg, of het door de eigenaar gekozen adres op het eigen domein (een mailbox bij Migadu).
  assert.ok(['', 'contact@mijnthuisplanner.nl'].includes(ECHT.bedrijf.email), ECHT.bedrijf.email);
  // Met het slot open: de publicatiebouw slaagt, en de naam van de verantwoordelijke staat alleen op de juridische
  // pagina's (privacyverklaring en bedrijfsgegevens): niet op de homepage, in de voettekst of in de structured data.
  if (ECHT.publicatieVrijgegeven === true) {
    const uit = tijdelijk();
    bouw({ publicatie: true, uit });
    const naam = ECHT.bedrijf.naam.replace(/&/g, '&amp;');
    assert.ok(naam.length > 0);
    for (const p of paginas(uit)) {
      const html = lees(uit, p);
      if (['privacy.html', 'privacy-app.html', 'bedrijfsgegevens.html'].includes(p)) assert.ok(html.includes(naam), p);
      else assert.ok(!html.includes(naam), p);
      assert.doesNotMatch(html.match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '', new RegExp(naam.replace(/\./g, '\\.')), p);
      assert.doesNotMatch(html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/)?.[0] ?? '', new RegExp(naam.replace(/\./g, '\\.')), p);
    }
    assert.match(lees(uit, 'index.html'), /content="index, follow"/);
  }
});

test('aankondigingsversie zonder KvK-inschrijving: alleen verantwoordelijke en contactadres verplicht, eerlijke tekst', () => {
  // Alleen voor de test: duidelijk verzonnen naam en adres, nooit in gegevens.json.
  const AANKONDIGING = { ...ECHT, publicatieVrijgegeven: true, bedrijf: { ingeschreven: false, naam: 'Proefpersoon', kvk: '', adres: '', adresAfgeschermd: false, email: 'contact@test.invalid', btw: '' } };
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: AANKONDIGING, uit });
  const b = lees(uit, 'bedrijfsgegevens.html');
  assert.match(b, /privéproject in ontwikkeling en is niet ingeschreven bij de Kamer van Koophandel/);
  assert.match(b, /Zodra inschrijving wettelijk vereist is, schrijven we Thuisplanner in/);
  assert.match(b, /Er wordt niets verkocht, en er zijn geen betaalde diensten of abonnementen/);
  assert.match(b, /<dt>Verantwoordelijk<\/dt><dd>Proefpersoon<\/dd>/);
  assert.match(b, /contact@test\.invalid/);
  assert.doesNotMatch(b, /KvK-nummer|Btw-id|Vestigingsadres|nog in te vullen/);
  const p = lees(uit, 'privacy.html');
  assert.match(p, /Verantwoordelijk voor deze website en voor wat er met je gegevens gebeurt, is Proefpersoon\. Contact: <a href="mailto:contact@test\.invalid">/);
  // De AVG-onderdelen: grondslag, doorgifte buiten de EU, de e-mailprovider, bezwaar en de klachtmogelijkheid.
  assert.match(p, /gerechtvaardigd belang: de site veilig en betrouwbaar leveren/);
  assert.match(p, /buiten de Europese Unie verwerken\. Welke waarborgen Cloudflare daarvoor gebruikt/);
  // Geen garanties die we niet zelf kunnen aantonen (over doorgifte of wat leveranciers bewaren).
  assert.doesNotMatch(p, /Data Privacy Framework|standaardcontractbepalingen|bewaart de inhoud/);
  assert.match(p, /komt binnen bij onze e-mailprovider Migadu, die de mailbox voor ons beheert/);
  assert.doesNotMatch(p, /Email Routing/);
  assert.match(p, /bezwaar maken/);
  assert.match(p, /Autoriteit Persoonsgegevens/);
  // De persoonsnaam staat waar de AVG die vraagt, niet in de voettekst van elke pagina.
  for (const pagina of ['index.html', 'privacy.html', 'toekomst.html']) assert.match(lees(uit, pagina), /© \d{4} Thuisplanner\./, pagina);
  assert.doesNotMatch(lees(uit, 'index.html'), /Proefpersoon/);
  assert.match(lees(uit, 'index.html'), /content="index, follow"/);
  // Zonder contactadres of verantwoordelijke: geweigerd.
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk(), gegevens: { ...AANKONDIGING, bedrijf: { ...AANKONDIGING.bedrijf, email: '' } } }), /contactadres/);
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk(), gegevens: { ...AANKONDIGING, bedrijf: { ...AANKONDIGING.bedrijf, naam: '' } } }), /verantwoordelijke/);
  // Niet ingeschreven met toch een KvK- of btw-nummer: tegenstrijdig, geweigerd.
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk(), gegevens: { ...AANKONDIGING, bedrijf: { ...AANKONDIGING.bedrijf, kvk: '12345678' } } }), /horen leeg te zijn/);
  // Na inschrijving zijn KvK-nummer en adres weer verplicht.
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk(), gegevens: { ...AANKONDIGING, bedrijf: { ...AANKONDIGING.bedrijf, ingeschreven: true } } }), /bedrijf\.kvk is leeg[\s\S]*bedrijf\.adres is leeg/);
});

test('de lanceringsmelding staat in de repository aan (besluit eigenaar 10 november 2026), met de echte, openbare sitekey (geen testsleutel)', () => {
  assert.equal(REPO.lanceringsmelding.modus, 'aan');
  assert.match(REPO.lanceringsmelding.turnstileSitekey, /^0x4[0-9A-Za-z_-]{18,}$/);
  // De sitekey is openbaar (hij staat in de pagina); het geheim staat alleen als Pages-secret, nooit in de repository.
  assert.ok(ECHT.lanceringsmelding.turnstileSitekey === '' || /^0x4[0-9A-Za-z_-]{18,}$/.test(ECHT.lanceringsmelding.turnstileSitekey), ECHT.lanceringsmelding.turnstileSitekey);
  assert.doesNotMatch(ECHT.lanceringsmelding.turnstileSitekey, /^[123]x0{20,}|proef/i);
  assert.equal(JSON.stringify(ECHT).match(/secret|geheim/gi)?.length ?? 0, 0);
});

test('voorbeeldbouw: lege gegevens zichtbaar als "nog in te vullen", niet vindbaar, en herkenbaar als voorbeeld', () => {
  const uit = tijdelijk();
  bouw({ uit, gegevens: LEEG });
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
    ['https://mijnthuisplanner.nl/', 'https://mijnthuisplanner.nl/bedrijfsgegevens', 'https://mijnthuisplanner.nl/mails', 'https://mijnthuisplanner.nl/privacy', 'https://mijnthuisplanner.nl/privacy-app', 'https://mijnthuisplanner.nl/toekomst', 'https://mijnthuisplanner.nl/voorwaarden']);
});

test('SEO: titel, beschrijving, canonieke link, Open Graph, één h1 en gestructureerde gegevens op de homepage', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: PROEF, uit });
  for (const p of paginas(uit)) {
    const html = lees(uit, p);
    assert.match(html, /<html lang="nl" data-theme="light">/, p);
    assert.match(html, /<title>[^<]{10,70}<\/title>/, p);
    assert.match(html, /<meta name="description" content="[^"]{30,}">/, p);
    assert.match(html, /<meta property="og:image" content="https:\/\/mijnthuisplanner\.nl\/media\/delen-1200\.jpg">/, p);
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

test('de knoppen: de hoofdactie werkt altijd; geen knop die een aanmelding of toegang tot de test suggereert die er niet is', () => {
  const nu = tijdelijk();
  bouw({ uit: nu });
  const html = lees(nu, 'index.html');
  assert.match(html, /<a class="knop knop-klein knop-hoofd kop-knop" href="\/#ontdek">Ontdek de app<\/a>/);
  assert.doesNotMatch(html, /<a class="knop[^"]*" href="\/?#lancering"/);
  assert.match(html, /<a class="knop knop-tweede" href="\/#meedoen">Over de besloten test<\/a>/);
  assert.match(html, /<details id="meedoen"><summary>Kan ik mij al aanmelden\?<\/summary><p>Meedoen aan de besloten test kan nu niet, en er is nog geen lanceringsdatum\./);
  // Met de melding aan: de knoppen gaan naar de bestaande aanmelding voor één e-mail, en heten ook zo.
  const aan = tijdelijk();
  bouw({ uit: aan, gegevens: MET_MELDING });
  const a = lees(aan, 'index.html');
  assert.equal((a.match(/<a class="knop[^"]*" href="\/#lancering">Houd mij op de hoogte<\/a>/g) ?? []).length, 2);
  assert.match(a, /<button class="knop knop-groot knop-hoofd" type="submit">Houd mij op de hoogte<\/button>/);
  for (const h of [html, a]) {
    assert.match(h, /<p class="testnoot">Nu in een besloten test, nog niet voor iedereen beschikbaar\.<\/p>/);
    assert.doesNotMatch(h, /Interesse in de bèta|op uitnodiging|Vraag om een uitnodiging|Designlab|Lynois|ontwerpvoorbeeld/i);
  }
  // Later met één instelling naar de app.
  const later = tijdelijk();
  bouw({ uit: later, gegevens: { ...PROEF, start: { modus: 'app', appUrl: 'https://app.mijnthuisplanner.nl' } } });
  assert.match(lees(later, 'index.html'), /<a class="knop knop-tweede" href="https:\/\/app\.mijnthuisplanner\.nl">Naar de app<\/a>/);
});

test('statusoverzicht op de toekomstpagina: uit gegevens.json, drie kolommen, eerlijke labels; niet meer op de homepage', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const toekomst = lees(uit, 'toekomst.html');
  const lijst = ECHT.functies.lijst;
  const kolommen = [...toekomst.matchAll(/<div class="status-kolom">\s*<span class="status ([a-z-]+)">([^<]+)<\/span>([\s\S]*?)<\/ul>/g)];
  assert.deepEqual(kolommen.map(k => k[2]), ['Gebouwd, in test', 'In ontwikkeling', 'Toekomstplan']);
  const naam = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  for (const x of lijst) {
    const k = kolommen[{ beta: 0, ontwikkeling: 1, toekomst: 2 }[x.status]];
    assert.ok(k[3].includes(`<strong>${naam(x.naam)}</strong>`), x.naam);
  }
  // Wat nog niet gebouwd is, staat er niet als gebouwd.
  for (const n of ['Terugkerende taken', 'Herinneringen', 'Slimme projecten', 'Samen met een tweede huishouden', 'Huishoudkennis, contacten en verjaardagen']) {
    assert.equal(lijst.find(x => x.naam === n).status, 'toekomst', n);
  }
  assert.equal(lijst.find(x => x.naam === 'Meer weergaven van je overzicht').status, 'ontwikkeling');
  assert.doesNotMatch(lees(uit, 'index.html'), /status-kolom/);
  assert.doesNotMatch(toekomst, />Later</);
});

test('de homepage: de goedgekeurde volgorde van onderdelen, eerlijk over wat er nog niet is, en elk beeld met een beschrijving', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  const volgorde = ['class="wrap hero"', 'class="featureline"', 'id="ontdek"', 'id="slim"', 'id="introductie"', 'id="samen"', 'id="vragen"', 'id="lancering"', '<footer'].map(x => html.indexOf(x));
  assert.ok(volgorde.every((n, i) => n > 0 && (i === 0 || n > volgorde[i - 1])), volgorde.join());
  assert.match(html, /<h1>Meer rust\.<br><em>Samen thuis\.<\/em><\/h1>/);
  assert.equal((html.match(/<details\b/g) ?? []).length, 8);   // zeven vragen en de gesproken tekst van de video
  // De adressen binnen de pagina van de vorige homepage blijven werken.
  for (const id of ['zo-werkt-het', 'momenten', 'vertrouwen', 'vragen', 'prijzen', 'meedoen', 'lancering']) assert.match(html, new RegExp(` id="${id}"`), id);
  // Wat er nog niet is, staat er als plan of als voorbeeld.
  assert.match(html, /Deze weergaven zijn nog in ontwikkeling\./);
  assert.match(html, /Herinneringen en persoonlijke meldingen volgen later\./);
  assert.match(html, /Interactieve voorbeeldweergave · fictieve gegevens/);
  assert.match(html, /niet de echte app\. Wat je hier typt, blijft op deze pagina en wordt nergens bewaard of verstuurd\./);
  for (const img of html.match(/<img\b[^>]*>/g)) assert.match(img, /\salt="/, img);
  assert.match(html, /<img src="\/media\/gezin-1080\.jpg" width="1080" height="720" fetchpriority="high" alt="[^"]{20,}">/);
  assert.match(html, /De gezinsfoto is een sfeerbeeld, gemaakt met AI; de mensen erop bestaan niet\./);
  assert.match(html, /zonder AI en zonder externe dienst/);
  assert.doesNotMatch(html, /Thuisplanner leert|recept|maaltijd|instagram|reviews?\b|★|\d+\s*(gezinnen|gebruikers|ouders)/i);
  // Geen stijl in de pagina zelf: de CSP zou die tegenhouden.
  assert.doesNotMatch(html, /\sstyle=|<style/i);
});

test('de voorbeelden: het script bewaart niets, verstuurt niets, en zet invoer nooit als HTML in de pagina', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const js = lees(uit, 'website.js').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|cookie|\bimport\b|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\b|new Function|\.style\b/);
  // Elk pictogram dat het script gebruikt, staat in de pagina.
  const html = lees(uit, 'index.html');
  for (const [, naam] of [...js.matchAll(/icoon\('([a-z]+)'\)/g), ...html.matchAll(/href="#i-([a-z]+)"/g)]) assert.match(html, new RegExp(`<symbol id="i-${naam}"`), naam);
});

test('de beelden van de vorige homepage houden hun adres; media alleen van de eigen site', () => {
  const uit = tijdelijk();
  bouw({ uit });
  for (const f of ['A1-vandaag-420.png', 'A7-poster.jpg', 'A7-schermopname.mp4', 'hero-desktop-1280.webp', 'gezin-720.webp', 'gezin-1536.webp', 'delen-1200.jpg']) assert.ok(existsSync(path.join(uit, 'media', f)), f);
  const kop = leesHeaders(headers({ publicatie: true, lancering: true }));
  for (const pad of ['/', '/privacy', '/melding-bevestigen']) assert.match(headersVoor(kop, pad)['Content-Security-Policy'], /; media-src 'self'; /, pad);
  assert.match(headersVoor(kop, '/media/gezin-720.webp')['Cache-Control'], /max-age=/);
});

test('de introductievideo: na de slimme +, alleen op verzoek, met poster, ondertiteling in beeld en de gesproken tekst', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  assert.ok(html.indexOf('id="slim"') < html.indexOf('id="introductie"') && html.indexOf('id="introductie"') < html.indexOf('id="samen"'));
  const video = html.match(/<video[^>]*>/g);
  assert.equal(video.length, 1);
  for (const deel of ['controls', 'playsinline', 'preload="none"', 'poster="/media/introductie-poster.webp"', 'width="1280"', 'height="720"', 'aria-label="Introductievideo Thuisplanner, Nederlands ondertiteld"', 'aria-describedby="introfilm-noot"']) assert.ok(video[0].includes(deel), deel);
  assert.doesNotMatch(video[0], /autoplay|loop|muted/);
  assert.match(html, /<source src="\/media\/introductie\.mp4" type="video\/mp4">/);
  assert.match(html, /Illustratieve appbeelden met fictieve gegevens\. Onderdelen en weergaven kunnen nog in test zijn\./);
  assert.match(html, /<summary>Lees de gesproken tekst<\/summary>\s*<p>Een druk gezin:/);
  // Klein genoeg, en de inhoudsopgave (moov) staat vóór het beeld: de video start zonder eerst helemaal te laden.
  const mp4 = readFileSync(path.join(uit, 'media', 'introductie.mp4'));
  assert.ok(mp4.length < 2_500_000 && mp4.indexOf('moov') < mp4.indexOf('mdat'));
  assert.ok(readFileSync(path.join(uit, 'media', 'introductie-poster.webp')).length < 40_000);
});

test('de toekomstpagina: plannen als plannen, AI-hulp alleen na een kwaliteitsproef, gescheiden ouders als toekomstplan, geen datums', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const t = lees(uit, 'toekomst.html');
  assert.match(t, /<title>De toekomst van Thuisplanner<\/title>/);
  assert.match(t, /Op deze pagina staan ook plannen/);
  assert.match(t, /Toekomstplan · AI-hulp pas na een kwaliteitsproef<\/span>\s*<h3>Slimme projecten<\/h3>/);
  assert.match(t, /status-toekomst">Toekomstplan<\/span>\s*<h3>Samen met een tweede huishouden<\/h3>[\s\S]*gescheiden ouders/);
  assert.match(t, /groei-nu"><span class="groei-hier">Hier staan we<\/span><h3>Gebruiken<\/h3>/);
  // Maaltijden & Recepten (roadmap 2.11): toekomstplan; Instagram-import niet als zeker gepresenteerd; niet op de homepage.
  const maaltijden = t.match(/<li class="bouwsteen bouwsteen-toekomst">\s*<span class="status status-toekomst">Toekomstplan<\/span>\s*<h3>Maaltijden &amp; Recepten<\/h3>\s*<p>([^<]+)<\/p>/);
  assert.ok(maaltijden, 'bouwsteen Maaltijden & Recepten');
  assert.match(maaltijden[1], /of dat ook vanaf Instagram kan, onderzoeken we nog/);
  assert.match(maaltijden[1], /nadat jij ze hebt gecontroleerd/);
  assert.doesNotMatch(lees(uit, 'index.html'), /recept|maaltijd|instagram/i);
  const inhoud = t.slice(t.indexOf('<main'), t.indexOf('</main>'));
  assert.doesNotMatch(inhoud, /\b20(2[6-9]|3\d)\b|januari|februari|maart 20|kwartaal|Q[1-4]\b/i);
  assert.match(t, /knop-hoofd" href="\/#ontdek">Ontdek de app<\/a>/);
  assert.match(t, /Aanmelden daarvoor kan binnenkort/);
});

test('prijzen: alleen de afgesproken tekst, geen bedragen of abonnementsvormen', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  assert.match(html, /id="prijzen"[\s\S]*Informatie over abonnementen en prijzen delen we op deze website zodra die bekend is\./);
  assert.doesNotMatch(html, /€|\beuro\b|per maand|per jaar|Premium|Gratis versie/i);
});

test('lanceringsmelding uit (standaard): geen formulier, geen invoerveld, geen script, geen Turnstile, geen meldingpagina\'s', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: PROEF, uit });
  for (const p of paginas(uit)) {
    // Toegestaan: de gestructureerde gegevens, en op de homepage het eigen script met de velden en knoppen van de
    // voorbeelden: zonder naam en zonder formulier, dus zonder iets te kunnen versturen.
    const html = lees(uit, p).replace(/<script type="application\/ld\+json">[^<]*<\/script>/, '')
      .replace(p === 'index.html' ? /<script src="\/website\.js" defer><\/script>|<input id="smartinput" type="text"(?![^>]*\sname=)[^>]*>|<button\b(?=[^>]* type="button")(?![^>]*\s(name|form\w*)=)[^>]*>/g : /$^/, '');
    assert.doesNotMatch(html, /<script|<iframe|<form|<input|<button|\son[a-z]+=|javascript:|challenges\.cloudflare/i, p);
    for (const [, attr, url] of html.matchAll(/\s(src|href|content)="(https?:\/\/[^"]+)"/g)) {
      assert.match(url, /^https:\/\/(app\.)?mijnthuisplanner\.nl(\/|$)/, `${p}: ${attr}=${url}`);
    }
  }
  const band = lees(uit, 'index.html').match(/<section class="finalcta" id="lancering"[\s\S]*?<\/section>/)[0];
  assert.match(band, /Aanmelden kan binnenkort/);
  assert.doesNotMatch(band, /Laat je e-mailadres achter|melding-vlak/);
  assert.ok(!existsSync(path.join(uit, 'lanceringsmelding.js')));
  assert.ok(!paginas(uit).some(p => p.startsWith('melding-')));
  assert.doesNotMatch(lees(uit, 'privacy.html'), /id="lanceringsmelding"/);
  assert.match(lees(uit, 'privacy.html'), /Geen cookies, geen analyse, geen formulieren/);
  // De cookieteksten: in de voet en de beschrijving alleen wat in beide standen klopt.
  for (const p of paginas(uit)) assert.doesNotMatch(lees(uit, p), /Geen trackingcookies, geen advertenties, geen tracking\./, p);
  assert.match(lees(uit, 'index.html'), /Geen trackingcookies, geen advertenties, geen analyse\./);
  assert.match(lees(uit, 'privacy.html'), /geen trackingcookies, geen analyse, geen tracking\./);
  assert.doesNotMatch(lees(uit, 'privacy.html'), /Turnstile/);
  assert.doesNotMatch(lees(uit, '_headers'), /challenges\.cloudflare|form-action 'self'/);
});

test('lanceringsmelding aan: formulier zonder vooraf aangevinkte toestemming, Turnstile alleen op de homepage, privacytekst erbij', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: MET_MELDING, uit });
  const html = lees(uit, 'index.html');
  const band = html.match(/<section class="finalcta" id="lancering"[\s\S]*?<\/section>/)[0];
  assert.match(band, /Laat je e-mailadres achter en ontvang één bericht zodra Thuisplanner voor iedereen beschikbaar is\. Geen nieuwsbrief, geen reclame\./);
  assert.match(band, /Dit is de melding voor de lancering\. Meedoen aan de besloten test kan nu niet\./);
  assert.doesNotMatch(html, /gratis|Aanmelden kan binnenkort/i);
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
  // Met het formulier: geen belofte van "geen cookies", wel eerlijk over Turnstile.
  const privacy = lees(uit, 'privacy.html');
  assert.match(privacy, /<strong>Geen trackingcookies en geen analyse\.<\/strong> De website zelf plaatst geen cookies[\s\S]*Cloudflare Turnstile[\s\S]*technische cookies[^<]*niet om je te volgen/);
  assert.doesNotMatch(privacy, /Geen cookies, geen analyse, geen formulieren|<strong>Geen cookies en geen analyse/);
  assert.match(html, /Geen trackingcookies, geen advertenties, geen analyse\./);
  assert.doesNotMatch(lees(uit, 'sitemap.xml'), /melding-/);
  assert.match(lees(uit, 'privacy.html'), /id="lanceringsmelding"[\s\S]*grondslag is je toestemming[\s\S]*7 dagen/);
  assert.match(lees(uit, 'mails.html'), /De lanceringsmelding/);
});

test('beveiligingsheaders: strenge CSP overal; met de melding aan alleen de homepage met Turnstile, zonder dubbele CSP', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const h = lees(uit, '_headers');
  assert.match(h, /Content-Security-Policy: default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests/);
  for (const k of ['X-Content-Type-Options: nosniff', 'Referrer-Policy: strict-origin-when-cross-origin', 'Cross-Origin-Opener-Policy: same-origin', 'Strict-Transport-Security: max-age=15552000']) assert.ok(h.includes(k), k);
  assert.doesNotMatch(h, /includeSubDomains|preload/, 'HSTS geldt (nog) niet voor subdomeinen');
  const stijl = readdirSync(uit).find(f => /^stijl\.[0-9a-f]{10}\.css$/.test(f));
  assert.ok(stijl);
  assert.match(lees(uit, 'index.html'), new RegExp(`href="/${stijl.replace('.', '\\.')}"`));
  assert.ok(lees(uit, stijl).startsWith(TOKENS.replace(/\/\*[\s\S]*?\*\//g, '')), 'Design System v1 staat er letterlijk in (zonder commentaar)');
  assert.doesNotMatch(lees(uit, stijl), /\/\*/, 'geen commentaar in de geleverde stijl');
  assert.doesNotMatch(STIJL, /#[0-9a-f]{3,8}\b|rgba?\(/i, 'geen eigen kleurwaarden in de gedeelde stijl (die staan in website.css)');
  // Zonder melding: alleen de homepage mag een script laden, alleen het eigen, en dat kan nergens verbinding mee maken.
  const zonder = leesHeaders(h), cspZonder = pad => headersVoor(zonder, pad)['Content-Security-Policy'];
  assert.match(cspZonder('/'), /script-src 'self';/);
  assert.doesNotMatch(cspZonder('/'), /connect-src|frame-src|https:|unsafe/);
  assert.match(cspZonder('/'), /form-action 'none'/);
  for (const pad of ['/privacy', '/toekomst', '/bestaat-niet']) assert.doesNotMatch(cspZonder(pad), /script-src/, pad);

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
  // De voorbeelden: alleen op de homepage, alleen het eigen script, en alleen velden en knoppen die niets kunnen versturen.
  const DEMO = '<script src="/website.js" defer></script><input id="smartinput" type="text" value="Melk"><button type="button" data-view="Compact">';
  controleerVeilig('index.html', DEMO, { lancering: false });
  assert.throws(() => controleerVeilig('privacy.html', DEMO, { lancering: false }), /script/);
  for (const x of ['<input id="smartinput" type="text" name="email">', '<input id="e" type="email">', '<button type="submit">', '<button>', '<button type="button" name="x">',
    '<button formaction="https://elders.example" type="button">', '<select id="x">', '<textarea>']) assert.throws(() => controleerVeilig('index.html', x, { lancering: false }), /invoervelden/, x);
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

test('besloten testbouw (--test): zonder bedrijfsgegevens, niets verzonnen, niet vindbaar, testbalk, lanceringsmelding uit', () => {
  const uit = tijdelijk();
  // Zonder bedrijfsgegevens en zonder KvK-nummer.
  bouw({ test: true, uit, gegevens: LEEG });
  for (const p of paginas(uit)) {
    const html = lees(uit, p);
    assert.match(html, /<p class="testbalk" role="note">Besloten testversie · niet openbaar/, p);
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/, p);
    assert.doesNotMatch(html, /nog in te vullen|12345678|test\.invalid|Proefbedrijf/, p);
  }
  assert.match(lees(uit, 'bedrijfsgegevens.html'), /<dd><span class="nog-invullen">volgt vóór de openbare publicatie<\/span><\/dd>/);
  assert.match(lees(uit, 'privacy.html'), /volgt vóór de openbare publicatie/);
  assert.match(lees(uit, '_headers'), /X-Robots-Tag: noindex/);
  assert.match(lees(uit, 'robots.txt'), /Disallow: \//);
  assert.ok(existsSync(path.join(uit, 'TESTVERSIE-NIET-OPENBAAR.txt')));
  assert.ok(!existsSync(path.join(uit, 'VOORBEELD-NIET-PUBLICEREN.txt')));
  assert.match(lees(uit, 'index.html'), /Aanmelden kan binnenkort/);
  assert.doesNotMatch(lees(uit, 'index.html'), /<form/);
  // De lanceringsmelding kan in een testbouw niet aan.
  assert.throws(() => bouw({ test: true, uit: tijdelijk(), gegevens: { ...MET_MELDING, publicatieVrijgegeven: false } }), /besloten testbouw staat de lanceringsmelding uit/);
  // Een gewone voorbeeldbouw en de publicatiebouw hebben geen testbalk.
  const v = tijdelijk(); bouw({ uit: v });
  assert.doesNotMatch(lees(v, 'index.html'), /testbalk/);
});

test('openbare publicatie: geblokkeerd tot de eigenaar publicatieVrijgegeven op true zet, ook met volledige gegevens', () => {
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk(), gegevens: { ...PROEF, publicatieVrijgegeven: false } }), /publicatieVrijgegeven staat niet op true/);
  assert.throws(() => bouw({ publicatie: true, uit: tijdelijk(), gegevens: LEEG }), /publicatieVrijgegeven staat niet op true/);
  assert.throws(() => bouw({ publicatie: true, test: true, uit: tijdelijk(), gegevens: PROEF }), /niet allebei/);
  bouw({ publicatie: true, uit: tijdelijk(), gegevens: PROEF });
});

test('prestaties: de homepage met stijl en script blijft klein (zonder compressie)', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const grootte = f => readFileSync(path.join(uit, f)).length;
  const stijl = readdirSync(uit).find(f => /^stijl\./.test(f));
  const totaal = grootte('index.html') + grootte(stijl) + grootte('website.js') + grootte('beeldmerk.svg');
  assert.ok(totaal < 100_000, `homepage ${totaal} bytes`);
  // De foto: een telefoon krijgt het kleine bestand, geen enkel formaat boven 180 kB.
  assert.ok(grootte('media/gezin-720.webp') < 50_000 && grootte('media/gezin-1080.webp') < 90_000 && grootte('media/gezin-1536.webp') < 180_000);
});

test('de woordkeuze: geen "opengaan" op de publieke pagina\'s, met de melding aan en uit', () => {
  const echt = JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'gegevens.json'), 'utf8'));
  for (const modus of ['uit', 'aan']) {
    const uit = tijdelijk();
    bouw({ uit, gegevens: { ...echt, lanceringsmelding: { ...echt.lanceringsmelding, modus } } });
    for (const p of paginas(uit)) assert.doesNotMatch(lees(uit, p), /opengaan|opengaat|gaan open\b/i, `${p} (${modus})`);
  }
});

test('de privacyverklaring van de app: vindbaar vanaf de site, zonder conceptnotitie, en belooft alleen wat we doen', () => {
  const uit = tijdelijk();
  bouw({ publicatie: true, gegevens: PROEF, uit });
  const app = lees(uit, 'privacy-app.html');
  assert.doesNotMatch(app, /concept|nog beslissen|wekelijkse back-up|elke week/i);
  assert.match(app, /bewaart die 7 dagen[\s\S]*documenten zitten daar <strong>niet<\/strong> in/);
  assert.match(app, /toegangslijst[\s\S]*16 jaar of ouder[\s\S]*Autoriteit|toegangslijst[\s\S]*Autoriteit[\s\S]*16 jaar of ouder/);
  for (const p of ['privacy.html', 'index.html']) assert.match(lees(uit, p), /href="\/privacy-app"/, p);
});
