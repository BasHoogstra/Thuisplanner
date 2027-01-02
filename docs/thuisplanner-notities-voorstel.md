# Thuisplanner: centrale notities (productvoorstel)

**Status: voorstel van 29 november 2026. Niets is besloten, gebouwd, gecommit of online gewijzigd.** Dit document is
geen akkoord voor bouwen, een migratie, een commit of een uitrol.

**Basis:** `PRODUCT_PRINCIPLES.md`, `docs/productkompas-beslissingen.md` (t/m besluit 20) en `docs/roadmap.md`, gelezen
op `origin/thuisplanner-staging` (`e310014`), met de code en migraties van diezelfde stand. De werkmap
`Thuisplanner-pr23` zelf loopt achter (t/m besluit 18). Nog niet samengevoegd werk (onder meer P7c, taakstatus T2) is
alleen als afhankelijkheid meegenomen.

**Aanleiding:** Sanne wil notities bijhouden, bijvoorbeeld voor de kerstdorpactie van Albert Heijn: welke onderdelen er
al zijn en welke nog ontbreken.

> **Kopie met nawerk (13 december 2026).** Na dit voorstel vroeg de producteigenaar "zsm bouwen". De besluiten zijn
> vastgelegd als **besluit 22** (niet 21, dat is inmiddels het Masterplan 2027), met de gate "notities" en een
> roadmapregel. Het bouwen is lokaal gebeurd; een uitrol is niet goedgekeurd. De tekst hieronder is verder ongewijzigd
> en beschrijft de stand `e310014`.

## Besluiten van Bas (13 december 2026)

Gegeven via het regiebord en doorgestuurd door de regiesessie. **Deze besluiten gaan voor op het advies en de open
vragen hieronder.** Het zijn productkeuzes: geen akkoord voor commit, push, merge, uitrol of database.

| # | Besluit |
| --- | --- |
| NT1, NT2 | Ja, bouwen, in januari 2027 na taakstatus T2 (en na de verhuizing) |
| NT9 | **Stap A en B samen bouwen en samen uitrollen** (afwijkend van het advies) |
| NT3 | Vastpinnen is persoonlijk |
| NT7 | Verwijderde notities na 30 dagen definitief wissen |
| NT8 | Een nieuwe notitie is standaard gedeeld, met de keuze altijd in beeld |
| NT4 | Het vakantienotitieveld blijft naast de centrale notities en wordt later in een aparte stap overgenomen |
| NT5 | De notitievelden bij afspraak, plan, spul en taak blijven gewone velden |
| NT6 | Geen knop "Zet op boodschappen" in versie 1 |

**Gevolg van NT9:** één pakket van ±13–16 werkdagen (grof, niet gemeten), met Boodschappen, Vakanties, Plannen en de
+ in dezelfde uitrol. Het eerste gebruik komt later dan bij alleen stap A, naar verwachting in februari 2027. De
indeling "eerst bij Bas en Sanne, daarna de andere gezinnen" in §4 blijft het advies voor de uitrol van dat ene pakket.

**Nog te doen vóór de bouw:** besluit 21 en de roadmapregel vastleggen (K3) en de gate "notities" toevoegen (K4), elk
met een eigen akkoord.

## 0. Advies in het kort

- **Eén notitie = een titel, een stukje vrije tekst en een afvinklijst** (beide optioneel). Privé of gedeeld,
  vast te pinnen, en te koppelen aan Boodschappen, een vakantie of een plan. Eén onderliggende notitie, nooit een kopie.
- **Plek:** een rij onder Meer en een rustige regel op Boodschappen. Geen vijfde tab, niets op het Overzicht, geen
  meldingen.
- **Omvang:** ±13–16 werkdagen, in twee stappen (kern met Boodschappen ±10–11,5; vakanties, plannen en de + ±3–4,5).
- **Planning:** **niet in de start van de besloten bèta van 14 december.** Bouwen in januari 2027 als bèta-update, eerst
  bij Bas en Sanne. Gevolg, eerlijk gezegd: dat is naar verwachting te laat voor de kerstdorpactie van dit jaar (de
  einddatum van de actie is niet nagekeken). Zie §4 voor een overbrugging zonder bouwwerk.
- **Grootste kanttekening:** de telefoon heeft al een notitie-app met delen. Thuisplanner voegt alleen iets toe door de
  koppeling met Boodschappen, Vakanties en Plannen en met het huishouden. Dat is nu een hypothese met één vraag van één
  gebruiker (principe 8).

## 1. UX-voorstel

### 1.1 Waar je notities vindt

| Plek | Wat je ziet | Als er niets is |
| --- | --- | --- |
| **Meer** | Rij "Notities", met als ondertitel de eerste vastgepinde notitie ("AH Kerstdorp en 2 meer") | "Lijstjes en dingen om te onthouden" |
| **Boodschappen** | Onder het invoerveld hoogstens 2 regels voor notities die aan Boodschappen gekoppeld zijn ("AH Kerstdorp · 7 open"), met "Alle notities" | Eén kleine link "Notities" |
| **Vakantie → tab Notities** | Het bestaande tekstveld, met daaronder de gekoppelde notities en "Notitie koppelen" | Zoals nu, plus de knop |
| **Plan** | Een blok "Notities" met de gekoppelde notities | Alleen de knop in het menu van het plan |
| **Overzicht** | **Niets** (besluit 19) | – |

Op Boodschappen staan eerst de regels die jij vastpinde, daarna de laatst gewijzigde. Zo blijft de boodschappenlijst de
hoofdzaak (principe 2).

### 1.2 De lijst

```
‹ Meer
Notities                                [+ Notitie]

Vastgepind
  AH Kerstdorp            13 van 20 afgevinkt     Boodschappen
Overig
  Cadeau-ideeën  🔒       "Voor de verjaardag…"
  Camping Frankrijk       "Inchecken vanaf 15:00"  Zomervakantie
```

Eén lijst: vastgepind boven, daarna laatst gewijzigd. Een zoekveld verschijnt pas vanaf ongeveer 8 notities. Geen
mappen, labels of kleuren.

### 1.3 Eén notitie

```
‹ Notities                                   📌  ⋯
AH Kerstdorp
Zichtbaar voor: [ Huishouden | Alleen ik ]
┌ Aantekening ─────────────────────────────┐
│ Actie bij de kassa, ruilen met buren.    │
└──────────────────────────────────────────┘
Open (7)
  ○ Bakkerij
  ○ Kerk
  [ Regel toevoegen…                 ] [+]
Afgevinkt (13)  ▸
Ook zichtbaar bij: Boodschappen  ×   [+ Koppelen]
                                       Bewaard
```

- **Alleen de titel is verplicht** (zoals bij Plannen). Tekst en lijst verschijnen allebei, maar een leeg deel neemt
  weinig ruimte.
- **Lijst:** meerdere regels tegelijk met komma's of nieuwe regels (niet splitsen op "en"). Afvinken met hetzelfde
  rondje als elders. Afgevinkte regels klappen in, met een teller. Dubbele regel: een korte vraag, geen blokkade.
- **Combineren:** vaste volgorde, eerst tekst en dan lijst. Vrij door elkaar (blokken) is bewust niet in versie 1: meer
  complexiteit en meer kans op botsingen bij twee telefoons.
- **Bewaren:** vanzelf, zoals de vakantienotities, met "Bewaard" of "Wordt bewaard…". Wijzigde de ander tegelijk de
  tekst, dan blijft jouw tekst staan en kies je zelf; nooit stil overschrijven.
- **Verwijderen:** via ⋯, met "Ongedaan maken" en 30 dagen terug te zetten.
- **Privé:** een slotje in de lijst. Een privénotitie van een ander bestaat voor jou niet: geen "Bezet", geen teller,
  geen aanwijzing. Alleen de eigenaar wisselt tussen privé en gedeeld; wordt iets privé, dan verdwijnt het bij de ander.
- **Vastpinnen:** persoonlijk (advies, zie NT3). Wat Sanne vastpint, verandert niets op de telefoon van Bas.
- **Rustige hint** bij een nieuwe notitie: "Zet hier geen wachtwoorden, pincodes of BSN in." (besluit 14)

### 1.4 Centrale +

- **Nooit vanzelf een notitie.** De + blijft afspraak, taak of boodschap herkennen zoals nu.
- Een notitie ontstaat alleen bij een uitdrukkelijk signaal: de gebruiker kiest "Notitie" bij het soort, de zin begint
  met "notitie" en een dubbele punt (bijvoorbeeld "notitie kerstdorp: kerk, molen, bakkerij"), of de + wordt op het
  notitiescherm geopend. "Notitie maken voor school" zonder dubbele punt wordt dus geen notitie.
- Zoals nu is er vooraf een kaart met wat er bewaard wordt, inclusief privé of gedeeld.
- Later (niet in dit voorstel begroot): regels toevoegen aan een bestaande notitie via de +, en vragen ("Welke
  kerstdorphuisjes hebben we al?") via het bestaande vraagpad (`lib/intentie.ts`), zonder AI.

### 1.5 Geen vermenging

Een regel in een notitie is **geen taak en geen boodschap**: geen datum, geen toegewezen persoon, niet op het Overzicht,
niet in de Agenda, niet op de boodschappenlijst. Een latere uitdrukkelijke knop "Zet op boodschappen" is mogelijk (NT6);
vanzelf kopiëren nooit.

## 2. Technische aanpak

### 2.1 Gegevensmodel (nieuw, additief)

| Tabel | Kolommen (kern) | Toelichting |
| --- | --- | --- |
| `notes` | `id`, `household_id`, `title` (1–100), `body` (≤ 4000), `visibility` (`household`/`private`), `owner_member_id`, `owner_user_id` (niet leesbaar via de API), `version`, `created_at`, `updated_at`, `deleted_at` | Zelfde opbouw als `possessions` en `documents` |
| `note_items` | `id`, `household_id`, `note_id`, `name` (1–200), `position`, `checked_at`, `checked_by_member_id`, `version`, `deleted_at` | Per regel een versie: twee mensen vinken tegelijk af zonder conflict. Patroon van `trip_packing_items` |
| `note_links` | `id`, `household_id`, `note_id`, `target` (`shopping`/`trip`/`plan`), `trip_id`, `plan_id`, `version`, `deleted_at` | Controle: precies het veld dat bij `target` hoort. Hoogstens één actuele koppeling per notitie en doel. Patroon van `document_links` en `trip_shopping_links` |
| `note_pins` | `household_id`, `note_id`, `member_id`, `pinned`, `version` | Alleen de eigen rij |

- Samengestelde verwijzingen op `(household_id, id)`, zoals overal: een koppeling naar een ander huishouden kan niet.
- `target = 'shopping'` heeft geen rij om naar te verwijzen: Boodschappen is de lijst van het huishouden.
- Later uit te breiden met spullen of afspraken door één kolom en doel toe te voegen.
- Wordt een vakantie of plan verwijderd, dan blijft de notitie bestaan; de koppeling is onzichtbaar en komt terug bij
  herstel.
- Voorgestelde grenzen: 200 regels per notitie (door de server bewaakt).

**Waarom geen tekst met vinkjes in één veld:** elk vinkje zou de hele tekst herschrijven, met voortdurende
versieconflicten tussen twee telefoons.

### 2.2 Rechten (gate 9 voor een nieuw domein "notities")

- RLS op alle vier tabellen; `revoke all`, daarna rechten per kolom; geen `delete`-recht (verwijderen is markeren).
- **Gedeeld:** ieder actief lid leest en wijzigt. **Privé:** alleen de eigenaar, ook niet de eigenaar van het
  huishouden. Regels, koppelingen en pins volgen de zichtbaarheid van de notitie (`private.note_visible`, met het
  patroon van `possession_visible`; op `notes` zelf rechtstreeks op de rij, vanwege `insert ... returning`).
- Koppelen alleen aan een bestaand, niet verwijderd doel in het eigen huishouden (patroon `plan_koppelbaar`). Er komt
  geen verwijzing vanaf taken, vakanties of plannen naar notities, dus die rijen kunnen niets verraden (de les van
  `tasks.possession_id`).
- Bewaking: eigenaar altijd het eigen lid; vaste kolommen; alleen de eigenaar wisselt de zichtbaarheid
  (patroon `guard_spul_of_document`).
- Privé volgt het account, zoals bij Spullen: weg bij account verwijderen, bij losmaken van een profiel en na de
  bewaartermijn van een gearchiveerd lid (`purge_member_private` uitbreiden).
- Seintjes zonder inhoud (`{t, id, v, op}`), en **nooit** over een privérij (patroon `ping_spullen`; alleen bij de
  wissel van gedeeld naar privé nog één seintje, zodat de notitie bij de ander verdwijnt). Gevolg: de eigen
  tweede telefoon ziet een privéwijziging via het periodieke ophalen (standaard 30 seconden).
- Dit is afscherming op de server, geen versleuteling: de beheerder van de database kan technisch alles lezen. Dat geldt
  nu ook voor de andere gegevens en hoort zo in de privacyverklaring.
- Testmatrix en tegenproeven per pad: lezen, schrijven, koppelen, seintjes, export, verwijderen; ander huishouden,
  ander lid, gearchiveerd lid, anonieme aanroep.

### 2.3 Synchronisatie en app (hergebruik)

| Onderdeel | Hergebruik |
| --- | --- |
| Eén datapad (KG-5E) | Nieuwe handelingen in `lib/acties.ts` (notitie toevoegen, bijwerken, verwijderen, terugzetten; regel toevoegen, wisselen, hernoemen, verwijderen; koppelen, ontkoppelen; vastpinnen), in demo (`store.ts`) en online (`lokaal/staat.ts`). Geen tweede datapad |
| Sync (`thuisplanner-sync.js`) | Optie `notities: true`, zoals `plannen`; tabellen in `MET_VERSIE`; `bijwerkenMetVersie` voor conflicten; `dubbelIsGoed` voor herhaalde toevoegingen; bestaande foutmeldingen |
| Verbindingsverlies | Online eerst. Regels toevoegen via het bestaande opdrachtregister (nooit dubbel); **inhoud van privénotities niet in de toestelopslag**, zoals bij privé-afspraken |
| Schakelaar | `VITE_NOTITIES=aan`, zoals `VITE_PLANNEN`: zonder schakelaar en migratie verandert er niets |
| Schermen | Nieuw `screens/Notities.tsx`; route `#/notities/<id>` in `App.tsx` en `context.tsx`; rij in `Meer.tsx` (patroon `VakantiesRij`); `Venster.tsx`; vinkrondje uit `Rijen.tsx`; automatisch bewaren uit `Vakanties.tsx`, aangevuld met conflictafhandeling |
| Bestaande schermen | `Boodschappen.tsx` (compacte regels), `Vakanties.tsx` en `Plannen.tsx` (blok gekoppelde notities), `Navigatie.tsx` (Meer actief) |
| Centrale + | `zin.ts` en `SnelInvoer.tsx`: soort "notitie" alleen op uitdrukkelijk signaal, met regressietests dat bestaande zinnen gelijk blijven |

Geen nieuwe bibliotheek, dienst, bucket of kostenpost. Geen bijlagen of foto's (dat is besluit 17).

### 2.4 Wat de migratie vraagt (alleen na een eigen akkoord)

- Eén additieve migratie: vier tabellen, functies, triggers, RLS en rechten. Het versienummer pas bij het samenvoegen,
  na de dan laatste migratie (nu `20261125120000` in de repository; P7c en T2 staan ook in de rij). Oude clients merken
  niets.
- Bijwerken: `tests/rls_tests.sql`, tegenproeven, `tests/statisch.js`, `staging/verbinding-controle.mjs`
  (`SCHEMA_PER_STAND`), `verbinding.ps1` (`$VerwachtAantal`), `nacontrole.test.mjs`,
  `docs/thuisplanner-migratievolgorde.md`.
- Privacy en beheer: `avg-export.sql` (alleen wat het account mag zien), `verwijderen.mjs`, `scheiding.mjs`, de export-
  en herstelproef, en een regel in de privacyverklaring.
- **Bewaartermijn:** zonder opruimtaak blijft verwijderde (ook privé) tekst in de database staan. Advies: na 30 dagen
  definitief wissen met een dagelijkse databasetaak, zoals de prullenbak van Spullen (NT7).
- Generale repetitie op een kopie van de laatste export, uitrol via `verbinding.ps1` met dry-run en nacontrole.

### 2.5 De bestaande vakantienotities

Een vakantie heeft al één tekstveld (`trips.notes`, besluit D2 in `docs/thuisplanner-vakanties.md`). Dat naast een
centraal model laten bestaan is een tweede plek voor notities, tegen het uitgangspunt "geen datasilo's".

| Optie | Wat | Risico |
| --- | --- | --- |
| A | Zo laten, centrale notities eronder | Blijvend twee soorten |
| **B (advies)** | Eerst zoals A; in een latere, aparte stap de bestaande tekst als centrale notitie overnemen, nadat alle apps zijn bijgewerkt. Het oude veld blijft een bewaartermijn lang staan | Tijdelijk twee plekken |
| C | Meteen migreren | Een oude app kan na de migratie nog in het oude veld schrijven; die tekst raakt dan uit beeld |

Velden die bij één item horen (`events.notes`, `plans.description`, `possessions.notes` en de geplande taaknotitie van
T2) zijn eigenschappen van dat item, geen losse notities; die blijven (NT5).

## 3. Ontwikkelinschatting

Eén werkdag is bouwen en testen in één sessie, exclusief wachten op akkoorden. **Grof en niet gemeten.**

| Onderdeel | Werkdagen | Onderbouwing |
| --- | --- | --- |
| **Stap A: kern en Boodschappen** | | |
| Ontwerp vastleggen (besluit 21, gate, schema) | 0,5 | Dit voorstel is de basis |
| Database, RLS, privacytriggers, testmatrix, tegenproeven, beheerscripts | 3–3,5 | Vier tabellen met privé en gedeeld: meer rechtenwerk dan Plannen (alleen gedeeld), te vergelijken met een deel van Spullen zonder opslag |
| Sync, `Acties`, demo-opslag | 2 | Bestaande patronen |
| Schermen: lijst, notitie, lijstregels, privé, pin, verwijderen | 3–3,5 | Autosave en conflicten zijn het lastigste deel |
| Boodschappen en Meer | 0,5 | |
| e2e (360/390 px, donker), telefoonproef, reviewherstel, generale repetitie, privacytekst | 1–1,5 | Eerdere pakketten kregen steeds meerdere reviewrondes |
| **Subtotaal A** | **±10–11,5** | |
| **Stap B: overal bereikbaar** | | |
| Koppelen bij Vakanties en Plannen | 1–1,5 | Tabel bestaat dan al |
| Centrale + | 1–2 | `zin.ts` is gevoelig voor regressies |
| Tests en review | 1 | |
| **Subtotaal B** | **±3–4,5** | |
| **Totaal** | **±13–16** | Ongeveer 3–4 kalenderweken voor één sessie |

- **Ter vergelijking:** de raming voor Plannen was ±7–9 dagen demo plus 5–8 dagen database en sync; taakstatus T2 (drie
  velden) staat op ±5 dagen.
- **Kleiner kan:** zonder privénotities, persoonlijke pins en de + ±7–8 dagen. Dat voldoet niet aan de uitgangspunten
  (privé of gedeeld, centrale invoer) en wordt niet aangeraden.
- Niet begroot: vragen via de +, "Zet op boodschappen", het overnemen van `trips.notes` (±1,5–2 dagen), persoonlijke
  navigatie (hoort bij PZ2).

## 4. Besloten bèta van 14 december of erna

**Advies: erna.** Bouwen vanaf begin januari 2027 als bèta-update achter de schakelaar, stap A eerst bij Bas en Sanne,
daarna stap B en de andere gezinnen.

- Van vandaag tot 14 december resten ±11 werkdagen; het bouwwerk alleen is 10 of meer, naast de open voorwaarden
  V1–V11 en de 8-dagenproef (uiterlijk 5 december te beginnen).
- De roadmap laat alleen privacy, beveiliging, integriteit en herstel de start bepalen. Notities horen daar niet bij.
- Een extra migratie vóór de start raakt de generale repetitie, de schemareferenties, de AVG-export en de
  verwijderproef: precies de onderdelen die dan stabiel moeten zijn.
- **Januari is vol** (meldingen en personalisatie, agenda A2+A3, T2, paklijstcategorieën, hybride proef). Notities
  liggen niet op het kritieke pad naar juni 2027, maar vragen wel reviewcapaciteit en raken gedeelde bestanden
  (`acties.ts`, sync, `App.tsx`, de +). Plan ze na T2, of schuif bewust iets anders.

**Overbrugging voor het kerstdorp (geen bouwwerk):**

1. **Een gedeelde notitie in de notitie-app van de telefoon (advies).** Direct, met vinkjes, zonder bijwerkingen.
2. Een plan "AH Kerstdorp" met per onderdeel een taak zonder datum (afgevinkt = in huis). Die staan niet op het
   Overzicht, wel in de Agenda onder "Taken uit plannen". Alleen als Plannen in de omgeving van Sanne aan staat (niet
   nagekeken); het is oneigenlijk gebruik van taken.

Vraag aan Sanne na de actie: gebruik je dit ook voor andere dingen, en mis je het in Thuisplanner? Dat is het bewijs
voor principe 8, vóór de bouw.

## 5. Toets aan de productbesluiten

### 5.1 Productkompas-toets (roadmap)

| Vraag | Antwoord |
| --- | --- |
| 1. Welke principes? | 1, 2, 3, 6, 7, 8; "Privacy volgt de situatie", "Fouten moeten goedkoop zijn", "Integreren vóór nabouwen" |
| 2. Neemt het werk of denkwerk weg? | Ja bij onthouden ("hebben we dit huisje al?"), vooral in de winkel; beperkt ten opzichte van de telefoon-app |
| 3. Hoort het bij het huishouden? | Ja: onthouden |
| 4. Kan het eenvoudiger? | Zonder blokken, mappen, labels en datums; twee stappen |
| 5. Aandacht, controle, privacy? | Geen meldingen, niets op het Overzicht; privé door de server |
| 6. Bewijs? | **Hypothese:** één concrete vraag van één gebruiker |
| 7. Minder onthouden, regelen, organiseren? | Onthouden: ja. Risico: nog een plek om bij te houden |

### 5.2 Botsingen en spanningen (te melden vóór de bouw)

| # | Besluit of principe | Spanning | Voorstel |
| --- | --- | --- | --- |
| K1 | **"Integreren vóór nabouwen"**, principe 1, productgrens 1 en 5 | Een algemene notitie-app bestaat al; kans op nabouwen en op "nog een plek" | Alleen bouwen met de koppelingen als kern; geen opmaak, mappen of bijlagen. Eerst het gebruik bij Sanne peilen. **Beslissing van Bas nodig (NT1)** |
| K2 | **Beslissing 2** en S1 uit de personalisatiebijlage (persoonlijke navigatie, "nog te beslissen" in besluit 20) | "Via persoonlijke navigatievoorkeuren" veronderstelt iets dat nog niet is besloten of gebouwd; de voorgestelde keuzes voor de derde knop zijn Boodschappen, Taken, Plannen en Vakanties | Versie 1 alleen Meer en Boodschappen. Komt S1 er, dan "Notities" als vijfde keuze, met uitbreiding van `private.voorkeur_geldig` (gate "Persoonlijke instellingen" opnieuw) |
| K3 | **Roadmap, besloten bèta** | Notities staan niet in de roadmap, ook niet onder "Tijdens de bèta, als update" | Nieuw besluit 21 en een roadmapregel vóór de bouw |
| K4 | **Gates** | Voor notities bestaat geen gate | Nieuwe gate: gate 9 voor het domein "notities", met negatieve tests per pad en een verwijderprocedure |
| K5 | **Besluit 14** (huishoudkennis en contacten) | Vrije notities worden vanzelf een kennisbank, ook voor medische of financiële zaken, waar privé de voorgestelde standaard is; "niet opslaan: BSN, wachtwoorden, pincodes" is in vrije tekst niet af te dwingen | Privé zichtbaar kiesbaar, de hint uit §1.3, notities nooit naar AI of in een melding. Notities vervangen besluit 14 niet |
| K6 | **Besluit 18** ("geen tweede takensysteem") | Een afvinklijst kan een tweede takenlijst of boodschappenlijst worden | Regels zonder datum, persoon of herinnering; nergens anders zichtbaar; die velden ook later niet zonder nieuw besluit |
| K7 | **Vakanties D2** | Bestaand notitieveld naast het centrale model | §2.5, NT4 |
| K8 | **Besluit 19** (Overzicht) en principe 2 | Geen botsing zolang er niets op het Overzicht komt; wel meer drukte op Boodschappen | Hoogstens 2 regels, anders één link |
| K9 | **Besluit 20** | Een gedeelde pin zou het scherm van een ander veranderen. Een pin is geen instelling, maar dezelfde gedachte past | Persoonlijke pin (NT3) |
| K10 | **Besluit 12** (co-ouderschap) | Geen botsing: notities gaan niet over een koppeling tussen huishoudens (O4 gaat over notities bij afspraken) | Vastleggen in besluit 21; delen vraagt later een eigen gate |
| K11 | **Besluit 16 en 20** (meldingen) | Geen botsing | Geen meldingen over notities, ook niet bij activiteit, zonder nieuw besluit |
| K12 | **Beslissing 6 en principe 7** | Geen botsing | Een naam in een notitie maakt niemand lid; eigenaar is altijd een actief lid met account |
| K13 | **Besluit 17** | Geen botsing | Geen bijlagen of foto's; geen tweede bestandssysteem |

## 6. Voorgelegde besluiten (beantwoord op 13 december, zie bovenaan)

| # | Vraag | Advies |
| --- | --- | --- |
| **NT1** | Gaan we centrale notities bouwen, ook al kan de telefoon dit grotendeels? | Ja, als kleine functie met de koppelingen als kern, na een korte peiling bij Sanne; vastleggen als besluit 21 |
| **NT2** | Na de start, of toch vóór 14 december? | Na de start, januari 2027, na T2; kerstdorp overbruggen met de telefoon-app |
| **NT3** | Vastpinnen persoonlijk of voor het huishouden? | Persoonlijk (±0,5 dag extra) |
| **NT4** | Wat met het bestaande notitieveld van vakanties? | Optie B: nu naast elkaar, later overnemen als eigen stap |
| **NT5** | Blijven notitievelden bij afspraak, plan, spul en taak gewone velden? | Ja |
| **NT6** | Later een knop "Zet op boodschappen" bij een regel? | Niet in versie 1; pas bij gebleken behoefte, altijd uitdrukkelijk |
| **NT7** | Verwijderde notities na 30 dagen definitief wissen? | Ja |
| **NT8** | Standaard bij een nieuwe notitie: gedeeld of privé? | Gedeeld, met de keuze altijd in beeld (past bij het kerstdorp en Boodschappen; besluit 14 noemt privé voor medisch en financieel) |
| **NT9** | Alles in één keer, of stap A eerst? | Stap A eerst; stap B na gebruik door Bas en Sanne |

Elk volgend moment (besluit vastleggen, bouwen, migratie, commit, push, uitrol) houdt een afzonderlijk akkoord.
