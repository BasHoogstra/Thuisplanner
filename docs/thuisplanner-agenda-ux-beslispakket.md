# Beslispakket agenda en overzicht op de iPhone (13 december 2026)

**Besluit (13 december 2026, 11:07 UTC, via het regiebord):** Bas: "Agenda 2.0: ik kies prototype B en neem de adviezen K1–K8 over." Daarmee gelden de aanbevelingen bij K1–K8 in §13 als besloten productkeuzes, met deze grenzen:
- **K6** (migratie voor "Taken in de agenda tonen") vraagt bij de bouw nog een apart akkoord;
- het besluit is geen akkoord voor commit, push, merge, uitrol of databasewijzigingen; die blijven per stap apart;
- bouwen pas vanaf ±5 januari, volgens §12;
- bij **K8** staat nog open hoe Bas de prototypes op de iPhone opent: een privépagina of lokaal via de laptop.

**Status:** onderzoek en ontwerp. Er is niets in de app gebouwd, niets uitgerold en niets aan de database veranderd. Alles in dit pakket staat lokaal en op de branch `claude/agenda-ux-beslispakket` (Draft PR). Niets hiervan is live.

**Vraag aan Bas:** één beslismoment met acht keuzes (K1–K8, onderaan). De aanbevolen antwoorden staan erbij; "akkoord met alle aanbevelingen" is één antwoord.

**Bijlagen**
- De klikbare prototypes: `docs/agenda-ux-prototypes/` (index.html, a.html, b.html, c.html). Zo test je ze op de iPhone: zie §6.
- De onderzoeksrapporten: `docs/agenda-ux-onderzoek/12-apps.md` (12 apps) en `docs/agenda-ux-onderzoek/5-agenda-apps.md` (Apple Agenda tegenover 4 agenda-apps).
- De vergelijkingsbeelden: `docs/afbeeldingen/agenda-ux-2026-12/` (steeds huidig, A, B, C naast elkaar).

---

## 1. Samenvatting

- De huidige agenda werkt, maar is op de iPhone **te vol bovenin en te leeg in het midden**. De kop en de knoppen nemen in de weekweergave 306 px in voordat de eerste afspraak verschijnt; met het filter open is dat 408 px, bijna de helft van het scherm. De maand toont alleen grijze streepjes en heeft de onderste helft leeg. Er staan tien verschillende lettergroottes op één scherm.
- Het onderzoek naar 12 apps en 5 agenda-apps wijst één kant op: **houd de opbouw van Apple Agenda aan** (herkenbaar, rustig) en voeg alleen toe wat aantoonbaar beter werkt. Dat zijn vijf dingen:
  1. een week in portret;
  2. raster en lijst in één scherm (de gekozen dag onder de maand);
  3. gezinsfilters met één tik;
  4. invoer in één zin die tijdens het typen laat zien wat hij herkent;
  5. een Vandaag-knop met de datum, binnen duimbereik.
- Drie prototypes met dezelfde fictieve gezinsafspraken:
  - **A** zo dicht mogelijk bij Apple Agenda;
  - **B** Apple Agenda met die vijf verbeteringen;
  - **C** een alternatieve indeling in banen per persoon.
- **Aanbeveling: B als basis.** C heeft alleen voordeel voor de vraag "wie is waar", en kost daarvoor herkenbaarheid en leesbaarheid. Daarom alleen het onderdeel "Wie is waar" uit C, en dat pas na de bèta als optie testen.
- **Geen bouw vóór de overstap van 21 december.** Start op z'n vroegst ±5 januari, na een test door Bas en Sanne op hun eigen iPhone, in kleine PR's.

## 2. Productkompas-toets

| Toets | Uitkomst |
|---|---|
| Principe 2: rust | B haalt de kop van 306 px terug naar 161 px vóór de eerste afspraak, en vervangt drie vormen voor een afspraak door één. Er komt niets bij dat altijd zichtbaar is, behalve een stip per persoon in de weekstrip. |
| Principe 6: aandacht | Geen nieuwe meldingen, geen chat, geen ongevraagde import. De meedenker op het Overzicht blijft één regel. |
| Principe 8: gebruik bepaalt prioriteit | De volgorde in §9 begint met wat dagelijks wordt gebruikt (week en Overzicht), niet met nieuwe functies. "Wie is waar" en banen pas na de bèta, en alleen als gebruik erom vraagt. |
| Principe 9: geen oordeel | Geen rode cijfers of "achterstanden". Wat te laat is, staat rustig bovenaan bij Te doen. |
| Navigatiegate (besluit 2) | **Ongewijzigd.** In alle drie de prototypes blijft de tabbalk Overzicht, Agenda, +, Boodschappen, Meer. |
| Besluit 19 (Overzicht als startscherm) | Ongewijzigd; het Overzicht wordt alleen rustiger. |
| Besluit 20 (voorkeuren met een vaste lijst sleutels) | **Botsing.** Een nieuwe voorkeur, zoals "Taken in de agenda tonen", vraagt een migratie op `private.voorkeur_geldig`. Dat is een databasewijziging en valt buiten deze opdracht. Zie K6: apart akkoord en een eigen PR. |
| Agendabesluiten A2/A3 (strip met de gekozen dag, daaronder "Rest van de week") | **Herziening.** B vervangt dat door één doorlopende weeklijst waarin een tik in de strip naar die dag scrollt. Dit vraagt een expliciet besluit (K2). |
| Agendabesluit O7 (taak zonder persoon blijft bij elk filter zichtbaar) | Besloten, nog niet gebouwd. Het filter "Kinderen" in B maakt O7 nodig; bouw ze samen (K4). |
| Gates en "af = live" | Elke stap is pas af als hij werkt op mijnthuisplanner.nl. De acceptatiecriteria in §8 gelden op staging én live. |

## 3. UX-audit van de huidige app

Gemeten op 390 × 844 (iPhone 15/16), demomodus, licht thema, vaste klok 15 december 08:10. Beelden: `docs/afbeeldingen/agenda-ux-2026-12/`, eerste kolom.

| Scherm | Meting | Wat dat betekent |
|---|---|---|
| Overzicht | 1388 px hoog (1,64 scherm); eerste inhoud op 342 px; 28 bedieningselementen, 4 met een tikvlak onder 44 px ("Uitleg" 35 × 20, "1 afgerond vandaag · tonen" 177 × 29) | Je moet scrollen om de dag te zien. Te veel kleine knoppen. |
| Agenda, kop | 118 px; segmentknoppen Dag, Week, Maand, Taken van 85 × 36 | Vier knoppen bovenaan, terwijl er meestal één weergave in gebruik is. |
| Agenda, week | eerste inhoud op 306 px; 1271 px hoog; met het filter open is de kop 220 px en begint de inhoud op 408 px | Bijna een half scherm voordat je één afspraak ziet. |
| Agenda, week | taakrijen met een kolom van ±140 px lege ruimte; "Rest van de week" met grote rijen; plus-knop per dag van 32 × 32 | Leeg waar het vol moet, vol waar het leeg mag. |
| Agenda, maand | alleen grijze streepjes per dag, onderste helft leeg, demonotitie in beeld | Je ziet niet wie of wat; de ruimte wordt niet gebruikt. |
| Typografie | 10 verschillende lettergroottes op het Overzicht (10,5 tot 29 px) | Onrustig; geen duidelijke hiërarchie. |
| Detailscherm | "Alles bewerken" en "Verwijderen" staan direct zichtbaar | **Goed**: eerdere bevinding is opgelost. |
| Invoer (+) | de zin wordt herkend en als kaart getoond (`lib/zin.ts`) | **Goed**: er is al een Nederlandse parser. Alleen de markering tijdens het typen ontbreekt. |
| Persoonlijk | startscherm, Overzicht en agenda zijn al instelbaar | **Goed**: B bouwt hierop voort. |

## 4. Concurrentieonderzoek (12 apps)

Volledig rapport met bronnen per app: `docs/agenda-ux-onderzoek/12-apps.md`. Peildatum 13 december 2026. Een deel van de navigatiebeschrijvingen is niet op een toestel bevestigd; dat staat er in het rapport bij.

| App | Sterk | Zwak | Te leren voor Thuisplanner |
|---|---|---|---|
| Structured | één tijdlijn met "nu" centraal; Inbox voor ongeplande taken | kernfuncties achter Pro; nauwelijks gezinsgericht | rustige "nu"-markering; taken zonder datum apart |
| TimeTree | gedeelde agenda's, kleur per persoon, schaalt naar groepen | advertenties; uurweergave achter betaalmuur; chat per afspraak | maand als rustig startpunt met kleur per persoon; géén chat |
| Apple Agenda | herkenbaar, rustig, maand in vier dichtheden, Vandaag-knop met datum (iOS 27.3) | geen week in portret; titels afgekapt in de maand | de basisopbouw |
| Google Agenda | schemaweergave, taken in de agenda, "+" rechtsonder | ongevraagde import uit Gmail; ingesleten weergave verwijderd | taken in de agenda, maar uitschakelbaar |
| WeekCal | veel weergaven, sterke week | "geeky", upsell-meldingen | niet overnemen: veel keuzes |
| Fantastical | invoer in één zin met live voorbeeld; filtersets; week in portret | duur; dicht; gebaren verborgen | live markering; filtersets met één tik |
| FamilyWall | alles voor het gezin op één plek | te breed (locatie, budget, chat); opslagfouten | waarschuwing tegen breedte |
| Cozi | kleur per gezinslid, weekmail | maand en vooruitkijken achter betaalmuur; tracking | kleur plus naam; géén betaalmuur op basis |
| Any.do | snelle invoer, spraak | upsell; gemengde taak- en agendaweergave | invoer onderaan, binnen duimbereik |
| Klender | Nederlands, gezinslogistiek | filter per persoon verstopt; advertenties na drie maanden | filter moet zichtbaar zijn |
| Bring! | tegels voor snel opnieuw toevoegen | folders en aanbiedingen | snel opnieuw toevoegen (buiten deze opdracht) |
| TickTick | slimme datums, taken en agenda | te veel functies | slimme datums; niet de breedte |

**Valkuilen** die we bewust niet overnemen: basisfuncties achter een betaalmuur, advertenties, upsell-meldingen, te brede scope, chat rond afspraken, ongevraagd importeren, verstopte filters en weergaven ongevraagd veranderen. Een PWA kan geen native widgets bieden; het Overzicht als startscherm plus pushmeldingen is hier het antwoord.

## 5. Agenda: Apple Agenda tegenover vier alternatieven

Volledig rapport: `docs/agenda-ux-onderzoek/5-agenda-apps.md`. Score 1–5 per criterium (5 is best).

| Criterium | Apple Agenda | Fantastical | Calendars (Readdle) | Timepage | Calendar 366 |
|---|---|---|---|---|---|
| Maand | 4 | 3 | 3 | 4 | 4 |
| Week | 2 (alleen liggend) | 5 | 4 | 3 | 5 |
| Dag | 4 | 4 | 3 | 4 | 3 |
| Leesbaarheid | 4 | 3 | 3 | 4 | 3 |
| Navigatie | 4 | 3 | 3 | 3 | 3 |
| Snelheid toevoegen | 3 | 5 | 4 | 4 | 4 |
| Afspraakbeheer | 4 | 5 | 4 | 3 | 4 |
| Visuele rust | 5 | 3 | 2 | 5 | 2 |

**Conclusie:** Apple wint op rust en herkenbaarheid, en verliest op de week in portret en op snel toevoegen. Een heatmap, de DayTicker van Fantastical of een volledige Timepage-lijst geeft geen duidelijk voordeel voor de gezinsvraag "wie doet wat wanneer". Alleen een week in portret, met een persoonsmarkering die niet alleen op kleur leunt, is een duidelijke verbetering.

## 6. De drie prototypes

Alle drie gebruiken hetzelfde fictieve gezin (Eva, Thomas, Lotte en Daan) en dezelfde afspraken, taken en boodschappen, relatief aan vandaag. Alle drie hebben: het Overzicht, gezinsfilters, snelle invoer in één zin, persoonlijke voorkeuren, het detailscherm met wijzigen en verwijderen (bij herhaling: alleen deze keer of de hele reeks), slepen in de dag met ongedaan maken, een afspraak van een ander die als "Bezet" verschijnt, licht en donker, en de bestaande tabbalk.

| | A: dicht bij Apple | B: Apple, verbeterd | C: gezinsbanen |
|---|---|---|---|
| Start in de agenda | maand, doorlopend scrollen; terug naar jaar | week als doorlopende lijst van 7 dagen onder een weekstrip met een stip per persoon | dag in kolommen per persoon |
| Maand | vier dichtheden (compact, gestapeld, details, lijst) | balkje per afspraak in de kleur van de persoon, met de gekozen dag eronder | stippen per persoon met een lijst eronder |
| Week | Meerdaags (2 dagen) en Lijst | doorlopende lijst; tik in de strip scrolt naar die dag | raster personen × dagen |
| Dag | tijdraster met hele-dagstrook en nu-lijn | tijdraster, slepen | banen per persoon, gezinsband over alle kolommen |
| Filter | één knop "Gezin" met schakelaars per persoon | chips: Iedereen, Kinderen, per persoon | chips |
| Invoer | herkenningskaart (zoals nu) | woorden lichten op tijdens het typen | zoals B |
| Vandaag | knop met datum bovenin | zwevende knop "Vandaag · di 15" onderin, alleen als je niet op vandaag staat | zoals B |
| Kop vóór inhoud (agenda) | 73 px | 161 px | 155 px |
| Overzicht | 1337 px | 1442 px | 1428 px, begint met "Wie is waar" |

**Op de iPhone testen.** De prototypes zijn losse HTML-bestanden zonder server of database. Publiceren als privépagina was vanuit deze sessie niet toegestaan; zie K8 voor de keuze hoe Bas en Sanne ze openen. Het testscript staat op de startpagina (`index.html`): acht opdrachten van ongeveer tien minuten per variant, en een cijfer voor rust, snel vinden en snel toevoegen.

**Gecontroleerd (lokaal, Chromium op 390 × 844, vaste klok 15 december 10:10):** geen consolefouten in A, B en C. "vrijdag 9:30 voetbalwedstrijd Lotte" wordt in alle drie 18 december 09:30 met Lotte. "Alleen deze keer" en "Hele reeks" werken bij de pianoles. Niet getest op een echte iPhone en niet in Safari.

## 7. Huidig tegenover voorgesteld

Elk beeld toont van links naar rechts: huidig, A, B, C.

| Beeld | Wat je ziet |
|---|---|
| ![Overzicht](afbeeldingen/agenda-ux-2026-12/1-overzicht.png) | **Overzicht.** Huidig: de dag begint pas op 342 px. B: kop met één samenvattende zin, filterchips, Straks-kaart en maximaal drie afspraken. |
| ![Agenda bij openen](afbeeldingen/agenda-ux-2026-12/2-agenda-start.png) | **Agenda bij openen.** Huidig: vier segmentknoppen en een lange strip. B: kop op één regel met "Week ▾", strip met een stip per persoon, de week direct eronder. |
| ![Maand](afbeeldingen/agenda-ux-2026-12/3-maand.png) | **Maand.** Huidig: grijze streepjes, halve maand leeg. B: een balkje per afspraak in de kleur van de persoon, en de gekozen dag eronder. |
| ![Dag en week](afbeeldingen/agenda-ux-2026-12/4-dag-en-week.png) | **Dag en week.** A en B: tijdraster met hele-dagstrook en nu-lijn. C: banen per persoon; titels worden kort. |
| ![Invoer en filter](afbeeldingen/agenda-ux-2026-12/5-invoer-en-filter.png) | **Invoer en filter.** B markeert de herkende woorden tijdens het typen; filterchips met de set "Kinderen". |
| ![Detail en voorkeuren](afbeeldingen/agenda-ux-2026-12/6-detail-en-voorkeuren.png) | **Detail en voorkeuren.** Wijzigen en verwijderen direct zichtbaar; bij herhaling de keuze "alleen deze keer" of "hele reeks". |

## 8. Aanbeveling

1. **B als richting.** Het is herkenbaar voor wie Apple Agenda gebruikt, en lost precies op wat in de audit misgaat: de week wordt één scrollbare lijst, de maand toont wie en wat, de filter zit niet meer verstopt, en invoer laat zien wat hij begrijpt.
2. **Uit A:** niets meteen. De vier maanddichtheden zijn een mogelijke latere optie, als blijkt dat de maand van B te vol wordt bij een druk gezin.
3. **Uit C:** alleen "Wie is waar" als optioneel onderdeel van het Overzicht, en pas na de bèta testen. De banen zelf niet: ze breken titels af in het weekraster, wijken af van Apple en passen slecht bij een huishouden van één persoon.
4. **Geen instelling "Grotere tekst".** Volg de systeemtekstgrootte van iOS (`-apple-system-body`). Dat is rustiger dan een eigen schakelaar en werkt in alle apps hetzelfde.
5. **"Taken in de agenda tonen"** pas als schakelaar als er na de bèta vraag naar is; dat vraagt een migratie (K6).

## 9. Geprioriteerde verbeterlijst

**P1: eerst, na de test door Bas en Sanne (vanaf ±5 januari)**
1. Kop van de agenda op één regel, met één weergaveknop ("Week ▾") in plaats van vier segmentknoppen.
2. Week als doorlopende lijst van zeven dagen; een tik in de strip scrolt naar die dag; een lege dag als één korte regel. **Vraagt herziening van A2/A3 (K2).**
3. Weekstrip met een stip per persoon in plaats van grijze streepjes.
4. Maand met een balkje per afspraak in de kleur van de persoon, en de gekozen dag eronder (dit is ook open stap 5 uit het agenda-advies).
5. Filterchips (Iedereen, Kinderen, per persoon) plus O7. **Vraagt dat het filter meerdere personen kan bevatten (K4).**
6. Invoer: herkende woorden lichten op tijdens het typen (bovenop de bestaande parser `lib/zin.ts`).
7. Vandaag-knop met de datum, onderin binnen duimbereik, alleen zichtbaar als je niet op vandaag staat.
8. Alle tikvlakken minimaal 44 × 44 px; de demonotitie weg uit de agenda; taakrijen in de week compact (geen lege kolom).
9. Overzicht: maximaal drie lettergroottes per niveau, dag zichtbaar zonder scrollen.

**P2: daarna, alleen als de test erom vraagt**
10. Tijdraster in de dagweergave met slepen per kwartier en ongedaan maken (K5).
11. Schakelaar "Taken in de agenda tonen" (migratie, K6).

**P3: na de bèta, als optie**
12. "Wie is waar" op het Overzicht (K7).
13. Banen per persoon als extra dagweergave (K7; aanbeveling: niet).

## 10. Acceptatiecriteria (voor P1)

Elk criterium geldt op 320, 360, 390, 768 en 1280 px breed, in licht en donker, en eerst op staging, daarna op mijnthuisplanner.nl.

- **Kop:** op 390 × 844 begint de eerste afspraak in de weekweergave op of boven 200 px vanaf de bovenkant (nu 306 px); met de filterchips zichtbaar ook op of boven 200 px (nu 408 px).
- **Week:** alle zeven dagen staan in één lijst; een tik op een dag in de strip brengt die dag binnen 300 ms bovenin, zonder dat de kop verschuift; een lege dag is één regel van maximaal 32 px.
- **Strip:** elke dag met een afspraak toont maximaal één stip per persoon (maximaal vier, daarna "+"), en de kleur staat nooit alleen: de naam staat in de rij zelf.
- **Maand:** elke afspraak is een balkje in de kleur van de persoon; een tik op een dag toont die dag eronder zonder van scherm te wisselen; de maand heeft geen lege onderste helft op 390 × 844.
- **Filter:** één tik op "Kinderen" toont alleen afspraken en taken van de kinderen, plus gezinsafspraken en taken zonder persoon (O7); het filter mag nooit privacyrechten omzeilen ("Bezet" blijft "Bezet").
- **Invoer:** bij "vrijdag 9:30 voetbalwedstrijd Lotte" lichten "vrijdag", "9:30" en "Lotte" op tijdens het typen, en het voorbeeld toont de juiste datum, tijd en persoon; bestaande tests in `e2e/snelinvoer.spec.ts` blijven groen.
- **Vandaag:** vanaf iedere andere dag is vandaag met één tik bereikbaar; de knop toont de datum.
- **Tikvlakken:** geen bedieningselement in de agenda en op het Overzicht met een tikvlak onder 44 × 44 px (meting zoals in §3).
- **Lettergroottes:** maximaal vijf verschillende lettergroottes per scherm (nu tien).
- **Ongewijzigd:** tabbalk, sync, RLS, privacy ("Bezet"), het detailscherm, alle bestaande e2e-tests (aangepast waar het gedrag bewust verandert, met de reden in de PR).

## 11. Technische impact

| Onderdeel | Wijziging | Risico |
|---|---|---|
| `components/Agenda.tsx` | kop, weergaveknop, week als lijst, maand met balkjes en de dag eronder | middel: groot bestand, veel tests |
| `components/Weekstrip.tsx` | stip per persoon, scrollen naar de dag | laag |
| `components/Rijen.tsx` | één vorm voor een rij, compacte taakrij | laag |
| `components/SnelInvoer.tsx` | markering tijdens het typen; parser `lib/zin.ts` blijft ongewijzigd | laag |
| `lib/filter.ts` | filter van één persoon naar een set (Kinderen); O7 | middel: `GezinsFilter` is nu `LidId \| null`; raakt Week, Dag, Zonder datum en het Overzicht |
| `lib/kalender.ts` | maandindeling met balkjes | laag |
| `lib/voorkeuren.ts` | `agenda.weergave` en `agenda.wie` blijven; nieuwe sleutels alleen met migratie (K6) | laag zonder K6 |
| `app.css` | tokens voor lettergroottes, tikvlakken van 44 px | laag |
| e2e | `agenda.spec.ts`, `week.spec.ts`, `kg3.spec.ts`, `kg4.spec.ts` (O7 verandert bewust de test "één lid: …"), `hulp-agenda.ts`, `snelinvoer.spec.ts` | middel |
| Supabase | **geen wijziging** voor P1; alleen K6 vraagt een migratie op `private.voorkeur_geldig` | — |
| Sync, RLS, meldingen | geen wijziging | — |

Schatting P1: vier tot zes kleine PR's van elk één tot twee dagen, inclusief tests en de controle op staging en live.

## 12. Volgorde van uitvoering

1. **Nu tot 21 december:** niets bouwen. De overstap van Bas en Sanne naar de bèta gaat voor. De boodschappenbug en de externe bèta lopen apart.
2. **21 december tot ±5 januari:** Bas en Sanne testen A, B en C op hun eigen iPhone met het testscript (K8), en bevestigen of corrigeren de keuzes.
3. **Vanaf ±5 januari, P1 in deze volgorde, elk een eigen PR naar `thuisplanner-staging`:**
   1. tikvlakken, lettergroottes, demonotitie, compacte taakrij (geen gedragsverandering);
   2. kop op één regel en Vandaag-knop;
   3. weekstrip met stippen en week als doorlopende lijst (na K2);
   4. maand met balkjes en de dag eronder;
   5. filterchips plus O7 (na K4);
   6. markering tijdens het typen.
4. **Afstemmen met fase A van de agendakoppelingen** (start lokaal 16 december, geen migratie vóór ±11 januari): Agenda.tsx is gedeeld terrein. Stap 3.3 en 3.4 pas na de eerste PR van de koppelingen, of in overleg samenvoegen.
5. **P2 en P3:** pas na de bèta, op basis van gebruik. Een migratie (K6) krijgt altijd een eigen PR en een apart akkoord.

## 13. De keuzes voor Bas (één beslismoment)

| # | Keuze | Opties | Aanbeveling |
|---|---|---|---|
| K1 | Richting voor agenda en Overzicht | B · A · C · huidige opzet houden | **B** |
| K2 | Week op de iPhone (herziet A2/A3) | doorlopende weeklijst (B) · huidige strip met "Rest van de week" | **Doorlopende weeklijst** |
| K3 | Maand | balkjes per persoon met de dag eronder (B) · vier dichtheden zoals Apple (A) | **Balkjes met de dag eronder**; dichtheden later eventueel als optie |
| K4 | Filter | chips met de set "Kinderen", samen met O7 · één filterknop zoals nu | **Chips met "Kinderen", samen met O7** |
| K5 | Tijdraster in de dag (met slepen) | P2, na de test · nu meenemen in P1 · niet | **P2, na de test** |
| K6 | Schakelaar "Taken in de agenda tonen" (migratie) | pas na de bèta, met apart akkoord · niet | **Pas na de bèta, apart akkoord** |
| K7 | Onderdelen uit C | "Wie is waar" na de bèta testen als optie · niets uit C · banen ook | **"Wie is waar" na de bèta testen** |
| K8 | Planning en test | testen 21 december tot ±5 januari, bouwen vanaf ±5 januari · eerder beginnen | **Testen na de overstap, bouwen vanaf ±5 januari**. Voor het testen op de iPhone kiest Bas: (a) Claude publiceert de prototypes als privépagina (alleen voor Bas, met fictieve gegevens), of (b) de map lokaal openen via de laptop op hetzelfde wifi-netwerk. |
