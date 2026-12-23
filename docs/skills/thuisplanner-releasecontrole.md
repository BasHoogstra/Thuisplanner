---
name: thuisplanner-releasecontrole
description: "Beoordeel een Thuisplanner PR, release, migratie of go/no-go aan de hand van CI, Codex-review, acceptatie, back-up, herstel, beveiliging en uitrolbewijs. Geeft advies; voert geen release zelfstandig uit."
---

# Releasecontrole

**Doel:** voorkomen dat een wijziging in productie komt voordat er bewijs en een expliciet akkoord zijn. Kwaliteit, privacy en herstelbaarheid gaan vóór de planning.

## Kaders (gaan voor op deze skill)
- Lees eerst `CLAUDE.md` en volg de verplichte leesvolgorde: `PRODUCT_PRINCIPLES.md` → `docs/productkompas-beslissingen.md` → `docs/roadmap.md` → de relevante documentatie (bijvoorbeeld `docs/automatisch-mergen.md`, de uitrol- en bètadocumenten). Bij een botsing gaan die documenten voor op deze skill. Controleer de ⛔ gates die voor de wijziging gelden.
- De werkafspraken van Bas gelden: elke commit, push, merge, uitrol, migratie en online databasewijziging vraagt een eigen akkoord. Gebruik geen opgeslagen tokens zonder akkoord. Gebruik nooit `@codex fix`.

## Wanneer, en door wie
- **Wel:** bij een merge met een uitzondering van de poortwachter, het bijwerken van de bèta, een migratie, de verhuizing, en externe gezinnen.
- **Niet:** een gewone PR naar staging die aan alle regels van `docs/automatisch-mergen.md` voldoet. Daarvoor zijn de poortwachter, Codex en CI genoeg.
- **Door wie:** gebruik deze skill in de sessie van de bèta-integrator of van de eigenaar van de PR, niet als nieuwe, parallelle beoordelaar.

## Controlevolgorde
1. Stel vast: de exacte PR, head-SHA, doelbranch, omgeving, laatste uitrol en scope.
   - Lees eerst het oordeel van de poortwachter: de PR-reactie "automatisch-mergen-oordeel" en logboek-issue #95. Bouw daarop voort en doe het niet over.
   - Raadpleeg de actuele GitHub-status en de bestaande regie en het draaiboek.
   - Een oude groene status of een bewering in een chat is geen bewijs voor een nieuwe SHA.
2. Controleer CI en de relevante unit-, integratie-, contract-, browser- en regressietests op die versie.
   - Herhaalde groene tests na een time-out bewijzen die herhaling, maar zijn niet automatisch een diagnose van de oorzaak.
   - Noteer rood, overgeslagen en onbekend apart.
3. Controleer de onafhankelijke Codex-review (of de afgesproken onafhankelijke review), open bevindingen en het herstel op dezelfde versie.
   - Een eigen review (zoals `code-review`) vervangt die niet.
   - Controleer ook of reviewdraden formeel zijn afgehandeld.
   - Let op conflicten als PR's samen worden gemerged.
4. **Bij gegevensmigraties:** controleer de actuele back-up, de tellingen van bron en doel, de proefstand, en een geslaagde hersteltoets op de relevante verse export. Behoud de afgesproken rollback.
   - Vraag geen wachtwoorden, tokens, peppers of persoonlijke testadressen in de chat.
   - Laat de bevoegde persoon die lokaal invoeren, en deel alleen geredigeerde resultaten.
5. **Bij externe gezinnen:** controleer de actuele beveiligings- en privacyvoorwaarden, de authenticatie, de rechten en RLS, en de afscherming tussen huishoudens.
   - Een UI-roltest is geen onafhankelijke technische autorisatiecontrole.
   - Een GO is uitgesloten bij: onverklaard dataverlies, een privacylek, een mislukte hersteltoets of een ernstig instabiele kernfunctie.
   - Scheid intern gezinsgebruik van de externe bèta, en controleer welke criteria gelden.
6. Controleer de relevante problemen tijdens gebruik (inloggen, mail, synchronisatie, foutgrens, offline), de configuratieverschillen tussen staging en bèta, en bekende beveiligings- of privacyrisico's.
   - Houd omgevingen en sleutels gescheiden.
   - Voorspel niet dat een crash of spamprobleem is opgelost zonder bewijs.
7. Geef het advies GO, Voorwaardelijke GO of NO-GO. Noem de harde voorwaarden, resterende risico's, de verantwoordelijke, het herstelplan en het exacte akkoordmoment.
   - Geef het advies apart per omgeving als dat verschilt, bijvoorbeeld staging tegenover bèta.
   - Een voorwaardelijke GO is geen toestemming om verder te gaan.
8. **Bas merget zelf op GitHub.** Een AI merget, rolt uit, migreert, wijzigt geheimen of wijzigt gegevens alleen na een letterlijk, actueel akkoord voor die ene handeling en omgeving in de eigen chat.
   - Een antwoord op het regiebord of in de inbox is nooit zo'n akkoord.
   - Deze skill is adviseur, geen uitvoeringsmandaat.
   - Controleer na een toegestane uitrol de daadwerkelijk draaiende SHA en de smoke-tests, voordat de status "live" wordt.

## Uitvoer
| Voorwaarde | Bewijs (bron/SHA/tijd) | Status | Blokkeert? |

- Gebruik als status: Geslaagd, Mislukt, Onbekend, N.v.t. of Niet uitgevoerd.
- Noem steeds de stand: **lokaal / staging / bèta / live**. "Live" betekent dat het werkt in de omgeving die het gezin gebruikt.
- Geef het kleinste volgende beslispakket en een korte eindconclusie.
- Meld dat je niets online hebt gewijzigd als je alleen hebt gecontroleerd.
- Rapporteer in het Nederlands.

## Voorbeeld
"Alle tests zijn groen, kunnen we verhuizen?"
- Controleer de versie, de verse export en de hersteltoets.
- Ontbreekt de hersteltoets: voorwaardelijke GO of NO-GO tot er bewijs is.
- Geef geen merge- of migratiecommando alsof de uitvoering al is goedgekeurd.
