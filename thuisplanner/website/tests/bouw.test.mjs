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

test('de knoppen: de hoofdactie werkt altijd ("Bekijk hoe het werkt" zolang de melding uit staat); geen knop die een aanmelding suggereert', () => {
  const nu = tijdelijk();
  bouw({ uit: nu });
  const html = lees(nu, 'index.html');
  // Kop, menu en opening: "Bekijk hoe het werkt" naar de uitleg met de echte appschermen.
  assert.equal((html.match(/<a class="knop[^"]*knop-hoofd[^"]*" href="\/#zo-werkt-het">Bekijk hoe het werkt<\/a>/g) ?? []).length, 3);
  assert.match(html, /id="zo-werkt-het"/);
  // Geen knop naar de (nog niet werkende) aanmelding; wel een eerlijke verwijzing in tekst.
  assert.doesNotMatch(html, /<a class="knop[^"]*" href="\/?#lancering"/);
  assert.match(html, /Wil je horen wanneer Thuisplanner live gaat\? <a href="#lancering">Aanmelden kan binnenkort<\/a>/);
  assert.match(html, /<a class="knop knop-groot knop-tweede" href="\/#meedoen">Over de besloten test<\/a>/);
  assert.match(html, /<p class="band-test" id="meedoen">Thuisplanner is nu in een besloten test\. Aanmelden voor die test kan niet\.<\/p>/);
  // Nergens een belofte van toegang tot de besloten test.
  assert.doesNotMatch(html, /op uitnodiging|Vraag om een uitnodiging|Iemand die al meedoet|Tijdens de bèta gebruik je/i);
  // Met de melding aan wordt de hoofdactie de aanmelding (in de kopbalk korter), en verdwijnt de verwijzing "binnenkort".
  const aan = tijdelijk();
  bouw({ uit: aan, gegevens: MET_MELDING });
  const a = lees(aan, 'index.html');
  assert.equal((a.match(/<a class="knop[^"]*knop-hoofd[^"]*" href="\/#lancering">Houd mij op de hoogte<\/a>/g) ?? []).length, 4);
  assert.equal((a.match(/<a class="knop knop-klein knop-hoofd kop-knop" href="\/#lancering">Houd mij op de hoogte<\/a>/g) ?? []).length, 1);
  assert.match(a, /<a class="knop knop-groot knop-tweede" href="\/#zo-werkt-het">Bekijk hoe het werkt<\/a>/);
  assert.match(a, /<p class="hero2-noot">Ontvang één e-mail zodra Thuisplanner beschikbaar is\.<\/p>/);
  assert.match(a, /<button class="knop knop-groot knop-hoofd" type="submit">Houd mij op de hoogte<\/button>/);
  assert.doesNotMatch(a, /Hoor als eerste|Mail mij bij de lancering/);
  assert.doesNotMatch(a, /Aanmelden kan binnenkort<\/a>/);
  // Later met één instelling naar de app.
  const later = tijdelijk();
  bouw({ uit: later, gegevens: { ...PROEF, start: { modus: 'app', appUrl: 'https://app.mijnthuisplanner.nl' } } });
  assert.match(lees(later, 'index.html'), /<a class="knop knop-groot knop-tweede" href="https:\/\/app\.mijnthuisplanner\.nl">Naar de app<\/a>/);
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
  assert.equal(lijst.find(x => x.naam === 'Vakanties en paklijsten').status, 'ontwikkeling');
  // De homepage heeft alleen het korte "Eerlijk over wat er is", met dezelfde drie labels en geen andere.
  const index = lees(uit, 'index.html');
  assert.doesNotMatch(index, /status-kolom|>Later</);
  assert.deepEqual([...index.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]), ['Gebouwd, in test', 'In ontwikkeling', 'Toekomstplan']);
  assert.doesNotMatch(toekomst, />Later</);
});

test('de homepage (ontwerp 4g): sfeerbeeld met echt appscherm, herkenbare momenten, echte appschermen, eerlijk over wat er is; AI alleen bij de vragen', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  const sectie = id => html.slice(html.indexOf(id), html.indexOf('</section>', html.indexOf(id)));
  assert.match(html, /<h1 id="h-opening">Meer overzicht\.<br><span class="accent">Meer rust voor het hele&nbsp;gezin\.<\/span><\/h1>/);
  // De belofte van het Productkompas blijft, als ondersteunende regel.
  assert.match(html, /<p class="hero2-belofte">Minder onthouden\. Meer geregeld\.<\/p>/);
  assert.match(html, /De agenda, taken en boodschappen van jullie gezin op één plek\. Met&nbsp;Thuisplanner regel je samen wat er thuis moet gebeuren\./);
  // De opening: het sfeerbeeld en ernaast Vandaag uit de echte app (demomodus), met een eerlijk onderschrift.
  const opening = sectie('<section class="hero2"');
  assert.doesNotMatch(opening, /hero-mobiel/);
  assert.match(opening, /<div class="hero2-app">\s*<div class="tf tf-met-beeld hero2-tf"><picture>[^]*src="\/media\/A1-vandaag-420\.png" width="420" height="909" alt="Vandaag in de app:[^"]{60,}">/);
  assert.match(opening, /<img src="\/media\/hero-desktop-1280\.webp" width="1280" height="720" fetchpriority="high" alt="[^"]{40,}">/);
  assert.match(opening, /Sfeerbeeld\. De telefoon toont Vandaag in de echte app, in demomodus met een fictief gezin\./);
  // Herkenbaar?: drie momenten met een foto; alleen wat al in de testversie werkt.
  const momenten = sectie('id="momenten"');
  assert.equal((momenten.match(/<li class="moment verschijn">/g) ?? []).length, 3);
  assert.equal((momenten.match(/<img src="\/media\/moment-\d-[a-z]+-800\.jpg" width="800" height="1000" loading="lazy"/g) ?? []).length, 3);
  // Eerlijk per situatie: het meedenken (gymtas) is nog in ontwikkeling; boodschappen en zwemles werken al.
  assert.equal((momenten.match(/class="status status-ontwikkeling moment-status">In ontwikkeling</g) ?? []).length, 1);
  assert.match(momenten, /Gymtas[^]*In ontwikkeling[^]*Hadden we nog melk/);
  assert.match(momenten, /Boodschappen en zwemles werken zo al in de besloten test; het meedenken over morgen is nog in ontwikkeling\./);
  assert.doesNotMatch(momenten, /Dit werkt al in de testversie/);
  // Zo werkt het: echte appschermen (demomodus, fictief gezin) met de tandartszin.
  const zo = sectie('id="zo-werkt-het"');
  assert.match(zo, /<h2 id="h-zo">Eén keer invoeren\. Samen geregeld\.<\/h2>/);
  assert.equal((zo.match(/<li class="stap3">/g) ?? []).length, 3);
  for (const b of ['A2-slimme-plus-blad-800.png', 'A3-tandarts-rij-800.png', 'A4-binnenkort-uitsnede-800.png']) assert.match(zo, new RegExp(`src="/media/${b.replace(/\./g, '\\.')}"`), b);
  assert.match(zo, /Vrijdag om 16:00 met Lotte en Daan naar de tandarts/);
  assert.match(zo, /Echte app in demomodus, fictief gezin\./);
  // Vertrouwen: gedeeld, privé als "bezet", geen advertenties; en eerlijk over wat er is, met de drie labels.
  const vertrouwen = sectie('id="vertrouwen"');
  assert.match(vertrouwen, /Gedeeld is voor iedereen gelijk[\s\S]*Privé blijft privé[\s\S]*Geen advertenties, geen tracking/);
  assert.match(vertrouwen, /Eerlijk over wat er is[\s\S]*Gebouwd, in test[\s\S]*In ontwikkeling[\s\S]*Vakanties en paklijsten[\s\S]*Toekomstplan[\s\S]*Terugkerende taken/);
  // Elk beeld heeft een beschrijving.
  for (const img of html.match(/<img\b[^>]*>/g)) assert.match(img, /\salt="/, img);
  // AI: als functie alleen in de vragen; daarbuiten alleen de beeldverantwoording van de sfeerbeelden.
  assert.match(html, /<p class="beeldverantwoording">Beeldverantwoording: de sfeerbeelden zijn gemaakt met AI \(ChatGPT van OpenAI\); de mensen erop bestaan niet\./);
  const zonderVragen = html.replace(/<section class="blok" id="vragen"[\s\S]*?<\/section>/, '').replace(/<p class="beeldverantwoording">[\s\S]*?<\/p>/, '');
  assert.doesNotMatch(zonderVragen, /\bAI\b/);
  assert.match(html, /Gebruikt Thuisplanner AI\?[\s\S]*Nu niet\./);
  assert.doesNotMatch(html, /Thuisplanner leert|recept|maaltijd|instagram/i);
});

test('de interactieve demo: ingeklapt, begint met boodschappen, Vandaag in stap 2, elke uitkomst met een eerlijk label', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  const zo = html.slice(html.indexOf('id="zo-werkt-het"'), html.indexOf('</section>', html.indexOf('id="zo-werkt-het"')));
  // Ingeklapt, zodat de pagina rustig blijft.
  assert.match(zo, /<details class="probeer">\s*<summary>.*Probeer de slimme&nbsp;\+ zelf<\/span> <span class="klein">Voorbeeld op deze pagina, niet de echte app<\/span>.*<\/summary>\s*<div class="demo">/);
  const demo = zo.slice(zo.indexOf('<div class="demo">'));
  assert.equal((demo.match(/<input class="demo-keuze-veld" type="radio" name="demo-zin"/g) ?? []).length, 3);
  assert.match(demo, /id="demo-a" checked>/);
  assert.doesNotMatch(demo, /<form/);
  for (const [id, zin] of [['demo-a', 'melk, brood en eieren'], ['demo-b', 'Zonnebrand kopen voor Frankrijk'], ['demo-c', 'elke vrijdag stofzuigen']]) {
    assert.match(demo, new RegExp(`<label for="${id}">${zin}</label>`));
  }
  assert.doesNotMatch(demo, /zwemles|schoolreis/i);
  const uitkomst = id => demo.slice(demo.indexOf(`<div class="demo-uitkomst ${id}">`), demo.indexOf('</ul>', demo.indexOf(`<div class="demo-uitkomst ${id}">`)));
  for (const [id, label, ander] of [['demo-a', 'status-beta', /status-(ontwikkeling|toekomst)/], ['demo-b', 'status-ontwikkeling', /status-(beta|toekomst)/], ['demo-c', 'status-toekomst', /status-(beta|ontwikkeling)/]]) {
    const u = uitkomst(id);
    assert.match(u, /1 · De slimme \+[\s\S]*class="invoer-zin"[\s\S]*class="herkend/, id);
    assert.match(u, /2 · Vandaag van Eva[\s\S]*class="vandaag-mini/, id);
    assert.match(u, /3 · Ook bijgewerkt/, id);
    assert.match(u, new RegExp(label), id);
    assert.doesNotMatch(u, ander, id);
  }
  assert.match(uitkomst('demo-c'), /Herhalende taken kunnen nog niet/);
  assert.match(uitkomst('demo-b'), /De vakantie "Frankrijk" staat al in Thuisplanner/);
  assert.match(demo, /Interactieve voorbeeldweergave · fictief gezin · niet verbonden met de app/);
});

test('de schermopname van de app: ingeklapt, poster, afspelen alleen op verzoek, zonder geluid; alleen van de eigen site', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const html = lees(uit, 'index.html');
  const zo = html.slice(html.indexOf('id="zo-werkt-het"'), html.indexOf('</section>', html.indexOf('id="zo-werkt-het"')));
  // In Zo werkt het, ingeklapt vóór de demo; de enige video op de site.
  assert.match(zo, /<details class="probeer probeer-video">\s*<summary>.*Bekijk de schermopname<\/span> <span class="klein">20 seconden, zonder geluid<\/span>.*<\/summary>/);
  assert.ok(zo.indexOf('<video') < zo.indexOf('<div class="demo">'));
  assert.equal((html.match(/<video\b/g) ?? []).length, 1);
  for (const p of paginas(uit).filter(p => p !== 'index.html')) assert.doesNotMatch(lees(uit, p), /<video\b/, p);
  const video = zo.match(/<video\b[^>]*>/)[0];
  for (const a of ['controls', 'muted', 'playsinline', 'preload="none"', 'poster="/media/A7-poster.jpg"', 'width="600"', 'height="1298"']) {
    assert.ok(video.includes(a), a);
  }
  // Geen autoplay en geen herhaling (rust en overzicht; niets beweegt vanzelf, dus ook goed bij prefers-reduced-motion).
  assert.doesNotMatch(html, /<video\b[^>]*\s(autoplay|loop)\b/);
  assert.match(video, /aria-label="Schermopname van de app: [^"]+"/);
  assert.match(zo, /<source src="\/media\/A7-schermopname\.mp4" type="video\/mp4">/);
  // Een tekstbeschrijving voor wie de video niet kan of wil zien.
  assert.match(zo, /<details class="video-tekst"><summary>Tekstbeschrijving<\/summary>[^<]*Vrijdag om 16:00 met Lotte en Daan naar de tandarts/);
  assert.doesNotMatch(zo.slice(zo.indexOf('probeer-video')), /\bAI\b/);
  // De bestanden staan in de bouw, klein genoeg voor een telefoon (de video laadt pas na een tik).
  assert.ok(existsSync(path.join(uit, 'media', 'A7-poster.jpg')));
  assert.ok(readFileSync(path.join(uit, 'media', 'A7-poster.jpg')).length < 60_000, 'poster te groot');
  const mp4 = readFileSync(path.join(uit, 'media', 'A7-schermopname.mp4'));
  assert.equal(mp4.toString('latin1', 4, 8), 'ftyp', 'geen MP4');
  assert.ok(mp4.length < 1_000_000, 'video te groot');
  assert.doesNotMatch(mp4.toString('latin1'), /hdlr[\s\S]{8}soun/, 'de video heeft een geluidsspoor');
  // CSP: media alleen van de eigen site, ook op de homepage met Turnstile; video's mogen gecachet worden.
  const kop = leesHeaders(headers({ publicatie: true, lancering: true }));
  for (const pad of ['/', '/privacy', '/melding-bevestigen']) assert.match(headersVoor(kop, pad)['Content-Security-Policy'], /; media-src 'self'; /, pad);
  assert.match(headersVoor(leesHeaders(headers({ publicatie: true })), '/media/A7-schermopname.mp4')['Cache-Control'], /max-age=/);
  // De controleur blokkeert de video niet.
  assert.doesNotThrow(() => controleerVeilig('index.html', html, { lancering: false }));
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
  assert.match(t, /knop-hoofd" href="\/#zo-werkt-het">Bekijk hoe het werkt<\/a>/);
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
    // Toegestaan: de gestructureerde gegevens, en op de homepage de drie keuzerondjes van de demo (zonder formulier).
    const html = lees(uit, p).replace(/<script type="application\/ld\+json">[^<]*<\/script>/, '')
      .replace(p === 'index.html' ? /<input class="demo-keuze-veld" type="radio" name="demo-zin" id="demo-[abc]"( checked)?>/g : /$^/, '');
    assert.doesNotMatch(html, /<script|<iframe|<form|<input|<button|\son[a-z]+=|javascript:|challenges\.cloudflare/i, p);
    for (const [, attr, url] of html.matchAll(/\s(src|href|content)="(https?:\/\/[^"]+)"/g)) {
      assert.match(url, /^https:\/\/(app\.)?mijnthuisplanner\.nl(\/|$)/, `${p}: ${attr}=${url}`);
    }
  }
  assert.match(lees(uit, 'index.html'), /id="lancering"[\s\S]*Aanmelden kan binnenkort/);
  // De band is compact en belooft geen aanmelding die nog niet kan.
  const band = lees(uit, 'index.html').match(/<section class="blok blok-band[\s\S]*?<\/section>/)[0];
  assert.match(band, /class="blok blok-band blok-band-kort"/);
  assert.match(band, /<h2 id="h-lancering">Binnenkort meer rust in jouw gezin\.<\/h2>/);
  assert.match(band, /Binnenkort kun je je aanmelden/);
  assert.doesNotMatch(band, /Laat je e-mailadres achter|class="vinkjes|melding-vlak/);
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
  // Met een werkend formulier is de band weer volledig.
  assert.match(html, /<section class="blok blok-band" aria-labelledby="h-lancering">[\s\S]*<h2 id="h-lancering">Binnenkort meer rust in jouw gezin\.<\/h2>\s*<p class="band-intro">Thuisplanner is in ontwikkeling\. Laat je <span class="heel">e-mailadres<\/span> achter en ontvang één bericht zodra je kunt beginnen\.<\/p>/);
  // Voordelen na Herkenbaar?: drie, kort, zonder cijfers of reviews.
  const voordelen = html.slice(html.indexOf('class="blok voordelen-blok"'), html.indexOf('id="zo-werkt-het"'));
  assert.match(voordelen, /<h2 id="h-voordelen" class="voordelen-kop">Minder regelen\. <span class="accent">Meer tijd voor elkaar\.<\/span><\/h2>/);
  assert.equal((voordelen.match(/<li>/g) ?? []).length, 3);
  assert.doesNotMatch(html, /gratis|reviews?\b|★|\d+\s*(gezinnen|gebruikers|ouders)/i);
  assert.doesNotMatch(html, /blok-band-kort|Binnenkort kun je je aanmelden/);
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
  // De keuzerondjes van de demo: alleen precies deze, alleen op de homepage.
  controleerVeilig('index.html', '<input class="demo-keuze-veld" type="radio" name="demo-zin" id="demo-a" checked>', { lancering: false });
  assert.throws(() => controleerVeilig('privacy.html', '<input class="demo-keuze-veld" type="radio" name="demo-zin" id="demo-a">', { lancering: false }), /invoervelden/);
  assert.throws(() => controleerVeilig('index.html', '<input class="demo-keuze-veld" type="radio" name="email" id="demo-a">', { lancering: false }), /invoervelden/);
  assert.throws(() => controleerVeilig('index.html', '<input class="demo-keuze-veld" type="text" name="demo-zin" id="demo-a">', { lancering: false }), /invoervelden/);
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

test('prestaties: de homepage met stijl en lettertype blijft klein (zonder compressie)', () => {
  const uit = tijdelijk();
  bouw({ uit });
  const grootte = f => readFileSync(path.join(uit, f)).length;
  const stijl = readdirSync(uit).find(f => /^stijl\./.test(f));
  const totaal = grootte('index.html') + grootte(stijl) + grootte('lettertypen/manrope-latin.woff2') + grootte('pictogram.svg');
  assert.ok(totaal < 100_000, `homepage ${totaal} bytes`);
  assert.match(lees(uit, 'index.html'), /<link rel="preload" href="\/lettertypen\/manrope-latin\.woff2" as="font" type="font\/woff2" crossorigin>/);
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
