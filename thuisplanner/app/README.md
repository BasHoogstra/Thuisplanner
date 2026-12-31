# Thuisplanner: prototype (KG-2 t/m KG-4)

Het klikbare prototype van de nieuwe gezinsapp. KG-2 bouwde het Vandaag-scherm; KG-3 maakte de
agenda, taken en boodschappen echt bruikbaar (openen, aanpassen, verwijderen, weekweergave). KG-4 maakte
er een volwaardige agenda van: dag-, week- en maandweergave, herhalende afspraken en een gezinsfilter. Alles draait in de
browser, met een **verzonnen gezin** (Familie De Boer: Eva, Thomas, Lotte en Daan). De demo heeft geen
backend, geen account, geen Supabase en geen verbinding met de Huisplan-app of haar gegevens. Daarnaast zijn er een
lokale modus en een stagingmodus met echte accounts, inloggen met een e-mailcode, huishoudens, uitnodigingen en
synchronisatie via Supabase (`docs/thuisplanner-app.md`, `docs/thuisplanner-staging-overstap.md`).

De ontwerpkeuzes en de toets aan het Productkompas staan in [`ONTWERP.md`](ONTWERP.md).

## Openen

**Zonder installatie:** open de gepubliceerde demo (privé-link in de PR), of maak zelf een los bestand
(zie hieronder) en dubbelklik erop.

**Met Node.js 20+ (aanbevolen voor ontwikkelen):**

```sh
cd thuisplanner/app
npm ci              # eenmalig, installeert de vastgepinde versies uit package-lock.json
npm run dev         # open http://127.0.0.1:5180
```

| Opdracht | Wat het doet |
| --- | --- |
| `npm run dev` | Ontwikkelserver met automatisch herladen, op `http://127.0.0.1:5180`. |
| `npm run build` | Typecontrole en productie-build in `dist/`. |
| `npm run preview` | Toont de build op `http://127.0.0.1:5181`. |
| `npm run losbestand` | Bouwt één los bestand `dist-los/thuisplanner-demo.html`, met CSS en JS erin. Werkt door erop te dubbelklikken, ook offline. Test: `KG_LOSBESTAND=1 npx playwright test -g "los bestand"` (ook in een afgeschermd frame). |
| `npm test` | Unit- en componenttests (Vitest + Testing Library). |
| `npm run e2e` | Browsertests (Playwright) op 360 px, 390 px en desktop (1280 px). |
| `npm run screenshots` | Maakt de screenshots in `screenshots/` opnieuw. |

**Tip:** met `?nu=2026-10-10T11:20` in de adresbalk zet je de demo-klok vast. De tests en de
screenshots gebruiken dat. Zonder die parameter volgt de demo de echte tijd. De voorbeelddata staan
altijd rond "vandaag".

## Lokale modus: echte synchronisatie tussen twee accounts

Naast de demo kan de app draaien tegen een **lokale** Supabase-stack met een verzonnen gezin, met
inloggen als Eva of Thomas en synchronisatie tussen twee tabbladen of twee telefoons. Uitleg, wat echt
werkt en wat nog demo is: [`docs/thuisplanner-app.md`](../../docs/thuisplanner-app.md).

| Opdracht | Wat het doet |
| --- | --- |
| `npm run lokaal:seed` | Zet het fictieve gezin De Boer opnieuw klaar in de lokale stack (`supabase start` in `thuisplanner/`). |
| `npm run lokaal` | App op `http://127.0.0.1:5180` tegen de lokale stack. |
| `npm run lokaal:lan` | Idem, bereikbaar op het eigen netwerk (twee telefoons). |
| `npm run e2e:lokaal` | Browsertests met Eva en Thomas in twee browsercontexten. |
| `npm run screenshots:lokaal` | Screenshots in `screenshots/lokaal/`. |

De tabel hieronder beschrijft de **demo-modus**.

## Wat werkt er echt, en wat is demo?

| Onderdeel | Status |
| --- | --- |
| **Vandaag:** begroeting, datum, samenvatting in één zin, één nadruk op de eerstvolgende afspraak, agenda en taken van vandaag, boodschappen in één regel, Binnenkort | Werkt; elke wijziging elders staat er direct op |
| Vandaag: taken die vandaag zijn afgevinkt staan ingeklapt ("2 afgerond vandaag") en zijn daar weer open te zetten | Werkt (KG-3) |
| **Agenda:** weekweergave maandag t/m zondag met afspraken én taken per dag, vorige/volgende week, "Naar vandaag", een + per dag, taken zonder datum onderaan | Werkt (KG-3). Mobiel onder elkaar, desktop zeven kolommen |
| **Agenda-weergaven (KG-4):** Dag, Week en Maand met één schakelaar; vorige/volgende en "Naar vandaag" per weergave. Maand toont per dag subtiele stippen (afspraken, in de kleur van het lid) en een streepje voor open taken; op desktop de eerste titels. Een dag aantikken opent het dagoverzicht | Werkt |
| **Dagoverzicht (KG-4):** afspraken op tijdsvolgorde, taken van die dag, direct een afspraak of taak toevoegen op die datum | Werkt |
| **Herhalende afspraken (KG-4):** elke dag, week, maand of jaar, optioneel tot en met een datum. Bij openen kies je "Alleen deze" of "Hele reeks" om te wijzigen of te verwijderen | Werkt. Een reeks staat één keer opgeslagen; voorkomens worden berekend, dus nooit dubbel. Eén voorkomen verplaatsen naar een dag waarop de reeks al staat, wordt geweigerd |
| **Gezinsfilter (KG-4):** Iedereen of één lid; geldt voor dag, week en maand en blijft staan als je wisselt van scherm. Vandaag blijft altijd het hele gezin | Werkt |
| **Afspraken** openen, aanpassen (titel, dag of andere datum, van/tot, plek, voor wie, privé) en verwijderen | Werkt (KG-3) |
| **Taken** afvinken en weer openen, aanpassen (titel, dag of "ooit", wie pakt het op) en verwijderen | Werkt (KG-3) |
| **Boodschappen** afvinken en terugzetten, naam aanpassen, verwijderen, meerdere tegelijk toevoegen; "Nog nodig" en "In het mandje" apart, mandje leegmaken | Werkt (KG-3). Dubbelingen worden herkend: wat al op de lijst staat komt er niet nog eens bij, wat in het mandje lag komt terug op "nog nodig" |
| Ongedaan maken | Werkt voor de laatste wijziging met een melding (toevoegen, aanpassen, verwijderen, taak afvinken, mandje leegmaken) |
| Meedenken: hooguit één rustig signaal ("Gymtas inpakken vanavond?"), alleen na jouw keuze op de lijst | Werkt, met een vaste regel op demodata; geen AI |
| **Privé:** een privé-afspraak van een ander staat er als "Bezet" (ook elk voorkomen van een privé-reeks); openen toont alleen tijd en persoon, zonder iets te kunnen wijzigen. Alleen de eigenaar kan iets privé of gedeeld maken | Werkt. Bij het laden haalt de demo titel, plek en voorbereiding van andermans privé-afspraken weg (zoals de server later moet doen), en elk scherm toont daarnaast alleen "Bezet". **Demo:** de echte afdwinging hoort server-side (gate 9) |
| Rustige dag | **Demo-schakelaar** onder Meer |
| Meer | Leden (ook kinderen zonder account), demo-uitleg, scenario wisselen |
| Inloggen, huishoudens, uitnodigen, synchroniseren, opslaan | **Niet in de demo**; wel in de lokale en de stagingmodus (zie boven) |
| Meldingen | **Niet gebouwd** |

Alles staat in het geheugen van het tabblad. Herladen zet de demo terug. Er gaat niets naar een server.
De browsertests controleren dat er geen enkele externe aanvraag wordt gedaan.

## PWA en pushproef (PR P0)

Besluit 20 (bouwvoorstel §5.3) en de pushproef van besluit 16. Wat er is:

- `public/manifest.webmanifest` (`start_url` en `scope` `./`, `display: standalone`) met pictogrammen van 192, 512
  en maskable, plus een beginschermpictogram voor iOS. Alles komt uit `../ontwerp/pictogram.svg`
  (`node scripts/pictogrammen.mjs` maakt de PNG's opnieuw).
- `public/sw.js`: een service worker die **alleen** `push` (melding tonen) en `notificationclick` (de app openen of
  focussen op het adres uit de melding, nooit een adres buiten de app) afhandelt. Dat adres krijgt `?van=melding`, zodat
  de startschermvoorkeur een meldingsdoel niet vervangt (`isNieuweStart` in `src/lib/voorkeuren.ts`). Geen fetch-handler en geen cache,
  ook niet van statische bestanden (besluit 17). Registratie in `src/pwa/registreer.ts`: alleen in een productiebuild,
  op https (of 127.0.0.1), via het vaste pad `./sw.js` met de hele app als scope.
- De pushproef (`src/pwa/`): alleen in een build met `VITE_PUSHPROEF=1`. Dan staat boven de app één regel
  "Pushproef", en `#/pushproef` toont de stand van het toestel, vraagt na een eigen uitleg om toestemming, maakt een
  abonnement met `VITE_VAPID_PUBLIC_KEY` en toont of kopieert dat als JSON. Er gaat niets naar de database.
- `scripts/pushproef-stuur.mjs`: stuurt vanaf de eigen computer één testmelding naar dat abonnement (Web Push,
  aes128gcm en VAPID met alleen `node:crypto`).

- Pushmeldingen fase 1, spoor 1c (alleen lokaal): achter `VITE_MELDINGEN=aan` (online en lokaal alleen samen met
  `VITE_VOORKEUREN=aan`) staat onder *Meer → Persoonlijke instellingen* de rij **Meldingen** (`src/screens/Meldingen.tsx`,
  `src/lib/meldingen/`): aanzetten met eigen uitleg en de keuze `kort`/`details`, de systeemvraag binnen de tik,
  registreren bij de server, een proefmelding, de vijf soorten, stille uren en je toestellen. Bij elke start controleert
  de app toestemming en abonnement tegen de server; uitloggen haalt eerst dit toestel weg. In de demo zijn de RPC's
  nagebootst in het geheugen (`geheugenApi`). Ontwerp: `docs/thuisplanner-pushmeldingen-ontwerp.md`; contract:
  `docs/thuisplanner-pushmeldingen-contract.md`. e2e zonder stack: `npm run e2e:meldingen`; schermafbeeldingen:
  `npm run screenshots:meldingen`.

- Agenda 2.0: onder *Persoonlijke instellingen → Agenda en taken* kies je de indeling van de agenda (`agenda.stijl`).
  In de demo altijd; met een server alleen met `VITE_AGENDA_A=aan` samen met `VITE_VOORKEUREN=aan`, en pas als migratie
  `20261215120000` in die database staat: zonder die migratie weigert de server de keuze.

- Uiterlijk: onder *Persoonlijke instellingen → Uiterlijk* kies je een kleur (Groen, Bordeaux, Blauw) en licht, donker of
  je toestel (`src/lib/uiterlijk.ts`, `src/styles/uiterlijk.css`). In de demo altijd; met een server alleen met
  `VITE_UITERLIJK=aan` samen met `VITE_VOORKEUREN=aan`. De keuze staat per account op het toestel, zonder migratie, en
  verdwijnt bij uitloggen.
- Stijlen en indelingen van het Overzicht: met de knop *Weergave* op het Overzicht, of onder *Uiterlijk* (zelfde schakelaar).
  Een stijl (`src/styles/stijlen.css`) zet alleen variabelen: letters, vormen en vlakken. Een indeling
  (`src/screens/overzicht/`, `src/styles/indelingen.css`) kiest wat waar staat; de gegevens zijn voor elke indeling dezelfde
  (`overzicht/gegevens.ts`). Een nieuwe indeling is één component, een regel in `INDELINGEN` en een regel in `Vandaag.tsx`.

Nog **niet**: het plannen en versturen van echte herinneringen (spoor 1a en 1b), en afwijken per afspraak of taak (fase 4).

De checklist voor de proef op de telefoons (vooraf, per toestel, afsluiten) staat in
[`docs/thuisplanner-pushproef-checklist.md`](../../docs/thuisplanner-pushproef-checklist.md).

### Wat er nodig is (elk met een eigen akkoord)

1. **Een VAPID-sleutelpaar**, meteen het definitieve voor staging (= bèta; plan §2.10), zodat de abonnementen van de
   proef in P1 blijven werken. Eenmalig, op de eigen computer (PowerShell of een andere terminal), zonder netwerk:

   ```sh
   cd thuisplanner/app
   node scripts/vapid-maak.mjs
   ```

   Het script schrijft `.env.pushproef.local` zelf (UTF-8 zonder BOM), overschrijft nooit een bestaand bestand, stopt
   als git het bestand niet negeert (`.env.*`), en toont **alleen de publieke sleutel**. Gebruik níet `> bestand` in
   Windows PowerShell 5.1: dat schrijft UTF-16 of een BOM, en dan leest `node --env-file` de sleutels niet.

   Zet daarna de private sleutel in de wachtwoordkluis: open het bestand (`notepad .env.pushproef.local`) en kopieer de
   waarde achter `PUSHPROEF_VAPID_PRIVATE=`. Hij gaat nooit in chat, een log, een `VITE_`-variabele, de Cloudflare-build
   of de repository; de stagingbuild weigert `VITE_…PRIVATE…`. P1 heeft hetzelfde paar nodig (dan als Supabase-geheim van
   `stuur-meldingen`, met een eigen akkoord), anders moeten de abonnementen opnieuw.
2. **Een stagingbuild met de vlag.** In Cloudflare Pages (project `thuisplanner-staging`, omgeving Production) twee
   extra omgevingsvariabelen: `VITE_PUSHPROEF` = `1` en `VITE_VAPID_PUBLIC_KEY` = de publieke sleutel. Pages bouwt
   `thuisplanner-staging` automatisch: staan de variabelen er vóór de merge van deze PR, dan is die merge meteen de
   proefbuild; anders daarna opnieuw uitrollen (Retry deployment). Na de proef `VITE_PUSHPROEF` weer weghalen en opnieuw
   uitrollen; de service worker, het manifest en `VITE_VAPID_PUBLIC_KEY` blijven.
3. **De telefoons** van Bas en Sanne, en een computer met dit script.

### De proef

Per toestel: open de app, tik op **Pushproef**, dan **Meldingen aanzetten** → **Doorgaan** → **Abonnement maken** →
**Kopiëren**. Zet het JSON op de computer in een bestand (bijvoorbeeld `abonnement-iphone.json`, niet in de repository)
en stuur:

```sh
cd thuisplanner/app
node --env-file=.env.pushproef.local scripts/pushproef-stuur.mjs abonnement-iphone.json --droog   # alleen controleren
node --env-file=.env.pushproef.local scripts/pushproef-stuur.mjs abonnement-iphone.json --adres '#/agenda'
```

- **iPhone (iOS 16.4 of nieuwer):** alleen als app op het beginscherm. Open staging in Safari, log in bij
  Cloudflare Access, tik op Deel → **Zet op beginscherm**, en open Thuisplanner vanaf het beginscherm. Die app heeft
  eigen cookies: daar opnieuw inloggen bij Access en in de app. Pas daarna de stappen hierboven. Toestemming staat
  daarna onder Instellingen → Meldingen → Thuisplanner.
- **Android (Chrome):** werkt ook in een gewoon tabblad; installeren via het menu (⋮ → App installeren) is de echte
  situatie en het beste om te proberen.
- **Desktop (Chrome, Edge, Firefox, Safari):** in een gewoon tabblad. Lokaal kan het ook zonder staging:
  `VITE_PUSHPROEF=1 VITE_VAPID_PUBLIC_KEY=… npm run build && npm run preview` en open `http://127.0.0.1:5181/#/pushproef`.

Wat we per toestel noteren: komt de melding aan met de app open, op de achtergrond, helemaal dicht en met het scherm
vergrendeld; opent tikken de app op het goede scherm; werkt het nog na een herstart van het toestel en na een dag; en
wat er gebeurt als de Access-sessie verlopen is (dan komt eerst de inlog van Access, bouwvoorstel §5.3). De knop
**Lokale testmelding** toont een melding zonder server, om toestemming en weergave los te testen.

Na de proef: **Opzeggen** op elk toestel en de abonnementbestanden verwijderen (wie het JSON heeft, kan dat toestel
meldingen sturen).

## Bijwerken zonder nieuw beginschermicoon

iOS laadt een app op het beginscherm bij het openen meestal niet opnieuw, maar zet het oude scherm terug, met de oude code.
Daarom kijkt de app zelf of er een nieuwe build op de server staat (`src/lib/versie.ts`): bij het openen, bij terugkeren en
elke 15 minuten zolang hij open staat. De versie volgt uit de bestandsnamen in `index.html`; er is geen versienummer, geen
cache en geen wijziging aan de service worker (besluit 17).

- **Vanzelf herladen:** bij het openen, of terug na minstens een minuut, als je nog niets hebt aangeraakt en er niets
  verloren kan gaan (open venster, getypte tekst, een opdracht die nog niet bevestigd is). Hoogstens één keer per 10 minuten.
- **Anders:** één regel "Er is een nieuwe versie van Thuisplanner." met de knop Bijwerken.
- **Alleen ingelogd (of in de demo):** wie op een inlogcode wacht, raakt zijn scherm nooit kwijt.
- De versie staat onderaan in Meer. Staging heet op een nieuw beginschermicoon "Thuis test", zodat het niet op de bèta lijkt.
- Een toestel met een build van vóór deze functie moet nog één keer zelf worden ververst.

## Sessiediagnose (P1 sessiebehoud iPhone)

Waarom vraagt de app onverwacht om in te loggen? Zie `docs/thuisplanner-p1-vervolg-voorstel.md` §1 (concept in de
werkmap van de regie). Alleen in een build met **`VITE_SESSIEDIAGNOSE=aan`**, eerst alleen op staging (Cloudflare Pages,
project `thuisplanner-staging`, omgeving Production; een eigen akkoord). Zonder die variabele is de app precies als
daarvoor.

- `src/lib/sessielogboek.ts`: een logboek **op dit toestel** (localStorage `thuisplanner-sessielogboek`, de laatste 50
  regels). Per regel: tijd, app-versie (de commit van Pages, anders `lokaal`), weergave (`standalone` = beginscherm-app,
  of `browser`), of de opslag blijvend is, en de gebeurtenis: `start` (sessie in de opslag ja/nee, verloopmoment van het
  toegangstoken), `herstel` (sessie / geen / netwerkfout / geweigerd, met de foutcode van Supabase), `vernieuwd`,
  `afgemeld` (gebruiker, gebruiker-overal, TPA01, TPA02 of supabase), `zichtbaar` en `blijvend` (na een code-inlog
  `navigator.storage.persist()` aangevraagd, met de uitkomst).
- **Nooit** tokens, e-mailadressen, namen of inhoud: alleen vaste woorden, tijden, ja/nee en een korte foutcode (letters,
  cijfers en `_`; nooit de melding zelf). Er wordt niets verstuurd. Uitloggen wist het logboek niet, zodat het ook na
  een onverwacht inlogscherm nog te lezen is.
- Inzien: **Meer → Over deze app → Diagnose**, met **Kopieer** (klembord, anders via een tekstvak) om het in de inbox van
  het regiebord te plakken.
- Haken in `src/lib/lokaal/sessie.ts`: `herstel`, `begin` (toegangspoort), `controleerCode` (blijvende opslag),
  `uitloggen`, `uitloggenOveral` en `onAuthStateChange` (alleen noteren, nooit een auth-aanroep in de callback).
- Tests: `tests/sessielogboek.test.ts`, `tests/diagnose.test.tsx` en in `e2e-staging` "sessiediagnose (P1)".

## Opbouw

```
thuisplanner/app/
  index.html               ingang voor Vite
  src/
    main.tsx, App.tsx      opstart, schermkeuze (#/vandaag, #/agenda, ...), demo-klok, meldingen
    lib/types.ts           prototypemodel: lid ≠ account, zichtbaarheid per item (volgt KG-1)
    lib/datum.ts           lokale datums, Nederlandse labels, begroeting
    lib/vandaag.ts         wat Vandaag toont (pure functies, los getest)
    lib/store.ts           demo-staat (useReducer): wijzigingen, melding en één stap ongedaan maken
    lib/boodschappen.ts    boodschappen splitsen en toevoegen zonder dubbelingen
    lib/rechten.ts         wie mag wat in de demo (privé-afspraak van een ander: alleen "bezet")
    lib/herhaling.ts       herhalende afspraken: voorkomens berekenen, één keer of de hele reeks wijzigen
    lib/kalender.ts        maandraster, maanden bladeren, inhoud van een dag (met filter)
    lib/filter.ts          gezinsfilter: iedereen of één lid
    data/demo.ts           het verzonnen gezin en de voorbeelddata
    components/            navigatie, venster, item-venster (nieuw en bewerken), rijen, demobalk, iconen
    screens/               Vandaag, Agenda, Boodschappen, Meer
    styles/app.css         tokens (licht en donker), mobiel eerst, zijbalk vanaf 960 px
    pwa/                   service worker registreren, pushproef achter de vlag VITE_PUSHPROEF (PR P0)
    lib/meldingen/         pushmeldingen fase 1: RPC's (server en nabootsing), dit toestel, start en uitloggen
  public/                  manifest, pictogrammen en sw.js (PR P0), ongewijzigd in de build
  tests/                   Vitest: logica en component
  e2e/                     Playwright: gedrag, schermbreedtes, privacy, screenshots
  scripts/losbestand.mjs   bouwt het losse HTML-bestand
  screenshots/             mobiel 360/390 en desktop, licht en donker
```

**Bewust eenvoudig:** geen router, geen state-bibliotheek en geen CSS-framework. Er zijn twee
runtime-afhankelijkheden (React en React DOM). Alle versies staan vast in `package.json`.

## Bekende beperkingen

- De demo-staat verdwijnt bij herladen. Er is bewust geen opslag, ook niet in `localStorage`.
- Het meedenk-signaal is één vaste regel (een voorbereiding de dag ervoor). Het is geen lerend of
  slim systeem.
- "Ongedaan maken" geldt voor één stap: de laatste wijziging met een melding. Een boodschap afvinken
  heeft bewust geen melding (dat doe je vaak achter elkaar) en is gewoon terug te vinken.
- Herhaling: voor afspraken; voor taken alleen met `VITE_HERHAALTAKEN=aan` (standaard uit, zie `lib/taakreeks.ts`). Er is geen "deze en alle volgende"; wel "alleen deze" en
  "hele reeks". Maandelijks op de 29e–31e slaat maanden zonder die dag over; jaarlijks op 29 februari komt
  alleen in schrikkeljaren voor.
- Een losgemaakt voorkomen (alleen deze gewijzigd) volgt latere wijzigingen van de hele reeks niet meer.
- Taken staan in de weekagenda en op Vandaag; er is (bewust) geen apart Taken-scherm.
- In de smalle weekkolommen op desktop worden lange samengestelde woorden afgebroken. Safari (Mac en
  iOS) zet daar een afbreekstreepje; Chromium op Linux breekt zonder streepje.
- De tijdvelden volgen de browser; in een Engelstalige browser kan "AM/PM" verschijnen.
- De + is één zin ("morgen 16:00 kapper"); zie `docs/thuisplanner-snelinvoer.md`. Een boodschap met een dag en het
  corrigeren van een categorie komen later (B4, C2).
- De lettertypen zijn systeemlettertypen, zodat de demo geen externe bronnen laadt. Daardoor oogt de
  demo per apparaat iets anders.
- Getest in Chromium (Playwright), ook met een breed systeemlettertype (zoals op de CI-runner).
  Safari en Firefox zijn niet automatisch getest.
