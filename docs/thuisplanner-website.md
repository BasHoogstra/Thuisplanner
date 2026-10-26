# Thuisplanner: de publieke website (mijnthuisplanner.nl)

**Status:**
- **26 oktober 2026:** uitgebouwd tot de volledige promotiewebsite in Design System v1, op branch `thuisplanner-website`
  (worktree `Thuisplanner-website`, afgesplitst van `thuisplanner-deel2`). Lokaal gebouwd, getest en gecommit.
- **Niet gedaan:** niets gepubliceerd, gepusht of gemerged. Er is geen Pages-project, geen domeinkoppeling, geen
  DNS-wijziging, geen database en geen externe dienst.
- **De lanceringsmelding** is voorbereid, maar staat uit. De site toont daarvoor geen formulier.
- **De publicatiebouw** weigert zolang de bedrijfsgegevens leeg zijn.

Het eerste ontwerp (18 oktober 2026, op `thuisplanner-deel2`) is de basis gebleven: de bouw, de publicatieblokkade, de
headers en de tests.

**Akkoord van de eigenaar:**
- **18 oktober 2026:**
  - de knop "Meedoen met de bèta";
  - de belofte "Minder onthouden. Meer geregeld.";
  - de prijstekst "Tijdens de bèta gebruik je Thuisplanner gratis. Over abonnementen en prijzen informeren we je ruim van
    tevoren." (geen belofte van een blijvende gratis versie);
  - het logo als voorstel;
  - de bedrijfsgegevens leeg, met een blokkade op publicatie.
- **26 oktober 2026:**
  - Design System v1 (zie `docs/thuisplanner-design-system-v1.md`);
  - een eenmalige **lanceringsmelding** in plaats van een algemene interesselijst; de bèta blijft op uitnodiging;
  - Turnstile alleen bij het actieve formulier en alleen laden wanneer nodig;
  - de bestaande site als basis;
  - de prijstekst blijft, zonder onbevestigde prijzen of abonnementsbeloften.

## 1. Productkompas-toets

| Vraag | Antwoord |
| --- | --- |
| Welke principes raakt dit? | 10 (geen tracking, geen advertenties, geen verkoop van gegevens), 6 (geen pop-ups, geen nieuwsbrief; de lanceringsmelding is precies één e-mail), 2 (rust), 9 (het voorbeeld over taken verdelen oordeelt niet: "Thuisplanner houdt geen score bij"), en de regel om niets te beloven wat er nog niet is (statuslabels) |
| Neemt het werk of denkwerk weg? | Niet in het huishouden zelf. Het legt eerlijk uit wat Thuisplanner doet, zodat een gezin kan kiezen |
| Kan het eenvoudiger? | Statische pagina's zonder afhankelijkheden. JavaScript en een formulier komen er alleen bij als de lanceringsmelding aan staat |
| Aandacht, controle en privacy beschermd? | Geen cookies, geen analyse, niets van buiten (de CSP dwingt dat af); lettertypen zelf gehost. De lanceringsmelding: expliciete toestemming, dubbele bevestiging, het minimum aan gegevens, wissen na de melding |
| Werkelijk gebruik of hypothese? | Hypothese. De lijst met mogelijkheden noemt per onderdeel de echte status |
| Gates | Geen gate van toepassing: geen huishouddata. De lanceringsmelding gebruikt een eigen D1-database, los van Supabase en de app; die wordt pas aangemaakt na een afzonderlijk akkoord (§7) |

## 2. Structuur en scheiding

```
thuisplanner/
  ontwerp/
    tokens.css, pictogram.svg, logo.svg   de oude basis; de app laadt deze nog (ongewijzigd)
    v1/                                   Design System v1: tokens.css, lettertypen/ (Manrope + OFL), pictogram.svg, logo.svg, logo-donker.svg
  website/                                de publieke website
    src/                                  de pagina's, delen/ (kop, voet), stijl.css, lanceringsmelding.js (alleen bij "aan")
    gegevens.json                         de instellingen: de knop, de bedrijfsgegevens, de lanceringsmelding, de mogelijkheden
    bouw.mjs                              de bouw (voorbeeld of --publicatie), naar dist/ (niet in git)
    voorbeeld.mjs                         een lokale server die zich gedraagt als Cloudflare Pages (ook "! Header")
    achterkant/                           de lanceringsmelding: lanceringsmelding.mjs (logica) en schema.sql (D1), NOG NIET ACTIEF
    functions/api/lanceringsmelding/      de Pages Functions (index, bevestig, afmelden): dunne laag over achterkant/
    tests/                                bouw, Design System v1 en de lanceringsmelding (node --test, zonder afhankelijkheden)
  app/e2e-website/                        de browsertests van de website (lenen Playwright van de app; geen app-code)
```

- **Website:** een eigen Pages-project (`thuisplanner-website`), los van de app en van staging. Website en app delen alleen
  `ontwerp/v1` en die wordt bij het bouwen gekopieerd. Er is geen pakket en geen koppeling tijdens het draaien.
- **De app:** niet geraakt. Hij laadt nog `ontwerp/tokens.css`. Het invoerplan staat in
  `docs/thuisplanner-design-system-v1.md`, §6.
- **Domeinen:** `mijnthuisplanner.nl` voor de website, `app.mijnthuisplanner.nl` voor de app (zoals in
  `thuisplanner/omgevingen.json`). Dit is het beoogde plan; het wordt gecontroleerd vóór de domeinkoppeling.

## 3. Inhoud: alleen wat er is

**Homepage:**

| # | Sectie | Inhoud |
| --- | --- | --- |
| 1 | Opening | Label "In ontwikkeling · bèta op uitnodiging", de belofte en een uitleg. Knoppen "Meedoen met de bèta" en "Zo werkt het". Een getekend telefoonbeeld met fictieve inhoud en het label **"Conceptweergave · fictief gezin"** (geen screenshot). |
| 2 | Zo werkt het (`#zo-werkt-het`) | De samenhang. "vrijdag schoolreis Daan" in de + wordt een afspraak in de agenda, op Vandaag en bij de partner. Daarna drie principes: één keer vertellen, iedereen ziet hetzelfde, Vandaag kiest. |
| 3 | Voorbeelden (`#voorbeelden`) | De drukke schoolweek (gebouwd, in test); op vakantie (**in ontwikkeling**); taken verdelen (gebouwd, in test; herhalende klusjes **later**). |
| 4 | Mogelijkheden (`#mogelijkheden`) | Uit `gegevens.json`, met een label per onderdeel en een uitleg van de labels. |
| 5 | Meedoen met de bèta (`#meedoen`) | Op uitnodiging. Nu: besloten bèta; daarna: officiële lancering, nog zonder datum. |
| 6 | Lanceringsmelding (`#lancering`) | "Thuisplanner komt eraan! Laat je e-mailadres achter en hoor als eerste wanneer we live gaan." Precies één e-mail, geen nieuwsbrief. **Uit:** "Aanmelden kan binnenkort", zonder invoervelden. **Aan:** het formulier (§7). |
| 7 | Prijzen (`#prijzen`) | "Prijzen volgen" met de afgesproken tekst, en wat al vaststaat: geen advertenties, geen verkoop van gegevens, ruim op tijd bericht. Geen bedragen en geen abonnementsvormen; de test bewaakt dat. |
| 8 | Privacy en vragen | De bestaande punten, plus "Wanneer gaat Thuisplanner live?" ("nog geen datum"). |
| 9 | Voet | Contact, privacyverklaring, voorwaarden, welke mails, bedrijfsgegevens. |

**De statuslabels** (aangescherpt op 26 oktober 2026: het label "Klaar voor de bèta" werd "Gebouwd, in test", zodat het niet suggereert dat de geïntegreerde app al klaar is; de koptekst werd "Wat we bouwen, en hoe ver het is" en de opening zegt "Thuisplanner **wordt** de gezinsplanner") komen uit `gegevens.json` en zijn bepaald aan de hand van de code op `thuisplanner-deel2` (26 oktober 2026):

| Status | Onderdelen |
| --- | --- |
| **Gebouwd, in test** | Vandaag, de gezinsagenda (met herhalende afspraken), taken (voor één persoon), boodschappen, de slimme + en privé als "bezet" |
| **In ontwikkeling** | Vakanties en paklijsten: gebouwd op branch `thuisplanner-vakanties`, nog niet samengevoegd |
| **Later** | Herhalende taken (besluit 15; de app zegt nu zelf "Herhalende taken kunnen nog niet") en herinneringen (besluit 16) |

Slimme projecten (besluit 13) staan er bewust niet in: daarvoor is eerst een kwaliteitsproef nodig. ⚠️ **Laat de eigenaar
deze tabel aftekenen vóór publicatie**, en werk haar bij als er iets wordt samengevoegd.

**Pagina's:**
- de privacyverklaring; het deel over de lanceringsmelding staat er alleen als die aan staat;
- welke mails wij sturen (idem);
- **voorwaarden**: een plaatshouder ("volgen vóór de officiële lancering"), zonder verzonnen juridische tekst;
- bedrijfsgegevens;
- 404;
- alleen bij de melding "aan": `melding-bijna`, `-bevestigen`, `-afmelden`, `-bevestigd`, `-afgemeld`, `-link`, `-fout`.
  Die zijn niet vindbaar en staan niet in de sitemap.

## 4. Techniek, beveiliging, toegankelijkheid en SEO

- **Standaard (melding uit):** geen JavaScript, geen formulier en geen invoerveld. De bouw weigert die
  (`controleerVeilig`). De statische controle (`supabase/tests/statisch.js`) staat een formulier alleen toe in het blok
  `<!-- als:lancering-aan -->` en in de meldingpagina's.
- **CSP:** `default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests`.
  - **Melding aan, alleen voor `/`:** de header van `/*` wordt eerst weggehaald (`! Content-Security-Policy`), zodat
    er geen twee CSP's tegelijk gelden. Daarna komt er een CSP met `script-src 'self' https://challenges.cloudflare.com`,
    `frame-src` en `connect-src` voor Turnstile, en `form-action 'self'`.
  - **De pagina's voor bevestigen en afmelden:** alleen `form-action 'self'`, geen script.
- **Verder ongewijzigd:** nosniff, Referrer-Policy, Permissions-Policy, COOP en CORP, en HSTS zonder `includeSubDomains`.
- **Cache:** de stijl staat een jaar in de cache (de hash zit in de naam); het lettertype 30 dagen.
- **Prestaties:** ongecomprimeerd is `index.html` ca. 22 KB, de stijl ca. 26 KB (tokens erbij) en Manrope 24 KB. Dat is
  samen ruim onder de 100 KB, en de test bewaakt die grens. Er zijn geen afbeeldingen buiten de SVG-pictogrammen.
- **Toegankelijkheid:**
  - WCAG AA-contrast in licht en donker (getest);
  - gezinskleuren onderscheidbaar bij kleurenblindheid (getest);
  - één h1 per pagina en koppen in volgorde;
  - landmarks en "Naar de inhoud";
  - zichtbare focus;
  - raakvlakken van minstens 44 px in het menu;
  - het menu werkt zonder JavaScript (`<details>`);
  - `prefers-reduced-motion`;
  - een label bij elk veld; het toestemmingsvakje staat nooit vooraf aangevinkt.
- **SEO:**
  - titel, beschrijving, canonieke link en Open Graph per pagina;
  - `lang="nl"`;
  - gestructureerde gegevens (`WebSite`, `Organization`) op de homepage;
  - de publicatiebouw is vindbaar, met een sitemap en `Disallow: /api/`;
  - de voorbeeldbouw en de meldingpagina's zijn `noindex`.
  - De deelafbeelding (PNG van 1200 × 630) ontbreekt nog.

## 5. Nog open vóór publicatie (elk met een eigen akkoord)

1. **Bedrijfsgegevens** in `gegevens.json` (door de eigenaar), daarna `node bouw.mjs --publicatie`.
2. **De statuslabels aftekenen** (§3).
3. **Deelafbeelding** (`og:image`, PNG van 1200 × 630).
4. **DNS-overstap:** zie `docs/thuisplanner-dns-overstap.md`.
5. **Het Pages-project** `thuisplanner-website` aanmaken en de publicatiebouw uploaden. Eerst bekijken op `pages.dev`.
   ⚠️ Zodra `functions/` mee moet (de lanceringsmelding), gaat de upload met Wrangler (`wrangler pages deploy`), niet met
   slepen in het dashboard. Dat vooraf controleren. Zolang de melding uit staat, antwoorden de functies met 503 en doen ze
   niets.
6. **Het domein koppelen** (`mijnthuisplanner.nl`, `www` als doorverwijzing via een Redirect Rule) en het certificaat
   controleren.
7. **Echte telefoons:** iPhone met Safari, Android met Chrome, licht en donker, tekstvergroting.

## 6. De lanceringsmelding: zo werkt het

- **Formulier:** een gewone HTML-POST naar `/api/lanceringsmelding` met `email`, `toestemming=ja` (verplicht en niet vooraf
  aangevinkt), `versie` (de toestemmingstekst), een verborgen honeypot `website` en het Turnstile-antwoord.
  - Het eigen script (`lanceringsmelding.js`) laadt Turnstile pas bij focus of invoer in het formulier, onzichtbaar tenzij
    Cloudflare een controle nodig vindt.
  - Zonder JavaScript zegt het formulier dat de spamcontrole JavaScript nodig heeft, en noemt het het contactadres.
- **Dubbele bevestiging:**
  - de rij is eerst `onbevestigd` en er gaat een bevestigingsmail uit (48 uur geldig);
  - de link opent een pagina met een knop, zodat een mailscanner die de link opent niets bevestigt;
  - pas de POST maakt de aanmelding `bevestigd`.
- **Spam en misbruik:**
  - honeypot (stil genegeerd);
  - Turnstile met controle op de server (succes, `action` en hostnaam);
  - alleen POST van de eigen herkomst (`Origin`);
  - een maximale grootte van de aanvraag;
  - hoogstens één nieuwe mail per adres per 10 minuten;
  - een rate-limitregel van Cloudflare op het pad (§7).
- **Geen opsomming van adressen:** wie zich aanmeldt, ziet altijd "Bijna klaar: check je mail", of het adres nu nieuw,
  onbevestigd of al bevestigd is.
- **Opslag (D1, `achterkant/schema.sql`):**
  - wat wordt bewaard: het adres (kleine letters), de status, de versie van de toestemmingstekst, de tijdstippen van
    aanmelden en bevestigen, en de tokens alleen als SHA-256-hash;
  - wat niet: IP-adres en browsergegevens, ook niet in de aanvraag aan Turnstile;
  - het schema bewaakt zichzelf met CHECK-regels.
- **Mislukte mail:** gaat de mail niet weg, dan wordt de nieuwe rij verwijderd en ziet de bezoeker "Aanmelden lukte
  niet". Er gaat dus geen aanmelding stil verloren.
- **Intrekken:**
  - de afmeldlink staat in elke mail en verwijdert de rij direct;
  - "one-click" (RFC 8058) via `List-Unsubscribe` en `List-Unsubscribe-Post` werkt ook;
  - een onbekend token geeft dezelfde uitkomst.
- **Bewaren:**
  - onbevestigd wordt na 7 dagen gewist (bij elke nieuwe aanmelding);
  - na het versturen van de lanceringsmelding gaat de hele lijst weg. Dat versturen is nog niet gebouwd en komt er met
    een eigen akkoord.
- **Functie-antwoorden:** krijgen eigen headers (CSP, `Referrer-Policy: no-referrer` vanwege de tokens in de URL,
  `no-store`, `noindex`), omdat `_headers` niet geldt voor Functions.

## 7. De lanceringsmelding aanzetten (pas na akkoord; elke stap afzonderlijk)

1. **Akkoord van de eigenaar** op opslag in Cloudflare D1, Turnstile en het gebruik van Lettermint voor deze twee mails.
2. **Lettermint controleren:** mag een eenmalige melding aan een lijst (transactioneel of bulk)? Wordt het veld `headers`
   (`List-Unsubscribe`) doorgegeven? Wat zijn de limieten van het plan? De verwerkersovereenkomst van Lettermint geldt
   automatisch (`docs/thuisplanner-mailaanbieder-keuze.md`); die van Cloudflare vastleggen.
3. **Turnstile controleren:** de privacytekst zegt "geen trackingcookies"; controleer dat bij Cloudflare. Maak een widget
   voor `mijnthuisplanner.nl` en het `pages.dev`-adres.
   - De sitekey gaat in `gegevens.json` (`lanceringsmelding.turnstileSitekey`).
   - Het geheim gaat alleen als Pages-secret `TURNSTILE_SECRET` erin, nooit in git.
4. **D1:** maak een database aan (bij voorkeur in de EU-jurisdictie), pas `achterkant/schema.sql` toe en koppel de
   binding `DB` aan het Pages-project.
5. **Pages-instellingen:**
   - variabelen `LANCERINGSMELDING_AAN=ja`, `BASIS_URL` (`https://mijnthuisplanner.nl` of, voor de proef, het
     `pages.dev`-adres), `MAIL_AFZENDER` (`Thuisplanner <noreply@mail.mijnthuisplanner.nl>`) en `TOESTEMMING_VERSIE`
     (gelijk aan `gegevens.json`);
   - secrets `LETTERMINT_TOKEN` en `TURNSTILE_SECRET`.
6. **Rate limiting:** één regel in Cloudflare op `/api/lanceringsmelding*`, bijvoorbeeld 10 verzoeken per minuut per
   IP-adres.
7. **Proef op `pages.dev`:** aanmelden, mail ontvangen, bevestigen, afmelden (knop en one-click), opnieuw aanmelden binnen
   10 minuten, en een onbevestigde aanmelding na 7 dagen weg.
8. **Aanzetten:** zet `lanceringsmelding.modus` op `"aan"` en publiceer de publicatiebouw. Pas dan verschijnt het
   formulier, met het privacydeel erbij.

## 8. Testresultaten (lokaal, 26 oktober 2026)

| Testset | Uitkomst |
| --- | --- |
| Website, bouw (`node --test tests/bouw.test.mjs`) | 15 van 15. Getest: publicatieblokkade, voorbeeldmarkering, SEO per pagina, ongeldige instellingen, de knop, de mogelijkheden uit `gegevens.json`, prijzen zonder bedragen, melding uit (geen formulier, script of Turnstile), melding aan (toestemming niet vooraf aangevinkt, honeypot, Turnstile alleen op de homepage), CSP per pad zonder dubbele CSP, de veiligheidscontrole, links en ankers, en de grootte |
| Design System v1 (`tests/ontwerp.test.mjs`) | 8 van 8. Getest: licht en donker met dezelfde set, de vijf merkkleuren, contrast van 20 tekstcombinaties, koraal nooit tekst, gezinskleuren (ΔE ≥ 20 bij drie vormen van kleurenblindheid), lettertype met licentie, geldige SVG's, en de app niet geraakt |
| Lanceringsmelding (`tests/lanceringsmelding.test.mjs`, echte SQLite) | 12 van 12. Getest: uit is 503, aanmelden, ongeldige invoer, honeypot, herkomst, geen opsomming en geen mailbom, mislukte mail, bevestigen (GET verandert niets, verlopen, eenmalig), afmelden (knop en one-click), opruimen, schema-regels, adressen normaliseren |
| Website, browser (Playwright; 360, 390, 768 en 1280 px) | 50 geslaagd, 2 bewust overgeslagen (toetsenbord op een aanraakscherm). Getest: geen horizontaal scrollen, niets van buiten, geen CSP-melding, geen script, geen cookies, Manrope geladen, menu zonder JavaScript, statuslabels, prijzen, melding uit zonder invoerveld, voet, 404, donker, koppenvolgorde, alt-teksten, landmarks, raakvlakken, toetsenbord en focus, minder beweging |
| Statische controles (`supabase/tests/statisch.js`) | geslaagd |

**Niet bewezen** (alleen online of met een apparaat):
- de site op Cloudflare Pages en de echte headers daar, inclusief `! Content-Security-Policy`;
- de Pages Functions op Cloudflare, D1, Turnstile en Lettermint (alleen nagebootst getest);
- de domeinkoppeling en het certificaat;
- weergave op echte telefoons;
- een volledige Lighthouse- of axe-meting (er is geen extra gereedschap geïnstalleerd; de controles hierboven dekken
  contrast, structuur, focus en grootte).

Screenshots: `docs/afbeeldingen/website-v1/`:
- `site-desktop-*-volledig`: de hele homepage;
- `deel-*`: de onderdelen, licht en donker;
- `mob-*`: telefoon;
- `app-vandaag-*`: het Vandaag-scherm van de app met de huidige stijl en met de waarden van v1. Die zijn alleen in de
  browser geladen; de app-code is ongewijzigd.

De stand "aan" van de lanceringsmelding is alleen een voorbeeld, met een verzonnen sleutel.
