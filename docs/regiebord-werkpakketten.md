# Regiebord: werkpakketten naar een persoonlijke AI-werkplek

Stand: 30 november 2026. Hoort bij het hoofdwerkpakket "Verbetering van het regiebord" (spoor Regiebord, rb-1 t/m rb-6
op het bord). Bron van de pagina: `tools/regiebord/`.

## Doel en acceptatiecriterium

Eén persoonlijke AI-werkplek waarin de producteigenaar meerdere softwareprojecten aanstuurt met **hoogstens 15 minuten
coördinatie per dag**. Dat is een acceptatiecriterium: het wordt gemeten (pakket RB-M), niet geschat.

## Randvoorwaarden (ongewijzigd en leidend)

1. De besloten bèta van Thuisplanner op 14 december is de belangrijkste mijlpaal. Regiebordwerk mag die niet vertragen:
   geen gedeelde bestanden met de app, geen CI-belasting op de app-tak, geen beslag op bouwsessies van de bèta.
2. Het huidige bord blijft de hele tijd bruikbaar. Nieuwe onderdelen worden eerst lokaal getest (desktop en
   iPhone-breedte, met een fictieve testset en lokaal met een momentopname van het echte bord). Pas daarna vervangen ze de
   live pagina, met akkoord van de producteigenaar. Alle gegevens, opdrachten, sessies en goedkeuringen blijven staan.
3. Goedkeuringsafspraken blijven zoals ze zijn. Drie bevoegdheidsniveaus:
   - **volledig autonoom**: onderzoek, bouwen binnen de scope, lokale tests, reviews verwerken, Draft PR's;
   - **één klik**: product- en kleine keuzes via de antwoordknoppen op het bord;
   - **altijd menselijk besluit**: merge, uitrol, online databasewijzigingen, geheimen, Pages-variabelen en extra kosten.
     Die geeft de producteigenaar in de chat van de sessie of op GitHub, nooit via het bord.
4. Geen enkel onderdeel (voorkeurengeheugen, regieregels, zelfstandig doorwerken) kan een besluit uit niveau 3 omzeilen
   of verlagen. De pagina dwingt dit af: een akkoord, kosten, uitrol of database is altijd "Jouw besluit", ongeacht wat
   er in `niveau` staat.
5. Alleen echte, verifieerbare gegevens. Wat geen bron heeft, staat er als "niet beschikbaar". Geen gesimuleerde
   AI-antwoorden, voortgangspercentages of agentstatussen.

## Kwaliteitscriteria (30 november, aanvullend)

Deze criteria gelden voor alle fasen. Ze zijn geen reden om de eerste oplevering uit te stellen.

1. **Status of actie.** Informatiekaarten (pakketten, historie, telefoon, sessies, inzichten) zijn alleen leesbaar; ze
   linken hooguit door. Knoppen staan alleen op kaarten die Bas' aandacht vragen (acties, inbox-vragen, tests).
2. **Backlogonderhoud.** De regie signaleert verouderde, dubbele en niet-kritieke acties en legt ze gebundeld voor:
   uitstellen, samenvoegen of archiveren (RA-8).
3. **Rustige communicatie.** Feitelijk, kort, oplossingsgericht. Rood alleen bij een echte blokkade of een urgent risico
   (verlopen deadline, stille regie). Tellers zijn niet rood.
4. **Parkeren.** Naast antwoorden en "Gedaan": parkeren tot een datum (op de pagina, gereed) of tot een mijlpaal of
   afhankelijkheid (`geparkeerd_tot_voorwaarde`; de regie zet `geparkeerd_vrij` zodra de voorwaarde is bereikt, RA-9).
   Parkeren is uitstellen, nooit een akkoord.
5. **Eén bron van waarheid.** De database van het bord is leidend voor taken, statussen, deadlines en afhankelijkheden.
   De pagina onderscheidt drie dingen:
   - **opgehaald:** wanneer de pagina voor het laatst ververste;
   - **bijgewerkt:** wanneer de gegevens voor het laatst veranderden;
   - **geverifieerd:** wanneer de regie de stand voor het laatst controleerde tegen GitHub, CI of de sessie
     (`geverifieerd_iso`, RA-10).

   Verouderde informatie wordt gesignaleerd: sessiestand ouder dan 3 uur, stilstaand werk na 3 dagen, stille regie na
   2 uur.

## Wie doet wat (dubbel werk voorkomen)

| Rol | Doet | Doet niet |
| --- | --- | --- |
| **Bordpagina** (`tools/regiebord/`) | tonen, invoer vastleggen (inbox, antwoorden, Gedaan, tests, werkpakket, schakelaar), regietijd meten | beslissen, routeren, iets uitvoeren |
| **Regiesessie** | inbox verwerken, classificeren en routeren, besluitpakketten maken, statussen bijhouden, dagstart, hartslag | code van de app bouwen |
| **Bouwsessies (Claude)** | bouwen, testen, Draft PR's | regiebordgegevens schrijven (dat loopt via de regie) |
| **Codex** | automatische PR-review volgens `AGENTS.md`; latere pre-flight-checks in GitHub Actions | `@codex fix`; merges |

Stand van Codex (30 nov): automatische review staat aan; `AGENTS.md` en `SECURITY.md` zijn samengevoegd (#74). Er is
geen ander Codex-werk aan het regiebord; de PR-lijst en branches bevatten geen regiebordwerk.

## Werkpakketten

Status: ✔ gereed (in deze branch, wacht op akkoord voor publicatie) · ◐ deels · ○ gepland.

### Fase 1 — Vernieuwd bord, eerste bruikbare versie (deze branch)

| Pakket | Inhoud | Status |
| --- | --- | --- |
| RB-V1 Vormgeving | definitieve richting (30 nov): het futuristische ontwerp, met donkere glazen HUD-kaarten, cyaan- en mintaccenten en Space Grotesk + IBM Plex Mono, standaard donker; een licht thema is een keuze (voor leesbaarheid buiten); duimbalk en compacte actieknop op de iPhone | ✔ |
| RB-V1b Projectfilter | knoppen met het aantal open acties per project; een ✓ als er niets voor je is | ✔ |
| RB-V2 Dagstart | samenvatting van de regie, geschatte regietijd (vuistregel, als schatting benoemd), "Start mijn acties", drie inzichten (afgelopen 24 uur, sessies, bèta-koers) | ✔ |
| RB-V3 Start mijn acties | alle open acties één voor één, met antwoordknoppen, Gedaan, links en "Later" | ✔ |
| RB-V4 Vier soorten werk | jouw acties · loopt zelfstandig · blokkades · vandaag afgerond, elk met definitie en doorklik | ✔ |
| RB-V5 Inbox | soort kiezen (optioneel), plakken, foto, inspreken waar het toestel het aanbiedt; status verzonden → ontvangen → opgepakt → afgerond; hoogstens drie lopende berichten in beeld | ✔ |
| RB-V6 Nieuw werkpakket | centrale knop; titel, project, doel, criteria, werkwijze (zelfstandig, samen, onderzoek); gaat als inbox-opdracht naar de regie | ✔ |
| RB-V7 Zoeken | `/` of Ctrl+K; acties, besluiten, pakketten, inbox, tests, planning, historie en sessies; springt naar het item | ✔ |
| RB-V8 Beslissingshistorie | alle besluiten met uitkomst, datum en herkomst | ✔ |
| RB-V9 Sessies (agents) | status met versheid; waarschuwing na 3 uur zonder bijwerken | ✔ |
| RB-V10 Meerdere projecten | projectkeuze; uitzonderingsgestuurd overzicht ("loopt goed" of alleen de uitzonderingen) | ✔ |
| RB-V11 Risicoradar | deadlines binnen 2 dagen, krappe mijlpalen, stilstaand werk (3 dagen), stille regie | ✔ |
| RB-V12 Kosten | besloten en open kostenvragen; posten uit `meta/kosten` zodra de regie die bijhoudt; AI-verbruik: niet beschikbaar | ◐ |
| RB-V13 Snelkoppelingen | GitHub, CI, staging, website, Supabase, Cloudflare, regiesessie (laptop) | ✔ |
| RB-V14 Zelfstandig doorwerken | schakelaar (`meta/autonoom`); de regie bevestigt; verandert geen goedkeuringsregel | ◐ pagina klaar, regie moet de vlag gaan lezen |
| RB-V15 Parkeren | eigen venster: tot morgen, een week, een datum, een mijlpaal (krijgt de mijlpaaldatum en komt dan vanzelf terug) of een afhankelijkheid (de regie zet `geparkeerd_vrij`); blok "Geparkeerd" met "Nu oppakken" | ✔ |
| RB-V16 Reviewpunten | akkoord met keuzes blijft "Jouw besluit" zonder antwoordknoppen; invoer blijft staan bij verversen; één schrijfactie tegelijk per document; geen dubbel inboxbericht; intrekken alleen vóór doorsturen; vensters `inert` | ✔ |
| RB-M Meting regietijd | actieve tijd op het bord per dag en apparaat, 7-dagenoverzicht tegen de norm van 15 minuten | ◐ pagina meet; chattijd telt nog niet mee |

Gereed betekent: werkt aantoonbaar op het live bord. Tot de publicatie is het "lokaal getest".

### Fase 2 — Automatisering in de regierondes (regiesessie; parallel, geen invloed op de bèta)

| Pakket | Inhoud | Wie |
| --- | --- | --- |
| RA-1 Besluitpakketten | elke vraag aan Bas als pakket: kernprobleem, aanbevolen oplossing, alternatieven, risico's, gevolg voor de planning (velden bestaan al: `advies`, `waarom`, `als_wachten`, `planning`; aanvullen met `alternatieven`, `risico`) | regie |
| RA-2 Classificatie en routering | inbox automatisch indelen (soort, project, prioriteit), bundelen en naar de juiste sessie sturen; `niveau` per actie zetten | regie |
| RA-3 Zelfstandig doorwerken | `meta/autonoom` lezen, `regie_gezien_iso` zetten; bij een blokkade ander werk oppakken; hervatten na onderbreking met behoud van voortgang | regie |
| RA-4 Dagstart met bronnen | ochtendsamenvatting met verwijzingen (PR, run, sessie) en de gemeten regietijd van gisteren | regie |
| RA-5 Triage mislukte tests en reviews | mislukte acceptatietest of Codex-bevinding → verbeterpunt → hertest; hoogstens twee herhaalpogingen, daarna een besluit voor Bas | regie + Codex |
| RA-6 Overdrachtslogboek | elke overdracht als historie-document met bewijs, onzekerheden, aannames en open vragen; ook tussen Claude, Codex, Gemini en ChatGPT waar technisch mogelijk (GitHub als kanaal, zie rb-4) | regie |
| RA-7 Kosten bijhouden | `meta/kosten` vullen met vaste posten en besluiten | regie |
| RA-8 Backlogonderhoud | wekelijks: verouderde (geen wijziging in 14 dagen), dubbele en niet-kritieke acties als één gebundeld voorstel (uitstellen, samenvoegen, archiveren) | regie |
| RA-9 Parkeren op voorwaarde | `geparkeerd_tot_voorwaarde` bewaken; bij een gehaalde mijlpaal of afhankelijkheid `geparkeerd_vrij` zetten, zodat het besluit opnieuw verschijnt | regie |
| RA-10 Verificatie | bij elke controle tegen GitHub, CI of de sessie `geverifieerd_iso` zetten; de pagina toont het verschil met "bijgewerkt" | regie, daarna bord |

### Fase 3 — Pre-flight en visuele controle (Codex en CI)

| Pakket | Inhoud | Wie |
| --- | --- | --- |
| RC-1 Pre-flight migraties | GitHub-check die een merge tegenhoudt als een migratie uit de PR nog niet online staat (voorstel §2 uitrolblokkade, ligt al als besluit bij Bas) | P1-sessie; Codex reviewt |
| RC-2 Pre-flight uitrol | controle vóór een Pages-uitrol (variabelen, migratiestand, groene CI) | Codex/CI |
| RC-3 Voor-en-na-schermafdrukken | bij visuele wijzigingen automatisch desktop en iPhone, vóór en na, als bijlage bij de PR; daarna tonen op het bord | CI, daarna bord |

### Fase 4 — Slimme functies (na 14 december, op basis van echte gegevens)

| Pakket | Inhoud |
| --- | --- |
| RS-1 Voorkeurengeheugen | leert alleen van expliciet goedgekeurde keuzes; inzichtelijk en te wissen; nooit voor niveau 3 |
| RS-2 Regieregels | de regie stelt bij terugkerende besluiten een regel voor; Bas keurt goed, wijzigt of trekt in; regels staan zichtbaar op het bord; nooit voor niveau 3 |
| RS-3 Risicoradar met voorstel | per risico een voorbereide oplossing (bouwt op RB-V11) |
| RS-4 Wat-als | bij grote besluiten het effect op mijlpalen, op basis van de vastgelegde afhankelijkheden |
| RS-5 Projectassistent | vragen over de stand beantwoord uit de bordgegevens, met bron; pas als er een echte bron is (bijvoorbeeld een vraag via de inbox of een Claude-aanroep met de bordgegevens), nooit gesimuleerd |
| RS-6 Meer projecten | nieuw project koppelen via "Nieuw werkpakket" met een nieuw project |

## Meten van de 15 minuten

- **Wat telt:** actieve tijd op het bord (pagina zichtbaar en binnen 90 seconden aangeraakt of getypt), per dag, over
  alle apparaten van de eigenaar. Vanaf fase 2 ook de tijd in chats die de regie per dag rapporteert.
- **Wat niet telt:** het testen van de app (afspraak van 27 november).
- **Norm:** het gemiddelde over 7 opeenvolgende werkdagen ligt op of onder 15 minuten, zonder dat er besluiten blijven
  liggen. Het bord toont de dagwaarden en het gemiddelde; de regie legt de uitkomst wekelijks vast in de historie.

## Volgorde

Fase 1 is af in deze branch en wacht op het akkoord om de live pagina te vervangen. Fase 2 en 3 lopen parallel en raken
de bèta niet. Fase 4 begint na 14 december.
