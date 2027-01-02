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
| `20261202120000` | Besloten bèta, de Codex-review van PR #64: een telregister voor R4 dat niet met het huishouden verdwijnt, `uitleg_op` terug na een mislukte uitlegmail, en de storingsstand (`k1_verzending`, `k1_storing`); alleen additief | nummer gereserveerd door de regie (2 december); op `claude/p2-codex-reparaties`; lokaal getest; nog niet toegepast (eigen akkoord). **Eerst deze migratie, dan de merge.** (29 migraties) |
| `20261214120000` | Daggrens voor de uitlegmail (beveiligingsreview 31 december 2026): hoogstens 10 per 24 uur over alle adressen samen; één kolom, één functie vervangen | op `claude/inloggen-verstevigen`; nog niet toegepast (eigen akkoord). (30 migraties) Gaat vóór de functiemigraties vanaf `20261216120000` |
| `20261218120000` | De weergave van Vandaag per account: kolom `account_preferences.overzicht`, `set_overview_layout`; alleen additief, raakt `voorkeur_geldig` niet | nummer gemeld bij de regie (29 december); op `claude/vandaag-weergaven`; alleen lokaal getest; **niet toegepast (eigen akkoord van Bas)**. De app werkt ook zonder: de keuze blijft dan op het toestel. Was de laatste tot `20261219120000` (31 migraties) |
| `20261219120000` | Agenda 2.0: de persoonlijke voorkeur `agenda.stijl` (A of B); vervangt `voorkeur_geldig` en `reset_preferences` uit `20261124120000`, met alleen deze sleutel erbij en zonder `meldingen.*` | nummer gereserveerd door de regie (31 december); op `claude/agenda-indeling`, vervangt `20261215120000` uit #136 (nooit toegepast); alleen lokaal getest; **niet toegepast (eigen akkoord van Bas)**. Pas na de migratie mag `VITE_AGENDA_A=aan`. **Laatste in de repository** (32 migraties). Een latere migratie die deze functies vervangt (de meldingen, `20261221120000`), neemt `agenda.stijl` mee |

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
