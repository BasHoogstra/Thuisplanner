# Productkompas: beslissingen over de roadmap en bestaande functies

Dit document legt vast hoe de bestaande roadmap en de bestaande functies zich verhouden tot het
Huisplan Productkompas v1.0 (`PRODUCT_PRINCIPLES.md`). Het Productkompas zelf blijft leidend en
wordt hier niet gewijzigd of aangevuld.

- Vastgesteld: 5 oktober 2026, door de producteigenaar, na een conflictanalyse van roadmap en documentatie.
  Aangevuld op dezelfde dag met verduidelijkingen bij de beslissingen 1, 3, 6, 8 en 9.
- Op 6 oktober 2026 zijn alleen feitelijke verwijzingen bijgewerkt (PR #8 is gemerged), en is een
  verwijzing toegevoegd naar `docs/identiteit-en-items.md`. De architectuurbesluiten daarin (sectie
  7) zijn op 6 oktober 2026 door de producteigenaar genomen. Ze werken de beslissingen hieronder
  technisch uit, maar veranderen ze niet.
- Op 9 oktober 2026 is besluit 11 toegevoegd (voorlopige ontwikkelrichting Thuisplanner). Op 18 oktober 2026 is
  alleen de naam in de tekst bijgewerkt (de oude werknaam vervangen door Thuisplanner); de inhoud is ongewijzigd. De
  beslissingen 1–10 zijn daarbij niet herschreven; besluit 11 legt alleen vast wanneer gate 9 nu
  geldt en dat de importgates ongewijzigd blijven.
- Op 26 oktober 2026 is besluit 12 toegevoegd (gescheiden ouders en samengestelde gezinnen), met de keuzes O1–O8 en
  twee nieuwe gates. De beslissingen 1–11 zijn daarbij niet herschreven.
- Op 26 oktober 2026 zijn de besluiten 13–16 toegevoegd (slimme projecten, huishoudkennis en contacten, herhalende
  taken, minimale herinneringen), met vijf nieuwe gates. De beslissingen 1–12 zijn daarbij niet herschreven.
- Op 28 oktober 2026 is besluit 17 toegevoegd (Mijn spullen & Documenten), met één nieuwe gate. De beslissingen 1–16
  zijn daarbij niet herschreven.
- Op 4 november 2026 is besluit 18 toegevoegd (Plannen), met twee nieuwe gates. Daarbij is de gate-rij van besluit 13
  gesplitst en staat bij besluit 13 een verwijzing; de beslissingen 1–17 zijn verder niet herschreven.
- Op 10 en 11 november 2026 is besluit 18 aangevuld (Plannen in de gezinsbèta, op het echte pad; v1 met één
  verantwoordelijke en zonder bijlagen). De oorspronkelijke tekst blijft staan; de aanvulling staat erbij.
- Op 25 november 2026 is besluit 20 toegevoegd (persoonlijke instellingen en meldingen), met één nieuwe gate. Besluit 16
  wordt erdoor verruimd; de beslissingen 1–15 en 17–19 zijn niet herschreven.
- Op 3 december 2026 is besluit 20 aangevuld (pushmeldingen: soorten, vergrendelscherm en planning). De oorspronkelijke
  tekst blijft staan; de aanvulling staat erbij.
- Op 13 december 2026 is besluit 21 toegevoegd (Masterplan 2027: uitvoeringsplan, B1–B8). Er komt geen nieuwe gate bij;
  de beslissingen 1–20 zijn niet herschreven.
- Op 13 december 2026 is besluit 22 toegevoegd (centrale notities), met één nieuwe gate. De beslissingen 1–21 zijn niet
  herschreven.
- Op 27 december 2026 is besluit 20 aangevuld (uiterlijk) en daarna besluit 19 (stijlen en indelingen van het Overzicht).
  De oorspronkelijke teksten blijven staan; de aanvullingen staan erbij.
- De roadmap staat in `docs/roadmap.md`. De beslissingen hieronder gelden voor iedere versie ervan.

## Harde randvoorwaarden (gates)

Deze punten moeten aantoonbaar zijn opgelost of geborgd vóór het genoemde moment.

| Gate | Geldt vóór | Bron |
| --- | --- | --- |
| Activiteit of auteurschap maakt iemand niet automatisch huishoudlid. 1.5 respecteert deze regel en verspreidt het bekende probleem met externe gebruikers niet verder; 1.6 lost het structureel op. | 1.5 (persoonsmigratie) en 1.6 (centraal ledenbeheer) | Beslissing 6 |
| Het ledenregister op de echte planner is gecontroleerd. | Start van fase 1.5 | Beslissing 8 |
| Vóór `SupabaseStore` huishouddata gaat lezen/schrijven, moet de Supabase-autorisatie/RLS het onderscheid tussen gedeelde en afgeschermde huishouddata veilig kunnen ondersteunen voor de gegevens waarvoor dat op dat moment nodig is (security/privacy-gate). | 1.10 | Beslissing 9 |
| De navigatie is getoetst aan werkelijk gebruik. | Fase 3.1 | Beslissing 2 |
| Koppelingen tussen huishoudens: een gekoppeld huishouden, en een lid zonder toegang in de koppeling, ziet aantoonbaar niets buiten de expliciet gedeelde items; lid worden geeft geen toegang; intrekken werkt direct op de server; de bestaande RLS en huishoudgrenzen zijn niet verzwakt; de AVG-beoordeling voor het delen van kindgegevens is gedaan. Bewezen met testmatrix en tegenproeven (gate 9 voor het domein "koppelingen"). | De eerste migratie met een koppel- of deeltabel, en opnieuw voor ieder volgend gedeeld domein | Beslissing 12 |
| Optie B (co-ouderschapsomgeving) start pas na een afzonderlijk productbesluit, op basis van werkelijk gebruik van optie A. | De eerste stap van optie B | Beslissing 12 |
| Slimme projecten: een AVG-beoordeling van de AI-verwerker (inclusief verwerkingslocatie); de uitslag van de kwaliteitsproef op een vaste testset. Een betaalde AI-dienst of een abonnement alleen na een afzonderlijk akkoord van de producteigenaar, met een vast kostenplafond. | De eerste echte aanvraag aan een AI-dienst | Beslissing 13, gesplitst door beslissing 18 |
| Huishoudkennis en contacten: de server dwingt persoonlijk en gedeeld af bij lezen, zoeken, koppelen aan taken en projecten, signalen, meldingen en de data-export; wie iets niet mag zien, krijgt geen aanwijzing dat het bestaat. Bewezen met testmatrix en tegenproeven per toegangsniveau en per pad (gate 9 voor het domein "kennis en contacten"). | De eerste migratie met een contact- of kennistabel | Beslissing 14 |
| Herhalende taken: gate 9 voor het takendomein (herhaling, afvinken per keer, uitzonderingen). | De eerste migratie voor herhalende taken | Beslissing 15 |
| Herinneringen: een pushproef op de testtelefoons; gate 9 voor het domein "meldingen" (voorkeuren, toestellen, verzendlog); de inhoud van een melding bevat nooit privé-details, "Bezet"-inhoud of huishoudkennis. | De eerste migratie voor meldingen | Beslissing 16 |
| Spullen en documenten: gate 9 voor het domein "spullen en documenten", met negatieve tests op bestanden van andere huishoudens (ook via een bekende URL, bestands-id of pad, en een verlopen link); Storage alleen na een eigen akkoord, met een vaste lijst van verwachte buckets en policies in plaats van de controle "geen opslag"; een aantoonbare verwijderprocedure inclusief bestanden, en een eigen export die de bestanden meeneemt. | De eerste migratie of bucket voor spullen en documenten | Beslissing 17 |
| Plannen: KG-5E licht is afgerond; gate 9 voor het domein "plannen" (plannen, onderdelen en de uitbreidingen van taken); plannen gaan nooit over een koppeling tussen huishoudens. Voor echte bijlagen geldt daarnaast de gate van beslissing 17. | De eerste migratie voor plannen | Beslissing 18 |
| Meerdere verantwoordelijken: voor iedere bestaande bewerkingsroute is met tests en een tegenproef aangetoond dat er geen verantwoordelijke of ander taakveld stil verloren gaat. Waar de server maar één persoon kan bewaren, kan de gebruiker er ook maar één kiezen. | Het aanzetten van meerdere verantwoordelijken in de demo, en opnieuw vóór de eerste migratie daarvoor | Beslissing 18 |
| Persoonlijke instellingen: gate 9 voor het domein "voorkeuren" (alleen de eigen rij, ook niet voor de eigenaar van het huishouden; alleen bekende sleutels en waarden). Voor meldingen geldt daarnaast de gate van beslissing 16, nu ook voor de uitgebreide soorten, de outbox en per-afspraak- of per-taakherinneringen. Een instelling verandert nooit gedeelde gegevens, privacy of wat een ander ziet. | De eerste migratie voor voorkeuren (gehaald met migratie 25, KG-T99), en opnieuw voor elke uitbreiding van de sleutels of een nieuwe tabel per account | Beslissing 20 |
| Notities: gate 9 voor het domein "notities" (notities, regels, koppelingen en vastpinnen), met negatieve tests per pad: lezen, zoeken, schrijven, koppelen, seintjes en export; een privénotitie geeft een ander geen aanwijzing dat zij bestaat; een aantoonbare verwijderprocedure (30 dagen, account en lidmaatschap). | De eerste migratie voor notities (lokaal aangetoond met KG-T110), en opnieuw vóór de eerste uitrol op een echte stack | Beslissing 22 |

## Beslissingen

### 1. Altijd bevestiging vragen: aanpassen

- **Oorspronkelijke roadmap:** fase 3 en stap 3.3 gaan uit van "altijd om bevestiging vragen" en "nooit iets
  stil ergens neerzetten".
- **Productkompas:** principes 5 en 6.
- **Beslissing:** de toekomstige roadmap gaat uit van het volgende.
  - Bij twijfel vraagt Huisplan één keer. Na voldoende zekerheid en toestemming kan het de
    handeling voortaan zelfstandig uitvoeren.
  - Hoe groter het gevolg van een fout, hoe meer bevestiging nodig is.
  - Automatisering moet zichtbaar, voorspelbaar en eenvoudig terug te draaien zijn.
  - De risicogrenzen uit principe 5 blijven leidend.
  - (Aanvulling: de formulering is gelijkgetrokken met principe 5.)

### 2. Navigatie: later herbeoordelen

- **Oorspronkelijke roadmap:** stap 3.1 gaat uit van Vandaag | Boodschappen | + | Ons huis.
- **Huidige app:** Vandaag, Bakje, Boodschappen, Meer.
- **Productkompas:** principe 8.
- **Beslissing:** de navigatie in het Productkompas is een hypothese, geen definitief ontwerp.
  Vóór fase 3.1 toetsen we de navigatie aan werkelijk gebruik.

### 3. Proefperiode die daarna alleen-lezen wordt: aanpassen

- **Oorspronkelijke roadmap:** stap 4.5 gaat uit van een proefperiode, waarna de app alleen-lezen wordt.
- **Productkompas:** principe 10.
- **Beslissing:** deze productrichting vervalt.
  - Wat vervalt, is het model waarbij de hele planner na afloop van een proefperiode alleen-lezen
    of onbruikbaar wordt.
  - Een Premium-proefperiode blijft een open mogelijkheid. Een mogelijke richting:
    Premium-proefperiode, daarna terug naar een bruikbare Gratis-versie.
  - De gratis versie moet bruikbaar blijven voor organiseren.
  - Premium verkoopt extra gemak, automatisering, AI en koppelingen.
  - Bestaande huishouddata worden niet gegijzeld.

### 4. Pushmeldingen: later herbeoordelen

- **Oorspronkelijke roadmap:** stap 4.1 voegt pushmeldingen toe.
- **Productkompas:** principe 6.
- **Beslissing:** push blijft mogelijk. Bij het ontwerp wordt het getoetst aan principe 6: alleen
  aandacht vragen wanneer de melding daadwerkelijk waarde heeft.

### 5. AI en foto's: herprioriteren bij de eerstvolgende roadmapreview

- **Oorspronkelijke roadmap:** stap 3.8 (AI en foto's) staat als laatste.
- **Productkompas:** principe 1, met de schoolbrief-foto als voorbeeld.
- **Beslissing:** het omzetten van een foto of document in relevante huishoudinformatie is een
  belangrijk voorbeeld van de kernbelofte van Huisplan. Het houdt niet automatisch de laagste
  prioriteit omdat het historisch achteraan stond. Herprioriteren gebeurt bij de eerstvolgende
  roadmapreview. Nu niet implementeren.

### 6. Externe gebruiker, gast of oppas: niet meer oplossen in 1.4.1

- **Huidige situatie (1.4.1):** wie iets toevoegt (als auteur of toevoeger) geldt als betrouwbaar
  lid. Een externe gebruiker kan zo huishoudlid worden. Dit staat als open punt in
  `docs/fase1-notities.md`, punt 11 (op `main` sinds de merge van PR #8).
- **Productkompas:** principe 7 ("Een persoon, naam of label dat ergens in Huisplan voorkomt, is
  niet automatisch een huishoudlid.").
- **Beslissing:** PR #8 blijft hiervoor ongewijzigd en het bekende probleem blijft expliciet
  gedocumenteerd. Dit is een harde randvoorwaarde voor persoonsmigratie (1.5) en centraal
  ledenbeheer (1.6): activiteit of auteurschap maakt iemand niet automatisch huishoudlid.
  1.5 moet deze regel al respecteren en mag het probleem niet verder verspreiden. 1.6 lost het
  structureel op.
- **Uitwerking (vastgesteld, architectuurbesluit 3):** `docs/identiteit-en-items.md`, sectie 1 en 2. Daar staat hoe
  `resolveMember()`, `byMember`/`byLabel` en labels voor niet-leden deze regel technisch borgen.

### 7. Losse dialogen en rode bevestigingsknop: niet aanpassen in 1.4.1

- **Huidige situatie (1.4.1):** de ledenvragen komen één voor één in aparte dialogen, met een rode
  bevestigingsknop.
- **Productkompas:** principes 2 en 6.
- **Beslissing:** geaccepteerd als tijdelijke, eenmalige migratie-UX. Er komt geen extra UI-scope
  bij PR #8.

### 8. Een foutief "nee" herstellen: tijdelijk accepteren

- **Huidige situatie (1.4.1):** een gegeven "nee" kan pas met het centrale ledenbeheer (1.6) worden
  hersteld.
- **Productkompas:** de regel "Fouten moeten goedkoop zijn".
- **Beslissing:**
  - Tijdelijk geaccepteerd.
  - Het register wordt gecontroleerd vóór 1.5.
  - Structureel herstel hoort in het centrale ledenbeheer (1.6).
  - Wordt dat sterk uitgesteld, dan beoordelen we dit opnieuw.
- **Vastgesteld** (`docs/identiteit-en-items.md`, sectie 2.4; architectuurbesluiten 2 en 5):
  - vóór 1.5 een beslislogboek met een lijst voorgangers (`basedOn`) in plaats van "nee wint",
    zodat een correctie veilig voortbouwt op de keuze of keuzes die zij herstelt;
  - een foutief "nee" wordt dan hersteld door de keuze te corrigeren, zonder verwijzingen met de
    hand opnieuw te koppelen;
  - de schermen voor herstel blijven in 1.6, dus deze beslissing verandert niet.

### 9. Supabase en privacy: gate vóór 1.10

- **Huidige situatie:** de Row Level Security geeft elk huishoudlid zicht op alle items. Claims op
  verlanglijstjes worden alleen client-side verborgen.
- **Productkompas:** de regel "Privacy volgt de situatie".
- **Beslissing:** privacy mag niet uitsluitend door de UI worden afgedwongen. Dit is een expliciete
  security/privacy-gate vóór stap 1.10:
  > Vóór `SupabaseStore` huishouddata gaat lezen/schrijven, moet de Supabase-autorisatie/RLS het
  > onderscheid tussen gedeelde en afgeschermde huishouddata veilig kunnen ondersteunen voor de
  > gegevens waarvoor dat op dat moment nodig is.
- Dit betekent niet dat alle toekomstige privacyfuncties vóór 1.10 gebouwd moeten worden.
- De oplossing wordt nu nog niet ontworpen of geïmplementeerd.

### 10. Bestaande functies: later herbeoordelen

- **Huidige app:**
  - Gezins-DNA met verdeling per persoon, weekscore en Koppelgesprek;
  - toasts over wijzigingen door anderen;
  - de vanzelf openende briefing;
  - seizoenstips.
- **Productkompas:** principes 2, 6 en 9.
- **Beslissing:** er wordt niets verwijderd op basis van alleen het Productkompas. Werkelijk gebruik
  bepaalt mede wat blijft, verandert of minder prominent wordt.

### 11. Ontwikkelrichting Thuisplanner (addendum, 9 oktober 2026, voorlopig)

- **Besluit van de producteigenaar:** de nieuwe gezinsapp (Thuisplanner) wordt technisch gescheiden van Huisplan
  gebouwd, op Supabase, in dezelfde repository maar in een eigen map `thuisplanner/`. Huisplan en alle gebruikersgegevens blijven ongewijzigd.
  PR #16, #17 en #18 blijven open, niet gemerged en niet gesloten.
- **Gevolgen voor de roadmap:** zie `docs/roadmap.md`, sectie "Ontwikkelrichting Thuisplanner".
  Kort: 1.4.2–1.6 gepauzeerd, 1.7–1.11 vervangen door de Thuisplanner-fasen, de import (1.12–1.15)
  blijft het doel voor bestaande planners.
- **Gevolgen voor de gates:**
  - Gate 9 (beslissing 9) blijft volledig. Ze geldt nu vóór de eerste Thuisplanner-inhoudstabel met
    huishouddata, en per domein opnieuw voor de gegevens van dat domein.
  - De gates van beslissing 6 en 8 en de architectuurbesluiten 4, 5 en 7 (inclusief "Firebase-
    configuratie alleen na apart, expliciet akkoord") blijven volledig van kracht vóór de import van
    bestaande planners. Welke delen van 1.4.2 vóór die import af moeten, wordt besloten bij het
    importbesluit.
  - De navigatiegate (beslissing 2) blijft.
- **Wat niet verandert:** het Productkompas, de beslissingen 1–10 en het uitgangspunt dat
  bestaande data nooit verloren gaat.

### 12. Gescheiden ouders en samengestelde gezinnen (26 oktober 2026)

- **Besluit van de producteigenaar:** Thuisplanner gaat gescheiden ouders en samengestelde gezinnen ondersteunen.
  - **Optie A is de basis:** zelfstandige huishoudens kunnen geselecteerde kindgerelateerde afspraken, taken en
    informatie met elkaar delen, zonder toegang te krijgen tot elkaars overige huishoudgegevens.
  - **Optie B is een optionele toekomstige uitbreiding:** een uitgebreidere co-ouderschapsomgeving
    (verblijfsroosters, overdrachtsmomenten, eventueel kostenverdeling). Optie B wordt niet gebouwd zonder
    afzonderlijk productbesluit.
- **Productkompas:** principes 3, 5, 6, 7 en 9, en de regels "Privacy volgt de situatie", "Fouten moeten goedkoop
  zijn" en "Huisplan groeit mee".
- **Uitgangspunten:**
  - Twee huishoudens blijven volledig zelfstandig, met eigen leden, eigenaar en gegevens. Een koppeling maakt niemand
    lid van het andere huishouden.
  - Gedeelde kindinformatie geeft geen toegang tot andere huishoudgegevens, in geen van beide richtingen.
  - Een gedeelde afspraak blijft één onderliggend item van één eigenaarshuishouden, zonder kopieën tussen
    huishoudens.
  - Toegang tot gedeelde items geldt per account binnen de koppeling, niet per huishouden. Nieuwe partners en andere
    nieuwe leden krijgen nooit automatisch toegang. Dit is een bewuste, beperkte uitzondering op principe 7, vanuit
    "Privacy volgt de situatie"; principe 7 zelf verandert niet.
  - De bestaande RLS en de huishoudgrenzen (samengestelde verwijzingen op `household_id`) worden niet verzwakt.
  - Thuisplanner registreert of beoordeelt geen gezag en geen verdeling (principe 9). Bevoegdheden zijn niet
    automatisch gelijk.
  - Meldingsinstellingen zijn persoonlijk, per account. Standaard geen meldingen over de grens van het huishouden.
  - Privé-afspraken en "Bezet" gaan nooit over de grens.
  - Voor gezinnen zonder koppeling verandert er niets zichtbaars.
- **Keuzes (vastgesteld op 26 oktober 2026):**

  | # | Keuze | Besluit |
  | --- | --- | --- |
  | O1 | Wijzigen door het andere huishouden | Gedeelde afspraken zijn voor het andere huishouden **alleen-lezen**. |
  | O2 | Nieuwe toegang aan één kant (bijvoorbeeld een nieuwe partner) | Vereist **instemming van beide kanten**. |
  | O2a | Instemming intrekken | Instemming kan later worden ingetrokken. Intrekken (en stoppen met de koppeling) kan altijd eenzijdig. |
  | O2b | Termijn van een toegangsverzoek | Een verzoek verloopt na **14 dagen**. Zonder instemming is er geen toegang. |
  | O3 | Wat wordt gedeeld | Delen staat per gekoppeld kind **standaard uit**. Tijdens het koppelen kan de gebruiker bewust kiezen om afspraken over dat kind voortaan standaard te delen. Per afspraak blijft zichtbaar of hij gedeeld wordt, en de instelling is aan te passen. Privé-afspraken en "Bezet" worden nooit gedeeld. |
  | O4 | Notities | Worden standaard **niet** gedeeld; alleen met expliciete keuze per afspraak. |
  | O5 | Herkomst bij de ontvanger | De ontvanger ziet uitsluitend het **eigen label** voor het andere huishouden, niet de huishoudnaam of wie de afspraak maakte. |
  | O6 | Bijwerken bij de ontvanger | In de eerste versie **periodiek ophalen**, geen realtime. Gedeelde items worden niet gepresenteerd als direct gesynchroniseerd. Intrekken van toegang wordt direct op de server afgedwongen; lokaal aanwezige gegevens worden veilig afgehandeld (zie `docs/thuisplanner-co-ouderschap.md`). |
  | O7 | Aantal koppelingen | **Meerdere koppelingen per huishouden, hoogstens één per kind.** Het ontwerp blijft voorbereid op meer koppelingen per kind. |
  | O8 | Gratis of Premium | Optie A is **gratis** (beslissing 3: organiseren blijft gratis). Optie B kan later eventueel Premium worden. |

- **Voorwaarden vóór implementatie:**
  - gate 9 opnieuw, voor het domein "koppelingen" (zie de tabel met gates);
  - een AVG-beoordeling voor het delen van kindgegevens met een tweede huishouden (grondslag, toestemming bij
    koppelen, intrekking, bewaartermijn, uitleg in de privacyverklaring en opname in de data-export);
  - toestemming en intrekking aantoonbaar server-side;
  - geen nieuwe migratie zonder uitleg en afzonderlijk akkoord.
- **Uitwerking:** `docs/thuisplanner-co-ouderschap.md`. De technische oplossingen daarin zijn een ontwerpvoorstel;
  niets is gebouwd of bewezen.
- **Wat niet verandert:** het Productkompas en de beslissingen 1–11.

### 13. Slimme projecten (26 oktober 2026)

- **Besluit van de producteigenaar:** via de centrale + kan het huishouden een grotere situatie beschrijven, zowel een
  bekende ("we verhuizen 1 maart") als een onverwachte ("vaatwasser kapot, waterschade in de keuken"). Thuisplanner
  stelt dan een plan voor: stappen met een logische volgorde en, waar zinvol, datums.
- **Productkompas:** principes 1, 3, 5 en 6; beslissingen 1, 3 en 5.
- **Uitgangspunten:**
  - **Hybride.** Sjablonen waar die helpen; voor vrije en onverwachte situaties een voorstel van een AI-component.
    Vrije invoer blijft altijd mogelijk.
  - **De gebruiker beslist.** Het plan is een voorstel, volledig aan te passen. Er wordt pas iets aangemaakt na
    bevestiging. Bij twijfel stelt Thuisplanner hoogstens één verduidelijkende vraag (beslissing 1).
  - **Geen schijnintelligentie.** Is er geen betrouwbaar voorstel, dan zegt Thuisplanner dat, en kan de gebruiker zelf
    stappen opgeven. Een sjabloon wordt nooit als maatwerk gepresenteerd. Bij acuut gevaar (brand, gaslucht,
    medische spoed) toont Thuisplanner een vaste verwijzing naar 112: een vaste regel, geen AI-advies.
  - **Minimale gegevens naar buiten.** Naar een externe AI gaat alleen wat nodig is (de zin van de gebruiker en de
    datum). Nooit huishoudkennis, contacten, namen van leden, privé-afspraken of andere onnodige persoonsgegevens.
    Welke kennis bij een stap hoort, koppelt Thuisplanner zelf, binnen de eigen rechten. De gebruiker ziet vóór
    verzending dat de zin naar de AI-hulp gaat; de AI-hulp is per huishouden uit te zetten.
  - **Keuze van de dienst.** Kwaliteit, betrouwbaarheid, privacy en beheersbare kosten staan voorop; gratis is geen
    voorwaarde. De verwerker gebruikt de invoer niet om te trainen en bewaart haar niet langer dan nodig. Een betaalde
    AI-dienst of een abonnement vraagt altijd vooraf een afzonderlijk akkoord van de producteigenaar, met een vast
    kostenplafond.
  - **Onverwachte situaties echt ondersteunen.** Vóór de bouw komt een kwaliteitsproef op een vaste testset van
    realistische situaties; op basis daarvan worden de aanpak en de dienst gekozen.
- **Voorwaarden vóór implementatie:** gate 9 voor het domein "projecten"; een AVG-beoordeling van de AI-verwerker,
  inclusief de verwerkingslocatie; de uitslag van de kwaliteitsproef; geen nieuwe migratie zonder uitleg en
  afzonderlijk akkoord (zie de tabel met gates).
- **Wat niet verandert:** het Productkompas en de beslissingen 1–12.
- **Aangevuld door besluit 18:** de migratie voor het domein valt nu onder de gate "Plannen"; de AVG-beoordeling en de
  kwaliteitsproef gelden vóór de eerste echte aanvraag aan een AI-dienst.

### 14. Huishoudkennis en contacten (26 oktober 2026)

- **Besluit van de producteigenaar:** Thuisplanner kan huishoudkennis vastleggen (bijvoorbeeld verzekeraar, huisarts,
  leasemaatschappij, school) en contacten zonder Thuisplanner-account (bijvoorbeeld familie en vrienden, met
  verjaardag). Thuisplanner toont deze kennis vanzelf bij relevante taken en projecten. Het beheer staat onder
  Instellingen; er komt **geen extra hoofdmodule**.
- **Productkompas:** principes 2, 3 en 7; de regel "Privacy volgt de situatie"; beslissing 6.
- **Uitgangspunten:**
  - **Een contact is geen huishoudlid** en wordt nooit automatisch uitgenodigd. Een contact koppelen aan een lid
    gebeurt alleen bewust.
  - **Persoonlijk of gedeeld.** Bij toevoegen kies je eenvoudig tussen *persoonlijk* (alleen jij) en *gedeeld* (het
    huishouden), voor een contact als geheel én voor afzonderlijke gevoelige gegevens. Bij duidelijk algemene
    huishoudcontacten (bijvoorbeeld loodgieter, school, energieleverancier) is gedeeld de voorgestelde standaard; bij
    medische en persoonlijke contacten en gegevens, en bij financiële gegevens, is persoonlijk de standaard. De
    gebruiker kan dit altijd aanpassen.
  - **De server dwingt de rechten af**, overal: lezen, zoeken, koppelen aan taken en projecten, signalen en
    realtime, meldingen en de data-export. Wie iets niet mag zien, krijgt ook geen aanwijzing dat het bestaat.
  - **Nooit naar buiten.** Kennis en contacten gaan nooit naar een externe AI en staan nooit in de inhoud van een
    melding.
  - **Niet opslaan:** BSN, wachtwoorden, pincodes en volledige betaalgegevens.
- **Voorwaarden vóór implementatie:** gate 9 voor het domein "kennis en contacten", met testmatrix en tegenproeven
  per toegangsniveau en per pad (lezen, zoeken, koppelen, export); geen nieuwe migratie zonder uitleg en afzonderlijk
  akkoord (zie de tabel met gates).
- **Wat niet verandert:** het Productkompas en de beslissingen 1–12.

### 15. Herhalende taken (26 oktober 2026)

- **Besluit van de producteigenaar:** herhalende taken horen bij de eerste demo. Ze worden in Huisplan veel gebruikt.
  Een afspraak voor de hele dag is geen gewenste vervanging; die tijdelijke omweg in de centrale + vervalt zodra
  herhalende taken er zijn.
- **Productkompas:** principes 3 en 8.
- **Uitgangspunten:**
  - Het ontwerp ondersteunt in elk geval: dagelijks; wekelijks op **geselecteerde weekdagen**; **om de twee weken**
    (ook op geselecteerde weekdagen); maandelijks; jaarlijks; met een optionele einddatum.
  - Afvinken gebeurt per keer. Bij wijzigen en verwijderen: "alleen deze" of "hele reeks".
  - Gemiste keren blijven een korte, vaste tijd zichtbaar.
  - De centrale + herkent herhalende taken (bijvoorbeeld "elke vrijdag stofzuigen").
- **Voorwaarden vóór implementatie:** gate 9 voor het takendomein; geen nieuwe migratie zonder uitleg en afzonderlijk
  akkoord (zie de tabel met gates).
- **Wat niet verandert:** het Productkompas en de beslissingen 1–12.

### 16. Minimale herinneringen (26 oktober 2026; herbeoordeling van beslissing 4)

- **Besluit van de producteigenaar:** de eerste demo krijgt een kleine set herinneringen: een afspraak met tijd, een
  verjaardag, en een taak met tijd of de volgende stap van een project.
- **Productkompas:** principe 6; beslissing 4.
- **Uitgangspunten:**
  - Instellingen zijn strikt persoonlijk, per account, nooit per huishouden. De standaard is rustig, met stille uren.
  - **Geen toestemming vragen bij het eerste openen.** Thuisplanner vraagt pas om meldingen wanneer iemand een
    herinnering aanzet, met een korte uitleg.
  - De inhoud van een melding toont nooit details van een privé-afspraak, "Bezet"-inhoud of huishoudkennis.
  - **Kanaal:** webpush is een mogelijke route. Het wordt pas gekozen nadat ondersteuning en betrouwbaarheid zijn
    getoetst op de telefoons van de testers.
- **Voorwaarden vóór implementatie:** een pushproef op de testtelefoons; gate 9 voor het domein "meldingen"; geen
  nieuwe migratie zonder uitleg en afzonderlijk akkoord (zie de tabel met gates).
- **Wat niet verandert:** het Productkompas en de beslissingen 1–12.

### 17. Mijn spullen & Documenten (28 oktober 2026)

- **Besluit van de producteigenaar:** Thuisplanner krijgt, met hoge prioriteit, "Mijn spullen & Documenten":
  aankoopdossiers van belangrijke spullen en huishoudelijke documenten (facturen, kassabonnen, garantiebewijzen,
  handleidingen, polissen, contracten), gekoppeld aan de rest van Thuisplanner. Het beheer staat onder Meer; er komt
  **geen extra hoofdmodule**. De centrale + is de belangrijkste ingang, ook voor bestanden en foto's, en kan straks ook
  **vragen beantwoorden** over wat het huishouden heeft vastgelegd (bijvoorbeeld "Welk modelnummer heeft onze
  vaatwasser?").
- **Productkompas:** principes 1, 2, 3 en 6; de regel "Privacy volgt de situatie"; beslissingen 5, 13, 14, 15 en 16.
  Dit besluit herprioriteert beslissing 5 voor documenten en foto's.
- **Uitgangspunten:**
  - **Eén onderliggend item, meerdere contexten.** Een document is één rij met één bestand, en kan aan meerdere spullen
    gekoppeld zijn. Documenten en Mijn spullen zijn weergaven van dezelfde gegevens; er wordt niet gekopieerd.
  - **Persoonlijk of gedeeld**, zoals besluit 14, door de server afgedwongen bij lezen, downloaden, zoeken, koppelen,
    signalen, meldingen en export. Wie iets niet mag zien, krijgt geen aanwijzing dat het bestaat.
  - **Privé-opslag:** geen publieke bestands-URL's; alleen kort geldige ondertekende links; de bestandstypen worden op
    de server gecontroleerd. Echte facturen staan nooit in de browsercache of in publieke opslag.
  - **De gebruiker bevestigt.** Herkende gegevens zijn een voorstel; er wordt niets stil opgeslagen. Alles werkt ook
    zonder herkenning.
  - **Vragen via de +** worden beantwoord uit de eigen, vastgelegde gegevens, binnen de rechten van de vrager, zonder
    externe AI. Is er geen antwoord, dan zegt Thuisplanner dat.
  - **Geen juridische einddatum.** De app berekent geen einde van de wettelijke garantie. Alleen ingevoerde
    commerciële of aanvullende garanties krijgen een datum en eventueel een herinnering.
  - **Minimale gegevens:** alleen bevestigde velden; geen volledige OCR-tekst als standaard; geen IBAN, BSN of
    betaalgegevens.
  - **Herkenning in stappen:** eerst handmatig en de tekstlaag van PDF's (zonder externe dienst); AI voor foto's alleen
    na een kwaliteitsproef, een AVG-beoordeling, een opt-in en een kostenplafond (besluit 13).
  - **Demo en echt gescheiden:** de demo laat nagespeelde herkenning en opslag duidelijk zien als nagespeeld.
- **Voorwaarden vóór implementatie:** gate 9 voor het domein "spullen en documenten" (zie de tabel met gates); Storage
  alleen na een eigen akkoord; geen nieuwe migratie, bucket, dienst of kostenpost zonder uitleg en afzonderlijk
  akkoord. De uitwerking staat in `docs/thuisplanner-spullen-documenten.md`.
- **Wat niet verandert:** het Productkompas en de beslissingen 1–16.

### 18. Plannen (4 november 2026)

- **Besluit van de producteigenaar:** het huishouden kan kleine en grote plannen vastleggen ("Schuur opruimen", "Zolder
  verbouwen"), met taken, optionele onderdelen, bijlagen en een duidelijke weergave van wie wat doet. Eerst als demo met
  fictieve gegevens, als hypothese om te testen.
- **Productkompas:** principes 1, 2, 3, 7, 8 en 9; de regels "Fouten moeten goedkoop zijn" en "Privacy volgt de situatie";
  beslissingen 2, 12, 13, 15, 16 en 17.
- **Uitgangspunten:**
  - **Geen tweede takensysteem.** Een taak in een plan is een gewone taak; afvinken geeft overal dezelfde status.
    Voortgang en de status van een plan worden berekend, niet ingevuld. Alleen de titel is verplicht.
  - **Eén begrip.** Een plan is ook waar een slim project (besluit 13) terechtkomt. De gate van besluit 13 is daarom
    gesplitst: handmatige plannen vragen geen AI-proef.
  - **Plek: voorlopig onder Meer.** Dit is **geen permanente navigatiekeuze**. Na gebruikerstesten beoordelen we de plek
    opnieuw, samen met de navigatiegate (beslissing 2).
  - **Taken blijven vindbaar.** Plan-taken zonder datum staan in de Agenda in een inklapbare groep "Taken uit plannen"
    onder Zonder datum. Ook dit is een ontwerpkeuze om te toetsen.
  - **Meer verantwoordelijken, één status.** Een taak kan meer verantwoordelijken hebben en heeft één gedeeld vinkje. Er
    mag geen verantwoordelijke of ander taakveld stil verloren gaan. *(Voor v1 aangepast op 10 november: één
    verantwoordelijke; zie de aanvulling.)*
  - **Niet oordelen.** Geen scores, percentages of vergelijkingen per persoon (principe 9).
  - **Gedeeld binnen het huishouden** in de eerste versie, en dat staat er ook bij. Plannen gaan niet over een koppeling
    tussen huishoudens (besluit 12).
  - **Bijlagen** gebruiken de opslag van besluit 17; er komt geen tweede bestandssysteem. *(Niet in v1; zie de aanvulling.)*
  - **Demo en echt gescheiden.** In lokaal en staging is Plannen niet zichtbaar. Nagespeelde bijlagen en samenwerking
    staan als nagespeeld aangeduid. *(Vervangen op 11 november; zie de aanvulling.)*
- **Volgorde:** de demo mag vóór KG-5E licht, als uitzondering die alleen voor de demo geldt. De echte versie komt na
  KG-5E licht en na bèta 1. *(Aangepast op 10 november: de echte versie hoort in de gezinsbèta; zie de aanvulling.)*
- **Voorwaarden vóór implementatie:** de gates "Plannen" en "Meerdere verantwoordelijken" (zie de tabel met gates); geen
  worktree, code, migratie, bucket, dienst, kostenpost of uitrol zonder afzonderlijk akkoord.
- **Uitwerking:** `docs/thuisplanner-plannen.md`.
- **Aanvulling (producteigenaar, 10 en 11 november 2026):**
  - **Plannen hoort in de gezinsbèta** van Bas en Sanne, niet uitgesteld, en meteen op het echte pad (Supabase met RLS
    en de bestaande sync). De volgorde wordt: KG-5E licht (afgerond), dan de echte versie, vóór de gezinsbèta.
  - **V1: één verantwoordelijke per taak**, in de demo én online, zodat beide hetzelfde doen (één datapad, geen tweede
    takensysteem). Meer verantwoordelijken (stap C) is een latere keuze, na de gezinsbèta; de gate "Meerdere
    verantwoordelijken" geldt dan pas.
  - **V1: geen bijlagen.** De gate van besluit 17 voor plan-bijlagen geldt pas als bijlagen terugkomen.
  - **Demo en echt: één gedrag, wel een schakelaar.** Plannen is in de demo altijd zichtbaar; in lokaal en staging alleen
    met `VITE_PLANNEN=aan` in de build en migratie `20261111120000` in de database. Zonder schakelaar werkt de app
    precies zoals daarvoor. De gate "Plannen" (KG-5E licht en gate 9 voor het domein plannen) is lokaal aangetoond; de
    migratie gaat alleen met een afzonderlijk akkoord naar staging.
- **Wat niet verandert:** het Productkompas en de beslissingen 1–12 en 14–17. Bij besluit 13 verandert alleen wanneer de
  gate geldt; de inhoud van het besluit blijft staan.

### 19. Overzicht als begrensd startscherm (23 november 2026)

- **Besluit van de producteigenaar:** na de feedback van Sanne in de eerste gezinstest wordt het startscherm een compact
  overzicht van wat er in het gezin speelt, en heet het **Overzicht** in plaats van Vandaag. Wat vandaag belangrijk is,
  houdt de nadruk. Daarna volgen hoogstens 3 komende afspraken en 5 relevante open taken, een korte regel met de
  boodschappen, en alleen als het speelt de vakantie en één suggestie. Elk onderdeel linkt naar de volledige lijst.
- **Productkompas:** principe 2 ("Vandaag hoeft geen dashboard van het hele huishouden te zijn") staat hier op spanning.
  De producteigenaar kiest bewust voor een **begrensd** overzicht. De voorwaarden die de rust bewaken:
  - **Harde maxima.** 3 afspraken (afspraken van de hele dag op één eigen regel, niet meegeteld) en 5 taken. De rest
    staat achter één telregel met een link.
  - **Wat nu of dringend is, gaat voor.** De eerstvolgende afspraak van vandaag krijgt als enige de nadruk. Taken staan in
    een vaste volgorde: te laat, vandaag, de komende 7 dagen, zonder datum, later. Te laat en vandaag worden nooit
    weggedrukt door latere taken. Zijn het er meer dan 5, dan noemt de telregel de rest per groep.
  - **Leeg verdwijnt.** Een onderdeel zonder inhoud staat er niet. Er komen geen nieuwe meldingen of badges.
  - Principes 6 (aandacht) en 8 (werkelijk gebruik): dit is een hypothese die in de bèta wordt getoetst.
- **Keuzes (23 november 2026):**
  - "Bezet" (de privé-afspraak van een ander) telt mee in de 3, en toont alleen wie en wanneer.
  - Afspraken kijken 7 dagen vooruit.
  - Taken uit plannen zonder datum blijven in de Agenda ("Taken uit plannen") en staan niet op het Overzicht.
  - Binnen een groep is de volgorde alleen op datum, niet eerst "voor jou".
- **Privacy:** ongewijzigd. Privé-afspraken van anderen blijven "Bezet". Taken zijn in het model voor het hele huishouden
  zichtbaar. Het Overzicht toont niets wat de Agenda niet al toont, en het gezinsfilter van de Agenda geldt er niet.
- **Naam:** "Overzicht" in de navigatie, de paginatitel en de teksten. De interne schermnaam en het adres (`#/vandaag`)
  blijven, zodat bestaande links blijven werken.
- **Volgorde:** als vervolg op PR #55 (Vandaag en Agenda rustiger), in een eigen PR. Geen databasewijziging.
  `PRODUCT_PRINCIPLES.md` is niet aangepast.
- **Aanvulling van 27 december 2026: stijlen en indelingen** (bouwopdracht van de producteigenaar, UX-upgrade fase 2). Dit
  is het eigen besluit dat besluit 20 vroeg voor meer stijlen en andere indelingen.
  - **Vijf stijlen, elk met een eigen indeling:** Samen (Gezinshub), Helder (Dagritme), Flow (Weekplanner), Focus (Volgende
    actie) en Blokken (Tegels). Stijl, indeling, kleur en licht of donker zijn los van elkaar te kiezen, op het Overzicht
    zelf en in Persoonlijke instellingen. De keuze verandert alleen de eigen weergave en geldt voorlopig per toestel.
  - **De Lijst van besluit 19 blijft de standaard.** Niemand krijgt vanzelf een andere indeling.
  - **Bewuste uitzondering op de maxima.** Wie Dagritme, Weekplanner of Gezinshub kiest, ziet alle afspraken en taken van de
    dag of de week, ook als dat er meer zijn dan 3 en 5. Gezinshub kort een volle kaart in, Weekplanner een volle dag
    die niet open staat, met een telling. In Tegels blijven de maxima gelden; in Volgende actie staat de rest achter een tik.
  - **Wat in elke indeling blijft gelden:** een leeg of verborgen onderdeel staat er niet, "Bezet" toont alleen wie en
    wanneer, elk onderdeel linkt naar de volledige lijst, en er komen geen meldingen of badges bij. De voortgang ("2 van 5
    geregeld vandaag") is van het hele gezin samen, nooit per persoon (principe 9).
  - **Bijzondere dag.** In de vijf nieuwe indelingen staat een afspraak van vandaag die de hele dag duurt en elk jaar
    terugkomt, of die verjaardag, jarig, trouwdag, jubileum of feestdag heet, op een eigen kaart. Nooit de privé-afspraak
    van een ander. Er is geen aparte lijst met belangrijke dagen; dat blijft een eigen voorstel.
  - **Niet hierin:** blokken verplaatsen, en een schakelaar "Ons gezin / Voor mij". Beide vragen een eigen besluit.

### 20. Persoonlijke instellingen en meldingen (24–25 november 2026)

- **Besluit van de producteigenaar:** Thuisplanner blijft één gedeelde omgeving voor het huishouden, met **een rustige
  standaard en persoonlijke vrijheid**. Ieder account kiest zelf hoe Thuisplanner er voor hem uitziet en opent, en welke
  meldingen het wil. Zonder iets in te stellen werkt Thuisplanner prettig; instellingen zijn nooit een stap in de
  onboarding. De volledige personalisatie, inclusief pushmeldingen, komt **tijdens de besloten bèta**, gefaseerd en achter
  schakelaars. De bèta start op 14 december 2026 (de startdata en de volgorde staan in de roadmap), ook als nog niet
  alles klaar is.
- **Bron:** het bericht van de producteigenaar van 25 november 2026, en het bouwvoorstel van 24 november voor zover
  hieronder als besluit vastgelegd.
- **Productkompas:** principes 1, 2, 6 en 7; beslissingen 2, 4, 10, 16 en 19; de regel "Privacy volgt de situatie".
  "Een rustige standaard, met persoonlijke vrijheid" is een uitwerking van deze principes, geen nieuw principe;
  `PRODUCT_PRINCIPLES.md` verandert niet.
- **Uitgangspunten:**
  - **Alleen de eigen weergave.** Een instelling verandert nooit gedeelde gegevens, de privacy, of wat een ander ziet.
    Per account, nooit per huishouden of lid (M2). Een kind zonder account heeft geen instellingen.
  - **Verbergen is niet verwijderen.** Wat verborgen is, blijft bereikbaar via de Agenda, Boodschappen of een link.
    Geen instelling kan een scherm leeg maken; te laat en vandaag blijven zichtbaar zolang Te doen aan staat.
  - **Weinig instellingen, elk met een rustige standaard.** Alleen wat een waargenomen behoefte oplost. Wat in de bèta
    nauwelijks wordt gebruikt, kan na de bèta weer weg (principe 8).
  - **Instellingen ook vanuit de schermen.** Instellingen zijn ook bereikbaar vanuit het scherm waar ze over gaan.
  - **Links gaan voor.** Een adres met een eigen item (een link, een uitnodiging, een melding) opent dat. Wanneer het
    startscherm geldt, staat in de aanvulling van 25 november hieronder.
  - **Meldingen:** per functie en per gebeurtenis, met persoonlijke herinneringstermijnen, meldingen voor toegewezen
    taken, een dagelijkse samenvatting, stille uren, voorkeuren per account, privacy op het vergrendelscherm en geen
    dubbele of overbodige meldingen. Nooit een melding over een eigen actie. Toestemming per toestel, pas als iemand
    zelf meldingen aanzet (besluit 16).
  - **Privacy in de melding:** een privé-afspraak van een ander geeft nooit een melding; een eigen privé-afspraak toont
    geen titel; huishoudkennis, notities en plek staan nooit in een melding (besluit 14 en 16).
  - **Herstellen:** één knop zet de weergave terug naar de standaard; meldingen hebben een eigen herstelknop.
- **Het startscherm, aanvulling van 25 november 2026 (optie a):**
  - Zonder adres opent de app altijd op het startscherm.
  - Bij een **echte nieuwe start** geldt het startscherm ook als het adres een gewoon hoofdscherm is (`#/vandaag`,
    `#/agenda`, `#/boodschappen` of `#/meer`).
  - Herladen houdt het adres.
  - Een link naar een item, vakantie, plan, spullen of de instellingen, of een uitnodiging, opent altijd dat adres.
  - Het startscherm geldt hoogstens één keer per paginalading. Wisselen tussen schermen keert nooit vanzelf terug.

  Aanleiding: in de praktijk werkte het startscherm op de telefoon vrijwel nooit. Safari heropent de laatst bezochte
  pagina, en een icoon op het beginscherm bewaart het adres van het moment waarop het werd gemaakt.
- **Ook op 25 november:** de link "Agenda" op het Overzicht volgt de eigen standaardweergave. Is die Taken, dan opent
  Week.
- **Keuzes (25 november 2026):**
  - De fasering van de meldingen (herinneringen bij de start, daarna activiteit en samenvattingen, daarna verfijning) is
    de planningsrichting; waar parallel bouwen het verantwoord versnelt, mag het eerder.
  - Taken krijgen op termijn een **optioneel tijdstip en een optionele herinnering**. Een gewone taak invoeren blijft
    even eenvoudig als nu (alleen de titel is verplicht).
  - Een alleen-lezen ICS-koppeling is **geen definitieve oplossing** voor Apple Agenda. Betrouwbare
    tweerichtingssynchronisatie met Apple, Google en Outlook blijft het doel richting de publieke lancering; de bèta
    mag zonder starten.
- **Voorstel, ter beslissing** (nog niet door de producteigenaar goedgekeurd; de regie legt ze voor; uitwerking in
  `docs/thuisplanner-bijlage-personalisatie-meldingen.md` en `docs/thuisplanner-personalisatie-beta-plan.md`):
  - herinneringen aan eigen afspraken en taken en "een taak aan jou gegeven" standaard aan; meldingen over wat anderen
    doen en samenvattingen standaard uit;
  - stille uren standaard 22:00–7:00;
  - de keuze of de titel op het vergrendelscherm mag staan (standaard tijd en titel, of alleen dat er iets is);
  - "een instelling werkt meteen en zichtbaar": wie iets wijzigt, ziet het effect direct of krijgt in één zin te horen
    wanneer het geldt.
- **Nog te beslissen, wegens spanning met eerdere besluiten:** persoonlijke navigatie (beslissing 2: de navigatie wordt
  eerst aan werkelijk gebruik getoetst), het ordenen van de blokken op het Overzicht (besluit 19: wat nu of dringend is,
  gaat voor), en de ondersteuningsniveaus Rustig, Behulpzaam en Actief (M8).
- **Voorwaarden vóór implementatie:** de gate "Persoonlijke instellingen" en, voor meldingen, de gate van besluit 16
  (pushproef op de testtelefoons, gate 9 voor het domein "meldingen"); geen migratie, geheim (VAPID), registratie,
  kostenpost of uitrol zonder afzonderlijk akkoord.
- **Uitwerking:** `docs/thuisplanner-besluit20-bouwvoorstel.md`, `docs/thuisplanner-personalisatie-beta-plan.md` en
  `docs/thuisplanner-bijlage-personalisatie-meldingen.md` (bijlagen; de planning staat in de roadmap).
- **Wat verandert:** besluit 16 wordt verruimd (meer soorten meldingen, tijdens de bèta).
  **Wat niet verandert:** het Productkompas, de besluiten 1–15 en 17–19, en de maxima van het Overzicht (besluit 19).
- **Aanvulling van 3 december 2026: pushmeldingen** (besluit van de producteigenaar via het regiebord; uitwerking in
  `docs/thuisplanner-pushmeldingen-ontwerp.md`, dat voor de meldingen het technisch ontwerp van het bèta-plan vervangt):
  - **Vijf soorten**, alle vijf standaard aan:
    - agenda-afspraken (30 minuten vooraf; hele dag om 08:00);
    - openstaande taken aan jou (één bundel om 08:00, alleen als er iets is);
    - een taak aan jou gegeven;
    - verjaardagen en belangrijke dagen (op de dag om 08:00);
    - vakanties (de avond voor vertrek).
    
    Activiteit en samenvattingen horen er niet bij.
  - **Vergrendelscherm:** standaard **zonder titels of namen** ("Afspraak om 15:30"). Titel en naam staan er alleen na
    een expliciete keuze, gevraagd wanneer iemand meldingen aanzet. Dit vervangt het voorstel "standaard tijd en
    titel" hierboven.
  - **Verjaardagen en belangrijke dagen** zijn jaarlijks terugkerende afspraken voor de hele dag. Ze geven alleen deze
    melding, nooit ook een gewone afspraakherinnering.
  - **Afwijken per afspraak of taak** is persoonlijk en verandert niets voor anderen. De tabel ervoor komt in de
    eerste meldingenmigratie.
  - **Stille uren** (22:00–7:00): een herinnering voor een afspraak die zelf in de stille uren valt, komt toch. Er is
    geen aparte schakelaar.
  - **Planning A:**
    - lokaal bouwen vóór 14 december, zonder staging of bèta;
    - intern bij Bas en Sanne vanaf ±17 december;
    - gezinnen op 11 januari 2027;
    - afwijken per item op 18 januari 2027.
    
    Dit vervangt "B1 14 december" uit de bijlage.
  - De voorwaarden blijven gelden: de gate van besluit 16 (pushproef, gate 9 "meldingen") en de gate "Persoonlijke
    instellingen", elk vóór de migratie op staging. Elke migratie, functie, geheim, Pages-variabele en uitrol vraagt
    een afzonderlijk akkoord.
- **Aanvulling van 27 december 2026: uiterlijk.** Ieder account kiest zelf een kleur (Groen, Bordeaux of Blauw) en licht,
  donker of "volgt je toestel". Groen en "volgt je toestel" blijven de standaard. De keuze verandert alleen de eigen
  weergave, en geldt voorlopig per toestel. De kleuren van gezinsleden en van waarschuwingen veranderen niet mee. Meer
  stijlen, andere indelingen en het verplaatsen van blokken vallen hier niet onder en vragen een eigen besluit.

### 21. Masterplan 2027: uitvoeringsplan (13 december 2026)

- **Besluit van de producteigenaar:** het "Thuisplanner Masterplan 2027" (versie 1.0) is de centrale productstrategie.
  Het beschrijft de volledige ambitie, maar is geen opdracht om alles direct te starten: toekomstig werk heeft een
  startvoorwaarde. Op 13 december nam de producteigenaar alle adviezen B1–B8 van het uitvoeringsplan over
  ("Uitvoeringsplan: ik neem alle adviezen B1–B8 over.", via het regiebord). Uitwerking:
  `docs/thuisplanner-masterplan-2027-uitvoeringsplan.md`.
- **Productkompas:** principes 2, 5, 6, 8 en 9; beslissingen 1, 2, 13, 14, 17, 19 en 20; de besluiten van 25 november
  over de agendakoppelingen en de lanceringsplanning (roadmap).
- **Keuzes:**

  | # | Besluit |
  | --- | --- |
  | B1 | `PRODUCT_PRINCIPLES.md` blijft leidend. De productprincipes in het masterplan (§3) gelden als werkregels daarbinnen. "Geen ongevraagde beslissingen" betekent "niet zonder eerder gegeven toestemming": beslissing 1 en principe 5 blijven staan. Thuisplanner mag signaleren dat iets geen verantwoordelijke heeft, maar vergelijkt of herverdeelt niet tussen personen (principe 9). |
  | B2 | (a) Navigatie en de volgorde van onderdelen pas na de toets aan werkelijk gebruik (beslissing 2). (b) De slimme invoer (TP-05) wordt geen nieuwe hoofdmodule; de ingang is de + en het deelmenu, en AI pas na de gate van besluit 13. (c) Offline blijft "bewust later". (d) Het iPhone-onderzoek (TP-06) blijft binnen het besluit van 25 november (PWA met een hybride schil); een andere architectuur alleen als advies, met een nieuw besluit. |
  | B3 | Tweerichting met Apple, Google en Outlook blijft een eis voor de publieke lancering. De volgorde uit het masterplan (eerst uitnodigingen en .ics) geldt voor de bètafase. Fase A van de agendakoppelingen begint op 4 januari 2027 in plaats van 16 december 2026. |
  | B4 | De streefdatum "begin juni 2027" voor de publieke lancering vervalt, omdat de KvK geparkeerd is (B-l5). De lancering volgt na de productvalidatie, met een herbeoordeling rond 1 februari 2027. |
  | B5 | Volgorde tot 11 januari 2027: TP-10/11, dan TP-01, dan het onderzoek (TP-02, 03, 05, 06 en 13), dan TP-12. Hoogstens vijf actieve sessies naast de regie, en geen nieuwe starts van 24 december tot en met 3 januari. |
  | B6 | Voor de besloten, gratis bèta volstaan de voorlopige juridische toets (beslispakket #104 §9b) en het KvK-onderzoek van TP-13. Een deskundige toets, met een eigen kostenakkoord, volgt vóór de publieke lancering. |
  | B7 | Claude voert het onderzoek uit. ChatGPT leest alleen mee als de producteigenaar een stuk zelf aanbiedt. |
  | B8 | De zichtbaarheid van het regiebord wordt beperkt. De producteigenaar wijzigt de deelinstelling zelf. |

- **Wat niet verandert:** het Productkompas, de beslissingen 1–20, alle gates, en de regel dat elke commit, merge,
  migratie, uitrol, kostenpost en elk gezin een afzonderlijk akkoord vraagt.

### 22. Centrale notities (13 december 2026)

- **Besluit van de producteigenaar:** notities bouwen, stap A en B samen (NT1–NT9 van
  `docs/thuisplanner-notities-voorstel.md`). Eén notitie is een titel, vrije tekst en een afvinklijst; te koppelen aan
  Boodschappen, een vakantie of een plan als weergave van dezelfde notitie, nooit een kopie.
- **Aanleiding:** Sanne wil bijhouden welke onderdelen van een kerstdorpactie er al zijn.
- **Productkompas:** principes 1, 2, 3, 6, 7 en 8; "Privacy volgt de situatie", "Fouten moeten goedkoop zijn" en
  "Integreren vóór nabouwen". De toets staat in het voorstel §5.1.
- **Keuzes:**

  | # | Besluit |
  | --- | --- |
  | NT3 | Vastpinnen is persoonlijk |
  | NT4 | Het notitieveld van een vakantie blijft naast de centrale notities; overnemen is later een eigen stap |
  | NT5 | De notitievelden bij afspraak, plan, spul en taak blijven gewone velden |
  | NT6 | Geen knop "Zet op boodschappen" in versie 1 |
  | NT7 | Verwijderde notities worden na 30 dagen definitief gewist |
  | NT8 | Een nieuwe notitie is standaard gedeeld, met de keuze altijd in beeld |
  | NT9 | Stap A en B samen bouwen en samen uitrollen |

- **Grenzen:** een regel is geen taak en geen boodschap (geen datum, persoon of herinnering; nergens anders zichtbaar).
  Niets op het Overzicht (besluit 19), geen meldingen (besluiten 16 en 20), notities gaan nooit naar AI, geen mappen,
  labels, opmaak of bijlagen (besluit 17), en ze gaan niet over een koppeling tussen huishoudens (besluit 12). Een naam
  in een notitie maakt niemand lid (beslissing 6). Notities vervangen huishoudkennis en contacten niet (besluit 14).
- **Planning:** het eerdere besluit noemde januari 2027, na taakstatus T2. Op 13 december vroeg de producteigenaar "zsm
  bouwen": het **bouwen** is vervroegd, lokaal en achter `VITE_NOTITIES`. **Een uitrol is daarmee niet goedgekeurd** en
  mag de besloten bèta niet in gevaar brengen.
- **Bekende spanning:** de telefoon heeft al een notitie-app; de meerwaarde zit in de koppelingen en het huishouden en
  is een hypothese (principe 8). Te toetsen met gebruik bij Sanne.
- **Voorwaarden vóór implementatie:** de gate "notities" hierboven; geen migratie op staging of de bèta, geen commit,
  push of uitrol zonder afzonderlijk akkoord.
