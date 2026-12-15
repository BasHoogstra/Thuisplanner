# Thuisplanner naast FamilyWall (TP-02 en TP-13)

**Status:** 📝 onderzoek en advies, geen besluit. Peildatum **15 december 2026**. De matrix is klaar op basis van bronnen en code.
De praktijktest van FamilyWall **moet nog gebeuren**: niemand van ons heeft de app al gebruikt.

## Samenvatting

**Thuisplanner doet mee op de dagelijkse basis, maar nog niet op alles wat een gezin van een gezinsapp verwacht.** Agenda,
taken en boodschappen zijn er. Wat ontbreekt en vóór de lancering nodig is, staat al in het masterplan. Er hoeft dus niets
bij, en de lancering schuift door dit onderzoek niet op.

| Vraag van Bas | Antwoord |
| --- | --- |
| **Waar lopen we achter?** | Herinneringen, koppeling met Google, Apple en Outlook, herhalende taken, "om de week", een app in de winkels, maaltijden en recepten, contacten, en de lijst gebruiken zonder bereik |
| **Waar zijn we gelijkwaardig?** | Gedeelde agenda, taken toewijzen, boodschappen delen, gezinsleden uitnodigen, gebruik op elk toestel. Op papier; de praktijktest moet dit bevestigen |
| **Waar kunnen we beter worden?** | Gemak (één zin, twee tikken), boodschappen die zichzelf indelen, privé-afspraken als "Bezet", documenten die aan een spul of taak hangen, geen advertentie- of locatiegegevens |
| **Waar onderscheiden we ons echt?** | Voorbereiden in plaats van alleen bewaren: vakanties met paklijsten, plannen met stappen, en één ingang die begrijpt wat je bedoelt. De echt slimme laag is **grotendeels nog een plan** (TP-05, TP-08) |
| **Wat is nodig voor de lancering?** | Zeven punten, allemaal al gepland (zie §3) |

**Drie dingen die opvallen**

1. **De gratis versie van FamilyWall is ruim.** Agenda, lijsten, taken, recepten, berichten en contacten zijn gratis. Betaald zijn onder
   meer de koppeling met Google en Outlook, de maaltijdplanner, documenten, budget en locatie. De verdeling en de prijs
   in #123 kunnen blijven.
2. **Klachten gaan over betalen en betrouwbaarheid.** In een telling van 163 negatieve recensies ging 41% over Premium, 10% over de
   agendasync en 10% over fouten. Die telling komt van een concurrent en is niet na te rekenen.
3. **Wij hebben zelf een fout in de slimme +.** "Om de week op dinsdag om 19:00 voetbal" wordt één losse afspraak. "Elke dinsdag
   en donderdag" wordt alleen dinsdag. Het staat op de kaart vóór het bewaren, maar je ziet het makkelijk over het hoofd.

### Drie keuzes voor Bas

| # | Keuze | Advies | Gevolg voor de planning |
| --- | --- | --- | --- |
| **F1** | Locatie volgen, chat, budget en fotogalerij: bouwen of bewust niet? | **Bewust niet.** Ze nemen weinig planwerk weg, vragen gevoelige gegevens, en andere apps doen het beter (§4) | Geen. Toch bouwen: nieuwe scope, en de lancering schuift op |
| **F2** | Maaltijden en recepten: vóór of na de lancering? | **Erna, als eerste grote update.** Dit is de grootste zichtbare achterstand, maar geen voorwaarde om een gezin te helpen plannen. Vraag er in de bèta wel naar | Erna: geen. Ervoor: de roadmap rekent drie weken voor R1 tot en met R3, vóór de lancering |
| **F3** | De boodschappenlijst zonder bereik: vóór of na de lancering? | **Eerst meten in de bèta**, beslissen bij de herbeoordeling rond 1 februari 2027. Zonder internet opent Thuisplanner nu niet | Nu geen. Naar voren halen botst met besluit 17 en 21 en vraagt een nieuw besluit. De omvang is nog niet geschat |

Eén antwoord is genoeg: "akkoord met F1, F2 en F3".

---

## 1. Hoe dit is onderzocht

**Bewijs**

| Teken | Betekenis |
| --- | --- |
| **W** | Winkelpagina van FamilyWall (App Store Nederland of Google Play Nederland) |
| **H** | Helppagina of website van FamilyWall |
| **R** | Recensie of artikel van een ander, vaak een concurrent |
| **Z** | Zelf getest |
| **?** | Niet gevonden. Dat betekent niet dat het er niet is |

- **Thuisplanner** komt uit de code van `thuisplanner-staging` (7d21b93) en de open PR's. "Op staging" betekent: gebouwd en
  samengevoegd. Plannen en Spullen zag Bas op 22 november op zijn telefoon. Ik heb zelf niet ingelogd op staging.
- **De tikken van Thuisplanner** zijn gemeten in de lokale demo op iPhone-breedte (390 px), in Chromium. Niet op een echte iPhone.
- **Van FamilyWall** is nog niets zelf getest. Er staat daarom geen enkel "Z" in hun kolom.

**Mogen we FamilyWall testen en vergelijken?** Uit de voorwaarden (versie 16 oktober 2026):

- Een verbod op vergelijken, of op gebruik door concurrenten, heb ik niet gevonden. Teksten, beelden en ontwerp overnemen mag niet.
- **Geautomatiseerd testen mag niet.** De gedragscode verbiedt gegevens ophalen of doorzoeken met onder meer een "agent" of "robot".
  Alleen hun eigen hulpmiddelen en gewone browsers zijn uitgezonderd. Claude bedient FamilyWall dus niet, ook niet in het
  browservenster van de app. Bas test met de hand (§5).
- Vóór die conclusie had een hulpmiddel van Claude al openbare pagina's van FamilyWall gelezen: voorwaarden, privacy, prijs en hulp. Daarna is
  dat gestopt. Daarom zijn niet alle hulpartikelen gelezen.
- Ingevoerde gegevens moeten volgens de voorwaarden juist zijn. Gebruik daarom neutrale omschrijvingen ("Kind 1"), geen verzonnen personen.

Dit is een gewone lezing van de tekst, geen juridisch advies.

**Prijs van FamilyWall Premium**

| Waar | Prijs | Bewijs |
| --- | --- | --- |
| Google Play Nederland | € 4,99 per maand, na 30 dagen proef | W |
| App Store Nederland | € 4,99 of € 6,99 per maand; € 39,99 of € 52,99 per jaar. Welke nu geldt, staat er niet | W |
| Website | $ 7,99 per maand of $ 44,99 per jaar | H |

Eén abonnement geldt voor het hele gezin. Beoordelingen: 4,6 op Google Play (117.000, ruim 5 miljoen downloads) en 4,7 in de
Nederlandse App Store (3.200). FamilyWall wordt onderhouden: de laatste update was op 11 december 2026.

**Advertenties in de gratis versie zijn niet zeker.** Hun eigen website noemt "zonder advertenties" als Premium-voordeel. Google Play toont
geen advertentielabel. Dat is punt 11 van de test.

## 2. De matrix

**Stand van Thuisplanner:** ✅ op staging · 🔨 gebouwd, niet online · 📅 gepland · ➖ niet gepland.
**Oordeel:** achter, gelijk, beter (kan beter zijn of is het al) of bewust niet. Alle oordelen gelden tot de praktijktest.

### Agenda

| Functie | FamilyWall gratis | FamilyWall Premium | Bewijs | Thuisplanner | Oordeel |
| --- | --- | --- | --- | --- | --- |
| Gedeelde agenda, kleur per persoon | Ja | Ja | W | ✅ | Gelijk |
| Dag, week en maand | ? | ? | ? | ✅ plus een takenweergave; Agenda 2.0 volgt (TP-03) | Testen |
| Herhalende afspraken | Ja, wijze onbekend | Ja | R | ✅ dag, week, maand, jaar. ➖ in de app: om de week, meer dagen. Het rekenwerk ligt klaar in #50 | **Achter** (waarschijnlijk) |
| Eén keer of de hele reeks wijzigen | ? Klachten over fouten | ? | R | ✅ beide | Testen |
| Herinnering bij een afspraak | Ja | Ja | W | 🔨 #99 en #96; gezinnen 11 januari | **Achter** |
| Bestaande agenda inlezen | Ja, Outlook en Google | Ja | W | 📅 TP-07 | **Achter** |
| Synchroniseren met Google en Outlook | Nee | Ja. Eén kant op volgens hun hulp, twee volgens anderen | W, H, R | 📅 TP-07, beide kanten op | **Achter**, kan beter |
| Synchroniseren met Apple Agenda | Nee | Ja, wijze onbekend | H | 📅 TP-07 | **Achter**, kan beter |
| Agenda volgen via een link | Nee | Ja | W | 📅 TP-07 | **Achter** |
| Rooster van school of werk | Nee | Ja, ook om de week en via een link | W, H | ✅ als wekelijkse afspraak; ➖ rooster | **Achter**, later |
| Privé-afspraak, anderen zien "Bezet" | ? | ? | ? | ✅ afgedwongen door de server | **Beter** (waarschijnlijk) |
| Verjaardagen | ? | Ja, eigen onderdeel | H | ✅ als jaarlijkse afspraak, herkend uit "Oma jarig 12 maart" | Gelijk, eenvoudiger |
| Zoeken in de agenda | ? | ? | ? | ➖ | Testen |

### Taken en boodschappen

| Functie | FamilyWall gratis | FamilyWall Premium | Bewijs | Thuisplanner | Oordeel |
| --- | --- | --- | --- | --- | --- |
| Taak met persoon en datum | Ja | Ja | W | ✅ | Gelijk |
| Herhalende taak | Ja ("elke zondag") | Ja | W | 📅 TP-08, januari. Nu wordt het een afspraak, met uitleg | **Achter** |
| Herinnering bij een taak | Ja | Ja | W | 🔨 #99 en #96 | **Achter** |
| Taak aan vakantie, plan of spul koppelen | ? | ? | ? | ✅ | **Beter** (waarschijnlijk) |
| Gedeelde boodschappenlijst | Ja | Ja | W | ✅ met directe sync | Gelijk |
| Meer dingen in één keer, geen dubbele | ? | Snelle lijst | H | ✅ "melk, kaas en appels" wordt drie regels | **Beter** (waarschijnlijk) |
| Vanzelf op winkelafdeling | ? Klacht: categorie verspringt | ? | R | ✅ | **Beter** (waarschijnlijk) |
| Meer soorten lijsten | Ja | Ja | W | 🔨 Notities met afvinklijst (#112), Evenementen (#103) | **Achter** tot ze online zijn |
| Lijst zonder bereik | Ja | Ja | W | ➖ bewust later (besluit 21) | **Achter** → F3 |

### Gezin, eten en bewaren

| Functie | FamilyWall gratis | FamilyWall Premium | Bewijs | Thuisplanner | Oordeel |
| --- | --- | --- | --- | --- | --- |
| Gezinsleden uitnodigen | Ja | Ja | W | ✅ link of mail | Gelijk |
| Kind zonder eigen account | ? Onder 13 via een ouder | ? | H | ✅ | Testen |
| Rollen en rechten | ? | ? | ? | ✅ eigenaar, beheerder, lid | Testen |
| Meer groepen (bijvoorbeeld oma en opa) | ? | Tot 5 | W | ✅ meer huishoudens, wisselen via Meer; delen tussen twee huizen bewust later (besluit 12) | Gelijk, deels |
| Recepten bewaren en van internet halen | Ja | Ja, met categorieën | W | 📅 R2 en R3 | **Achter** → F2 |
| Weekmenu, ingrediënten naar de lijst | Nee | Ja | W | 📅 R1 en R2 | **Achter** → F2 |
| Contacten (oppas, huisarts) | Ja | Ja | W | 📅 besluit 14, bèta 2 | **Achter**, later |
| Notities | ? | ? | ? | 🔨 #112 | Testen |
| Documenten | Nee | Ja, mappen, 25 GB | W | ✅ gekoppeld aan een spul, doorzoekbaar, antwoord op een vraag; 10 MB per bestand | **Beter** in gebruik, achter in ruimte |
| Vakantie met paklijst | ? | ? | ? | ✅ per persoon, overnemen van de vorige keer | **Onderscheidend** |
| Plan met stappen en voortgang | ? | ? | ? | ✅ | **Onderscheidend** |
| Chat | Ja | Ook geluid en video | W | ➖ | **Bewust niet** → F1 |
| Fotogalerij | Ja | Ja | W | ➖ | **Bewust niet** → F1 |
| Budget | Nee | Ja | W | ➖ | **Bewust niet** → F1 |
| Locatie en aankomstmelding | Nee | Ja | W | ➖ | **Bewust niet** → F1 |

### Slim, toestellen en vertrouwen

| Functie | FamilyWall gratis | FamilyWall Premium | Bewijs | Thuisplanner | Oordeel |
| --- | --- | --- | --- | --- | --- |
| Eén zin typen voor alles | ? | ? | ? | ✅ regels, geen AI. Fout bij "om de week" | **Onderscheidend**, na herstel |
| Afspraken uit een doorgestuurde mail | ? | Ja, met AI | H | 📅 TP-05 | **Achter**, later |
| Foto of brief wordt een afspraak | ? | ? | ? | 📅 TP-05, na de gate van besluit 13 | Kan onderscheidend worden |
| Voorstellen en voorbereiding | ? | ? | ? | ✅ klein: één signaal over wat morgen klaar moet staan. 📅 de rest in TP-08 | Kan onderscheidend worden |
| iPhone- en Android-app | Ja | Ja | W | ✅ als webapp op het beginscherm; 📅 winkels (TP-06) | **Achter** |
| Computer en tablet | Ja | Ja | W | ✅ | Gelijk |
| Widget op het beginscherm | Ja | Ook rooster en lijst | H | ➖ kan na de app-schil | **Achter**, later |
| Talen | 11, ook Nederlands | 11 | W | Alleen Nederlands | Bewust, eerst Nederland |
| Gegevens exporteren | ? | ? | R | ➖ in de app; 📅 eis voor de lancering. Nu op verzoek | Testen |
| Account verwijderen | Ja | Ja | H | ➖ in de app; 📅 eis voor de lancering. Nu op verzoek | **Achter** |
| Zonder volgen voor advertenties | Nee: hun privacytekst noemt advertentie- en meetpartners | Niet bevestigd | H, W | ✅ geen advertenties of trackers | **Beter** |

FamilyWall noemt in een reactie op Google Play ook een scherm voor aan de muur ("Home Hub"). Dat is niet verder onderzocht en geen doel
voor ons.

### Gebruiksgemak

| Handeling | Thuisplanner | Bewijs | FamilyWall |
| --- | --- | --- | --- |
| Afspraak met dag, tijd en persoon | **2 tikken** en één zin | Z, demo | Nog te testen |
| Taak met datum | **2 tikken** en één zin | Z, demo | Nog te testen |
| Drie boodschappen | **2 tikken** en één zin | Z, demo | Nog te testen |
| Boodschap afvinken (lijst staat open) | **1 tik** | Z, demo | Nog te testen |
| Elke week herhalen | **2 tikken** en één zin | Z, demo | Nog te testen |
| Iemand uitnodigen | **3 tikken**, plus de gekozen berichtenapp | Alleen uit de code | Nog te testen |

Typen telt niet als tik. De zinnen waren 20 tot 42 tekens lang. Met een los formulier zijn het meer tikken, maar minder letters. Daarom
meten we bij FamilyWall ook de tijd.

## 3. Oordeel per achterstand

### Nodig vóór de publieke lancering

Alles hieronder staat al in het masterplan. De data zijn de bestaande streefdata.

| Achterstand | Waarom nodig | Waar |
| --- | --- | --- |
| Herinneringen | Zonder herinnering moet het gezin zelf blijven onthouden | TP-08 en TP-09; gezinnen 11 januari |
| Google, Apple en Outlook, beide kanten op | Voorkomt dubbel invoeren. Al besloten als eis | TP-07; vanaf 4 januari |
| Herhalende taken | Vuilnis en schoonmaak horen bij elke week. Besluit 15 | TP-08; januari |
| "Om de week" en meer dagen per week, ook in de + | Sport, oppas en vuilnis lopen vaak zo. Een verkeerde afspraak kost vertrouwen | TP-08 voor taken (besluit 15), TP-07 fase A voor afspraken (#50) |
| Een app in de winkels | Daar zoekt een gezin. Ook nodig voor Apple Agenda | TP-06 |
| Exporteren en account verwijderen in de app | Een recht van de gebruiker, en een bestaande eis | TP-11 en mijlpaal 3 |
| Betrouwbaar bewaren en synchroniseren | Het zwakke punt van anderen, en de basis van vertrouwen | TP-01 en TP-10 |

### Later

| Achterstand | Waarom later | Waar |
| --- | --- | --- |
| Maaltijden en recepten | Zie F2 | Roadmap, mijlpaal 2b |
| Boodschappen zonder bereik | Zie F3 | Besluit 21 (B2) |
| Contacten | Al besloten voor bèta 2. Nu helpt de telefoon zelf | Besluit 14 |
| Afspraken uit mail, foto of brief | Eerst zonder AI (februari), daarna pas de gate | TP-05 |
| Notities en lijsten | Gebouwd; gaat online als de bèta het toelaat | TP-04 (#112), TP-08 (#103) |
| Rooster van school of werk | Een school-link volgen lost een deel op | TP-07 |
| Widgets | Kan pas na de app-schil | TP-06 |
| Zoeken in de agenda | Eerst zien of gezinnen het missen | Geen regel; alleen meten in de bèta |

### Bewust niet

| Functie | Waar |
| --- | --- |
| Locatie, chat, budget en fotogalerij | F1, zie §4 |
| Meer talen bij de start | TP-13: eerst Nederlandse gezinnen |

## 4. Het oude advies opnieuw getoetst (F1)

Het onderzoek van 13 december adviseerde om vier functies niet over te nemen. Dat advies houdt stand, met één kanttekening per functie.

| Functie | Wat ervoor pleit | Wat ertegen pleit | Uitkomst |
| --- | --- | --- | --- |
| **Locatie** | Rust voor ouders van tieners | Zeer gevoelige gegevens; toezicht in plaats van organiseren (principe 9); klachten over batterij en onjuiste plek; Apple en Google hebben dit al gratis | **Niet** |
| **Chat** | Alles op één plek | Gezinnen hebben al een berichtenapp; een tweede kanaal kost aandacht (principe 6) | **Niet.** Wel delen naar Thuisplanner (TP-05) |
| **Budget** | Geld hoort bij een huishouden | Een eigen vak met gevoelige gegevens; "Huisplan hoeft geen bank te worden" | **Niet.** Een bon of contract bewaren kan al bij Spullen |
| **Fotogalerij** | Geeft binding | Neemt geen planwerk weg; veel opslag; de telefoon doet dit al | **Niet** |

**Wanneer opnieuw bekijken?** Als meerdere bètagezinnen er uit zichzelf om vragen, of hierdoor bij een andere app blijven.

**Toets aan het Productkompas.** Principe 8: wat een concurrent heeft, is geen reden om te bouwen. Daarom staat bij elke achterstand waarom een
gezin er werk door overhoudt. Principe 1 en 2: gelijk worden op alles maakt Thuisplanner drukker, niet beter.

## 5. De praktijktest

**Wie:** Bas, met de hand, op de iPhone. **Tijd:** ongeveer 45 minuten. **Kosten:** geen.

### Vooraf (10 minuten)

1. Maak één gratis account bij FamilyWall, en lees en accepteer zelf de voorwaarden. Het kan met de app of op de website.
2. **Start geen Premium-proef.** Sla elk aanbod over.
3. Gebruik een eigen mailadres dat je niet voor je gezin gebruikt. FamilyWall kan gegevens delen met advertentiepartners.
4. Noem de kring "Testgezin" en gebruik alleen "Ouder A", "Ouder B", "Kind 1" en "Kind 2". Geen namen, foto's of echte afspraken.
5. Zeg **nee** tegen locatie, contacten, foto's en volgen. Meldingen mogen aan, want die testen we.

### De test

Tel elke tik vanaf het startscherm van de app. Typen telt niet mee. Noteer ook de seconden.

| # | Doe dit | Noteer | Thuisplanner |
| --- | --- | --- | --- |
| 1 | Maak: morgen 15:00, tandarts, voor Kind 1 | Tikken, seconden | 2 tikken |
| 2 | Maak een taak: vrijdag vuilnis buiten, voor Ouder A | Tikken, seconden | 2 tikken |
| 3 | Zet melk, kaas en appels op de lijst | Tikken, seconden. Kan het in één keer? | 2 tikken |
| 4 | Vink melk af en zet hem terug | Tikken. Ging het goed? | 1 tik per keer |
| 5 | Maak: elke dinsdag 17:00 zwemles. Wijzig daarna één keer | Tikken. Kun je kiezen tussen één keer en de reeks? | 2 tikken; ja |
| 6 | Maak: om de week voetbal. Daarna een taak die elke week terugkomt | Kan het gratis? | Nog niet |
| 7 | Zoek dag, week en maand, een filter per persoon en een zoekfunctie | Welke zijn er? | Dag, week, maand, filter; geen zoeken |
| 8 | Maak een privé-afspraak | Kan het? Wat ziet een ander? | Ja; "Bezet" |
| 9 | Voeg Kind 2 toe zonder mailadres. Open daarna Uitnodigen, maar **verstuur niets** | Kan het? Tikken tot de knop Versturen. Zijn er rollen? | Ja; 3 tikken; ja |
| 10 | Zet een herinnering op over 10 minuten, met de app dicht | Kwam hij? Op tijd? | Nog niet online |
| 11 | Kijk rond | Advertenties? Hoeveel keer Premium aangeboden? | Geen |
| 12 | Zoek in Instellingen naar export en account verwijderen. **Alleen kijken** | Aanwezig? | Nog niet in de app |

**Alleen op de telefoon, als er tijd over is:**

- [ ] Vliegtuigstand aan, app sluiten en weer openen: zie je de lijst, en kun je afvinken?
- [ ] Vliegtuigstand uit: staat het vinkje er nog?
- [ ] Welke widgets zijn er, en werken ze gratis?
- [ ] Hoe voelt het: rustig of druk? Eén zin is genoeg.

**Daarna:** stuur de antwoorden via Lynn, bijvoorbeeld "1: 6 tikken, 25 seconden". Schermafdrukken zijn alleen voor intern gebruik en komen
niet in de repository. Verwijder het account als de uitkomsten binnen zijn. Volgens de voorwaarden kan er dan toch iets bewaard blijven;
ook daarom geen echte gezinsgegevens.

**Wat deze test niet laat zien:** alles wat Premium is, sync tussen twee telefoons, Android, en hoe de app na weken gebruik bevalt.

## 6. Wat dit betekent voor de commerciële voorbereiding (#123)

- **Prijs:** blijft € 29,99 per jaar als richtprijs. FamilyWall zit daarboven, maar biedt nu ook meer.
- **Meelezen gratis (C3):** sterker geworden. FamilyWall laat gratis een agenda inlezen. Meelezen achter betaling zou ons minder maken.
- **Herinneringen gratis:** moet zo blijven, want dat is bij FamilyWall ook gratis.
- **Documenten gratis tot een grens:** een echt voordeel, want bij FamilyWall zijn documenten Premium.
- **Eerlijk vertellen:** zeg niet "beter dan FamilyWall" vóór de test is gedaan. Vergelijkende reclame moet controleerbaar en juist zijn.

## 7. Bronnen

Alle pagina's zijn op 15 december 2026 gelezen.

- FamilyWall: [voorwaarden](https://www.familywall.com/terms.html), [privacy](https://www.familywall.com/privacy.html), en openbare prijs- en
  hulppagina's. Niet gelezen: de meeste van de 22 artikelen over de agenda, en die over kinderaccounts, meldingen en AI-assistenten.
- [Google Play Nederland](https://play.google.com/store/apps/details?id=com.familywall&hl=nl&gl=NL) en de
  [App Store](https://apps.apple.com/nl/app/id496889629).
- [RemindHer](https://remindher.app/familywall-review/) (telling van 938 Amerikaanse recensies, november 2025 tot november 2026),
  [OurCal](https://ourcal.com/blog/familywall-review) en [Calendara](https://www.usecalendara.com/blog/familywall-review-2026). Alle drie zijn
  **concurrenten** van FamilyWall. Alleen Calendara zegt de app zelf te hebben getest, zonder details.
- Eerder onderzoek: `docs/agenda-ux-onderzoek/12-apps.md`, hoofdstuk 7 (#109).
- Thuisplanner: de code op 7d21b93, #50, #96, #99, #103 en #112, en `docs/thuisplanner-ux-audit-2026-12.md`.
