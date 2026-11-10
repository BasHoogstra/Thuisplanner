# Thuisplanner Design System v1 (Modern & Warm)

**Status:** vastgesteld door de eigenaar op 26 oktober 2026. In gebruik op de website (branch `thuisplanner-website`).
De app gebruikt het nog niet: de overstap is gepland na de lopende integratie en vóór de externe bèta (zie §6).

**Bestanden:** `thuisplanner/ontwerp/v1/` (tokens, Manrope, pictogram en logo's). De oude basis `thuisplanner/ontwerp/tokens.css`
en `pictogram.svg`, die de app nu laadt, zijn ongewijzigd.

## 1. Besluiten van de eigenaar (26 oktober 2026)

| # | Besluit |
| --- | --- |
| 1 | Kleurenpalet v1 akkoord, inclusief donkere modus en steenrood voor gezinslid 4, **mits de gezinskleuren onderscheidbaar blijven** (zie §2.3). |
| 2 | Manrope voor koppen, de systeemletter voor gewone tekst. |
| 3 | Koraal uitsluitend als subtiel accent. |
| 4 | De app krijgt dezelfde identiteit; de aanpassing wordt gepland na de lopende integratie en vóór de externe bèta. Het contrastprobleem wordt daarin opgelost. |
| 5 | Het huis-met-vinkje blijft voorlopig het logo. |

## 2. Kleur

### 2.1 Licht en donker

| Token | Licht | Donker | Gebruik |
| --- | --- | --- | --- |
| `--bg` | `#faf8f4` warm wit | `#141b19` | Achtergrond |
| `--vlak` | `#ffffff` | `#1c2422` | Kaarten, lijsten, velden |
| `--vlak-2` | `#f2efe8` | `#25302d` | Zachte banden, segmenten |
| `--inkt` | `#243532` antraciet | `#eef1ee` | Tekst, koppen |
| `--inkt-2` | `#57645f` | `#aeb8b3` | Meta, onderschriften |
| `--inkt-3` | `#66726d` | `#8e9893` | Kleinste hulptekst |
| `--lijn` / `--lijn-sterk` | `#e7e2d9` / `#cfc9be` | `#2c3633` / `#3f4b47` | Scheidingslijnen / randen van velden |
| `--accent` | `#176b63` diepgroen | `#7cc4b6` mint | Knoppen, links, tijden, actief |
| `--accent-sterk` | `#11564f` | `#9ad3c7` | Hover |
| `--accent-inkt` | `#ffffff` | `#0e2420` | Tekst op accent |
| `--accent-zacht` | `#e7efe9` saliegroen | `#1e3632` | Tweede knop, actieve chip, labels |
| `--koraal` | `#e9b79e` zacht koraal | `#e9b79e` | Alleen vlak, stip of vorm |
| `--koraal-zacht` / `--koraal-inkt` | `#f8e8de` / `#243532` | `#3a2a22` / `#e9b79e` | Label "In ontwikkeling" |
| `--fout` | `#a8432c` | `#f09a85` | Fouten (nooit koraal) |

Contrast (WCAG 2.1, getest in `thuisplanner/website/tests/ontwerp.test.mjs`): alle twintig tekstcombinaties halen in licht én
donker minstens 4,5:1. Bijvoorbeeld antraciet op warm wit 12,1:1, diepgroen op warm wit 6,0:1, en `--inkt-3` 4,7:1 (in de
huidige app 3,0:1).

### 2.2 Koraal

Koraal haalt op licht maar 1,7:1. Daarom is het nooit tekst in licht, nooit een knop en nooit een foutkleur. Het wordt
gebruikt voor het vinkje in het pictogram, de stip in het label "In ontwikkeling", en één cirkel als vorm op de website.
De test controleert dat de stijl koraal niet als tekstkleur gebruikt.

**Aanvulling (26 oktober 2026, akkoord):**
- `--band` en `--band-inkt`: een diepgroen vlak met witte tekst, dat ook in donker diepgroen blijft (`#176b63` /
  `#12302c`). Op de website gebruikt voor de lanceringsmelding.
- `--koraal-op`: antraciet als tekst op koraal (7,2:1). Sinds Frisse Warme Rust (§2.2a) niet meer zichtbaar in gebruik op de website.

Er zijn geen nieuwe kleuren bijgekomen; de contrasttest dekt beide combinaties.

### 2.2a Frisse Warme Rust (5 november 2026, akkoord voor de website)

Stijlronde vóór de lancering, samen met de afwerking van ontwerp 4g. De foto's en de werking van het formulier, de
toestemming, de spamcontrole en de mailverzending blijven gelijk. Teksten en indeling zijn op de punten hieronder wel gewijzigd.

| Token | Licht | Donker | Gebruik |
| --- | --- | --- | --- |
| `--mint` | `#e0ebe5` | `#1e3632` | Hero, "Zo werkt het" |
| `--beige` | `#f3ead2` | `#2b2820` | Ondersteunende vlakken, footer |

- De hoofdknop is donkergroen (`--accent`); op de groene band steekt hij af met `--band-inkt`. De tweede knop is een lijn.
- Koraal blijft voor het vinkje in het logo en de stip "In ontwikkeling". De cirkel op de groene band is nu mint (§2.2 is
  op dit punt vervangen).
- Menu: Herkenbaar?, Zo werkt het, Privacy (was Vertrouwen), Vragen, De toekomst, in de volgorde van de pagina.
- Formulier: de knop heet "Mail mij bij de lancering". De hulptekst is herschreven; de tekst bij de toestemming is ongewijzigd.
- Woordkeuze: "voor iedereen beschikbaar" en "live gaan" in plaats van "opengaan", ook in de lanceringsmail. Alleen de
  formulering is anders.
- Teksten ingekort: Herkenbaar?, de zin onder de hoofdknop en de zin over de besloten test. De opsommingsregel "Precies één
  e-mail" is weg; die belofte staat in de inleiding van het blok. In de voet staat "Geen trackingcookies" en niet meer "In
  ontwikkeling".
- Indeling: de video en de demo zijn kaarten zonder rand met een pictogram, en de vragen zijn een lijst. Vertrouwen staat
  vanaf 900 px in drie kolommen. Onder 760 px is de grote telefoon bij Zo werkt het verborgen. Als de melding aan staat,
  staat op telefoons halverwege de pagina nog een aanmeldknop.
- Verbeterronde (10 november 2026): naast het sfeerbeeld staat Vandaag uit de echte app (demomodus) groot en leesbaar;
  op telefoons alleen het bovenste deel, en het sfeerbeeld in 16:9. "Zo werkt het" heet "Eén keer invoeren. Samen geregeld."
  en toont drie stappen met echte schermen. De aanmeldknoppen heten overal "Houd mij op de hoogte", met eronder "Ontvang één
  e-mail zodra Thuisplanner beschikbaar is." Bij Herkenbaar? is het meedenken (gymtas) gemarkeerd als "In ontwikkeling".
- Laatste verfijning (10 november 2026): de hero en "Zo werkt het" gebruiken warm salie (een menging van `--mint` en
  `--beige`, licht ongeveer #e8ebdd), met tekstcontrast van minstens 5,1:1. Na Herkenbaar? staan drie voordelen onder
  "Minder regelen. Meer tijd voor elkaar." De lanceringsband heet "Binnenkort meer rust in jouw gezin." De bouw haalt
  commentaar uit de stylesheet.
- De lichte waarden zijn die van de app-proef (`vandaag-proef.css`, niet gecommit). De app-proef heeft nog geen donkere stand;
  de donkere waarden zijn dus nog alleen op de website gebruikt.
- Website en app moeten uiteindelijk exact dezelfde tokens gebruiken. De app-proef gebruikt nog eigen waarden voor de basis
  (`#faf8f3` tegenover `--bg` `#faf8f4`) en de lijn (`#e6e2d8` tegenover `--lijn` `#e7e2d9`), en Manrope ook voor broodtekst.

### 2.3 Gezinskleuren (voorwaarde bij besluit 1)

| Token | Licht | Donker |
| --- | --- | --- |
| `--lid-1` oker | `#a87b12` | `#d9b04a` |
| `--lid-2` blauw | `#2b4f8c` | `#81b5cf` |
| `--lid-3` lila | `#a57bd0` | `#9f70d0` |
| `--lid-4` steenrood | `#b4574a` | `#e8857a` |

Bij het uitwerken bleek dat **blauw en paars in de huidige app bij deuteranopie (de meest voorkomende kleurenblindheid)
bijna samenvallen**: een afstand van ΔE 5,4, waar ongeveer 20 nodig is om ze goed te onderscheiden. Oker en het eerste
voorstel voor steenrood lagen ook dicht bij elkaar. De vier kleuren hierboven zijn daarom bijgesteld; steenrood voor lid
4 is gebleven. De test eist voor elk paar ΔE ≥ 20, in gewoon zicht en bij gesimuleerde deuteranopie, protanopie en
tritanopie (Machado e.a., 2009), plus 3:1 op de achtergrond.

| Kleinste afstand (ΔE) | Gewoon | Deuteranopie | Protanopie | Tritanopie |
| --- | --- | --- | --- | --- |
| Huidige app | 30,9 | **5,4** | 10,8 | 11,6 |
| v1 licht | 34,8 | 26,8 | 22,7 | 23,4 |
| v1 donker | 47,6 | 25,5 | 33,9 | 26,5 |

Een kleur staat altijd naast een naam of initiaal, dus de betekenis hangt nooit alleen aan kleur.

## 3. Typografie

- **Koppen:** Manrope (SIL Open Font License), variabel 500–800, alleen Latijnse tekens, zelf gehost (24 KB, `font-display:
  swap`, preload). Er zijn geen verzoeken naar Google Fonts.
- **Tekst:** de systeemletter (`ui-sans-serif, system-ui, …`): San Francisco, Roboto of Segoe. Die laadt direct en kost
  0 KB.
- **Schaal:** label 12, meta 14, tekst 16, tekst groot 17, kop 3 18, kop 2 22, kop 1 28 (app), display 40–64 (website).
- **Gewichten:** 400, 500, 600, 700, en 800 alleen voor display en groet. Tijden staan in `tabular-nums`.

## 4. Vorm, ruimte en componenten

- **Ruimte:** een raster van 4 px (`--ruimte-1` t/m `--ruimte-20`).
- **Afronding:** 8 (tag en focus), 12 (veld en kleine kaart), 18 (kaart en lijst), 24 (venster en groot vlak), en pil
  (knop en chip).
- **Hoogte:** 36, 44 (minimaal raakvlak) en 52.
- **Schaduw:** `--schaduw-1` (losse bediening) en `--schaduw` (één nadrukkaart per scherm, zwevende elementen).
- **Knoppen:**
  - primair in diepgroen;
  - tweede knop in salie met groene tekst, in plaats van de omlijnde ring;
  - tekstknop;
  - gevaar met een rode rand.
  - Eén primaire knop per scherm.
- **Labels:** "Gebouwd, in test" (salie), "In ontwikkeling" (koraal-zacht), "Later" (neutraal).
- **Kaarten en lijsten:** vlak met een dunne lijn. Alleen de nadrukkaart ("Straks") krijgt een schaduw.
- **Velden:** 50 px hoog, rand van 1,5 px. Bij focus een groene rand plus een zachte ring, zodat focus niet alleen met kleur
  wordt getoond.
- **Iconen:** de eigen lijniconen van de app (raster 24, lijn 1,75, ronde uiteinden), zonder iconenbibliotheek.
- **Beeldmerk:** het huis-met-vinkje, diepgroen met een koraal vinkje. Er is nu ook een donkere variant van het logo.
  Het woordmerk in de SVG is tekst; zet het om naar paden voordat het buiten de site wordt gebruikt, bijvoorbeeld in mails.

## 5. Eén bron, geen koppeling

`thuisplanner/ontwerp/v1/` is de enige bron. De website kopieert de map bij het bouwen naar `dist/`; de app gaat hem later
importeren, zoals ze nu `../tokens.css` importeert. Er is geen gedeeld pakket en geen runtime-koppeling. App en website
worden elk los gebouwd en gepubliceerd.

## 6. Invoerplan voor de app (nog niet uitgevoerd)

Elke stap is een kleine, eigen PR die alleen `ontwerp/` en `app/src/styles/app.css` raakt. Het moment kiest de eigenaar
of het app-team: na de lopende integratie (deel 2, agenda, vakanties) en vóór de externe bèta.

1. **Waarden wisselen.** `app.css` importeert `ontwerp/v1/tokens.css` in plaats van `ontwerp/tokens.css`, met dezelfde
   namen. Ook in deze stap:
   - de drie losse `rgba`-waarden in `app.css` worden `--laag` en `--schaduw*`;
   - `index.html` krijgt de `theme-color` `#faf8f4` / `#141b19`;
   - de test in `app/tests/ontwerp.test.ts` gaat naar v1.

   Daarmee is het contrastprobleem van `--inkt-3` opgelost (besluit 4).
2. **Manrope en het pictogram.** Het lettertype naar `app/public/lettertypen/`. Het tabbladpictogram komt uit
   `ontwerp/v1/pictogram.svg`. Het merkteken in de zijbalk op desktop (nu een "K") wordt het pictogram.
3. **Schalen.** Waar een scherm toch al wordt aangepast, gaan de gewichten 550 en 650 en de losse hoogtes en afrondingen
   naar de schaal.
4. **Componenten.** De tweede knop in salie; het actieve tabblad met een vorm achter het icoon, niet alleen kleur; de rand
   van `.stil-gevaar`, die nu niet zichtbaar is.
5. **Echte toestellen.** iPhone en Android, licht en donker, met grotere tekst, samen met de telefoonproef van de bèta.

## 7. Productkompas-toets

| Vraag | Antwoord |
| --- | --- |
| Welke principes raakt dit? | 2 (rust: één nadrukkaart, rustige kleuren), 6 (aandacht: geen opvallende versiering), 10 (geen verzoeken naar derden voor lettertypen) |
| Neemt het werk of denkwerk weg? | Indirect: een consequente, goed leesbare interface vraagt minder aandacht. Betere gezinskleuren helpen iedereen die kleuren slecht onderscheidt |
| Kan het eenvoudiger? | Ja, en zo is het opgezet: één CSS-bestand met tokens, geen framework, geen pakket |
| Gates | Geen gate van toepassing: geen huishouddata, geen database, geen migratie |
