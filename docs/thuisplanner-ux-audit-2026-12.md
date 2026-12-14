# UX-audit van de app (13 december 2026)

**Status:** alleen onderzoek. Er is niets in de app gebouwd, niets uitgerold en niets aan de database veranderd.
Dit is de audit van TP-04 (UX 2.0), die volgens besluit 21 uiterlijk vrijdag 8 januari klaar moet zijn.

**Besluit (14 december 2026, via de regiechat):** Bas: "akkoord met alle aanbevelingen U1–U6". Daarmee gelden de
aanbevelingen bij U1–U6 in §6 als besloten productkeuzes. Dit besluit is geen akkoord voor merge, uitrol of
databasewijzigingen: die vragen elk een afzonderlijk akkoord. Er wordt niet gebouwd vóór 4 januari (besluit 21).

**Bijlagen:** `docs/afbeeldingen/ux-audit-2026-12/`, met `390-alle-schermen.jpg`, `360-alle-schermen.jpg` en
`desktop-alle-schermen.jpg`.

## 1. Werkwijze en grenzen

- **Wat is getest:** de code van `thuisplanner-staging` op commit `8cbeff6`, met de boodschappenfix (#110). Die is
  gebouwd als demo met het fictieve gezin De Boer. Plannen staat in de demo altijd aan, net als op staging. De klok
  stond vast op dinsdag 15 december, 08:10.
- **Breedtes:** 360 × 760 en 390 × 844 (als telefoon, met aanraking) en 1280 × 900 (desktop). Getest in Chromium,
  niet in Safari en niet op een echte iPhone.
- **Wat is gemeten per scherm:** de paginahoogte, de bedieningselementen met een tikvlak kleiner dan 44 × 44 px, en
  het aantal lettergroottes. Er waren geen consolefouten.
- **Niet gedaan:** ik heb niet ingelogd op `thuisplanner-staging.pages.dev`, want daar staan echte gezinsgegevens en
  ik heb geen testinlog. Wat alleen ingelogd zichtbaar is, heb ik in de code gelezen maar niet op het scherm gezien:
  inloggen, account, uitnodigen, meldingen, "Niet bevestigd" en de feedbackrij. Zie keuze U6.
- **Niet opnieuw gedaan:** de metingen van het Overzicht en de Agenda, en het onderzoek naar 12 apps en 5
  agenda-apps. Die staan in Draft PR #109 (`docs/thuisplanner-agenda-ux-beslispakket.md`). Bas koos op 13 december
  prototype B en K1–K8. Waar dat besluit een bevinding al oplost, staat hieronder "→ #109".

## 2. Toetsing in het kort

| Scherm | Rust vóór informatiedichtheid | Eén focus per scherm | Stappen voor de hoofdtaak |
| --- | --- | --- | --- |
| Overzicht | ✗ 1,6 scherm hoog (390), 9 lettergroottes | ~ dag, taken, signaal, boodschappen en vakantie onder elkaar (zo bedoeld in besluit 19) | goed: één tik naar elke lijst |
| Agenda | ✗ kop van 306 px vóór de eerste afspraak (#109) | ~ | → #109 |
| Taken | ~ rustig, maar met vier soorten datumnotatie | ✓ | 2 tikken (Agenda → Taken); personenfilter verstopt achter een knop |
| + (toevoegen) | ✓ leeg en rustig | ✓ | 1 zin, maar de herkenning kan misgaan (B2) |
| Boodschappen | ~ 6 kopregels voor 5 dingen | ✓ | goed: typen + Enter, aftikken met één tik |
| Paklijsten | ~ 7 knoppen voor personen in 3 rijen | ✓ binnen het tabblad | 4 tikken via Meer, 2 via de vakantiekaart |
| Instellingen | ✓ | ✓ | goed |
| Meer (staging) | ✗ lang, met ontwikkelaarsteksten (uit de code) | ✗ | — |
| Desktop, algemeen | ~ regels over de volle breedte (±950 px) | ✓ | goed: "+ Toevoegen" in de zijbalk |

✓ = in orde, ~ = kan beter, ✗ = botst met het principe.

## 3. Bevindingen per scherm

### Overzicht

Gemeten op 390: 1388 px hoog, 28 bedieningselementen, waarvan 4 te klein. Dat zijn "Uitleg" (35 × 20), "1 afgerond
vandaag · tonen" (177 × 29) en de twee knoppen van het signaal (38 px hoog). Op 360 is het 1445 px. "Te doen"
begint daar pas onder de vouw, na de eerste afspraak en twee rijen.

- **O1** Te hoog, te veel lettergroottes en kleine tikvlakken → #109 (P1 punt 9 en K1).
- **O2** Dezelfde taak heeft verschillende datums: "do 17" op het Overzicht en "Overmorgen" bij Taken. Eén vaste
  notatie maakt het rustiger (klein, zie K3).
- **O3** "Nog 1 vandaag · hele dag" is onduidelijk: is "hele dag" een link, of een soort afspraak? (klein)

### Agenda

- **A1** Alles uit de audit in #109 §3 is nog actueel (kop van 306 px, vier segmentknoppen, een maand met streepjes,
  de plus per dag van 32 × 32 px) → #109 P1, besloten. Dat werk begint op ±5 januari, samen met fase A van de
  agendakoppelingen (besluit 21 B3).
- **A2** Op 360 px loopt in de weeklijst het plan "Schuur opruimen" over drie regels naast de taaktitel → #109 P1
  punt 8 (compacte taakrij).

### Taken (Agenda → Taken)

- **T1** **Vier soorten datumnotatie in één lijst:** "Gisteren", "Overmorgen", "Vrijdag 18 december" en "Donderdag 14
  januari". De kopjes (Te laat, Vandaag, Komende dagen) geven het moment al aan. Voorstel: binnen "Komende dagen" de
  korte vorm "vr 18 dec", zoals op het Overzicht (klein).
- **T2** **Het filter per persoon is op de telefoon een knop met gekleurde bolletjes.** Op desktop zijn het
  zichtbare chips (Iedereen, Eva, Thomas, …). Het concurrentieonderzoek waarschuwt hier juist voor (valkuil 8:
  verstopte kernfuncties) → #109 K4 (chips), ook voor Taken.
- **T3** Het afvinkrondje heeft bij Taken de kleur van de persoon, op het Overzicht is het grijs. Hetzelfde item ziet
  er dus anders uit (klein: kies één vorm).
- **T4** De kop zegt "Taken", maar in de tabbalk is "Agenda" actief. Dat is consequent met de huidige navigatie, maar
  Taken staat hiermee op twee tikken. De hypothese in principe 8 zet Taken op plaats 5. **Niet aanpassen**
  (beslissing 2). Wel in de bèta meten hoe vaak Taken wordt geopend (U5).
- **T5** "Zonder datum · 2 open · 9 uit plannen" staat ingeklapt onderaan. Dat is goed en volgt besluit 19.
- **T6** Op 390 staat "Demo: delen met mensen buiten het gezin…" onderaan. Dat is alleen de demo; op staging staat
  het er niet.

### + (toevoegen)

- **P1** Het lege venster is rustig: "Wat moet er gebeuren?", een formulierknop en een bijlageknop. De twee iconen
  hebben geen tekst. Wie ze niet kent, weet niet wat ze doen (klein: een korte tekst eronder of een tooltip). De
  sluitgreep is 16 × 6 px groot; dicht tikken naast het venster werkt wel.
- **P2** **"morgen boodschappen halen" wordt een boodschap**, met de tekst "Een dag bij een boodschap kan nog niet".
  Dat is fout: de bedoeling is een taak voor morgen. Een fout moet goedkoop te herstellen zijn (vaste regel), maar hier
  moet de gebruiker de herkenning eerst zelf zien en dan omzetten. Dit raakt de parser (`lib/zin.ts`), dus het gedrag
  verandert → U2.
- **P3** De markering tijdens het typen → #109 P1 punt 6.

### Boodschappen

Op 390: 22 bedieningselementen, waarvan 2 te klein ("Uitleg" en "Mandje leegmaken", 125 × 29).

- **B1** Voor 5 dingen staan er 6 kopregels: "Nu te kopen 5", plus vier categorieën met elk een getal, zoals "Overig
  1". Bij een korte lijst is dat drukker dan nodig. Voorstel: categoriekoppen pas vanaf bijvoorbeeld 8 dingen tonen,
  of zonder getal als er 1 ding onder staat (klein). Dit sluit aan bij het paklijstvoorstel van 25 november ("kopjes
  alleen bij 2+ categorieën").
- **B2** Er staan twee manieren om iets toe te voegen in beeld: het veld met "Toevoegen", en de centrale +. Dat is
  verdedigbaar, want het veld werkt sneller. Laat het zo.
- **B3** Iets wat eerder gekocht is, kan nu niet snel opnieuw op de lijst ("recent gekocht"). Het onderzoek in #109
  (Bring!, patroon 9) noemt dit "een grote tijdsbesparing" en het past bij principe 3 (één keer vertellen). Dit is
  een nieuwe functie → U3.
- **B4** De uitleg onderaan ("Tik op het rondje…") staat er altijd, ook voor wie de app al weken gebruikt (klein:
  alleen tonen zolang de lijst nog nooit is gebruikt).

### Paklijsten (Meer → Vakanties → vakantie → Inpakken)

Op 390 begint de lijst pas op ±485 px. Daarboven staan de vakantiekop, drie tabbladen en zeven knoppen voor de
personen, in drie rijen.

- **K1** **De paklijst ligt 4 tikken diep** (Meer → Vakanties → Frankrijk → Inpakken). Via de vakantiekaart op het
  Overzicht zijn het er 2, maar dan opent het tabblad "Regelen". In de laatste dagen voor vertrek is inpakken juist
  de hoofdtaak → U4.
- **K2** De zeven persoonsknoppen ("Eva 4/10", …, "+ Inpaklijst") nemen drie rijen in. Voorstel: één rij die
  horizontaal scrolt, of alleen een getal bij wie nog iets moet inpakken. Let op: de e2e-test eist nu dat alle knoppen
  zonder scrollen in beeld staan. Dit is dus een bewuste keuze → U4.
- **K3** "Overnemen van een eerdere vakantie" en "Afvinken opnieuw beginnen" zien eruit als gewone tekst, niet als
  knoppen. De tweede verandert veel tegelijk, maar is wel ongedaan te maken (klein: opmaak als knop).
- **K4** In de lijst met vakanties staat bij Frankrijk een groot "9 dagen", naast "24 dec – 7 jan". Dat lees je
  makkelijk als de duur van de vakantie. Op de vakantiepagina staat "Nog 9 dagen", en dat is duidelijk (klein: overal
  "nog 9 dagen").
- **K5** Op de pagina Vakanties staan twee plusknoppen: die op de pagina en de centrale + (klein: de centrale + mag
  hier blijven, maar de knop op de pagina mag kleiner of als tekst "Nieuwe vakantie").
- **K6** De categorieën in de paklijst → het paklijstvoorstel van 25 november (punt 1 en 2 zonder migratie). Dat
  staat al in de planning en hoort niet bij deze audit.

### Instellingen (Meer → Persoonlijke instellingen)

Rustig en duidelijk: drie rijen met de huidige waarde ernaast, en de zin "Dit verandert alleen jouw weergave".

- **I1** De naam verschilt per plek: "Persoonlijke instellingen" in Meer en in de schermtitel, maar "Persoonlijk" als
  kop op het scherm (klein: één naam).
- **I2** "Standaardinstellingen herstellen" staat er als grote knop, ook als je de standaard al gebruikt. Daaronder
  staat dan "Je gebruikt de standaardinstellingen" (klein: de knop alleen tonen als er iets is aangepast).
- **I3** Meldingen staan op staging achter `VITE_MELDINGEN`. Ik heb ze in de demo niet gezien en niet beoordeeld. Dat
  kan bij de interne test van de pushmeldingen.

### Meer, zoals op staging (uit de code, niet op het scherm gezien)

- **M1** Op staging staan in Meer onder elkaar: Vakanties, Plannen, Spullen, Persoonlijke instellingen, het beheer van
  het huishouden, Account, Feedback, "Niet bevestigd" ("Alles is door de server bevestigd."), nog een keer de
  ledenlijst van het huishouden, en "Wat werkt er in deze lokale versie?" met termen als "lokale database". Voor Bas
  en Sanne als testgezin is dat ontwikkelaarstaal, en de ledenlijst staat er waarschijnlijk dubbel. In de bèta staat
  hier alleen de rustige bètamarkering. Staging laat dus niet zien wat gezinnen zien → U1 en U6.

### Desktop (1280)

- **D1** Lijsten en rijen lopen over de volle breedte van de inhoud (±950 px), en het pijltje staat ver van de titel.
  Een maximale breedte van ±720 px voor lijsten leest rustiger (klein, alleen CSS).
- **D2** Op desktop staan de filterchips wel in beeld, op de telefoon niet → zie T2.
- **D3** De zijbalk met "+ Toevoegen" werkt goed. Daar verandert niets.

## 4. Geprioriteerde verbeterlijst

**Klein: direct te doen, zonder nieuw besluit.** Het gedrag blijft gelijk, er is geen migratie nodig en het kan in één
of twee PR's. De bouw volgt na de agenda-PR "tikvlakken en lettergroottes" uit #109 §12, stap 3.1, omdat die over
dezelfde CSS gaat.

| # | Wat | Scherm | Principe |
| --- | --- | --- | --- |
| K-1 | Tikvlakken van minstens 44 px voor "Uitleg", "tonen", "Mandje leegmaken" en "Eerder" (samen met #109 P1 punt 8) | alle | rust, aandacht (6) |
| K-2 | Eén datumnotatie voor taken ("vr 18 dec"), gelijk op het Overzicht en bij Taken | Taken, Overzicht | rust (2) |
| K-3 | Eén vorm voor het afvinkrondje (wel of niet in de kleur van de persoon) | Taken, Overzicht | rust (2) |
| K-4 | Categoriekoppen bij een korte boodschappenlijst weglaten, of zonder getal bij 1 ding | Boodschappen | rust (2) |
| K-5 | De uitlegtekst onderaan alleen tonen zolang de lijst nog niet is gebruikt | Boodschappen | aandacht (6) |
| K-6 | "Overnemen" en "Afvinken opnieuw beginnen" opmaken als knop | Paklijst | fouten goedkoop |
| K-7 | "nog 9 dagen" in de lijst met vakanties | Vakanties | rust (2) |
| K-8 | Eén naam voor de instellingen; de herstelknop alleen tonen na een aanpassing | Instellingen | rust (2) |
| K-9 | Korte tekst bij de iconen in het +-venster | + | gemak (1) |
| K-10 | Maximale breedte voor lijsten op desktop | desktop | rust (2) |
| K-11 | "Nog 1 vandaag · hele dag" duidelijker formuleren | Overzicht | rust (2) |

**Groter: eerst een besluit van Bas** (zie §6).

| # | Wat | Waarom groter |
| --- | --- | --- |
| G-1 | Taak of boodschap bij een zin als "morgen boodschappen halen" (P2) | verandert de herkenning en de bestaande tests (U2) |
| G-2 | Snel opnieuw toevoegen ("recent gekocht") bij Boodschappen (B3) | nieuwe functie; mogelijk een migratie voor de geschiedenis (U3) |
| G-3 | De paklijst sneller bereikbaar maken en de persoonsknoppen compacter (K1, K2) | verandert de navigatie binnen de vakantie en een bewuste testeis (U4) |
| G-4 | Meer op staging gelijk aan de bèta (M1) | verandert wat het testgezin ziet (U1) |
| G-5 | Meten welke schermen worden gebruikt, als input voor beslissing 2 (T4) | vraagt een privacykeuze: wat meten we en waar (U5) |

**Al besloten en gepland → #109:** de agendakop, de week als lijst, de maand met balkjes, de filterchips met O7 (ook
voor Taken), de markering tijdens het typen, de Vandaag-knop, en de tikvlakken en lettergroottes in Agenda en
Overzicht.

## 5. Productkompas-toets

| Toets | Uitkomst |
| --- | --- |
| Principe 2 (rust) en "één focus" | De kleine punten halen alleen dingen weg of maken ze gelijk. Er komt niets bij dat altijd zichtbaar is. |
| Principe 3 (één keer vertellen) | G-2 (recent gekocht) is een directe toepassing. |
| Principe 6 (aandacht) | Geen nieuwe meldingen of badges. K-5 en I2 halen permanente tekst weg. |
| Principe 8 en beslissing 2 | Er verandert niets aan de navigatie. T4 en G-5 leveren alleen gegevens voor de latere toets. |
| Besluit 19 (Overzicht) | Ongewijzigd: de maxima en de volgorde blijven. |
| Besluit 20 (instellingen) | I2 en K-8 veranderen alleen tekst en zichtbaarheid. Er komen geen nieuwe sleutels bij. |
| Besluit 21 (B3, B5) | Er wordt niets gebouwd vóór 4 januari. Geen nieuwe sessie tussen 24 december en 3 januari. |
| Gates | De kleine punten hebben geen migratie en raken geen gate. G-2 en G-5 kunnen een gate raken: dat staat bij U3 en U5. |
| Regel "Niets verdwijnt" (TP-04) | Geen enkel punt haalt een functie of gegevens weg. Wat wordt verborgen, blijft bereikbaar. |

## 6. Keuzes voor Bas (besloten op 14 december 2026: alle aanbevelingen)

| # | Keuze | Opties | Aanbeveling |
| --- | --- | --- | --- |
| U1 | Meer op staging (M1) | (a) staging toont hetzelfde als de bèta: de ontwikkelaarsuitleg en "Niet bevestigd" alleen als er iets niet bevestigd is · (b) zo laten | **(a)**: Bas en Sanne testen dan wat gezinnen gaan zien |
| U2 | Zin met "boodschappen" + werkwoord (P2) | (a) wordt een taak, met in de kaart de keuze "toch als boodschap" · (b) blijft een boodschap, met de keuze "maak er een taak van" · (c) zo laten | **(a)** |
| U3 | "Recent gekocht" bij Boodschappen (B3) | (a) onderzoeken en ontwerpen voor de voor-en-na-ontwerpen van 22 januari · (b) na de bèta · (c) niet | **(a)**, eerst zonder migratie als dat kan |
| U4 | Paklijst (K1, K2) | (a) vanaf 7 dagen voor vertrek opent de vakantiekaart op het Overzicht "Inpakken", en de persoonsknoppen komen op één scrollende rij · (b) alleen de vakantiekaart · (c) zo laten | **(a)**, meenemen in de ontwerpen van 22 januari |
| U5 | Gebruik meten voor beslissing 2 (T4) | (a) een simpele, anonieme telling per scherm, alleen in de bèta en alleen na een eigen privacybesluit · (b) alleen vragen aan Bas, Sanne en de gezinnen · (c) niet | **(b)** nu, (a) pas na een privacybesluit |
| U6 | De schermen die alleen ingelogd zichtbaar zijn | (a) Bas en Sanne lopen met een checklist van 10 minuten Meer, Account, Uitnodigen en Meldingen na op staging · (b) Bas regelt een testaccount op staging dat Claude mag gebruiken · (c) overslaan | **(a)** |

**Besloten op 14 december 2026:** alle aanbevelingen U1–U6. Daarom komen K-1 tot en met K-11 in een eigen PR naar `thuisplanner-staging`, na
stap 3.1 van #109 (vanaf ±5 januari). G-1, G-3 en G-4 komen in de voor-en-na-ontwerpen van 22 januari. Elke commit,
merge en uitrol vraagt een afzonderlijk akkoord.

## 7. Wat nog ontbreekt voor TP-04

Dit rapport dekt de audit en de verbeterlijst. Volgens het uitvoeringsplan (TP-04) volgen nog:

- de voor-en-na-ontwerpen (22 januari);
- een kort gebruikersonderzoek met Bas en Sanne;
- een test in Safari op een echte iPhone.

Alles is gemeten in Chromium.
