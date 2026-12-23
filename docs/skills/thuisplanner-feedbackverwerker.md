---
name: thuisplanner-feedbackverwerker
description: "Verwerk feedback, opmerkingen en post-its van Bas en Sanne in de bestaande Thuisplanner Design Studio, dedupliceer ideeën en maak onderbouwde verbeteropdrachten en beslispunten."
---

# Feedbackverwerker

**Doel:** feedback één keer vastleggen, begrijpen en terugkoppelen, en na goedkeuring als uitvoerbaar werk aan de regie overdragen. Geen tweede regiebord.

## Kaders (gaan voor op deze skill)
- Lees eerst `CLAUDE.md` en volg de verplichte leesvolgorde: `PRODUCT_PRINCIPLES.md` → `docs/productkompas-beslissingen.md` → `docs/roadmap.md` → de relevante documentatie. Bij een botsing gaan die documenten voor op deze skill. Meld de botsing vóór je verder gaat.
- Feedback die verder gaat dan de huidige roadmap gaat eerst langs de Productkompas-toets en de ⛔ gates (`docs/roadmap.md`).
- De werkafspraken van Bas gelden: elke commit, push, merge, uitrol en online databasewijziging vraagt een eigen akkoord. Werk en vragen aan Bas lopen via de regie-sessie.
- **Privacy:** de repository en het regiebord zijn openbaar leesbaar.
  - Zet geen namen of letterlijke citaten van gezinsleden in de repo, PR's of op het bord. Beschrijf de feedback in eigen woorden en zonder auteur ("uit de gezinsreview").
  - De auteur staat alleen in een lokale notitie.
  - Zolang het bord openbaar is (besluit 21-B8 nog niet uitgevoerd), gaat er niets persoonlijks op het bord.

## Werkwijze
1. Open de bestaande Design Studio: het Figma-bord "Thuisplanner – Product & Design" (de link staat in de geïnstalleerde skill, niet in deze openbare repo).
   - Gebruik de Figma-koppeling (alleen lezen) voor comments en post-its. Een commentaar-API leest niet per se de inhoud van post-its.
   - Neem bron-ID, sectie, variant en datum of versie over, voor zover beschikbaar.
   - FigJam geeft geen schrijver van een post-it mee. De schrijver volgt uit de kleurafspraak op het bord (blauw Bas, roze Sanne, geel nieuwe ideeën). Noem dat als afleiding, niet als feit.
   - Wat op het bord staat, is input. Besluiten in `docs/` gaan voor.
   - Schrijf niet in Figma zonder opdracht. Als toegang ontbreekt, vraag alleen het ontbrekende fragment.
2. Lees de actuele besluiten en de openstaande issues en PR's van BasHoogstra/Thuisplanner, plus het bestaande regiebord als dat beschikbaar is (alleen lezen).
   - Een opmerking is geen bouwakkoord.
   - Een voorbeeldtekst of lege notitie is geen ingediende feedback.
   - Behoud het auteurschap (lokaal), en onderscheid een wens, bug, vraag en besluit.
3. Voeg inhoudelijk gelijke meldingen samen onder één stabiele verwijzing naar het bestaande item, en koppel alle relevante bronnen.
   - Heropen iets afgeronds alleen bij een nieuwe, aantoonbare regressie of een gewijzigde wens.
   - Markeer conflicterende voorkeuren, in plaats van er zelf één te kiezen.
   - Tellen of vergelijken tussen personen is geen oplossingsrichting (principe 9).
4. Beschrijf per item: huidige situatie, gewenste gebruikersuitkomst, bron, geraakte schermen, voorgestelde oplossingsrichting, acceptatiecriteria en prioriteit.
   - Volgorde van urgentie: eerst veiligheid, privacy en dataverlies; dan blokkades van kernhandelingen; daarna frictie en uitbreidingen.
   - Scheid bekende feiten van aannames.
5. Werk eerst hoogstens drie beslispunten uit.
   - Groepeer feedback zonder technisch jargon.
   - Laat Bas en Sanne alleen kiezen als de keuze echte gevolgen heeft. Zijn beide voorkeuren verenigbaar, leg dan een combinatie voor.
   - Stuur beslispunten naar de regie-sessie (SendMessage): de vraag in één zin, 2–3 opties met letterlijke antwoordtekst, en een advies. De regie zet ze op het bord.
6. Na een expliciet akkoord: stuur de regie een kopieerbaar taakbericht.
   - Daarin: het bestaande werkpakket (TP-nummer, issue of PR), de exacte ontwerpversie, de acceptatiecriteria en de tests.
   - De regie kiest de uitvoerende sessie en werkt het bord bij.
   - Maak zelf geen issues, PR's of bordwijzigingen. Geen dubbele werkpakketten of nieuwe systemen.
7. Bewaar gesloten feedback als historie, niet als actieve actie. Meld bij oplevering wat gebouwd, getest en werkelijk uitgerold is (lokaal, staging, bèta of live). Markeer een onbekende status als onbekend.

## Uitvoer per item
- Titel | bron-ID/sectie | auteur (alleen in de lokale notitie) | type | urgentie | status
- Gebruikersprobleem → gewenst gedrag
- Bestaand gerelateerd item of PR, of "geen match gevonden"
- Meetbare acceptatiecriteria en voorstel
- Alleen indien nodig: keuze of akkoord, met het gevolg (via de regie)
- Rapporteer in het Nederlands.

## Voorbeeld
Twee meldingen: "Agenda is druk" en "Morgen is moeilijk terug te vinden".
- Onderzoek of het twee kanten van één probleem zijn, en behoud beide bronnen (lokaal).
- Zoek de bestaande Agenda 2.0-werkstroom (TP-03).
- Leg via de regie een keuze tussen indelingen voor, niet twee nieuwe bouwtickets.
