# Verhuizing naar de bèta: technische voorbereiding (14 december 2026)

Opdracht van Bas via de regie (14 december, 14:08): de voorbereiding van de bèta-overstap volgens het beslispakket
(`docs/thuisplanner-overstap-beslispakket.md`, #104). Dit stuk is **alleen voorbereiding**. Er is niets online
gewijzigd, er is geen migratie, uitrol of gegevensoverdracht gedaan, en staging is niet aangeraakt (alleen gelezen).
Leesvolgorde volgens CLAUDE.md gevolgd; geen botsing met het productkompas (dit is infrastructuur, geen functie).

## 0. Bijgewerkt op 15 december: het bètaproject beoordeeld

Bas heeft de instellingen afgelezen. De bèta-integrator heeft geen toegang tot het project (B-6), dus wat hieronder "volgens
Bas" heet, is niet zelf gemeten.

| Instelling | Stand volgens Bas | Beoordeling |
| --- | --- | --- |
| Organisatie, abonnement, regio, rekengrootte | Thuisplanner Beta, Pro, eu-central-1, Micro (1 GB) | In orde, zoals gepland |
| Spend cap | Aan | In orde. Factuur nu $25 (met btw $30,25) |
| **Project-ID** | `rnywcmackcsutazdklmw` | In orde. De eerste melding miste een letter (19 van de 20); Bas bevestigde het juiste kenmerk op 15 december. Het project antwoordt (DNS en `auth/v1/health`, 401 zonder sleutel: normaal). Vastgelegd in `omgevingen.json` via PR #122; tot de merge weigeren alle scripts de bèta |
| Oude API-sleutels | Aanwezig en ingeschakeld | De functies werken dus ook zonder F-1, maar R-1 (§3) blijft: eind 2026 |
| Data API | Aan | Nodig voor de app |
| Automatically expose new tables | Uit | In orde, past bij de migraties (§2) |
| **Automatische RLS** | Onbekend | **Moet uit zijn** (zie hieronder) |
| **Enforce SSL** | Uit | **Advies: aan**, nu het project leeg is |
| **Network restrictions** | Alle adressen | **Advies: voorlopig zo laten** |
| Public schema | Nog geen tabellen | In orde; de dry-run (B2) bevestigt het |

**Automatische RLS: correctie.** Op 14 december stond hier "aan, geen nadeel". Dat was onjuist. De optie maakt, volgens de
documentatie van Supabase, een functie `rls_auto_enable` (`security definer`) in `public`, met de event trigger
`ensure_rls`. Voor de gegevens is dat onschuldig, maar onze nacontrole keurt elke onbekende `security definer`-functie in
`public` af, en `herstel-online` weigert een andere schemavorm dan die van staging. Staging heeft de trigger niet (gemeten
op 15 december). Zonder die optie missen we niets: de migraties zetten RLS zelf aan op alle tabellen in `public`, en de
nacontrole toetst dat. De eerste controle van `verbinding.ps1` (PR #120) meldt het voortaan vóór de eerste migratie.
Zelf nakijken kan in de SQL-editor van het bètaproject (alleen lezend):

```sql
select evtname, evtfoid::regproc from pg_event_trigger where evtname = 'ensure_rls'
union all
select proname, oid::regproc from pg_proc where pronamespace = 'public'::regnamespace;
```

Geen rijen: in orde. Wel `ensure_rls` of `rls_auto_enable`: melden; weghalen is een online wijziging met eigen akkoord.

**Enforce SSL.** Zonder deze instelling accepteert de database ook onversleutelde verbindingen. De API's (en dus de app)
dwingen SSL altijd al af. Onze scripts verbinden al met volledige certificaatcontrole, dus er breekt niets. Het aanzetten
herstart de database kort; op een leeg project merkt niemand dat. Plek: Database Settings, SSL Configuration.

**Network restrictions.** Die gelden alleen voor rechtstreekse databaseverbindingen, niet voor de API's, dus ze zouden de
app niet beschermen. Een thuisadres kan wisselen, en dan sluiten we onszelf buiten tijdens de verhuizing. De database blijft
beschermd door het wachtwoord en, met Enforce SSL, door versleuteling. Opnieuw bekijken na de verhuizing (na 4 januari),
als er geen rechtstreeks beheer meer nodig is.

**Bundel V is kleiner geworden.** PR #120 heeft nu een proefexport met alleen verzonnen gegevens en `herstel-online.ps1
-Proef`: alles schrijven, vergelijken en terugdraaien in één transactie. Er hoeft in de bèta dus niets te worden gewist.
Niet gedekt door de proef: inloggen met een overgezet account en het overzetten van bestanden (staging had er op
14 december geen).

**Pages (bundel IV), volgens de sessie van PR #122:** het project `thuisplanner-app` bestaat, met `app.mijnthuisplanner.nl`
gekoppeld en achter Access. Automatische deployments staan op pauze. De *build watch paths* moeten `thuisplanner/*` zijn:
anders start een wijziging van `omgevingen.json` of de migraties geen build.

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
| Automatische RLS | **Past niet bij onze controles** (gecorrigeerd op 15 december, §0); voor de gegevens zelf onschuldig. Alle tabellen in `public` hebben al RLS met beleid. Een deel van de tabellen in `private` (o.a. de k1-tabellen, `instellingen`, `testers`) heeft bewust geen RLS; krijgen ze die vanzelf, dan verandert er niets, want de `security definer`-functies (eigenaar `postgres`) en `service_role` omzeilen RLS. De nacontrole (`verbinding-controle.mjs`) en `rls_tests.sql` toetsen alleen `public`. |
| pg_cron en pg_net | De migraties maken `pg_cron` aan als die beschikbaar is (op Pro wel). De wachtrij roept `stuur-uitnodiging` aan met het eigen `WACHTRIJ_GEHEIM` (Vault), niet met een Supabase-sleutel. |

**Advies voor de instellingen van het nieuwe project:** "Automatically expose new tables" **uit** (sluit aan op de
migraties), automatische RLS **uit** (gecorrigeerd op 15 december, zie §0), Data API alleen `public` en `graphql_public` (draaiboek §4, deel 1).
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
**testexport** (verzonnen gegevens), in een transactie die wordt teruggedraaid (§0). Pas in bundel VI de echte export.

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

> **Besloten op 15 december 2026, door Bas in de chat van de bèta-integrator: K6 A.** Voorwaarden: een positieve
> Codex-review en geslaagde tests, en Bas en Sanne kunnen Thuisplanner ongestoord blijven gebruiken. Voor de uitrol zelf
> vraagt de integrator apart akkoord. Het draaiboek staat in §9.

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

## 9. Draaiboek: F-1 samen met S1 op staging (K6 A)

**Voorwaarden, gemeten op 15 december:**
- Codex: PR #118, commit `9685bc5`, twee keer beoordeeld (14 en 15 december), geen bevindingen.
- CI: alle vier de checks groen op diezelfde commit. Lokaal 74/74 functietests.
- Het uitrolscript, zonder `-Deploy`: in orde op `9685bc5`.

**Wat er online verandert:** alleen de code van de zes functies. Geen database, geen instelling, geen geheim, geen app.
De uitrol gaat vanaf precies de beoordeelde commit, dus vóór de merge van #118. Een merge naar `thuisplanner-staging`
bouwt ook de app opnieuw; die volgt apart, op een rustig moment.

**Wat Bas en Sanne merken:** als ze ingelogd zijn, niets. Een bestaande sessie gebruikt deze functies niet. Ze zijn alleen
nodig bij inloggen met een code, het wijzigen van een e-mailadres, uitnodigen en het uploaden van een document. In de
laatste 24 uur is er één functieaanroep geweest (de nachtelijke opruiming). Gaat er iets mis, dan raakt dat dus hoogstens
die vier handelingen, tot de terugval klaar is. **Niet uitloggen tijdens de uitrol.**

| Stap | Wat | Wie |
| --- | --- | --- |
| 1 | In het dashboard van staging: bestaat er bij API Keys een secret key met de naam `default`, en staan bij Edge Functions, Secrets de namen `SUPABASE_SECRET_KEYS` en `SUPABASE_PUBLISHABLE_KEYS`? Alleen de namen, nooit de waarden. Zijn de namen er niet, dan gebruikt F-1 de oude sleutels, en dat werkt nu ook. Zijn ze er wel, maar ontbreekt `default`, dan **niet uitrollen**: de functies weigeren dan | Bas |
| 2 | Uitrollen vanuit `Thuisplanner-f1` met `functies.ps1 -Ref <staging> -Deploy`; token bij de verborgen vraag, dan `deploy staging <kenmerk>` | Bas |
| 3 | Alleen lezend: zes functies actief, nieuwe versie, geen fouten in de logboeken | integrator |
| 4 | Proef: één keer inloggen met een code in een privévenster. De gewone sessies blijven open | Bas |
| 5 | Token intrekken | Bas |
| 6 | De volgende ochtend: is de nachtelijke opruiming goed gegaan (opslag met de nieuwe sleutel)? | integrator |

**Terugval:** de onlinecode van `stuur-code` en de gedeelde bestanden is gelijk aan commit `f4a7ee2` (vergeleken op
15 december). Die staat klaar in `Thuisplanner-terugval`; het script keurt hem goed. Mislukt stap 3 of 4, dan rolt Bas
die versie uit met hetzelfde commando vanuit die map. De oude sleutels werken nog, dus de oude code ook.

**Op de bèta:** dezelfde code gaat mee in bundel II, na de migraties (bundel I), met een eigen akkoord.

**Uitslag, 15 december (uitgevoerd door Bas, na zijn akkoord):**
- Alle zes functies om 11:47 UTC uitgerold vanaf `9685bc5`: versie 11, en versie 4 voor `bevestig-upload` en
  `opruimen-documenten`. Actief, `verify_jwt` uit.
- Proefinlog van Bas gelukt. In de logboeken: `k1_webhook_nieuw`, `k1_nieuwe_code`, `k1_verzending_melden` en `k1_controleer`
  gaven 200 of 204, zonder fouten. De service-rol werkt dus met de nieuwe code. Het logboek laat niet zien welke van de twee
  sleutelsoorten is gebruikt.
- Nog na te kijken: de nachtelijke opruiming van 16 december (04:07 UTC).
- **Bevinding W-1, los van deze uitrol:** de bezorgmelding van Lettermint kreeg 401 van `mail-bezorging`. De code die de
  handtekening controleert, is in deze uitrol niet gewijzigd, en de enige uitnodigingsmail op staging (22 november) staat nog op
  "aangenomen" en nooit op "bezorgd". Waarschijnlijk klopt `LETTERMINT_WEBHOOK_GEHEIM` niet met de webhook; niet bewezen.
  Gevolg: de uitnodiger ziet geen "bezorgd" of "niet bezorgd". Inloggen en versturen hebben er geen last van. Op de bèta in
  bundel III het geheim van de eigen webhook zetten en met een proefmail controleren; staging alleen met een eigen akkoord.
