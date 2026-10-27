# Thuisplanner: de publieke website (mijnthuisplanner.nl)

**Status:**
- **Gebouwd en getest:** lokaal, op branch `thuisplanner-website` (worktree `Thuisplanner-website`, afgesplitst van
  `thuisplanner-deel2`). Homepage versie 2 op 27 oktober 2026.
- **Online, besloten:** het Pages-project `thuisplanner-website` (klassiek Pages, productiebranch `main`, geen Git) met
  een testbouw op de branch `test`, afgeschermd met Cloudflare Access. Het productieadres is leeg.
- **Niet gedaan:** niets gepusht, geen productie-deployment, geen domeinkoppeling, geen DNS-wijziging, geen database en
  geen externe dienst.
- **De lanceringsmelding:** voorbereid, maar staat uit.
- **Openbare publicatie:** geblokkeerd. Er ontbreken nog een verantwoordelijke en een contactadres, en het slot
  `publicatieVrijgegeven` staat op `false`.
- **Er is een besloten testbouw** voor pages.dev (§5).

**Akkoord van de eigenaar:**
- **18 oktober 2026:**
  - de belofte "Minder onthouden. Meer geregeld.";
  - de prijstekst "Tijdens de bèta gebruik je Thuisplanner gratis. Over abonnementen en prijzen informeren we je ruim van
    tevoren." (geen belofte van een blijvende gratis versie);
  - het logo als voorstel.
- **26 oktober 2026:**
  - Design System v1 (`docs/thuisplanner-design-system-v1.md`), definitief, met de tokens `--band`, `--band-inkt` en
    `--koraal-op`;
  - het commerciële websitevoorstel: de kernzin "Thuisplanner wordt de slimme gezinsassistent die met jullie meedenkt",
    de momenten, de toekomstpagina en de lanceringsmelding als hoofdactie;
  - de interactieve demo met de slimme + en Vandaag;
  - de labels "Gebouwd, in test", "In ontwikkeling" en "Toekomstplan";
  - "Bèta op uitnodiging";
  - gescheiden ouders en Maaltijden & Recepten als toekomstplan;
  - geen grotere beloftes over AI of automatisering dan de app nu kan;
  - een aankondigingsversie zonder KvK-inschrijving.
- **27 oktober 2026:**
  - het ontwerpprincipe "Rust en overzicht" voor website en app: rust vóór informatiedichtheid, één focus per scherm,
    minder kaarten, labels en herhaling;
  - homepage versie 2 (§3), met "Bekijk hoe het werkt" als hoofdactie zolang de lanceringsmelding uit staat.
- **Nog te beoordelen:** de online versie 2, en de voorgestelde besluiten 17 (slim en samenhangend) en 18 (rust en
  overzicht), vóór de openbare livegang.

## 1. Productkompas-toets

| Vraag | Antwoord |
| --- | --- |
| Welke principes raakt dit? | 10 (geen tracking, geen advertenties, geen verkoop van gegevens), 6 (geen pop-ups; de lanceringsmelding is één e-mail), 2 (rust), 9 (taken verdelen zonder score), 3 en 5 (de demo: één keer vertellen, voorstellen en bevestigen), en de regel om niets te beloven wat er nog niet is |
| Kan het eenvoudiger? | Statische pagina's zonder afhankelijkheden. Geen JavaScript; de demo werkt met keuzerondjes en CSS. Alleen met de lanceringsmelding aan komt er één eigen script bij |
| Aandacht, controle en privacy | Geen cookies, geen analyse, niets van buiten (de CSP dwingt dat af), lettertypen zelf gehost |
| Gates | Geen gate van toepassing: geen huishouddata. De lanceringsmelding heeft een eigen D1-database, los van Supabase en de app, die pas na een afzonderlijk akkoord wordt aangemaakt |
| Spanning | "Integreren vóór nabouwen": Maaltijden & Recepten staat er met de nadruk op weekmenu en boodschappen, recepten importeren in plaats van een eigen verzameling, en Instagram-import als iets wat nog wordt onderzocht |

## 2. Structuur

```
thuisplanner/
  ontwerp/v1/                       Design System v1 (tokens, Manrope + OFL, pictogram, logo's); de app gebruikt nog ontwerp/tokens.css
  website/
    src/                            pagina's: index (homepage met demo), toekomst, privacy, mails, voorwaarden, bedrijfsgegevens, 404,
                                    melding-*.html (alleen met de melding aan); delen/ (kop, voet); stijl.css; lanceringsmelding.js
    gegevens.json                   instellingen: publicatieslot, knop, bedrijf/verantwoordelijke, lanceringsmelding, statuslabels
    bouw.mjs                        voorbeeld-, test- of publicatiebouw naar dist/ (niet in git)
    voorbeeld.mjs                   lokale server die zich gedraagt als Cloudflare Pages
    controleer-online.mjs           controleert een online versie (alleen lezen), --test of --publicatie
    achterkant/, functions/         de lanceringsmelding (Pages Function + D1-schema), NIET ACTIEF
    tests/                          bouw, Design System v1, lanceringsmelding (node --test)
  app/e2e-website/                  browsertests van de website (lenen Playwright van de app; geen app-code)
```

## 3. Inhoud

**Homepage (versie 2, "Rust en overzicht"):** één focus per blok, wat gebouwd is vóór wat nog komt.
1. **Opening:** de slogan, één zin ("Zeg in gewone taal wat je wilt regelen. Thuisplanner herkent wat je bedoelt en zet
   het, na jouw ja, overal waar het hoort."), twee knoppen en één beeld: de slimme + met "zwemles Daan donderdag 16:00
   elke week", wat erin herkend wordt, en dezelfde afspraak in Agenda en op Vandaag ("Gebouwd, in test").
2. **Vandaag, "Wat nú aandacht nodig heeft.":** Straks, Te doen, Meegedacht en Boodschappen, met een telefoon.
3. **Interactieve demo, "Eén keer vertellen. Samen geregeld.":** stap 1 de slimme +, stap 2 Vandaag van Eva, stap 3
   wat ook bijgewerkt is. Drie zinnen, zonder herhaling van de opening:
   - "melk, brood en eieren" (gebouwd, in test);
   - "Zonnebrand kopen voor Frankrijk" (in ontwikkeling; de vakantie bestaat al);
   - "elke vrijdag stofzuigen" (toekomstplan).
4. **Samen, "Eén huishouden, met privacy.":** iedereen ziet hetzelfde, privé blijft privé, iedereen hoort erbij.
5. **Wat er nog komt:** kort, met een link naar /toekomst.
6. **De lanceringsmelding** (diepgroene band) met de bèta op uitnodiging.
7. **Vragen.**

**Knoppen:** zolang de lanceringsmelding uit staat, is de hoofdactie in kop, menu en opening "Bekijk hoe het werkt"
(naar de demo). De aanmelding heeft dan geen knop, alleen de zin "Aanmelden kan binnenkort". Met de melding aan wordt
de hoofdactie de koraal knop "Hoor als eerste wanneer we live gaan" (`HOOFDACTIE_*` in `bouw.mjs`).

**Toekomstpagina:** het groeipad ("Hier staan we: Gebruiken"), zeven bouwstenen (vakanties in ontwikkeling; terugkerende
taken, verjaardagen en herinneringen, huishoudkennis, slimme projecten met AI-hulp pas na een kwaliteitsproef, Maaltijden
& Recepten, en samen met een tweede huishouden als toekomstplan), de beloftes bij slimme hulp en het statusoverzicht uit
`gegevens.json`.

**Statuslabels (in grote lijnen afgetekend op 26 oktober 2026):**
- **Gebouwd, in test:** Vandaag, de gezinsagenda met herhalende afspraken, taken, boodschappen, de slimme +, privé als
  "bezet", kinderen zonder eigen account, inloggen met een code en uitnodigen.
- **In ontwikkeling:** vakanties en paklijsten, "Later nodig".
- **Toekomstplan:** de rest.

De + en Vandaag worden nergens "AI" genoemd; de herkenning in de app werkt "zonder AI" (`lib/zin.ts`).

## 4. Techniek en beveiliging

- **CSP:** `default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests`.
- **Melding aan:** alleen voor `/` komen Turnstile en `form-action 'self'` erbij, met `! Content-Security-Policy`, zodat
  er nooit twee CSP's tegelijk gelden.
- **Wat de bouw weigert:** scripts, frames, formulieren, invoervelden en knoppen. Uitzondering: precies de drie
  keuzerondjes van de demo op de homepage.
- **Overige headers:** nosniff, Referrer-Policy, Permissions-Policy, COOP en CORP, en HSTS zonder `includeSubDomains`.
  De stijl gaat met de hash in de naam een jaar in de cache.
- **Toegankelijkheid:** contrast AA in licht en donker, gezinskleuren onderscheidbaar bij kleurenblindheid, koppen in
  volgorde, zichtbare focus, raakvlakken van minstens 44 px, en rekening met minder beweging.
- **SEO:** titel, beschrijving, canonieke link, Open Graph, `lang="nl"`, gestructureerde gegevens en een sitemap (alleen
  bij de publicatiebouw).

## 5. Bouwen: drie soorten, en wat er nodig is

| Bouw | Opdracht | Nodig | Vindbaar | Waarvoor |
| --- | --- | --- | --- | --- |
| Voorbeeld | `node bouw.mjs` | niets | nee | Lokaal bekijken; ontbrekende gegevens als "nog in te vullen" |
| **Besloten test** | `node bouw.mjs --test` | niets; de lanceringsmelding moet uit staan | nee (meta, header en robots.txt) | De eerste online test op pages.dev. Een balk "Besloten testversie · niet openbaar". Ontbrekende gegevens als "volgt vóór de openbare publicatie". Markering `TESTVERSIE-NIET-OPENBAAR.txt` |
| Publicatie (aankondiging) | `node bouw.mjs --publicatie` | `publicatieVrijgegeven: true`, `bedrijf.naam` (de verantwoordelijke) en `bedrijf.email` (een werkend contactadres); `ingeschreven: false` | ja | De openbare aankondigingssite zonder verkoop. De pagina Bedrijfsgegevens zegt dat Thuisplanner nog niet is ingeschreven bij de KvK en niets verkoopt |
| Publicatie (na inschrijving) | idem, met `ingeschreven: true` | bovendien KvK-nummer en vestigingsadres (of afgeschermd); btw-id als je die hebt | ja | Later, zonder andere wijziging |

Er worden nooit verzonnen gegevens ingevuld. Zolang `ingeschreven` false is, moeten het KvK-nummer en het btw-id leeg
blijven; anders weigert de bouw.

## 6. Publicatieplan (elke stap met een eigen akkoord)

1. **Gegevens:** de eigenaar levert de verantwoordelijke (naam) en een contactadres dat echt mail ontvangt.
   - Voor een adres op `@mijnthuisplanner.nl` moet eerst de mailbox bestaan. Nu staat er alleen het standaard MX-record
     van TransIP.
   - Voor de besloten test zijn deze gegevens nog niet nodig.
2. **Pages-project en eerste besloten test** (nog geen DNS en geen domein):
   - `node bouw.mjs --test`;
   - het project `thuisplanner-website` aanmaken (productiebranch `main`);
   - de map `dist/` uploaden als **testbranch** (niet als productie) en zonder de map `functions/`. Upload vanuit
     `dist/` zelf (Wrangler pakt dan geen `functions/` mee), of via het dashboard met Direct Upload;
   - het testadres afschermen met Cloudflare Access, zoals staging;
   - daarna `node controleer-online.mjs <test-url> --test`; lokaal tegen de testbouw: 66 van 66 in orde.
3. **Lanceringsmelding:** pas na een volledige proef op pages.dev (§7), met een eigen akkoord.
4. **Openbare aankondigingsversie:** gegevens ingevuld, de eigenaar zet `publicatieVrijgegeven` op `true`, daarna
   `node bouw.mjs --publicatie`, uploaden en `controleer-online.mjs <url> --publicatie`.
   - Homepage versie 2 eerst online laten beoordelen.
5. **DNS en domein:** de verhuizing naar Cloudflare (`docs/thuisplanner-dns-overstap.md`).
   - Alle records blijven behouden, ook die van Lettermint en de mail voor de inlogcodes.
   - DNSSEC staat op 26 oktober 2026 al uit (geen DS-record meer).
   - Daarna het domein koppelen en het certificaat controleren.

## 7. De lanceringsmelding aanzetten (pas na akkoord; elke stap afzonderlijk)

1. Akkoord op D1, Turnstile en het gebruik van Lettermint voor deze mails. Nagaan:
   - of Lettermint deze mails toestaat en het veld `headers` (`List-Unsubscribe`) doorgeeft;
   - dat de verwerkersovereenkomst met Cloudflare is vastgelegd;
   - dat Turnstile geen trackingcookies plaatst.
2. Een D1-database (bij voorkeur in de EU) met `achterkant/schema.sql`, gekoppeld als binding `DB`.
3. Een Turnstile-widget voor het testadres en het domein. De sitekey komt in `gegevens.json`; het geheim gaat alleen als
   Pages-secret erin.
4. Pages-instellingen:
   - variabelen `LANCERINGSMELDING_AAN=ja`, `BASIS_URL` (het pages.dev-adres van het project mag ook), `MAIL_AFZENDER` en
     `TOESTEMMING_VERSIE`;
   - secrets `LETTERMINT_TOKEN` en `TURNSTILE_SECRET`.
5. Een rate-limitregel op `/api/lanceringsmelding*`.
6. Een volledige proef op pages.dev, met de functies wél geüpload: aanmelden, mail, bevestigen, afmelden (knop en één
   klik), opnieuw aanmelden binnen 10 minuten, en een mislukte mail.
7. Pas dan `lanceringsmelding.modus` op `"aan"`. Een contactadres is daarvoor verplicht.

## 8. Testresultaten (lokaal, 27 oktober 2026)

| Testset | Uitkomst |
| --- | --- |
| Bouw, Design System v1, lanceringsmelding (`node --test`) | 41 van 41. Onder meer: de besloten testbouw, het publicatieslot, de aankondigingsversie zonder KvK, de demo, de eerlijke labels, AI alleen bij de vragen, geen datums, contrast, en de achterkant met een echte SQLite |
| Browser (Playwright; 360, 390, 768 en 1280 px) | 66 geslaagd, 2 bewust overgeslagen. Onder meer: de hoofdactie en de slimme + in het eerste scherm (ook 360 × 760), lettergrootte in de demo minstens 11 px, mobiel menu, donker |
| Statische controles | geslaagd |
| `controleer-online.mjs --test` tegen de lokale testbouw | 66 van 66 in orde |

**Online (testbranch, achter Access):** `controleer-online.mjs --test` 66 van 66 in orde (27 oktober 2026, testbouw van
`2d9e28f`).

**Niet bewezen:** `! Content-Security-Policy` met de melding aan, de functies met D1, Turnstile en Lettermint, het
domein, en echte telefoons.
