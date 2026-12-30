# Thuisplanner Evenementen V1

Stand: 11 december 2026. Status: **gebouwd op `claude/evenementen-v1`, niet uitgerold**. Migratie `20261211120000`
(nummer gereserveerd door de regie, na P2 `20261202120000` en push 1a `20261203120000`) staat nergens online. Opdracht: Bas, 11 december 2026 (regiebord).

## 1. Doel

Bas en Sanne bereiden samen een gebeurtenis voor, zoals Lynn haar verjaardag (20 december 2026). Een evenement is
een tijdelijke, gedeelde omgeving binnen het huishouden. Het heeft een naam, een datum, een optionele omschrijving en
meerdere afvinklijsten. Elke lijst heeft een eigen, optionele deadline. Beiden vullen aan en vinken af op hun eigen
telefoon; de ander ziet het meteen.

## 2. Productkompas-toets

| Vraag | Antwoord |
| --- | --- |
| Welk probleem? | Samen iets voorbereiden zonder losse briefjes, appjes of dubbel werk (principes 1, 2). |
| Voor wie? | Het hele huishouden, gedeeld (principe 3). Geen persoonlijke items in V1. |
| Wat wordt rustiger? | De voorbereiding staat op één plek. **De items staan niet in het Overzicht en niet in de Agenda**, alleen het evenement zelf staat als dagregel in de Agenda (principe 8, besluit 19). |
| Nieuwe hoofdtab? | Nee: een ingang onder Meer, zoals Vakanties en Plannen. |
| Hergebruik | Het patroon van Plannen (tabellen, versies, sync-optie, schakelaar), de kaarten, blokken en voortgangsbalk van Vakanties en Plannen, en de afvinkrij van de paklijst. |
| Gate 9 (nieuw domein) | RLS per huishouden, bewezen in `rls_tests.sql` (KG-T102) met tegenproeven. |
| Uiteindelijke toets | Ja: het neemt een bekend gezinsprobleem weg zonder het startscherm drukker te maken. |

**Buiten V1, wel mogelijk gemaakt:** toewijzen aan een lid (kolom later toe te voegen, items zijn eigen rijen), een
koppeling met de boodschappenlijst, herinneringen en push, dupliceren en sjablonen, terugkerende verjaardagen,
zichtbaarheid per item en AI.

## 3. Datamodel (migratie 20261211120000)

| Tabel | Kolommen | Bijzonder |
| --- | --- | --- |
| `occasions` | naam (1–100), `occasion_date` (verplicht), omschrijving (≤4000), `archived_on` | Archiveren is een datum; leeg = actief. |
| `occasion_lists` | `occasion_id`, naam (1–60), `due_date`, `position` | Hoort bij een evenement van hetzelfde huishouden (samengestelde verwijzing). |
| `occasion_items` | `occasion_id`, `list_id`, naam (1–200), `done_at`, `done_by_member_id` | Een item in de lijst van een ander evenement kan niet (samengestelde verwijzing). |

Alle drie hebben `household_id`, `version`, `created_at`, `updated_at` en `deleted_at`:

- `private.guard_content()` regelt de versie, de tijden en het actieve lidmaatschap.
- `private.ping_content()` stuurt seintjes zonder inhoud (`{t, id, v, op}`).
- De verwijzingen zijn vast: een lijst of item verhuist niet.
- Toevoegen aan een verwijderd evenement of een verwijderde lijst wordt geweigerd.

**Rechten:** alleen kolomrechten. Er is geen delete-recht: verwijderen gebeurt via `deleted_at`.

**Wie afvinkte bepaalt de server**, niet de app:

- `done_by_member_id` is niet schrijfbaar.
- Bij afvinken via de API zet `guard_occasion_item` (security invoker) zelf `done_at = now()` en het eigen lid.
- Een tweede afvinking van een item dat al klaar is, overschrijft dat niet.
- Heropenen maakt beide velden leeg.

## 4. Synchronisatie en gelijktijdigheid

- De sync-module heeft een optie `evenementen` (standaard uit). Zonder die optie vraagt ze precies wat ze daarvoor
  vroeg. Ze haalt alleen niet-verwijderde evenementen op, en daarvan de niet-verwijderde lijsten en items.
- **Afvinken is een gewenste stand, geen omschakeling.** De update raakt alleen een item dat nog in de andere stand
  staat. Staat het er al zo, omdat iemand anders net eerder was, dan is dat het gewenste resultaat: geen conflict en
  geen overschrijving.
- Twee mensen die tegelijk verschillende items afvinken, raken elkaar niet, want elk item is een eigen rij.
- Naam, datum, omschrijving en deadline gaan met versiecontrole. Bij een conflict blijft het venster open met je
  invoer, zoals bij Plannen.
- Verwijderen en archiveren hebben "Ongedaan maken". Bij terugzetten komen de lijsten en items van een verwijderd
  evenement mee terug.

## 5. App

**Waar het staat:**

- Meer → Evenementen: een overzicht met actieve evenementen op datum, en daaronder Gearchiveerd ingeklapt.
- Eén evenement toont naam, datum, aftellen ("Over 9 dagen"), de omschrijving en de totale voortgang. Daaronder
  staan de lijsten, elk met een eigen voortgang en deadline ("Uiterlijk vrijdag 18 december"; rood als die voorbij
  is en er nog iets open staat).

**Bediening:**

- Afvinken is één tik op het rondje, zonder venster. Wie het afvinkte, staat eronder.
- Tik op de tekst om het item te hernoemen of te verwijderen.
- Toevoegen gaat met Enter, en dan meteen het volgende item typen.

**Agenda en Overzicht:**

- Het evenement staat als dagregel in de Agenda (Dag en Week), net als een vakantie. Een tik opent het.
- Een gearchiveerd evenement staat niet in de Agenda.
- De items staan nergens anders.

**Schakelaar `VITE_EVENEMENTEN=aan`** (standaard uit). In de demo staat Evenementen altijd aan, met het fictieve
voorbeeld "Verjaardag Daan". Online zonder de schakelaar is er geen route, geen ingang in Meer en geen zoekopdracht.
Zo is de functie ook weer uit te zetten zonder de database aan te raken.

## 6. Tests

| Wat | Waar |
| --- | --- |
| RLS, rechten, triggers, seintjes (gate 9) | `supabase/tests/rls_tests.sql` KG-T102, plus 8 tegenproeven in `tegenproeven.txt` |
| Sync met twee leden en een buitenstaander, gelijktijdig afvinken, realtime | `supabase/tests/integratie/evenementen-sync.test.mjs` |
| Eén datapad (demo en online dezelfde handelingen en uitkomst) | `app/tests/acties-contract.test.tsx` (online met `KG_CONTRACT=1` in CI) |
| Berekeningen, omzetten, schakelaar, scherm, Agenda, Overzicht schoon | `app/tests/evenementen.test.tsx` |
| Twee telefoons in de browser | `app/e2e-lokaal/evenementen.spec.ts` (CI, met `VITE_EVENEMENTEN=aan`) |
| AVG-export en verwijderen van een huishouden | `avg-export.test.mjs`, `verwijderen.test.mjs` |
| Scheiding op staging (na de migratie) | `staging/scheiding.mjs` (evenementen toegevoegd) |
| Nacontrole (aantallen per stand) | `staging/verbinding-controle.mjs`, `nacontrole.test.mjs` |

## 7. Uitrol en import

**Planning (verhuisbesluit #104, K3 A, door Bas gekozen):** geen nieuwe migratie naar staging tot na de verhuizing
van 21 december. Daarna gaat Evenementen op staging en de bèta-omgeving (`app.mijnthuisplanner.nl`, project
`thuisplanner-beta`) tegelijk online. Het eerdere bordbesluit A/B/C is daarmee vervallen. Gevolg: Lynn's verjaardag
(20 december) valt vóór de uitrol, dus haar lijst staat dan nog niet in de app.

De uitrol is doel-onafhankelijk. Per project (staging en bèta) geldt dezelfde reeks, elke stap met een apart akkoord:

1. De migraties in nummervolgorde: P2 `20261202120000`, push 1a `20261203120000`, dan evenementen `20261211120000`.
   Wie als eerste online gaat, bepaalt Bas; de volgorde van de nummers blijft. Toepassen gaat met
   `verbinding.ps1 -Bijwerken` voor het gekozen project.
2. De nacontrole (`verbinding-controle.mjs`, 30 migraties) en `scheiding.mjs` tegen dat project.
3. Een build voor dat doel (`npm run build:staging` of `build:beta`) met `VITE_EVENEMENTEN=aan`, en de
   acceptatietest (§8).
4. De import van Lynn's lijst in het huishouden van Bas, in hetzelfde project.

Pas na de verhuizing (K3 A). Eerst de migratie, dan de merge: de uitrolblokkade controleert dat. Zonder de schakelaar is er online niets van Evenementen te zien, ook als de migratie
er al staat.

**Import van Lynn's lijst.** De persoonlijke gegevens staan niet in de repository en niet in testdata.

- `supabase/staging/evenement-import.mjs` leest een JSON-bestand dat buiten de repository staat. Het weigert een pad
  erbinnen.
- Het controleert de grenzen en maakt één SQL-transactie: eerst de controle op het huishouden, dan het evenement,
  de lijsten en de items in volgorde. Het verbindt met niets.
- `tests/integratie/evenement-import.test.mjs` voert die SQL in de CI echt uit op een lokale database, met verzonnen
  gegevens, ook voor een onbekend huishouden (dan wordt er niets geschreven).
- Het doel is expliciet: `--project` (de project-ref van staging of `thuisplanner-beta`) en `--huishouden` (het id van
  Bas' huishouden in dat project). Beide staan bovenaan de SQL. De laatste regel toont de naam van het huishouden, zodat
  je ziet dat het het juiste is.
- Pas na Bas' expliciete akkoord voert Bas de SQL uit, of laat hij die uitvoeren, in de SQL-editor van precies dat
  project.

```sh
node thuisplanner/supabase/staging/evenement-import.mjs --bestand <pad buiten de repo>.json --project <project-ref> --huishouden <uuid> > import.sql
```

Het alternatief zonder script is de lijst in de app overtikken (4 lijsten, 30 items, ongeveer 5 minuten).

## 8. Acceptatietest (5 minuten, twee telefoons)

1. Bas: Meer → Evenementen → + → "Test verjaardag", datum over een week. Maak een lijst "Boodschappen" met een
   deadline van morgen en twee items.
2. Sanne: Meer → Evenementen. Het evenement staat er met "0 van 2 klaar". Open het en voeg een derde item toe.
3. Vink tegelijk elk een ander item af. Beide vinkjes blijven staan, op beide telefoons binnen enkele seconden, met
   de naam van wie afvinkte.
4. Herlaad de app: alles staat er nog. Agenda → Week van de datum: het evenement staat erin, de items niet. Het
   Overzicht is onveranderd.
5. Bas archiveert het evenement en maakt het ongedaan. Daarna verwijdert hij het en zet het terug met
   "Ongedaan maken".
