# Masterplan 2027: geïntegreerd uitvoeringsplan (besloten, 13 december 2026)

**Besloten op 13 december 2026.** De producteigenaar nam alle adviezen B1–B8 over ("Uitvoeringsplan: ik neem alle
adviezen B1–B8 over.", via het regiebord, 13 december 2026 14:43). Het besluit staat als besluit 21 in
`docs/productkompas-beslissingen.md`. `PRODUCT_PRINCIPLES.md` en de gates veranderen niet. Het besluit geldt voor de
productkeuzes, niet als akkoord voor een commit, merge, uitrol of databasewijziging; die houden elk een eigen akkoord.
B8 (de zichtbaarheid van het regiebord) voert Bas zelf uit.

- **Bron:** "Thuisplanner Masterplan 2027" versie 1.0 van Bas (13 december 2026, regiebord `inbox/imxljaxpredhkso`).
  Daarnaast zijn de aanvullingen van dezelfde ochtend verwerkt:
  - akkoord op het masterplan als strategie;
  - prioritering per fase: het masterplan beschrijft de ambitie en is geen opdracht om alles direct te starten;
  - de KvK valt onder TP-13;
  - de assistenten Lynn en Loïs vallen onder TP-12.
- **Getoetst aan**, in de verplichte volgorde:
  1. `PRODUCT_PRINCIPLES.md`;
  2. de besluiten 1–20 en de gates;
  3. `docs/roadmap.md` op `thuisplanner-staging` (74a9391);
  4. de open PR's #96, #99, #100, #102, #103, #104 en #105;
  5. de pakketten en wacht-items op het regiebord;
  6. de lopende sessies.
- **Leeswijzer:** §1 noemt de botsingen, §2 zet alles naast elkaar, §3 werkt de pakketten uit, §4 geeft de volgorde
  en §5 bundelt de beslissingen voor Bas.

Week 1 is de week van maandag 14 december 2026. Alle data zijn streefdata: kwaliteit, privacy en veiligheid gaan voor
(roadmap, Releaseplanning). Volgens de afspraak "af = live" is een pakket pas af als het aantoonbaar werkt in de
omgeving van het gezin: tot de verhuizing is dat staging, daarna `app.mijnthuisplanner.nl`.

## 1. Botsingen met het Productkompas, de besluiten en de roadmap

Het masterplan heeft een eigen lijst van tien productprincipes (§3). `PRODUCT_PRINCIPLES.md` blijft leidend en wordt
niet aangepast zonder uitdrukkelijke opdracht. De lijst in het masterplan past grotendeels binnen het kompas. Op de
punten hieronder wringt het. Elk punt staat als keuze in §5.

| # | Masterplan | Kompas, besluit of roadmap | Ernst | Voorstel |
| --- | --- | --- | --- | --- |
| C1 | §3 principe 8 en TP-08: "slimme ondersteuning zonder ongevraagde beslissingen"; de assistent maakt "geen ongevraagde afspraken of taakwijzigingen" | Principe 5 en besluit 1: na voldoende zekerheid en toestemming mag Thuisplanner zelfstandig handelen, zichtbaar en terug te draaien | Middel: het masterplan is strenger en zou principe 5 inperken | Lees "ongevraagd" als "zonder eerder gegeven toestemming". Besluit 1 blijft staan (B1) |
| C2 | Pijler B en TP-08: "taakverdeling", "verantwoordelijkheden per gezinslid", "signalering van ontbrekende verantwoordelijkheden" | Principe 9: Thuisplanner oordeelt niet over de verdeling. Besluit 18: geen scores of vergelijkingen per persoon | Middel | Signaleren dat iets geen verantwoordelijke heeft, mag. Vergelijken of herverdelen tussen personen niet (B1) |
| C3 | TP-07: tweerichtingssync "indien aantoonbaar nodig", prioriteit P2 | Roadmap, besluit van 25 november: tweerichting met Apple, Google en Outlook is een **eis voor de publieke lancering**. Een alleen-lezen ICS is geen eindoplossing (besluit 20, keuzes van 25 november) | **Hoog** | Tweerichting blijft een eis voor de lancering. De volgorde uit het masterplan geldt voor de bètafase (B3) |
| C4 | TP-13 en fase 6: commercieel pas na productvalidatie; KvK geparkeerd (13 december) | Scenario 2 (25 november): lancering begin juni 2027, en **KvK en D-U-N-S vóór half december**. Volgens besluit B-l5 schuift elke week later de lancering een week op | **Hoog** | De streefdatum begin juni loslaten en rond 1 februari opnieuw beoordelen (B4) |
| C5 | Pijler E en TP-06: offline gebruik; "alternatieve native architecturen" onderzoeken | Roadmap: offline is "bewust later" en V1 werkt online eerst. Besluit van 25 november: de PWA blijft de basis, met een hybride schil (Capacitor) en geen aparte native codebases | Middel | Offline blijft later. TP-06 onderzoekt binnen het besluit van 25 november; een andere architectuur alleen als advies, met een nieuw besluit (B2) |
| C6 | TP-04 en fase 4: "navigatie vereenvoudigen"; TP-09: "volgorde van onderdelen" en "inhoud overzichtsscherm" per persoon | Gate van beslissing 2: de navigatie wordt eerst getoetst aan werkelijk gebruik. Besluit 19: harde maxima en "wat nu of dringend is, gaat voor". Besluit 20: persoonlijke navigatie en het ordenen van de blokken zijn nog niet besloten | Middel | Ontwerpen mag. Bouwen pas na de toets aan gebruik door de bètagezinnen (B2) |
| C7 | TP-05: "Slimme Thuisplanner Inbox" met e-mail, WhatsApp, foto's en documenten | Roadmap: de centrale + is de ingang voor nieuwe invoer, en "Toevoegen (inbox)" wordt "Nog uitzoeken" achter de + (3.4). De gates van besluit 13 (AVG-beoordeling van de verwerker, kwaliteitsproef, kostenplafond) en besluit 14 (huishoudkennis nooit naar een externe AI). Besluit 17: herkenning in stappen | Middel | Geen nieuwe hoofdmodule. De ingang is de + plus het deelmenu. Eerst herkenning zonder AI, AI pas na de gate (B2) |
| C8 | TP-08 en TP-09: dagstart en dagelijkse samenvatting | Besluit 20 (aanvulling 3 december): samenvattingen horen niet bij de eerste meldingen. Beslissing 10: de vanzelf openende briefing staat ter herbeoordeling. Principe 6 | Laag | De dagstart wordt een vorm van het Overzicht (besluit 19). Een melding pas na een eigen besluit over meldingssoorten |
| C9 | §4: "de eigen overstap niet langer als open mijlpaal rapporteren" | De roadmap noemt mijlpaal 1 en 1b nog als streefperiode. Het beslispakket #104 noemt de **verhuizing van staging naar de bèta** nog open | Laag: wordt verduidelijkt | Mijlpaal 1 heet voortaan "bereikt". De verhuizing van de omgeving is een andere stap en blijft open (K1 in #104) |
| C10 | §21: succesindicatoren zoals "afspraak binnen 10 seconden" en "actief na 30 dagen" | AGENTS.md en het privacybeleid: geen persoonsgegevens in analytics | Laag | Meten in begeleide gebruikerstests en met tellingen per huishouden zonder inhoud, niet met een trackingdienst |

**Geen botsing**, wel aandachtspunten:
- **Concurrentieonderzoek (TP-02).** Principe 8 zegt dat niet "wat concurrenten aanbieden" de prioriteit bepaalt.
  Het onderzoek levert daarom kansen op, geen werklijst. Het masterplan zegt hetzelfde: "alleen wat aantoonbaar waarde
  toevoegt".
- **Lynn en Loïs (TP-12).** Dit zijn assistenten in het regiebord, niet in de app. Ze raken het product niet.

## 2. Werkpakketten naast bestaand werk (dubbel werk voorkomen)

| TP | Bestaat al | Lopend of wachtend | Dubbel werk voorkomen door |
| --- | --- | --- | --- |
| TP-01 | Bordpunten met een TP-01-koppeling: robuuste tests en het Access-token voor de rooktest (beide geparkeerd), "geen 'niets gepland' bij laadfout" (open), en het sessiebehoud op de iPhone (P1, 8-dagenproef N6) | Kaart "Boodschappen" in de regiechat, nog niet gestart | De laadfout meenemen in TP-01 (dezelfde laag: sync en foutafhandeling). Het sessiebehoud blijft bij de bèta-integrator (gate V11) |
| TP-02 | Agenda-onderzoek van 25 november (koppelingen, niet de UX) | Sessie [UX 2.0: concurrentieonderzoek + agenda-prototypes](#local_d2d69dc9-f248-4aca-96c8-cc2d83742188) | Eén sessie doet TP-02 en TP-03 |
| TP-03 | Agenda stap 0–4 live; pakket 1–4 "Vandaag en Agenda rustiger" (#55 en #56); Agenda-stap 5–7 gepland (mijlpaal 2c); Belangrijke dagen O1–O9 (geparkeerd, gekoppeld aan TP-03) | Dezelfde sessie | Agenda-stap 5–7 opgaan in de gekozen variant. O1–O9 beslissen samen met de keuze van de variant |
| TP-04 | Besluit 19 (Overzicht), besluit 20, Notities NT1–NT9 (geparkeerd onder TP-04), taakstatus P8 (lokaal begonnen) | De audit valt onder de kaart "UX 2.0". De sessie richt zich nu op TP-02 en TP-03 | De audit pas na TP-02. Notities en taakstatus worden bouwstenen van UX 2.0, geen losse sporen |
| TP-05 | Besluit 13 (kwaliteitsproef: concept `docs/thuisplanner-ai-kwaliteitsproef.md`), besluit 17 (herkenning van documenten), de centrale + | Onderzoeksdeel in de sessie [Onderzoek native iPhone-integratie en slimme invoer](#local_9d4da3f8-f6de-4e36-9a5b-39c3700f681f) | Eén onderzoek voor TP-05 en TP-06 |
| TP-06 | Besluiten van 25 november (Capacitor, EventKit, TestFlight); de PWA-basis (#57) en de pushproef | Dezelfde sessie | Het advies bouwt voort op de notities in de regiemap (`iphone-app-eventkit-voorstel.md`, `app-architectuur-en-agendakoppelingen.md`) en herhaalt ze niet |
| TP-07 | Sporen S0–S6, besluiten B-p1 t/m B-p8 en B-l1 t/m B-l6; #50 (A1-herhaalcontract, concept) | Fase A gepland op 16 december (één sessie, lokaal); het Google-project is geparkeerd | Zie B3: fase A na de verhuizing, samen met TP-03 (herhalende afspraken) |
| TP-08 | Pushmeldingen fase 1: #99 (1a, database), #96 (1b, stuur-meldingen), #98 gemerged (1c, app); Evenementen V1 (#103); Plannen (besluit 18); paklijstcategorieën P7.1–P7.4 (voorstel); herhalende taken (besluit 15, **nog niet gebouwd**: alleen afspraken hebben herhaling) | Push en Evenementen lopen. De rest is gepland | Herinneringen = de pushmeldingen. Templates = sjablonen voor slimme projecten in Plannen (besluit 13 en 18). Slim categoriseren = P7.2 |
| TP-09 | Besluit 20; #60 live (startscherm en standaardweergave); vier personalisatievoorstellen (geparkeerd) | Volgt op de pushmeldingen | Geen nieuw spoor: uitbreiden binnen besluit 20 |
| TP-10 | V1–V11, E-1 t/m E-11 (#104 §9), het draaiboek (#100), het beslispakket K1–K5 | [Bèta-integrator](#local_0ea3ecb3-f521-414f-95a6-03ac6f556a4a) | Ongewijzigd: de bèta-integrator houdt de regie |
| TP-11 | P3 (risico's), P4 (verwijderen en AVG), P5 (scheidingsscript), P6 (privacyverklaring); E-1 (leemte `account_preferences`) | Bèta-integrator | Idem |
| TP-12 | Regiebord v26; #105 (terugkerende vragen, "Later"); #102 (regressietest); de waakhond | Sessies [Regiebord vernieuwen](#local_cc83d4bb-0c69-4fea-9db3-bc5c0279cf92) en [Lynn & Loïs](#local_fb8e04cb-61e2-41fc-be64-704fb2d6487c) | Lynn en Loïs bouwen op de v2-pagina, niet op een eigen pagina |
| TP-13 | De wacht-items KvK, D-U-N-S, Google-project en bedrijfsgegevens (geparkeerd); de website (live sinds 28 oktober) | Sessie [TP-13: KvK, rechtsvorm](#local_89873553-b381-4a6e-8e39-1162019a050d) (alleen onderzoek) | De rest van TP-13 blijft geparkeerd tot de productvalidatie |

**Open PR's: plaats in het plan**

| PR | Inhoud | TP | Stand 13 december | Volgende stap |
| --- | --- | --- | --- | --- |
| #104 | Beslispakket voor de verhuizing en de externe bèta (docs) | TP-10/11 | Draft, CI groen | K1–K5 door Bas, daarna de merge door Bas |
| #100 | Draaiboek voor de bèta-omgeving (docs) | TP-10/11 | Draft, CI groen | Merge door Bas, samen met #104 |
| #99 | Pushmeldingen 1a (migratie 20261203120000) | TP-08/09, nodig voor de gezinnen op 11 januari | Ready, alleen `migraties-online` rood. Dat is terecht: de migratie staat nog niet online | Na de verhuizing (K3): online zetten, met een eigen akkoord |
| #96 | Pushmeldingen 1b (Edge Function) | TP-08/09 | Draft, CI groen | Na #99 en de integratie (1d) |
| #103 | Evenementen V1 (migratie 20261211120000) | TP-08 (pijler A: evenementen) | Draft. `migraties-online` rood (terecht), integratietests liepen nog | Na de verhuizing (K3), of eerder bij K3 B |
| #105 | Regiebord: beantwoorde vragen, "Later" | TP-12 | Draft, CI groen | Akkoord van Bas voor de P1-fix |
| #102 | Regiebord-regressietest | TP-12 | Draft, CI groen | Merge door Bas (klein) |

## 3. Werkpakketten

Status: **loopt**, **wacht** (op een kaart, een besluit of een ander pakket), **gepland** of **geparkeerd** (met een
startvoorwaarde).

### TP-01 Stabiliteit en betrouwbaarheid (P1)

- **Status:** wacht. Bas moet de kaart "Boodschappen" starten. Oorzaak van de bug nog onbekend.
- **Uitvoerder:** een nieuwe Claude-sessie (kaart "Boodschappen"); review door Codex, want de wijziging raakt de sync.
- **Afhankelijkheden:** geen voor het onderzoek. Een herstel zonder migratie kan vóór de verhuizing naar staging. Een
  herstel met migratie volgt K3: pas na de verhuizing.
- **Acceptatiecriteria** (masterplan §6, aangevuld):
  - een geautomatiseerde test die de terugval van een afgevinkt product reproduceert en na het herstel slaagt;
  - twee clients die tegelijk afvinken, zonder gegevensverlies (een tegenproef in de bestaande sync-tests);
  - een mislukte wijziging geeft een begrijpelijke melding;
  - bij een laadfout toont het Overzicht "kan nu niet laden" in plaats van "niets gepland" (bordpunt van 30 november);
  - de Codex-review is zonder openstaande P1-bevindingen;
  - de bestaande tests blijven groen;
  - op de telefoon van Bas en Sanne aantoonbaar verholpen.
- **Oplevering:**
  - de oorzaak en een Draft PR **wo 16 december**;
  - op staging **do 17 december** (merge na het akkoord van Bas), zodat het herstel meegaat met de verhuizing;
  - live in de bèta-omgeving vanaf de verhuizing (21 december of 4 januari).
- **Daarna, binnen TP-01:** de geparkeerde punten "tests robuuster maken" en het Access-token voor de rooktest, na de
  verhuizing.

### TP-02 Concurrentieonderzoek (P1)

- **Status:** loopt in de sessie UX 2.0.
- **Uitvoerder:** Claude. ChatGPT als tweede lezer alleen als Bas dat zelf via het bord inbrengt (B7).
- **Afhankelijkheden:** geen.
- **Acceptatiecriteria** (masterplan §7):
  - de 15 apps, met bronnen en de datum van de bron;
  - per app de sterke en zwakke punten op de twaalf aspecten;
  - een geprioriteerde lijst van kansen, getoetst aan de Productkompas-toets (roadmap): niet "wat zij hebben", maar wat
    het huishouden werk bespaart;
  - schermafdrukken alleen als verwijzing of eigen weergave, niet overgenomen uit de app-winkels.
- **Oplevering:** het rapport **vr 18 december**.
- **Aanvulling 15 december 2026:** FamilyWall is als commerciële maatstaf per functie naast Thuisplanner gezet in
  `docs/thuisplanner-familywall-benchmark.md`. De matrix op basis van bronnen en code is klaar. De praktijktest doet Bas
  met de hand, omdat de voorwaarden geautomatiseerd testen verbieden. De keuzes F1–F3 liggen open.

### TP-03 Agenda 2.0 (P1)

- **Status:** loopt, in dezelfde sessie, na TP-02.
- **Uitvoerder:** Claude (ontwerp en prototypes). Productreview door Bas en Sanne; ChatGPT optioneel (B7).
- **Afhankelijkheden:** TP-02. Besluit 19 (Overzicht) en besluit 20 (persoonlijke standaardweergave) zijn het kader.
  De keuze over Belangrijke dagen (O1–O9) valt samen met de keuze van de variant.
- **Acceptatiecriteria** (masterplan §8):
  - drie interactieve prototypes A, B en C, met dezelfde fictieve gezinsgegevens;
  - te testen op de iPhone, alleen in de demomodus, en niet op staging of de bèta;
  - de bestaande functies blijven behouden;
  - een vergelijkingsblad waarmee Bas en Sanne kiezen;
  - geen livewijziging vóór het besluit.
- **Oplevering:**
  - de prototypes **di 22 december**, zodat Bas en Sanne ze in de kerstvakantie kunnen proberen;
  - de keuze van de variant **vr 8 januari**;
  - de bouw van de gekozen variant januari–februari 2027 (fase 4). Agenda-stap 5–7 gaat daarin op.

### TP-04 Volledige UX 2.0 (P1/P2)

- **Status:** wacht op TP-02. De audit valt onder de kaart "UX 2.0".
- **Uitvoerder:** Claude (audit en ontwerp); acceptatie door Sanne.
- **Afhankelijkheden:** TP-02. Voor navigatiewijzigingen de gate van beslissing 2: eerst gegevens over werkelijk gebruik
  uit de bèta. Notities (NT1–NT9) en taakstatus (P8) zijn bouwstenen.
- **Acceptatiecriteria** (masterplan §9):
  - een audit met schermafdrukken van alle schermen op de iPhone-breedte;
  - een geprioriteerde verbeterlijst, met per punt het principe dat het raakt;
  - voor-en-na-ontwerpen;
  - een kort gebruikersonderzoek met Bas en Sanne;
  - geen verlies van gegevens of functies (regel "Niets verdwijnt");
  - navigatiewijzigingen pas na de toets aan gebruik.
- **Oplevering:**
  - de audit **vr 8 januari**;
  - de voor-en-na-ontwerpen **vr 22 januari**;
  - de realisatie februari–maart 2027, in kleine PR's, na de feedback van de eerste externe gezinnen.

### TP-05 Slimme Thuisplanner Inbox (P1 onderzoek, P2 realisatie)

- **Status:** het onderzoek loopt, in de sessie Native iPhone.
- **Uitvoerder:** Claude (onderzoek en later de bouw); Codex-review.
- **Afhankelijkheden:**
  - TP-06 voor het deelmenu;
  - de gates van besluit 13 (AVG-beoordeling van de verwerker, kwaliteitsproef, kostenplafond, opt-in) vóór de eerste
    AI-aanvraag;
  - besluit 14: kennis en contacten nooit naar een externe AI;
  - besluit 17: herkenning in stappen;
  - TP-07 stap 1 (uitnodigingen importeren) overlapt en wordt één bouwstap.
- **Acceptatiecriteria** (masterplan §10):
  - elk voorstel is te controleren en aan te passen, en onzekerheid is zichtbaar;
  - geen dubbele afspraken: een herkende afspraak wordt vergeleken met wat er al staat;
  - er gaat niets naar een externe dienst zonder de gate van besluit 13;
  - de broninhoud (mail of foto) wordt niet bewaard, tenzij nodig en toegestaan;
  - de ingang is de + en het deelmenu, geen nieuwe hoofdmodule (C7).
- **Oplevering:**
  - het onderzoek en een stappenplan **di 22 december**, samen met TP-06;
  - stap 1 zonder AI (tekst of .ics via de + en het deelmenu) februari 2027;
  - stap 2 met AI na de kwaliteitsproef, op zijn vroegst maart 2027.

### TP-06 Native iPhone-integratie (P1 onderzoek)

- **Status:** loopt, in de sessie Native iPhone.
- **Uitvoerder:** Claude; Codex-review van het advies.
- **Afhankelijkheden:**
  - het besluit van 25 november (PWA plus Capacitor);
  - het Apple Developer-account (€99 per jaar), dat aan B-p2 hangt (de KvK, nu geparkeerd). Een account als
    natuurlijk persoon kan ook; dat is een keuze voor Bas, die in het advies wordt uitgewerkt.
- **Acceptatiecriteria** (masterplan §11):
  - het architectuuradvies vergelijkt de opties op haalbaarheid, kosten, onderhoud en migratiepad, met de grenzen van
    iOS die zijn aangetoond, niet aangenomen (Apple Mail kan bijvoorbeeld niet de standaard-agenda-app vervangen);
  - een proof of concept alleen lokaal, zonder account of kosten, en alleen als dat verantwoord is;
  - geen architectuurwijziging zonder besluit.
- **Oplevering:** het advies **di 22 december**; een besluit door Bas begin januari.

### TP-07 Externe agendakoppelingen (P2)

- **Status:** gepland. Fase A start volgens de roadmap op 16 december. Het Google-project is geparkeerd (KvK), dus het
  Google-prototype in de kerstweek kan niet doorgaan.
- **Uitvoerder:** Claude (één sessie, lokaal); Codex-review op elke agenda-PR (B-l6).
- **Afhankelijkheden:**
  - de verhuizing en V1 (S3: A2 en A3 als bèta-update);
  - het Google-project en de KvK (S0);
  - TP-03 voor de weergave van herhalende afspraken;
  - B3 en B4 hieronder.
- **Acceptatiecriteria:**
  - de randvoorwaarden uit masterplan §12;
  - de eisen uit de roadmap: één motor, gate 9 voor het domein "agendakoppelingen", privé = "Bezet", geen
    iCloud-wachtwoord, en de meetbare norm B-p1.
- **Oplevering (voorstel B3):**
  - fase A (A1-contract #50, lokaal) vanaf **ma 4 januari** in plaats van 16 december;
  - .ics- en uitnodigingsimport samen met TP-05 stap 1 (februari);
  - S1–S6 volgens de roadmap, met een nieuwe datum na B4.

### TP-08 Digitale gezinsassistent (P2/P3)

- **Status:** deels lopend, onder een andere naam:
  - pushmeldingen fase 1 (#99, #96; planning A: intern ±17 december, gezinnen 11 januari);
  - Evenementen V1 (#103).

  De rest is gepland.
- **Uitvoerder:** Claude (ontwerp en bouw), Codex-review; Bas en Sanne testen.
- **Afhankelijkheden:**
  - een betrouwbare basis (TP-01) en privacy (TP-11);
  - herhalende taken (besluit 15, nog niet gebouwd) vóór "terugkerende huishoudelijke taken";
  - templates via Plannen en slimme projecten (besluit 13 en 18; AI pas na de gate);
  - slim categoriseren via P7.2;
  - principe 9 (C2).
- **Acceptatiecriteria** (masterplan §13):
  - de assistent stelt voor; zelfstandig handelen alleen na eerder gegeven toestemming, zichtbaar en terug te draaien
    (C1);
  - meldingen alleen binnen besluit 20 (soorten, stille uren, vergrendelscherm);
  - geen vergelijking per persoon;
  - de centrale + herkent "om de week" en meer weekdagen bij taken, zoals besluit 15 al vraagt. Nu wordt "om de week" één losse
    taak en blijft van twee weekdagen alleen de eerste over (gemeten in de demo, 15 december 2026; `docs/thuisplanner-familywall-benchmark.md`). Voor afspraken hoort dit bij
    TP-07 fase A (#50).
- **Oplevering:**
  - pushmeldingen bij de gezinnen **11 januari** (planning A);
  - herhalende taken als eerstvolgende bouwstap na de verhuizing, januari 2027 (met een eigen migratie en gate 9);
  - het ontwerp van dagstart, signalering en templates maart 2027;
  - de bouw in fase 5, op basis van de feedback uit de bèta.

### TP-09 Persoonlijke gebruikservaring (P2)

- **Status:** deels live (#60: startscherm en standaardweergave). De vier personalisatievoorstellen zijn geparkeerd tot
  push 1a en 1b klaar zijn.
- **Uitvoerder:** Claude.
- **Afhankelijkheden:**
  - besluit 20, en de gate "Persoonlijke instellingen" voor elke nieuwe sleutel;
  - TP-03 en TP-04 voor de weergave;
  - de gate van beslissing 2 en besluit 19 voor de volgorde van onderdelen (C6);
  - co-ouderschap blijft bewust later (besluit 12).
- **Acceptatiecriteria:**
  - een instelling verandert nooit wat een ander ziet (besluit 20);
  - verbergen is niet verwijderen;
  - elke nieuwe sleutel heeft RLS-tegenproeven.
- **Oplevering:**
  - de meldingenvoorkeuren met de pushmeldingen (**11 januari**). De vier voorstellen moeten daarvoor door Bas
    beslist zijn, uiterlijk **4 januari**;
  - de weergave-instellingen na de keuze van de Agenda-variant (februari 2027).

### TP-10 Externe gezinsbèta (P1 voorbereiding)

- **Status:** loopt bij de bèta-integrator (#104, #100). Het eigen gezin gebruikt Thuisplanner dagelijks (mijlpaal 1
  bereikt). Open zijn de verhuizing naar de bèta-omgeving en de externe gezinnen.
- **Uitvoerder:** de bèta-integrator (Claude); Bas voor de akkoorden en de dashboardstappen.
- **Afhankelijkheden:**
  - TP-01 (geen bekende gegevensbug bij externe gezinnen);
  - TP-11;
  - de blokkades B-1 (Pro en het bètaproject, uiterlijk di 15 december), B-2 (G3/G4, uiterlijk wo 16 december), B-3 (O6
    schriftelijk) en B-4 (de uitslag van de 8-dagenproef).
- **Acceptatiecriteria:**
  - V1–V11 voor de verhuizing;
  - E-1 t/m E-11 (#104 §9b) vóór het tweede gezin;
  - de vrijgavevoorwaarden van masterplan §15, met als laatste stap het uitdrukkelijke akkoord van Bas per gezin.
- **Oplevering:**
  - de verhuizing **ma 21 december** (go/no-go vr 18 december), anders 4 januari;
  - de eerste externe gezinnen **ma 11 januari** (bij een verhuizing op 4 januari: 18 januari);
  - de overige gezinnen gespreid na een week zonder ernstige fouten.

### TP-11 Privacy en operationele betrouwbaarheid (P1)

- **Status:** loopt bij de bèta-integrator.
  - Staging: RLS op alle 20 tabellen.
  - Open:
    - E-1 (het scheidingsscript mist `account_preferences`);
    - Pro en de back-ups;
    - de verwerkersovereenkomsten;
    - O6;
    - de privacyverklaring;
    - E-10 (incidentprocedure);
    - E-11 (herstelproef).
- **Uitvoerder:** de bèta-integrator; Codex-review op beveiliging en privacy; Bas voor de verwerkersovereenkomsten, O6
  en de privacyverklaring.
- **Afhankelijkheden:** Pro (B-1). De TP-13-toets of de KvK nodig is voor de privacyverklaring; volgens de voorlopige
  toets niet (#104 §9b).
- **Acceptatiecriteria:**
  - E-1, E-2, E-4a, E-4b, E-6, E-9, E-10 en E-11 aantoonbaar;
  - voor elke nieuwe migratie opnieuw het scheidingsscript (E-2);
  - een deskundige juridische toets vóór de publieke lancering, niet vóór de besloten bèta (B6).
- **Oplevering:** E-1 als Draft PR **di 15 december**; de rest **vóór 11 januari**, in de bundels van het draaiboek.
- **Aandachtspunt:** het regiebord-artefact staat op "public" (iedereen met de link). Op het bord staan namen van
  gezinsleden en interne verwijzingen. Zie B8.

### TP-12 Regiebord en AI-samenwerking (P1)

- **Status:** loopt.
  - #105: de P1-fix voor terugkerende vragen en "Later" voor acties met een startvoorwaarde.
  - Lynn en Loïs: het eerste prototype is in aanbouw.
  - De waakhond draait.
  - De praktijktest van 13 december: 4 van de 12 werkt, 7 gedeeltelijk, 1 gebouwd maar niet bewezen.
- **Uitvoerder:** de sessies Regiebord vernieuwen en Lynn & Loïs; de regie.
- **Afhankelijkheden:**
  - nieuwe sessies starten kan alleen in een beurt die Bas zelf begint (technische grens);
  - werken terwijl de laptop uit staat vraagt cloudsessies (kosten, eigen akkoord).
- **Acceptatiecriteria:**
  - het verbeterplan a–e uit de praktijktest;
  - de coördinatietijd van Bas gemeten over twee weken, gemiddeld ≤ 15 minuten per dag;
  - Lynn en Loïs volgens de opdracht van 13 december, zonder betaalde diensten, en het bord blijft zonder hen volledig
    bruikbaar.
- **Oplevering:**
  - #105 en #102 na het akkoord van Bas, deze week;
  - het prototype van Lynn en Loïs **ma 21 december**;
  - een meetreeks van de regietijd van 14 december tot 10 januari, met de uitslag in de weekreview van 11 januari.
- **Capaciteit:** Lynn en Loïs krijgen geen voorrang boven TP-01, TP-10 en TP-11 (opdracht van Bas: "laat bestaande
  P1-werkzaamheden doorgaan").

### TP-13 Commerciële voorbereiding (P3)

- **Status (bijgewerkt 15 december 2026):** drie voorstellen liggen klaar, zonder besluit: het KvK-advies (#106), de
  commerciële voorbereiding (#123, keuzes C1–C5) en de vergelijking met FamilyWall
  (`docs/thuisplanner-familywall-benchmark.md`, keuzes F1–F3). KvK, D-U-N-S, het Google-project en de bedrijfsgegevens
  blijven geparkeerd met een startvoorwaarde. Prijs en verkoop wachten op de productvalidatie.
- **Uitvoerder:** Claude (het onderzoek naar de KvK en de verplichtingen); later ChatGPT en Claude voor de markt (B7).
- **Afhankelijkheden:** de productvalidatie (de bèta met 3–5 gezinnen, ≥ 30 dagen); B4.
- **Acceptatiecriteria:**
  - het KvK-onderzoek maakt onderscheid tussen de besloten testfase en de commerciële introductie, en noemt een
    concreet signaal wanneer inschrijving nodig wordt;
  - geen inschrijving, kosten of account zonder akkoord;
  - de uitgangspunten van masterplan §18 en besluit 3 (de gratis versie blijft bruikbaar).
- **Oplevering:**
  - het KvK-onderzoek **vr 18 december**;
  - het marktonderzoek op zijn vroegst na 30 dagen gebruik door de eerste gezinnen (half februari 2027).

## 4. Volgorde en capaciteit

**Kritiek pad naar de externe gezinnen:** K1–K5 (Bas, uiterlijk 15 december) → Pro en het project (B-1) → G3/G4 (B-2)
→ bundels I–VI → de verhuizing (21 december) → de tweede 8-dagenproef en E-1 t/m E-11 → de gezinnen (11 januari).
TP-01 moet vóór 18 december op staging staan.

**Gelijktijdig**, hoogstens vijf actieve bouw- of onderzoekssessies naast de regie:

| Week | Onderzoek en ontwerp | Bouw en betrouwbaarheid | Wat Bas doet |
| --- | --- | --- | --- |
| 1 (14–20 dec) | TP-02 rapport (18 dec); TP-05/06 onderzoek; TP-13 KvK-onderzoek (18 dec) | TP-01 (16–17 dec); E-1 (15 dec); bundels I–IV; #105 | K1–K5; Pro en het project; G3/G4; de kaart TP-01 starten; go/no-go 18 dec |
| 2 (21–27 dec) | TP-03 prototypes (22 dec); TP-05/06 advies (22 dec) | De verhuizing (21 dec); push intern; het prototype van Lynn en Loïs (21 dec) | De verhuizing en bundel VI; de prototypes proberen in de vakantie |
| 3 (28 dec–3 jan) | Rustig: geen nieuwe starts in de feestdagen | De tweede 8-dagenproef loopt; E-10 als concept | Hoogstens de dagelijkse 15 minuten |
| 4 (4–10 jan) | De keuze van de Agenda-variant (8 jan); de TP-04-audit (8 jan); het TP-06-besluit | TP-07 fase A; herhalende taken (besluit 15); #99/#96/#103 online (K3); E-4 t/m E-11 | Verwerkersovereenkomsten, privacyverklaring, O6, E-10 vaststellen; de personalisatievoorstellen |
| 5 (11–17 jan) | De TP-04-ontwerpen (22 jan) | De eerste externe gezinnen; feedback verwerken | Akkoord per gezin |
| 6–12 (vanaf 18 jan) | TP-08-ontwerp (maart); TP-13-markt (vanaf half februari) | De realisatie van UX 2.0 (fase 4); TP-05 stap 1 en TP-07 S1–S3 | Weekreview; besluit ±1 februari over de lancering (B4) en de iOS-specialist |

## 5. Eén beslismoment voor Bas

**Uitkomst (13 december 2026):** alle adviezen B1–B8 overgenomen. Bij B8 wijzigt Bas de deelinstelling zelf.

Antwoord kan met één zin, bijvoorbeeld "Alle adviezen B1–B8", of per punt anders. Dit staat los van het beslispakket
K1–K5 voor de verhuizing (#104). Dat pakket is urgenter: uiterlijk di 15 december.

| # | Beslissing | Advies | Alternatief |
| --- | --- | --- | --- |
| B1 | **Het kompas blijft leidend.** De productprincipes van het masterplan (§3) gelden als werkregels binnen `PRODUCT_PRINCIPLES.md`. "Geen ongevraagde beslissingen" betekent "niet zonder eerder gegeven toestemming" (besluit 1 blijft). Signaleren dat iets geen verantwoordelijke heeft mag, vergelijken per persoon niet (principe 9) | **Ja** | Opdracht om `PRODUCT_PRINCIPLES.md` aan te passen aan het masterplan (dan eerst een apart voorstel) |
| B2 | **Productgrenzen voor de nieuwe pakketten:** (a) navigatie en de volgorde van onderdelen pas na de toets aan gebruik (beslissing 2); (b) de Slimme Inbox wordt geen nieuwe hoofdmodule (ingang: de + en het deelmenu), en AI pas na de gate van besluit 13; (c) offline blijft "bewust later"; (d) TP-06 onderzoekt binnen het besluit van 25 november (PWA plus Capacitor), en een andere architectuur komt alleen als advies | **Ja, alle vier** | Per punt afwijken |
| B3 | **Agendakoppelingen:** tweerichting met Apple, Google en Outlook blijft een eis voor de publieke lancering (25 november). De volgorde uit het masterplan (eerst uitnodigingen en .ics) geldt voor de bètafase. Fase A schuift van 16 december naar **4 januari**, omdat het Google-project geparkeerd is en de kerstweek vrij moet blijven voor de verhuizing | **Ja** | (a) Fase A toch op 16 december; (b) tweerichting niet langer als lanceringseis (P2 volgens het masterplan) |
| B4 | **De lanceringsdatum begin juni 2027 loslaten.** Met de KvK geparkeerd is die volgens B-l5 niet meer te halen. Nieuwe norm: lanceren na de productvalidatie (masterplan fase 6). Herbeoordelen rond **1 februari 2027**, samen met de beslissing over een iOS-specialist | **Ja** | De KvK en D-U-N-S toch nu starten om juni vast te houden |
| B5 | **Volgorde en capaciteit tot 11 januari:** TP-10/11 eerst, dan TP-01, dan het onderzoek (TP-02/03/05/06/13), dan TP-12 (Lynn en Loïs). Hoogstens vijf actieve sessies naast de regie. Geen nieuwe starts van 24 december tot en met 3 januari. TP-08 en TP-09 lopen alleen via de pushmeldingen en Evenementen | **Ja** | Een andere volgorde |
| B6 | **Juridische toets (TP-11):** voor de besloten, gratis bèta volstaat de voorlopige toets (#104 §9b) plus het KvK-onderzoek van TP-13. Een deskundige toets (met een kostenakkoord) vóór de publieke lancering | **Ja** | Een deskundige toets al vóór het eerste externe gezin |
| B7 | **De rol van ChatGPT (TP-02, TP-03, TP-13):** sessies kunnen ChatGPT niet zelf aansturen. Claude voert het onderzoek uit; ChatGPT doet de tweede lezing alleen als Bas een stuk zelf aanbiedt. Verzoeken om afbeeldingen voor Lynn en Loïs lopen via het bord | **Ja** | Bas laat ChatGPT elk rapport als vaste stap beoordelen (±10 minuten per rapport) |
| B8 | **Het regiebord-artefact staat op "public".** Iedereen met de link kan het bord lezen, met namen van gezinsleden en interne verwijzingen. Alleen Bas kan dat wijzigen (zichtbaarheid naar privé of de eigen organisatie). Controleer daarna of de regie en de sessies nog kunnen lezen en schrijven | **Beperken**, na controle dat de regieronde blijft werken | Zo laten |

**Al open op het bord, niet dubbel gevraagd:** K1–K5 (verhuizing), Supabase Pro (A/B/C), G1–G5, O6, Belangrijke
dagen O1–O9, Notities NT1–NT9, de vier personalisatievoorstellen, en de P1-fix in #105. Waar een punt hierboven
daarvan afhangt, staat dat bij het pakket.
