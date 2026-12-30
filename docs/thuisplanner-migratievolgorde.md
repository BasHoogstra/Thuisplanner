# Thuisplanner: migratievolgorde

Vastgelegd op 1 november 2026, bij de herstelronde na de onafhankelijke review (PR #48). Bron: de migraties in de
repository, de toegepaste stand op staging, en de branches van de andere werksporen.

## Regel

Supabase past migraties toe in de volgorde van hun versie (de tijdstempel). Een migratie met een **lager** nummer dan de
laatst toegepaste wordt "buiten de volgorde" en weigert de CLI zonder extra vlag. Daarom krijgt een nieuwe migratie altijd
een versie **na de laatst toegepaste op staging**, en vóór de nummers die andere werksporen al gereserveerd hebben, tenzij
die eerder online gaan. Een eenmaal toegepaste migratie wordt nooit herschreven of hernummerd.

## Stand

| Versie | Migratie | Stand |
| --- | --- | --- |
| `20261009120000` … `20261024120000` | KG-1 t/m de automatische uitnodigingsmail (16 migraties) | toegepast op staging |
| `20261025120000` | Vakanties | toegepast op staging (stap 9b) |
| `20261026120000` | Boodschappen "Later nodig" | toegepast op staging (stap 9b) |
| `20261027120000` | Extra inpaklijsten | toegepast op staging (stap 9b) |
| **`20261027180000`** | **Herstel bezorgmeldingen** (PR #48) | toegepast op staging (gecontroleerd 25 november 2026) |
| `20261028120000` | Vakanties-reviewpunten (V1.1) | gereserveerd; volgens de hoofdlijnsessie niet nodig (herstel in app en sync), nog niet geschreven |
| `20261029120000` | Mijn spullen & Documenten | toegepast op staging (gecontroleerd 25 november 2026) |
| `20261029130000` | Spullen: taken alleen bij gedeelde spullen (privacyherstel `tasks.possession_id`, optie A) | toegepast op staging (gecontroleerd 25 november 2026); hoort onlosmakelijk bij `20261029120000` |
| `20261030120000` | Afsprakenmodel (A2, met A1) | **niet in de repository van de bèta**: op `thuisplanner-a2-afsprakenmodel`; buiten de gezinsbèta (besluit Bas, 10 november). Krijgt bij integratie een nieuw nummer na de laatst toegepaste |
| `20261111120000` | Plannen (besluit 18) | toegepast op staging (gecontroleerd 25 november 2026) |
| `20261116120000` | Claimronde uitnodigingsmails (herstelronde review PR #54) | toegepast op staging (gecontroleerd 25 november 2026); **laatst toegepaste** (24 migraties) |
| `20261124120000` | Persoonlijke instellingen (besluit 20, PR V): `account_preferences`, `set_preference`, `reset_preferences` | in PR #58; lokaal getest; de dry-run op staging (25 november) toont alleen deze als nieuw; nog niet toegepast (eigen akkoord) |
| `20261125120000` | Besloten bèta: registratie alleen op uitnodiging, L1, R4 en L4 (pakket P2, V4) | toegepast op staging (volgens de regie stond staging op 29 november op 26 migraties). Paklijstcategorieën (P7) krijgen een nummer via de regie |
| `20261127120000` | Wanneer vakantietaken zichtbaar worden (P7c, B1–B9): `trips.task_visibility`, `tasks.trip_visibility`, checks en kolomrechten; alleen additief | gemerged met #68; toegepast op staging op 30 november 07:57 (na het incident van 29 november, akkoord Bas in de regiechat; volgens de regie 27 migraties) |
| `20261201120000` | De uitrolblokkade: `public.schema_versie()` (de hoogste toegepaste versie, leesbaar met de publieke sleutel) voor de controles vóór merge en build | nummer gereserveerd door de regie (30 november); op `claude/uitrolblokkade-migraties`; lokaal getest; nog niet toegepast (eigen akkoord). **Eerst deze migratie, dan de merge.** (28 migraties) |
| `20261202120000` | Besloten bèta, de Codex-review van PR #64: een telregister voor R4 dat niet met het huishouden verdwijnt, `uitleg_op` terug na een mislukte uitlegmail, en de storingsstand (`k1_verzending`, `k1_storing`); alleen additief | nummer gereserveerd door de regie (2 december); op `claude/p2-codex-reparaties`; lokaal getest; nog niet toegepast (eigen akkoord). **Eerst deze migratie, dan de merge.** |
| `20261203120000` | Pushmeldingen fase 1, spoor 1a (nummer gereserveerd door de regie, 4 december): toestellen, eigen herinneringen, de wachtrij voor toewijzingen, het logboek, de noodschakelaar (standaard uit), de planner en de ronde van elke minuut | op `claude/pushmeldingen-1a-database` (#99); alleen lokaal getest, bovenop P2 (`20261202120000`) opnieuw gemeten op 13 december; nog niet toegepast (akkoord 4, niet vóór 14 december). Let op: #103 (evenementen) heeft al `20261211120000`. Komt die eerder online dan deze, dan staat deze migratie online buiten de volgorde op nummer (een oudere versie na een nieuwere). Dan eerst met de regie beslissen: deze eerst toepassen, of deze migratie een nieuw nummer na `20261211120000` geven (bestandsnaam, `SCHEMA_PER_STAND`, `MELDINGEN_STAND`, de tests en deze tabel gaan dan mee) |
| `20261211120000` | Evenementen V1: `occasions`, `occasion_lists` en `occasion_items` met RLS per huishouden; alleen additief (docs/thuisplanner-evenementen.md) | nummer gereserveerd door de regie (11 december; volgorde P2 → push 1a → evenementen); op `claude/evenementen-v1`; nog niet toegepast (eigen akkoord, ná de verhuizing, K3 A). **Eerst deze migratie, dan de merge.** |
| `20261213120000` | Notities (besluit 22): `notes`, `note_items`, `note_links`, `note_pins`, eigen dagelijkse opruimronde; alleen additief | op `claude/thuisplanner-notities-982743` (#112); nog niet toegepast (eigen akkoord). **Eerst deze migratie, dan de merge.** (32 migraties) |
| `20261215120000` | Agenda 2.0: de persoonlijke voorkeur `agenda.stijl` (A of B); vervangt `voorkeur_geldig` en `reset_preferences` uit `20261203120000`, verder niets | nummer gereserveerd door de regie (15 december); op `claude/agenda2-8-migratie`, gestapeld op #99; alleen lokaal getest; nog niet toegepast (eigen akkoord, na de verhuizing). Overgenomen in de integratiebranch (28 december, akkoord Bas). **Laatste in de repository** (33 migraties). Verandert #99 een van beide functies nog, dan gaat dat hier mee |

## Eén databaseronde: push, Evenementen en Notities samen (integratiebranch, 15 december 2026)

Voorbereid op `claude/integratie-database-ronde`, zodat na de verhuizing van 21 december (besluit K3 A, #104) één
gecontroleerde ronde op staging en de bèta mogelijk is. Er is nog niets toegepast; elke uitrol vraagt Bas' akkoord.

**Volgorde, in één `db push` per project:** `20261202120000` (P2, als die er nog niet staat), `20261203120000` (push 1a,
#99), `20261211120000` (Evenementen, #103), `20261213120000` (Notities, #112), `20261215120000` (indeling van de agenda, #136).
De repository telt dan **33 migraties** en `$VerwachtAantal` is 33. Deze reeks is oplopend, dus de waarschuwing bij `20261203120000` over "buiten de volgorde" speelt
niet zolang de vijf samen gaan. De Edge Function `stuur-meldingen` (#96) is geen migratie en heeft een eigen uitrolstap.

**Samengevoegd in de volgorde** staging `caf63d0` (met #124 en #125), #99 `a9b3469`, #96 `a4338fe`, #103 `c5fa10e`, #112 `ec6b728`, #131 `099a419`, en op 28 december #136 `a634354`. Deze
branches zelf zijn niet gewijzigd. Krijgt een ervan nog een commit, dan moet die ook in deze branch.

**Alleen hier hersteld.** Een toevoeging waarvan de rij intussen door een ander is verwijderd, telt niet meer als geslaagd.
Voor Evenementen en Notities staat dat herstel alleen in deze branch, omdat het op #131 bouwt. Merge #103 en #112 daarom
niet los. Ook alleen hier: een mislukt item in een evenement blijft bewaard als je verder typt, de vensters van Evenementen slaan
één keer tegelijk op, en een notitieregel is niet aan te tikken zolang hij synchroniseert.

**Opgeloste conflicten** (overal bleven beide kanten behouden, behalve bij tellingen):

| Plek | Oplossing |
| --- | --- |
| `SCHEMA_PER_STAND`, `nacontrole.test.mjs` | Gestapeld op elkaar. Na Notities: private 19 relaties, 197 functies, 0 policies; public 29 relaties, 68 functies, 68 policies. De nacontrole op een echte lokale stack toetst het |
| Geplande taken | 9: de vijf bestaande, documenten, twee van de pushmeldingen en één van Notities. `verwachteTakenVoor` telt push en Notities onafhankelijk van elkaar |
| RLS-matrix | 103 scenario's: KG-T102 is Evenementen, KG-T110 is Notities. De matrix van push (`meldingen_tests.sql`) blijft apart |
| `sync/thuisplanner-sync.js` | Evenementen en Notities vallen allebei binnen de lagen van werkpakket A (een oude ophaalronde zet een eigen wijziging niet terug) |
| AVG-export, verwijderen, `scheiding.mjs` | Alle domeinen naast elkaar; in de realtimeproef wijzigt B nu ook een evenement, een item en zijn notities |
| `export.mjs` (`SEED_TABELLEN`) | Geen tekstconflict, wel een fout die pas samen zichtbaar werd: push 1a vult zelf `private.meldingen_config`, en het bètaherstel (#120) kende die tabel niet en zou een vers doel weigeren. De tabel staat nu in de lijst; #99 heeft dit ook nodig zodra die staging overneemt |
| `dagoverzicht.sql` | Het verwachte aantal geplande taken is 9; met de 8 van push alleen gaf het overzicht elke dag een valse "let op" |
| App (`App.tsx`, `store.ts`, `staat.ts`, `omzetten.ts`, `acties.ts`, `Meer.tsx` en dergelijke) | Beide schermen, acties en schakelaars; elk blijft online uit zonder `VITE_EVENEMENTEN` of `VITE_NOTITIES` |

## Waarom `20261027180000` voor de herstelmigratie

- De herstelmigratie is een reparatie van wat al op staging draait; ze hoort als eerste mee met de volgende uitrol.
- Met een versie direct na `20261027120000` en vóór 28, 29 en 30 komt **geen enkele** migratie buiten de volgorde, in
  welke volgorde de andere werksporen ook online gaan.
- Ze was nog nergens toegepast; het eerdere voorstel `20261031120000` is daarom zonder gevolgen hernummerd.

## Gevolgen voor de andere werksporen

- **Mijn spullen (29):** na het samenvoegen met deze herstelmigratie wordt de stand 21 migraties. De schemareferentie
  van stand 29 bouwt dan voort op `20261027180000` (private +1 relatie en +1 functie ten opzichte van stand 27), en
  `verbinding.ps1` verwacht 21. De bouwsessie werkt dat bij bij haar eigen samenvoeging.
- **Vakanties (28):** vervalt het nummer, dan verandert er niets. Komt er toch een migratie 28, dan komt die na
  `20261027180000` (geen conflict).
- **Agenda (30):** krijgt een versie na de laatste die dan in de repository staat.

## Bij elke nieuwe migratie bijwerken

`staging/verbinding-controle.mjs` (`SCHEMA_PER_STAND`, gemeten op een lege lokale database), `staging/verbinding.ps1`
(`$VerwachtAantal`), `tests/integratie/nacontrole.test.mjs` (de verschillen per stand), en dit overzicht.

**Automatisch bewaakt** (`tests/statisch.js`, "migraties: repository, overzicht, schemareferenties en het uitrolscript
stemmen overeen", met tegenproeven): elke migratie staat in dit overzicht; `$VerwachtAantal` is het aantal migraties;
de laatste migratie heeft een gemeten referentie in `SCHEMA_PER_STAND`, en elke referentie hoort bij een bestaande
migratie. Bijgewerkt op 11 november 2026 (review PR #54): het script verwachtte nog 20 migraties en dit overzicht miste
Plannen.
