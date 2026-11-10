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

**Onderdelen (lokaal gebouwd en getest; niets aangemaakt):**
- `achterkant/lanceringsmelding.mjs` met `functions/api/lanceringsmelding/*`: aanmelden, bevestigen en afmelden (Pages
  Functions, binding `DB`).
- `achterkant/opruimen-worker.mjs` met `opruimen-worker.wrangler.toml`: een aparte Worker met een nachtelijke cron
  (03:17 UTC) die onbevestigde aanmeldingen ouder dan 7 dagen wist, en bevestigde uiterlijk 24 maanden na de bevestiging
  (besluit eigenaar, 28 oktober 2026), ook als niemand meer aanmeldt. Geen routes en geen workers.dev-adres.
- Daglimiet: maximaal `MAILS_PER_DAG_MAX` (standaard 10). **Besluit eigenaar 10 november 2026: Lettermint gratis (300 mails per maand, gedeeld met de app), productie `MAILS_PER_DAG_MAX=7`**, zodat de website hoogstens ongeveer 210 mails per maand gebruikt en er ruimte blijft voor de inlogmails van de app. Pas bij Lettermint Starter (€10 per maand, 10.000 mails) naar 250
  bevestigingsmails per 24 uur (glijdend venster). Elke mail krijgt vooraf een plek in de teltabel `verzending` (alleen
  een tijdstip, geen persoonsgegevens). Dat reserveren is één SQL-opdracht, dus herverzendingen, later gewiste
  aanmeldingen en gelijktijdige verzoeken tellen allemaal mee en kunnen de limiet niet overschrijden. De lanceringsmail
  (`lanceringsmail-versturen.mjs`) valt buiten deze limiet.
- Uitkomst bij Lettermint: **verzonden** (200/202), **geweigerd** (overige 4xx, zoals 400, 401, 403, 422, 429: zeker niet
  aangenomen) of **onzeker** (time-out, netwerkfout, 408, 409 "loopt nog", 5xx: misschien wel aangenomen). Bij onzeker
  wordt precies hetzelfde verzoek één keer herhaald; Lettermint geeft bij dezelfde `Idempotency-Key` en dezelfde inhoud
  binnen 24 uur het eerdere antwoord terug, zonder tweede mail. Volgt na een onzekere poging een weigering (bijvoorbeeld
  429), dan blijft de uitkomst onzeker: die weigering bewijst niet dat de eerste poging niet is aangekomen.
  - Geweigerd: de plek komt vrij en de aanmelding wordt teruggezet (nieuw: gewist; bestaand: de vorige gegevens, zodat de
    eerdere link blijft werken). Terugzetten gebeurt alleen als de aanmelding nog precies van dit verzoek is (zelfde
    bevestigingshash, nog onbevestigd): een nieuwere aanvraag of een bevestiging wordt nooit overschreven. De bezoeker ziet
    "Aanmelden lukte niet".
  - Onzeker: de nieuwe gegevens en de plek blijven, zodat de links in een eventueel ontvangen mail werken. De bezoeker ziet
    "Bijna klaar" (met: geen mail gekregen? over een paar minuten opnieuw).
- Gelijktijdige aanvragen voor hetzelfde adres: opslaan met "vergelijk en wijzig" (`ON CONFLICT DO NOTHING` bij een nieuw
  adres; bij een bestaand adres alleen als status, tijdstip van de laatste mail en bevestiging nog gelijk zijn). Wie
  verliest, verstuurt niets, geeft zijn plek vrij en ziet "Bijna klaar".
- De bevestigingsmail wordt nooit automatisch later opnieuw verstuurd: de herhaling gebeurt binnen hetzelfde verzoek (seconden).
  Valt het proces tijdens het versturen uit, dan krijgt de bezoeker pas een nieuwe mail als hij zelf opnieuw aanmeldt (na
  10 minuten), met een nieuwe link en een nieuwe sleutel. Een gereserveerde plek van een uitgevallen verzoek blijft geteld
  (voorzichtig).

**De lanceringsmail: verzendstatus en het idempotentievenster.** Lettermint onthoudt een `Idempotency-Key` 24 uur na het
eerste gebruik. Wordt een onzekere mail daarna met dezelfde sleutel opnieuw gestuurd, dan verstuurt Lettermint hem
opnieuw: een tweede mail (aangetoond met een nabootsing die sleutels na 24 uur vergeet). Daarom:
- Per aanmelding staat in `lanceringspoging` (geen adres) de ronde, de hash van de verzoekinhoud, het tijdstip van de
  eerste poging van die ronde, het aantal pogingen en de status `bezig`, `onzeker`, `geweigerd` of `controle`. De sleutel
  is `lancering-<id>-<ronde>`.
- Volgorde per adres, veilig bij uitval op elk moment: (1) claimen in één SQL-opdracht (vergelijk en wijzig; alleen als de
  aanmelding nog bevestigd, niet geblokkeerd en niet afgemeld is); (2) een volgnummer in `lanceringslog` én in het journaal
  buiten de database, op schijf vóór het verzoek; (3) het verzoek, met een time-out van 30 seconden; (4) verzonden: eerst
  de aanmelding wissen, dan de status; anders de status `onzeker` of `geweigerd`.
- **Onzeker** wordt alleen herhaald binnen **23 uur** na de eerste poging van de ronde, met dezelfde sleutel en een
  aantoonbaar gelijke inhoud (zelfde hash). Het uur marge dekt klokverschil en de duur van het verzoek; ons tijdstip wordt
  vóór het verzoek vastgelegd en ligt dus vóór het eerste gebruik bij Lettermint. Herhalen schuift het venster niet op.
- Buiten het venster, of met andere inhoud (bijvoorbeeld een gewijzigd contactadres): geen verzoek meer, status
  **`controle`**. Ook latere rondes versturen dan niets automatisch.
- **Geweigerd** (bij een poging die niet eerder onzeker was: zeker nooit aangenomen): de volgende ronde begint een nieuwe
  ronde, met een nieuwe sleutel en een nieuw venster.
- Een claim die langer dan 15 minuten `bezig` staat, is van een gestopt proces en telt als onzeker (dus ook alleen binnen
  het venster). Twee rondes tegelijk versturen nooit hetzelfde adres: de tweede ziet `bezig` of een gewiste aanmelding.
- Handmatige controle: `lanceringsmelding-beheer.mjs lancering-controle` toont id, sleutel en tijdstippen (geen adres).
  Zoek de mail op in het verzendlogboek van Lettermint (28 dagen bewaard). Daarna `lancering-afhandelen <id> bezorgd --ja`
  (het adres wordt gewist, geen tweede mail) of `lancering-afhandelen <id> niet-bezorgd --ja` (alleen als Lettermint deze
  sleutel aantoonbaar nooit heeft aangenomen; de volgende ronde verstuurt met een nieuwe sleutel). **Bij twijfel, of als
  het logboek de periode niet meer bevat: bezorgd.** Liever één mail te weinig dan een tweede.

**Wat de daglimiet niet doet:** hij reserveert geen capaciteit voor de app. Website en app delen het Lettermint-tegoed
en de bestedingslimiet. Zijn die op, dan stoppen ook de inlogcodes en uitnodigingen van de app. De bescherming die er
wel is:
- de daglimiet begrenst de website: bij 250 hooguit ongeveer 7.500 bevestigingsmails per maand;
- Turnstile, de rate-limitregel op `POST /api/lanceringsmelding` en hooguit één nieuwe mail per adres per 10 minuten
  maken misbruik duur;
- een eigen Lettermint-token voor de website: bij misbruik in te trekken zonder de app te raken;
- de waarschuwing van Lettermint bij 80% van de bestedingslimiet, en `lanceringsmelding-beheer.mjs tel` (mails van de
  website in de laatste 24 uur en deze maand), naast het dashboard van Lettermint voor het totaal.

**Herstel van de database (D1 Time Travel, uiterlijk 30 dagen terug):**
- Alleen bij verlies of beschadiging van gegevens, en alleen met akkoord van de eigenaar. Herstel naar het laatste
  moment vóór het incident, zodat het verloren venster zo klein mogelijk is.
- Gevolg: alles van na het herstelpunt verdwijnt (nieuwe aanmeldingen en bevestigingen), en alles wat na het herstelpunt
  is gewist, komt terug: afmeldingen, verwijderverzoeken en de automatische opruiming. Er is bewust geen lijst van
  afgemelde adressen, dus wie zich na het herstelpunt afmeldde, is achteraf niet te achterhalen. (Tijdens een
  beschadigde database mislukken afmeldingen wel zichtbaar; die bezoekers zagen een foutmelding.)
- **Beleid:** zolang de afmeldingen van na het herstelpunt niet betrouwbaar zijn gereconstrueerd (en zonder lijst van
  afgemelde adressen kan dat niet), blijven alle herstelde bevestigde aanmeldingen geblokkeerd voor verzending. Een akkoord
  van de beheerder heft dat niet op: dat herstelt geen ingetrokken toestemming van bezoekers. Alleen de bezoeker zelf heft
  de blokkade op, door opnieuw aan te melden en de nieuwe bevestigingsmail te bevestigen.
- **Technisch:** `lanceringsmelding-beheer.mjs herstel-vastleggen <UTC-tijdstip|nu> --ja` legt het herstelpunt vast (tabel
  `herstel`, en in het journaal buiten de database). Bevestigingen op of vóór dat punt krijgen geen lanceringsmail, staan niet in de export, worden apart geteld
  (`tel`) en worden na het versturen van de lanceringsmail gewist. Het punt kan alleen later worden gezet, nooit eerder of
  weg; daar is geen opdracht voor. Meldt een geblokkeerd adres zich opnieuw aan, dan volgt een nieuwe bevestigingsmail (op
  verzoek van de bezoeker zelf).
- **Een herstel zet ook de tabel `herstel` terug**, net als de verzendstatus (`lanceringspoging`) en het volgnummer
  (`lanceringslog`). Wat de database na een herstel zegt, bewijst dus niet dat er niets is teruggezet. Het laatst geldige
  herstelpunt wordt daarom buiten de teruggezette toestand vastgesteld:
  - **Het journaal** (`~/.thuisplanner/lanceringsmelding-<database-id>.jsonl` op de computer van de beheerder, buiten de
    repository; alleen volgnummers, herstelpunten en tijdstippen, geen adressen). Elke verzendpoging schrijft er vóór het
    verzoek haar volgnummer in; elk vastgelegd herstelpunt komt erin. Staat de database op een lager volgnummer of een
    eerder herstelpunt dan het journaal, dan is zij teruggezet: `lanceringsmail-versturen.mjs --verstuur` weigert dan.
    Ontbreekt het journaal terwijl de database al pogingen of een herstelpunt heeft, dan weigert het ook. En omgekeerd:
    staat de database hoger dan het journaal (een oude kopie, een journaal van een andere computer, of uitval tussen het
    vastleggen in de database en in het journaal), dan weigert het eveneens. Een onleesbare regel in het journaal
    blokkeert; alleen een half geschreven laatste regel telt niet mee (dan loopt het journaal achter, en blokkeert het
    alsnog). Database en journaal moeten dus precies dezelfde stand hebben.
  - **Het moment van het herstel zelf**: het tijdstip waarop het herstel werd uitgevoerd (de uitvoer van
    `wrangler d1 time-travel restore` en het auditlogboek van het Cloudflare-account). Alles wat in de herstelde database
    staat, bestond op het herstelpunt en is dus op of vóór dat moment bevestigd.
  - Het vast te leggen punt is het **laatste** van: het laatste herstelpunt in het journaal, het laatste tijdstip in het
    journaal (de laatste verzendpoging) en het moment van het herstel. Het eenvoudigst en altijd juist:
    `herstel-vastleggen nu --ja` direct na het herstel, met de aanmelding uit. Een eerder punt dan het journaal toestaat,
    wordt geweigerd: wat al een lanceringsmail kreeg, was vóór die poging bevestigd en blijft zo geblokkeerd, ook als het
    herstel die aanmelding heeft teruggebracht.
  - Na het vastleggen krijgt de database een volgnummer boven dat van het journaal; dan pas kan er weer worden verstuurd.
- Direct na een herstel, vóór er weer iets wordt verstuurd:
  1. de aanmelding uit (`LANCERINGSMELDING_AAN=nee` en een nieuwe deployment); geen lanceringsmail versturen;
  2. `herstel-vastleggen nu --ja`, op de computer met het journaal (zie hierboven);
  3. `opruimen --ja` (7 dagen en 24 maanden opnieuw toepassen);
  4. elk verwijderverzoek dat na het herstelpunt per mail (contact@) binnenkwam opnieuw uitvoeren met
     `verwijder <adres> --ja`;
  5. daarna pas de aanmelding weer aan, en de lanceringsmail pas met een eigen akkoord.
- Is de lanceringsmail al (deels) verstuurd, dan liefst niet herstellen naar een punt vóór die verzending. Gebeurt het toch,
  dan weigert het versturen tot het herstelpunt opnieuw is vastgelegd, en zijn alle teruggekomen adressen daarna
  geblokkeerd (getest). Werk altijd vanaf dezelfde computer met hetzelfde journaal, en zet het journaal nooit terug uit
  een back-up. `journaal-overnemen --ja` neemt de stand van de database over in een leeg of achterlopend journaal (nooit
  als de database lager staat: dan hoort er `herstel-vastleggen` bij), en mag alleen als zeker is dat niemand anders heeft
  verstuurd en de database sinds de laatste ronde niet is teruggezet. Na uitval tussen database en journaal is dat zo: het
  verzoek aan Lettermint komt pas nadat het journaal op schijf staat.
- `lanceringsmelding-beheer.mjs` (met `achterkant/beheer.mjs`): `tel` (aantallen, geen adressen, en een ondergrens voor
  de mails van deze maand), `export --bestand <pad>.csv` (alleen bevestigde adressen, alleen een nieuw bestand buiten de
  repository, veilig voor spreadsheets), `verwijder <adres> --ja`, `opruimen --ja`, `herstel-vastleggen`,
  `lancering-controle`, `lancering-afhandelen` en `journaal-overnemen`. Via de D1-API met een token met alleen
  D1-rechten, uit de omgeving. Er is geen webadres dat adressen toont.
- `controleer-online.mjs ... --melding`: de online controle met de melding aan (formulier, functies met alleen ongeldige
  verzoeken, meldingpagina's, privacytekst, en op het echte domein dat `www` doorstuurt). Lokaal: 81 controles; op het echte domein: 82.
- `lanceringsmail-versturen.mjs` (met `achterkant/lanceringsmail.mjs` en `achterkant/d1-api.mjs`): de ene
  lanceringsmail. Standaard een proefronde; met `--verstuur` één mail per bevestigd adres, met dat adres direct daarna
  gewist. Zeker geweigerd: blijft staan, de volgende ronde met een nieuwe sleutel. Onzeker: blijft staan, herhaling alleen
  binnen 23 uur (zie hierboven), daarna `controle`. Onbevestigde adressen worden gewist. Het script weigert zolang de
  aanmelding nog openstaat, zonder journaal (`--journaal <pad>`, standaard in `~/.thuisplanner`), en als de database is
  teruggezet.
- Lokale proef: `testhulp/melding-proefserver.mjs` (echte achterkant op SQLite, nagebootste Turnstile en Lettermint) en
  de browsertests in `app/e2e-website-melding` (`playwright.website-melding.config.ts`).

**Gescheiden van de app en staging:** een eigen Pages-project, een eigen D1-database, een eigen Worker, een eigen
Turnstile-widget, en bij voorkeur een eigen Lettermint-project of -route met een eigen token. De code accepteert alleen
mijnthuisplanner.nl of het eigen pages.dev-project; Supabase komt er niet in voor.

**Stand op 29 oktober 2026:**
- Lettermint: eigen token voor de website, open- en kliktracking uit, tweestapsverificatie aan.
- D1 (EU-jurisdictie): `thuisplanner-lanceringsmelding-proef` (55613fbe-660e-44d7-94d7-a82cd752324a) en
  `thuisplanner-lanceringsmelding` (59187b41-06a0-43e8-b5db-49530229df6e), met het schema.
- Turnstile-widget "Thuisplanner website - lanceringsmelding" (Managed), sitekey in `gegevens.json`.
- Pages Preview: `DB` naar de proefdatabase, alle variabelen en secrets. Production: secrets aanwezig,
  `LANCERINGSMELDING_AAN=nee`, nog geen `DB`.
- Twee volledige proeven op de testbranch (achter Access) geslaagd: aanmelden, mail, bevestigen, geen tweede mail,
  afmelden. Outlook zette de testmail in Ongewenst (SPF, DKIM en DMARC pass; SCL 5), waarschijnlijk door de
  `pages.dev`-links en het nieuwe domein. De meting met productielinks volgt na de livegang.

**Uitrol naar productie: stappenplan (3 november 2026; elke stap met een eigen akkoord, in deze volgorde):**

| # | Stap | Akkoord voor | Controle (alleen lezen, tenzij anders vermeld) |
| --- | --- | --- | --- |
| 0 | Commit van fase 2 op `thuisplanner-website` (lokaal, geen push) | de commit | `node --test`, statische controles |
| 1 | Schema-upgrade **proefdatabase** (`thuisplanner-lanceringsmelding-proef`) | wijziging online D1 | vooraf en achteraf: objecten en aantallen (`schema-upgrade.md`) |
| 2 | Preview-upload (testbranch `test`, melding aan, proefdatabase) en de keten met het eigen adres van de eigenaar: aanmelden, bevestigen, binnen 10 minuten opnieuw, afmelden | de upload; de echte mails | `tel` (via een kortlevend D1-token), proefdatabase leeg na afmelden |
| 3 | Schema-upgrade **productiedatabase** (`thuisplanner-lanceringsmelding`, leeg) | wijziging online D1 | idem stap 1 |
| 4 | A2: Production-instellingen: `DB` naar de productiedatabase, `BASIS_URL=https://mijnthuisplanner.nl`, `LANCERINGSMELDING_AAN=nee`, `MAILS_PER_DAG_MAX` (10; 250 pas als Lettermint Starter actief is) | dashboardwijziging (eigenaar) | instellingen nalezen |
| 5 | **A3: opruim-Worker** (`wrangler deploy --config achterkant/opruimen-worker.wrangler.toml`) | uitrollen Worker | de eerstvolgende cron (03:17 UTC) zonder fout in de Worker-logboeken |
| 6 | A4: rate-limitregel op `POST /api/lanceringsmelding`; B1: `www` → `https://mijnthuisplanner.nl` (301) | elk een eigen akkoord (zone) | regel actief; `www` geeft 301 |
| 7 | C1 (stil): publicatiebouw met functions naar `main`, melding uit, `LANCERINGSMELDING_AAN=nee` | productie-upload | `controleer-online --publicatie` 67/67; `/api/lanceringsmelding/*` geeft 503 |
| 8 | Gecontroleerde Lettermint-test van de **lanceringsmail**: `lanceringsmail-versturen.mjs` tegen de **proefdatabase**, met één bevestigd adres van de eigenaar (uit stap 2), een eigen journaal (`--journaal`) en een kortlevend D1-token; eerst de proefronde, dan `--verstuur` | één echte mail | precies één mail; het adres gewist; `lancering-controle` leeg; een tweede `--verstuur` verstuurt niets; het journaal heeft een volgnummer (bewijst dat de D1-API `last_row_id` teruggeeft; zo niet, dan weigert het script veilig en is dat een blokkade voor de lanceringsdag). Kan pas na stap 7: het script eist dat `/api` op het eigen domein 503 geeft |
| 9 | C2: commit `modus: "aan"`, publicatiebouw met functions naar `main`, `LANCERINGSMELDING_AAN=ja` | commit, upload en dashboard | `controleer-online --publicatie --melding` 82/82 |
| 10 | C3/C4: de keten met echte adressen op desktop en mobiel, afmelden met één klik vanuit Gmail, afleverbaarheid Outlook en Gmail | de echte mails | `tel`; de database na afmelden leeg |

- **A3 moet vóór C2, en ná de schema-upgrade van productie.** Vóór C2: de privacyverklaring belooft dat onbevestigde
  aanmeldingen na 7 dagen worden gewist en dat de opruiming dagelijks draait. Zonder Worker gebeurt dat alleen bij een
  nieuwe aanmelding; komt die niet, dan blijven onbevestigde adressen langer staan dan beloofd. Ná de schema-upgrade:
  de Worker gebruikt ook `verzending` en `lanceringspoging`; zonder die tabellen faalt elke nachtelijke run (zonder
  gegevensverlies, maar dan wordt er niets opgeruimd). Vóór C1 is niet nodig (met `nee` komt er niets binnen), maar
  zo is er vóór C2 ten minste één geslaagde nachtelijke run te zien.
- Ook vóór C2: de Lettermint-test van stap 8, en het besluit over `MAILS_PER_DAG_MAX` (Starter of niet).
- Terugval: Pages-rollback naar `207bd5ea` (zonder functies). Dat herstelt de bestanden en de functies, niet de
  instellingen, de regels in de zone, de Worker of de gegevens in D1. De schema-upgrade hoeft niet terug: de oude code
  werkt met het nieuwe schema.
- De lanceringsdag zelf (stap 9 van de checklist hieronder) is een aparte stap met een eigen akkoord.

**Stappen (oorspronkelijke checklist):**
1. **Lettermint (eigenaar):**
   - nagaan of het veld `headers` (`List-Unsubscribe`) via de API wordt doorgegeven;
   - een eigen API-token voor de website met alleen verzendrechten; open- en kliktracking uit;
   - de verwerkersovereenkomst: onderdeel van de voorwaarden (lettermint.co/dpa); een getekend exemplaar kan via
     help@lettermint.co;
   - het abonnement: Starter (besluit eigenaar, 29 oktober 2026; de eigenaar regelt de overstap zelf), 10.000 mails per
     maand, gedeeld met de app, met een bestedingslimiet en een waarschuwing bij 80%. Tot de overstap: gratis, 300 per
     maand, en dan geen `MAILS_PER_DAG_MAX=250`. Het verbruik bewaken met `lanceringsmelding-beheer.mjs tel` en het
     dashboard van Lettermint.
2. **D1:** twee databases in de EU:
   - `thuisplanner-lanceringsmelding-proef` voor de testbranch;
   - `thuisplanner-lanceringsmelding` voor productie;
   - in beide `achterkant/schema.sql` toepassen;
   - koppelen als binding `DB`: preview aan de proefdatabase, productie aan de productiedatabase.
3. **Turnstile:** één widget (beheerd, onzichtbaar waar mogelijk) voor `mijnthuisplanner.nl` en
   `thuisplanner-website.pages.dev`. De sitekey komt in `gegevens.json`; het geheim alleen als Pages-secret.
4. **Pages-instellingen, per omgeving (preview en productie):**
   - variabelen `LANCERINGSMELDING_AAN=ja`, `BASIS_URL` (preview: `https://test.thuisplanner-website.pages.dev`),
     `MAIL_AFZENDER` (op `mail.mijnthuisplanner.nl`) en `TOESTEMMING_VERSIE`;
   - secrets `LETTERMINT_TOKEN` en `TURNSTILE_SECRET`.
5. **Proef op de testbranch,** met de functies geüpload vanuit `thuisplanner/website`
   (`wrangler pages deploy dist --branch test`, zodat `functions/` meegaat), met het eigen adres van de eigenaar:
   - aanmelden, mail, bevestigen, afmelden;
   - opnieuw aanmelden binnen 10 minuten;
   - een mislukte mail.

   Achter Access werkt "afmelden met één klik" vanuit een mailprogramma niet; dat volgt na de domeinkoppeling.
6. **Opruim-Worker:** `database_id` invullen en uitrollen
   (`wrangler deploy --config achterkant/opruimen-worker.wrangler.toml`).
7. **Cloudflare-zone (sinds 28 oktober actief):**
   - een doorstuurregel van `www.mijnthuisplanner.nl` naar `https://mijnthuisplanner.nl` (301). Nodig voor de melding:
     de herkomst- en de Turnstile-controle accepteren alleen het hoofddomein;
   - een rate-limitregel op `POST /api/lanceringsmelding*`;
   - Email Address Obfuscation blijft uit (botst met de CSP).
8. **Aanzetten:** `lanceringsmelding.modus` op `"aan"` en een publicatiebouw, geüpload vanuit `thuisplanner/website` met
   `functions/`. Daarna `controleer-online.mjs https://mijnthuisplanner.nl --publicatie --melding` en de hele keten met een
   echt adres op het echte domein (desktop en mobiel), inclusief afmelden met één klik.
9. **Op de lanceringsdag:**
   - `LANCERINGSMELDING_AAN` weghalen en de site op `"uit"`;
   - een kortlevend API-token met alleen D1-rechten;
   - `node lanceringsmail-versturen.mjs` (proefronde), daarna `--verstuur`;
   - het token intrekken;
   - de opruim-Worker en de databases mogen daarna weg.

## 8. Testresultaten (lokaal, 27 oktober 2026)

| Testset | Uitkomst |
| --- | --- |
| Bouw, Design System v1, lanceringsmelding en lanceringsmail (`node --test`) | 50 van 50. Ook: versturen en wissen na de lanceringsmail, de nachtelijke opruiming, D1 via de API met parameters. Onder meer: de besloten testbouw, het publicatieslot, de aankondigingsversie zonder KvK, de demo, de eerlijke labels, AI alleen bij de vragen, geen datums, contrast, en de achterkant met een echte SQLite |
| Browser (Playwright; 360, 390, 768 en 1280 px) | 66 geslaagd, 2 bewust overgeslagen. Onder meer: de hoofdactie en de slimme + in het eerste scherm (ook 360 × 760), lettergrootte in de demo minstens 11 px, mobiel menu, donker |
| Browser, melding aan (`playwright.website-melding.config.ts`; 390 en 1280 px) | 15 geslaagd, 1 bewust overgeslagen: aanmelden, bevestigen, afmelden (knop en één klik), geen toestemming, mislukte mail, afgekeurde Turnstile, kapotte link, opnieuw aanmelden, toetsenbord, Turnstile pas bij gebruik |
| Statische controles | geslaagd |
| `controleer-online.mjs --test` tegen de lokale testbouw | 66 van 66 in orde |

**Online (testbranch, achter Access):** `controleer-online.mjs --test` 66 van 66 in orde (27 oktober 2026, testbouw van
`2d9e28f`).

**Niet bewezen:** `! Content-Security-Policy` met de melding aan, de functies met D1, Turnstile en Lettermint, het
domein, en echte telefoons.
