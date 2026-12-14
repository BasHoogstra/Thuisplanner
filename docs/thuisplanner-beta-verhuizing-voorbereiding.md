# Verhuizing naar de bèta: technische voorbereiding (14 december 2026)

Opdracht van Bas via de regie (14 december, 14:08): de voorbereiding van de bèta-overstap volgens het beslispakket
(`docs/thuisplanner-overstap-beslispakket.md`, #104). Dit stuk is **alleen voorbereiding**. Er is niets online
gewijzigd, er is geen migratie, uitrol of gegevensoverdracht gedaan, en staging is niet aangeraakt (alleen gelezen).
Leesvolgorde volgens CLAUDE.md gevolgd; geen botsing met het productkompas (dit is infrastructuur, geen functie).

## 1. Stand op 14 december

| Onderdeel | Stand | Bron |
| --- | --- | --- |
| Pro op de organisatie Thuisplanner Beta | **Aan**, volgens de schermafdruk van Bas ("You're on Pro"), spend cap "On by default" | regiebord 14:04 |
| Project `thuisplanner-beta` | **Aangemaakt**, volgens Bas. Kenmerk, regio en rekengrootte nog niet gemeld | regiebord 14:08 |
| Inzage door de bèta-integrator | **Niet mogelijk.** De Supabase-koppeling ziet alleen de organisatie Thuisplanner (staging). Blokkade B-6 blijft: controle via de CLI met een token van Bas, of Bas leest af | `list_organizations`, 14 december |
| Bereikbaarheid van het project | **Nog niet te controleren** zonder kenmerk. Na het kenmerk: alleen lezend `https://<kenmerk>.supabase.co/auth/v1/health` en de CLI-dry-run (B2) | — |
| Functies op staging | Nog versie 10 (code van 29 november). S1 is akkoord gegeven maar nog niet uitgevoerd (het starten in een terminal werd door de veiligheidscontrole van de app geweigerd; Bas start het zelf) | `list_edge_functions`, 14 december |
| G3/G4 (Pages-project en domein `app`) | Niet aantoonbaar (NXDOMAIN op 13 december) | beslispakket §3a |

**Wat Bas nog meldt (geen geheimen):** het kenmerk, de regio (verwacht Frankfurt, eu-central-1), de rekengrootte
(verwacht Micro), "spend cap aan", en twee aflezingen in het dashboard (zie §2 en §3):
1. *Settings → API Keys:* staat er een tabblad "Legacy anon, service_role API keys", en zijn die sleutels actief?
2. *Bij het aanmaken of in Settings → Data API:* staan "Automatically expose new tables" en "automatic RLS" aan of uit?

## 2. Passen de migraties bij de API-rechten en de automatische RLS? (lokaal nagekeken)

Supabase verandert de standaard voor nieuwe projecten: nieuwe tabellen en functies in `public` krijgen **niet meer
vanzelf** rechten voor `anon`, `authenticated` en `service_role` (opt-in), en er kan automatische RLS aan staan
(RLS gaat vanzelf aan op een nieuwe tabel). Nagekeken in alle 29 migraties:

| Controle | Uitkomst |
| --- | --- |
| Rechten op tabellen in `public` | **Past.** Alle 20 tabellen en de view `event_overview` beginnen met `revoke all … from public, anon, authenticated` en geven daarna expliciet de rechten aan `authenticated` (per kolom waar nodig). Niets leunt op de automatische rechten. |
| Standaardrechten | **Past.** De migraties trekken zelf al de standaardrechten in (`alter default privileges for role postgres in schema public revoke …` voor `anon` en `authenticated`). Het nieuwe opt-in-model is dus wat Thuisplanner al deed. |
| `service_role` | **Past.** De Edge Functions gebruiken de service-rol alleen voor RPC's, en elke RPC heeft een expliciete `grant execute … to service_role`. Geen functie leest of schrijft rechtstreeks een tabel met de service-rol. `bevestig-upload` leest `documents` met het token van de gebruiker (RLS). |
| Schema `private` | **Past.** Niet via de API open (`revoke all on schema private from public, anon`); alleen `usage` voor `authenticated` en `service_role`, en toegang via `security definer`-functies. |
| Automatische RLS | **Past.** Alle tabellen in `public` hebben al RLS met beleid. Een deel van de tabellen in `private` (o.a. de k1-tabellen, `instellingen`, `testers`) heeft bewust geen RLS; krijgen ze die vanzelf, dan verandert er niets, want de `security definer`-functies (eigenaar `postgres`) en `service_role` omzeilen RLS. De nacontrole (`verbinding-controle.mjs`) en `rls_tests.sql` toetsen alleen `public`. |
| pg_cron en pg_net | De migraties maken `pg_cron` aan als die beschikbaar is (op Pro wel). De wachtrij roept `stuur-uitnodiging` aan met het eigen `WACHTRIJ_GEHEIM` (Vault), niet met een Supabase-sleutel. |

**Advies voor de instellingen van het nieuwe project:** "Automatically expose new tables" **uit** (sluit aan op de
migraties), automatische RLS **aan** (geen nadeel), Data API alleen `public` en `graphql_public` (draaiboek §4, deel 1).
Nog te bevestigen bij de dry-run (B2): dat de migraties op het lege project zonder fout doorlopen. Lokaal en in de CI
(`migraties-online`) zijn ze groen.

## 3. Nieuw risico R-1: de oude API-sleutels stoppen eind 2026

Volgens de Supabase-documentatie (gelezen op 14 december, "Migrating to publishable and secret API keys"): *de oude
`anon`- en `service_role`-sleutels werken tot het einde van 2026.* De verhuizing is op 21 december, dus tien dagen
daarvoor.

**Wat ervan afhangt:**
- `_gedeeld/k1.ts` leest `SUPABASE_SERVICE_ROLE_KEY` en stuurt die als `apikey` én als `Authorization: Bearer`. Dat
  gebruiken stuur-code, controleer-code, stuur-uitnodiging, mail-bezorging, bevestig-upload en opruimen-documenten.
  Met een nieuwe secret key (`sb_secret_…`) mag die **niet** in `Authorization: Bearer` staan (anders "Invalid JWT").
- `bevestig-upload` leest `SUPABASE_ANON_KEY`.
- De app zelf gebruikt al een publishable key (staging; de build accepteert die, `staging-build.ts`).

**Gevolg als er niets gebeurt:** zodra de oude sleutels uitgaan, falen alle functies. Dan kan **niemand meer
inloggen** (stuur-code is de Send Email-hook) en gaan er geen uitnodigingen meer uit, op staging én op de bèta. Of een
project dat in december 2026 is aangemaakt nog oude sleutels heeft, leest Bas af (§1, punt 1).

**Voorstel F-1 (code, klein):**
1. `k1.ts`: de secret key uit `SUPABASE_SECRET_KEYS` (JSON, sleutel `default`) als die er is, anders de oude
   `SUPABASE_SERVICE_ROLE_KEY`; een `sb_secret_`-sleutel alleen als `apikey`, zonder `Authorization`.
2. `bevestig-upload`: de publishable key uit `SUPABASE_PUBLISHABLE_KEYS` als die er is, anders de oude anon-sleutel;
   het token van de gebruiker blijft in `Authorization`.
3. Lokale tests (de functietests en de e2e tegen de lokale stack) met beide soorten sleutels.
4. Draft PR naar `thuisplanner-staging`, met `@codex review` door Bas.
5. Uitrollen: **op staging samen met S1** (dan in één keer, met één token), en op de bèta in bundel II. Het is geen
   migratie, dus K3 (rust op staging) blijft gelden.

Dit is noodzakelijk vóór eind december, niet per se vóór 21 december. Mijn advies is wel vóór de verhuizing, zodat
de bèta vanaf dag één goed staat en we het in de kerstdagen niet hoeven te doen. Bas kiest (kaart K6, §6).

## 4. Nieuw gat G-1: gegevens overzetten naar een online project

`export.mjs` maakt een volledige, controleerbare export van staging (database, accounts en identiteiten, bestanden,
manifest met SHA-256). Het terugzetten (`herstel`) mag nu **alleen in een database op deze computer** (127.0.0.1 of
localhost). Voor bundel VI (de staginggegevens naar de bèta, K4) is dus nog een gecontroleerde stap nodig.

**Voorstel F-2 (code):** een modus `herstel-online` in `export.mjs`, met dezelfde aanpak als `verbinding.ps1`:
- alleen het kenmerk van de bèta uit `omgevingen.json`; staging en Huisplan worden geweigerd;
- alleen in een project met precies dezelfde migraties als in het manifest, en **zonder gebruikersgegevens** (lege
  tabellen in `public`, `private` en `auth.users`); anders stopt het zonder iets te schrijven;
- in één transactie, met `session_replication_role = replica` (zo beschrijft Supabase het ook voor een herstel met
  `psql`), daarna per tabel de vergelijking met de export (`vergelijk`) en de bestanden (`vergelijk-bestanden`);
- een getypte bevestiging, en het databasewachtwoord typt Bas zelf bij een verborgen vraag.

Generale repetitie: eerst op de lokale stack (bestaande `hersteltoets.sh`), daarna in bundel V op de bèta met een
**testexport** (verzonnen gegevens), en die weer wissen. Pas in bundel VI de echte export.

Wat de verhuizing niet meeneemt (bewust): sessies en verversingstokens. Bas en Sanne loggen op de bèta dus één keer
opnieuw in; daarna begint de korte reeks V11. Staging heeft 0 bestanden; de bestandenstap blijft wel getest.

## 5. Voorbereiding per onderdeel

| Onderdeel | Wat er klaar is | Wat nog moet | Bundel |
| --- | --- | --- | --- |
| Database | 29 migraties, `verbinding.ps1 -Omgeving beta` met dry-run en nacontrole | Kenmerk in `omgevingen.json` (B1), dry-run (B2), push (B3) | I |
| Beveiliging | RLS en rechten (§2), advisors verklaard (beslispakket §9a), scheidingsscript 316/316 lokaal | E-1 (`account_preferences` in het scheidingsscript), daarna online in bundel V; advisors op de bèta na B3 | I, V |
| Authenticatie | Code-inlog via de Send Email-hook (stuur-code), Auth-instellingen in draaiboek §4 (B6) | Site URL `https://app.mijnthuisplanner.nl`, hook, captcha, mailgrens (E-8); **F-1** | II, III |
| Opslag | Privé-bucket `documenten` komt uit migratie 29 (10 MiB per bestand) | Controle na B3 dat de bucket bestaat en privé is | I |
| Back-ups | Pro: dagelijks, 7 dagen; `export.mjs` met bestanden; inrichtingspakket | Eerste nachtelijke back-up afwachten, daarna de hersteloefening (V9, E-11) | V |
| Gegevensoverdracht | Export van staging met manifest | **F-2**, de testronde, daarna de echte overdracht met eigen akkoord | V, VI |
| Functies | `functies.ps1 -Omgeving beta` | Na B3 uitrollen (B5), met F-1 | II |
| App | Build met kenmerkbewaking (`staging-build.ts`) | G3/G4 door Bas, daarna bundel IV | IV |

## 6. Planning naar 21 december

D = 14 december: Pro en het project zijn er; het kenmerk volgt. Daarmee blijft 21 december haalbaar.

| Dag | Wat | Wie | Akkoord |
| --- | --- | --- | --- |
| ma 14 dec | Kenmerk, regio, rekengrootte, spend cap en de twee aflezingen melden | Bas | — |
| ma 14 – di 15 dec | F-1 en F-2 bouwen en lokaal testen, E-1, Draft PR's; `@codex review` door Bas | bèta-integrator, Bas | K6 voor F-1 |
| di 15 dec | S1 (met F-1) op staging; daarna token intrekken | Bas typt het token | S1 (gegeven), F-1 |
| di 15 dec | Bundel I: kenmerk, dry-run, migraties | bèta-integrator, Bas typt het wachtwoord | I |
| wo 16 dec | G3/G4 aantoonbaar; bundel II (functies, Auth, mailproef) en III (geheimen, door Bas) | Bas, bèta-integrator | II, III |
| do 17 dec | Bundel IV: eerste uitrol van de app op `app.mijnthuisplanner.nl` | bèta-integrator | IV |
| do 17 – vr 18 dec | Bundel V: scheidingsscript online, verwijderproef, testoverdracht (F-2), eerste back-up en hersteloefening | bèta-integrator, Bas | V |
| **vr 18 dec** | **Go/no-go:** V1–V11 uit het beslispakket, plus F-1 online en F-2 getest | Bas | — |
| **ma 21 dec** | **Bundel VI:** export staging → bèta, vergelijking, inloggen op de bèta, start V11 en de tweede 8-dagenproef | Bas en Sanne, bèta-integrator | VI |

**Terugvalpunt:** staging blijft tijdens en na de verhuizing ongewijzigd, als terugval, tot de 8-dagenproef op de
bèta groen is (29 december). Lukt de bundel V-ronde niet vóór vrijdag, dan wordt het 4 januari (K1).

## 7. Goedkeuringen en acties voor Bas (voor het regiebord)

**Kaart K6 (keuze, via het bord):** "Wanneer gaan de functies over op de nieuwe API-sleutels?"
- A: "K6 A: F-1 vóór de verhuizing; op staging samen met S1, op de bèta in bundel II." *(advies)*
- B: "K6 B: F-1 na de verhuizing, maar vóór 31 december, op staging en de bèta samen."

**Acties van Bas zelf (geen akkoord, wel nodig):**
1. Kenmerk, regio, rekengrootte en "spend cap aan" melden in de chat van de bèta-integrator.
2. Twee aflezingen: oude API-sleutels aanwezig en actief? "Automatically expose new tables" en automatische RLS aan
   of uit?
3. G3/G4: het Pages-project `thuisplanner-app` en het domein `app` (vóór woensdag 16 december).
4. `@codex review` starten op de Draft PR's van F-1, F-2 en E-1.
5. S1 starten in een eigen terminal (de commando's staan in de chat), nadat F-1 klaar is als K6 A wordt gekozen.
6. Bestaand: O6, de uitslag van de 8-dagenproef, de DPA van Supabase, tokens intrekken.

**Akkoorden in de chat van de bèta-integrator (elk apart, ongewijzigd uit het beslispakket §7):** S1 (gegeven op
13 december, nog niet uitgevoerd), I, II, III (Bas zelf), IV, V, VI, en de merges. Nieuw in bundel V: de testoverdracht
met F-2. Nieuw in bundel VI: de echte overdracht met F-2.

## 8. Wat er bewust niet is gedaan

Geen enkele online wijziging: geen migratie, uitrol, instelling, geheim of gegevensoverdracht. Geen toegang gevraagd
of gebruikt tot Thuisplanner Beta. Staging alleen gelezen (functielijst).
