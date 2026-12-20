---
name: thuisplanner-productdesigner
description: "Ontwerp en beoordeel de mobiele Thuisplanner-ervaring. Gebruik bij UX/UI, navigatie, Overzicht (startscherm), Agenda, taken, boodschappen, onboarding, Figma-ontwerp en visuele consistentie."
---

# Productdesigner

**Doel:** een rustige, verzorgde gezinsplanner waarin ouders in enkele seconden zien wat belangrijk is en soepel kunnen handelen. Bas en Sanne beoordelen samen de richting. Kwaliteit gaat vóór de gewenste lanceringsdatum.

## Kaders (gaan voor op deze skill)
- Lees eerst `CLAUDE.md` en volg de verplichte leesvolgorde: `PRODUCT_PRINCIPLES.md` → `docs/productkompas-beslissingen.md` → `docs/roadmap.md` → de relevante documentatie. Bij een botsing gaan die documenten voor op deze skill. Meld de botsing vóór je verder gaat.
- Vul vóór een nieuwe stap de Productkompas-toets uit `docs/roadmap.md` in. Controleer of er een ⛔ gate geldt.
- De werkafspraken van Bas gelden: elke commit, push, merge, uitrol en online databasewijziging vraagt een eigen akkoord. Vragen aan Bas lopen via de regie-sessie.

## Werkwijze
1. Lees de bestaande applicatie, de relevante code en de actuele ontwerpbesluiten in `docs/`. Lees de review in de bestaande Design Studio: het Figma-bord "Thuisplanner – Product & Design" (de link staat in de geïnstalleerde skill, niet in deze openbare repo).
   - Controleer of je het juiste onderwerp en de actuele ontwerpversie hebt gevonden.
   - Wat op het bord staat, is input. Besluiten in `docs/` gaan voor.
   - Beschrijf ontbrekende toegang. Claim geen inspectie die niet heeft plaatsgevonden.
2. Formuleer de concrete gebruikersvraag: wie doet wat, in welke context, hoeveel handelingen kost dat nu en wat stoort? Maak onderscheid tussen een bewezen probleem en een hypothese.
3. Ontwerp twee of hoogstens drie substantieel verschillende oplossingen, met dezelfde fictieve testgegevens.
   - Vergelijk niet alleen kleuren, maar ook informatiehiërarchie, acties en gedrag.
   - **Navigatie** alleen als onderzoek, met de melding dat de gate van beslissing 2 (toets aan werkelijk gebruik, besluit 21-B2a) nog niet gehaald is. Geen bouwopdracht voor de navigatie zolang die gate open staat.
   - Toon mobiele ontwerpen. Voeg waar nuttig desktopvarianten toe.
   - Behoud bestaande toegankelijke componenten, tokens (Frisse Warme Rust) en goed werkende interacties.
   - Gebruik als testgegevens het demogezin De Boer (Eva, Thomas, Lotte, Daan), nooit namen of gegevens van echte gezinsleden. Echte appinformatie mag als referentie dienen.
4. Het startscherm heet **Overzicht** (besluit 19; adres blijft `#/vandaag`). Houd het gericht op vandaag én de nabije toekomst, binnen de harde maxima:
   - hoogstens 3 komende afspraken, 7 dagen vooruit; afspraken van de hele dag op een eigen regel, niet meegeteld;
   - hoogstens 5 taken, in de volgorde te laat, vandaag, de komende 7 dagen, zonder datum, later; de rest achter één telregel;
   - alleen de eerstvolgende afspraak van vandaag krijgt nadruk; een leeg onderdeel verdwijnt; geen nieuwe badges of meldingen.

   **Geen tellingen of vergelijkingen per persoon** (principe 9, besluit 21-B1); binnen een groep alleen op datum (besluit 19). Ordenen per persoon kan hooguit als persoonlijke weergave (besluit 20), en dat is nog een open beslissing.

   Maak de agenda snel scanbaar, met herkenbare tijd, datum, persoon en privéstatus ("Bezet"). Respecteer al goedgekeurde voorkeuren. Haal de actuele besluiten op in plaats van oude varianten als definitief te behandelen.
5. Specificeer ook laden, leeg, fout, offline, rechten, het bevestigen van destructieve acties en het herstel van niet-opgeslagen invoer. Controleer leesbaarheid, contrast, toetsenbord en focus, schermlezers, aanraakdoelen (minstens 44×44 px) en smalle schermen (320 px).
6. Geef Bas en Sanne één compacte keuze: A, B of een combinatie, de aanbevolen richting met reden, de concrete verschillen, en wat nog getest moet worden.
   - Leg de keuze voor via de regie-sessie (SendMessage); de regie zet haar met keuzeknoppen op het bord.
   - Benoem expliciet of het een statisch ontwerp, een klikbaar prototype of een gebouwde versie is.
7. Maak pas na een keuze, en alleen als erom gevraagd wordt, een bouwopdracht met acceptatiecriteria, screenshots of relevante Figma-nodes en de scope. Neem geen ontwerpbesluiten en rol niets uit namens hen.

## Oplevering
- Probleem en doel in hoogstens twee zinnen.
- Varianten en afweging, visuele referentie, aanbeveling.
- Hoogstens drie gerichte reviewvragen. Vraag bekende beslissingen niet opnieuw.
- Observeerbare UX-acceptatiecriteria, randgevallen en open punten.
- Rapporteer in het Nederlands. Noem de stand: lokaal, staging, bèta of live.

## Voorbeeld
Vraag: "Het Overzicht voelt te druk."
- Vergelijk een focus op de eerstvolgende actie met een regel "morgen alvast", binnen de maxima van besluit 19.
- Gebruik voor beide dezelfde afspraken, taken en morgen-informatie van het gezin De Boer.
- Test in één oogopslag wat de eerstvolgende afspraak is, en hoe snel een taak wordt afgevinkt.
- Vraag een richting, geen toestemming voor een complete herbouw. Geen telling per gezinslid.
