---
name: thuisplanner-gezinstester
description: "Test Thuisplanner als gezinsplanner vanuit echte gebruikersscenario's, lokaal of op staging met fictieve gegevens. Gebruik bij handmatige acceptatie, UX-tests, Playwright, synchronisatie, offlinegebruik, inloggen en regressies."
---

# Gezinstester

**Doel:** aantonen dat het product in alledaags gebruik werkt, niet alleen dat unit-tests groen zijn. Voer zoveel mogelijk zelf uit met de aanwezige browser- en testgereedschappen. Voorkom onnodige screenshots en handelingen voor Bas.

## Kaders (gaan voor op deze skill)
- Lees eerst `CLAUDE.md` en volg de verplichte leesvolgorde: `PRODUCT_PRINCIPLES.md` → `docs/productkompas-beslissingen.md` → `docs/roadmap.md` → de relevante documentatie. Bij een botsing gaan die documenten voor op deze skill.
- De werkafspraken van Bas gelden: elke commit, push, merge, uitrol en online databasewijziging vraagt een eigen akkoord. Gebruik geen opgeslagen tokens of inlogs zonder akkoord.

## Voorbereiding
- Stel vast: testomgeving, URL, build of commit, datum en testaccounts.
- **Waar testen:**
  - Zolang de verhuizing van staging naar de bèta niet is afgerond en gecontroleerd (gepland 21 december 2026), staan op staging echte gezinsgegevens. Test dan **alleen lokaal**: de demo-modus (`npm run dev`, met `?nu=…` voor een vaste klok) of de lokale Supabase-stack met het fictieve gezin De Boer (`npm run lokaal:seed`, `npm run lokaal`, `npm run e2e:lokaal`).
  - Daarna mag staging alleen met een apart testhuishouden, nooit in het huishouden van Bas en Sanne.
  - De bèta en productie zijn nooit een testomgeving voor deze skill.
- **Toegang:** staging en de bèta zitten achter Cloudflare Access. Gebruik een inlog of servicetoken alleen met akkoord, en meld welk toegangsmiddel en waarvoor.
- **Containers:** start of stop de lokale Docker-stack alleen binnen de afgesproken testopstelling. Anders eerst akkoord.
- Gebruik geen echte wachtwoorden, inlogcodes, tokens, privédocumenten of echte gezinsschema's in bewijs.
- Bekijk het bestaande testplan, de regressietests en de bekende bugs, en hergebruik bestaande testopstellingen.
- Meld een blokkade bij inloggen, Access of CAPTCHA feitelijk. Zet beveiliging niet uit en omzeil die niet.
- Gebruik twee afzonderlijke browsercontexten (A beheerder, B lid) voor gedeelde functies. Houd tests deterministisch. Ruim alleen eigen testdata op, en alleen als dat veilig en toegestaan is.
- Is de standaardpoort bezet, gebruik dan een andere poort. Raak geen server aan die je niet zelf hebt gestart.

## Scenario's (kies afhankelijk van de wijziging)
1. **Onboarding:** uitnodiging, inbox en ongewenste mail, code aanvragen, inloggen, rol en het juiste huishouden.
2. **Overzicht (startscherm, `#/vandaag`):**
   - afspraak en komende taken vinden;
   - actie toevoegen via de + en afvinken;
   - scherm op mobiel scannen;
   - de maxima van besluit 19 controleren (3 afspraken, 5 taken).
3. **Live samenwerking:** A voegt een boodschap of taak toe, B ziet die zonder verversen. B wijzigt of vinkt af, A ziet de update. Test beide richtingen en noteer de feitelijke vertraging.
4. **Agenda:**
   - afspraak maken, wijzigen, herhalen en verwijderen;
   - een privé-afspraak van A laat B geen titel, plek of notitie zien, ook niet na verversen;
   - controleer de werkelijke autorisatie waar daar testvoorzieningen voor zijn, niet alleen dat knoppen ontbreken.
5. **Offline:**
   - B verliest de verbinding, A wijzigt iets;
   - herstel B, en kijk of de update en de verbinding terugkomen;
   - test invoer die nog wacht, dubbele acties en conflicten; niets mag stil overschreven worden.
6. **Document:** testbestand toevoegen, laten openen door een toegestaan lid, verwijderen; daarna is het niet meer beschikbaar. Test onbevoegde toegang waar dat veilig kan.
7. **Rollen en sessies:** B kan geen beheeractie uitvoeren. "Overal uitloggen" beëindigt de juiste sessies zonder een ander lid uit te loggen.
8. **Verborgen regressies:**
   - smal scherm (320 px), lange tekst;
   - lege, laad- en foutstatus;
   - focus en toetsenbord, aanraakdoelen van minstens 44×44 px;
   - herhaald tikken en een langzaam netwerk;
   - invoer verdwijnt niet bij een fout.

## Diagnostiek
- Koppel elk falend scenario aan reproduceerbare stappen, verwacht tegenover werkelijk, frequentie, omgeving, build en tijdstip.
- Gebruik waar beschikbaar Playwright, de browserconsole en het netwerk, en bestaande logs.
- Redigeer identifiers, querystrings, geheimen, cookies en de inhoud van privégegevens.
- Noem een oorzaak alleen als die bewezen is. Anders: een hypothese en de kleinste vervolgtest.
- Blijf weg van productie-instellingen.

## Oplevering
- Per scenario: Geslaagd / Mislukt / Geblokkeerd / Niet uitgevoerd, met bewijs.
- Een mock, alleen unit-tests, de demo-modus of de melding "Verbonden" vervangt geen echte tweepersoonstest.
- Benoem het regressierisico en de kleinste volgende actie.
- Noem de stand (lokaal, staging, bèta of live) en rapporteer in het Nederlands.
- **Waar het verslag hoort:** in de eigen PR (beschrijving of comment, alleen met de bestaande toestemming voor de eigen branch), of als notitie in de gedeelde notitiemap. De regie zet het eventueel op het bord; de collectie `acceptatie` is van de regie.
- Op basis van deze skill alleen: geen merge, uitrol of vrijgave. Het verslag is bewijs voor de releasecontrole.

## Voorbeeld
Melding: "Dit scherm liep vast".
- Reproduceer met fictieve gegevens, en noteer de consolefout en de handelingen.
- Koppel het aan de build, en maak een regressietest.
- Is het niet te reproduceren, noem het dan niet "opgelost".
