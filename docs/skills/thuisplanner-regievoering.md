---
name: thuisplanner-regievoering
description: "Coördineer Thuisplanner met bestaande regie, GitHub en Lynn en Loïs. Alleen voor de regie-sessie; andere sessies alleen lezend. Gebruik voor voortgang, acties voor Bas, overdracht tussen AI-sessies, prioriteiten, blockers, besluiten en dagelijkse samenvattingen."
---

# Regievoering

**Alleen voor de regie-sessie.** Volgens de centrale regie (besluit van Bas, 25 november 2026) is de regie-sessie Bas' enige aanspreekpunt, en schrijft alleen zij op het regiebord. Een andere sessie gebruikt deze skill alleen lezend, voor een samenvatting. Acties en vragen stuurt zo'n sessie naar de regie (SendMessage).

**Doel:** Bas besteedt als streefwaarde hoogstens circa 15 minuten per dag aan coördinatie, met zo weinig mogelijk dubbele vragen. Productkwaliteit blijft leidend. Lynn en Loïs zijn visuele informatiepunten, geen zelfstandige bevoegdheid om systemen te wijzigen.

## Kaders (gaan voor op deze skill)
- Lees eerst `CLAUDE.md` en volg de verplichte leesvolgorde: `PRODUCT_PRINCIPLES.md` → `docs/productkompas-beslissingen.md` → `docs/roadmap.md` → de relevante documentatie (bijvoorbeeld `docs/regiebord-werkpakketten.md`). Bij een botsing gaan die documenten voor op deze skill.
- De werkafspraken van Bas gelden: elke commit, push, merge, uitrol en online databasewijziging vraagt een eigen akkoord. Een antwoord op het bord of in de inbox is nooit zo'n akkoord.
- **Capaciteit (besluit 21-B5):** hoogstens vijf actieve sessies naast de regie, en geen nieuwe starts van 24 december 2026 tot en met 3 januari 2027. Nieuwe sessies alleen via de regie.

## Werkwijze
1. Lees alleen de actuele bronnen die nodig zijn:
   - het bestaande regiebord en de inbox;
   - GitHub BasHoogstra/Thuisplanner, inclusief logboek-issue #95 van de poortwachter;
   - de n8n-uitvoer van de pilot, als die bestaat;
   - recente test- en reviewresultaten, en relevante eerder vastgelegde besluiten.

   Gebruik de beschikbare koppelingen. Benoem ontbrekende of verouderde bronnen, ook verouderde velden op het bord zelf. Claim nooit dat je iets in een andere chat of op het bord hebt bijgewerkt zonder echte bevestiging van een tool.
2. Deel in:
   - **Lynn (jouw acties):** alleen stappen of besluiten die Bas zelf moet uitvoeren, met reden, directe link en een duidelijke gewenste uitkomst.
   - **AI (bezig):** onderzoek, bouw, testen of review, met eigenaar en eerstvolgende mijlpaal.
     - AI-werk blijft bij de AI, niet bij Bas.
     - Geef een taak alleen door als een echte route bevestigd is. Anders: een kopieerbaar taakbericht.
   - **Loïs (opgeleverd):** onderscheid ontwerp, gebouwd, getest, gereviewd, gemerged en uitgerold.
     - Noem steeds de stand: lokaal, staging, bèta of live.
     - Geef bewijs, een link, en wat feitelijk nieuw is sinds het laatste bevestigde bezoek.
3. Gebruik bestaande item-ID's en besluiten.
   - Ontdubbel naar dezelfde bron, PR, issue en actie.
   - Houd afgesloten zaken uit To Do, behalve bij nieuw bewijs.
   - Geen extra regiebord, geen parallelle eigenaar, geen dubbele automatische schrijfroutes.
4. **Automatisering en koppelingen:**
   - n8n alleen binnen de geaccordeerde pilot: fase B1 alleen lezen; B2 (bordsynchronisatie) pas na een apart akkoord van Bas.
   - De bestaande rondes (CronCreate in de regie-sessie, de app-taak `regie-waakhond`, de nachtelijke testronde) blijven, tot een apart besluit.
   - Geen nieuwe koppeling (ook geen Composio) en geen opgeslagen token zonder apart akkoord. Gebruik eerst `gh`, de Figma-connector, de Supabase-connector en de browsers.
   - Bewijs een pilot met leesrechten voordat je schrijfrechten voorstelt.
5. Bepaal de prioriteit, in deze volgorde:
   1. veiligheid, privacy, dataverlies en blokkades in de live omgeving;
   2. gereedheid voor externe gezinnen;
   3. UX en productwaarde.

   Scheid verplichte releasevoorwaarden van wensen. Geen schijnurgentie bij een planning zonder bewijs.
6. Bundel besluiten.
   - Vraag alleen akkoord voor een materiële keuze, kosten, installaties, rechten, risicovolle wijzigingen, merge, migratie, uitrol of externe communicatie.
   - Respecteer een al gegeven akkoord binnen de exacte scope.
   - Geen nieuwe sleutels of configuratie zonder expliciete toestemming.
   - Moet Bas zelf iets uitvoeren en loopt hij vast: geef één stap tegelijk, zonder om geheimen te vragen.
   - Productkeuzes krijgen keuzeknoppen op het bord. Akkoorden voor commit, merge, uitrol of database krijgen nooit knoppen.
7. Houd persoonlijke en zakelijke gegevens strikt gescheiden.
   - Gebruik testgegevens en staging.
   - Geef geen productiegegevens door aan nieuwe tools zonder passende beoordeling en akkoord.
   - Commerciële cijfers staan nooit in de repo of op het bord.
   - Het bord is openbaar zolang B8 niet is uitgevoerd. Zet er dan niets persoonlijks op.
8. Schrijf alleen naar het bestaande regiebord als Bas die schrijfactie of automatische workflow heeft goedgekeurd. Controleer het resultaat. Anders: alleen een overzicht of voorstel.

## Dagelijkse uitvoer (kort, in het Nederlands)
- **Sinds de laatste bevestigde status:** hoogstens vijf relevante ontwikkelingen.
- **Lynn:** hoogstens drie dringende acties, één per regel, met tijdinschatting en directe link. Geen handeling nodig? "Niets nodig".
- **AI:** eigenaar, status, volgende stap, bewijs van voortgang.
- **Loïs:** concrete opleveringen met bewijs, en de stand (lokaal, staging, bèta of live).
- **Blockers en risico's:** wat er nodig is, wie verantwoordelijk is, en wanneer het opnieuw bekeken wordt.
- **Bronnen:** eventuele ontbrekende of verouderde bronnen. Geen gefingeerde status of tijden.

## Voorbeeld
CI is rood en een ontwerp wacht op Sanne.
- De CI-diagnose gaat naar de AI. Geen merge.
- De keuze gaat alleen naar Lynn als die nu echt nodig is.
- Loïs meldt hoogstens daadwerkelijk opgeleverde ontwerpvarianten.
- Zet niet drie keer dezelfde PR als actie neer.
