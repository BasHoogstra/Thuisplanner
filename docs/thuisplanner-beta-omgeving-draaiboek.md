# Bèta-omgeving (V2): draaiboek en stand

Opgesteld door de bèta-integrator op 2 december 2026. Dit is een werkdocument. Het bindende kader staat in
`docs/thuisplanner-beta-voorbereiding.md` §2.1, §2.5, §3 en §4, in besluit O1 (§10) en in `docs/roadmap.md`
(voorwaarde V2). Bij een verschil gaan die documenten voor.

**Niets hieronder is uitgevoerd.** Elke online stap vraagt een eigen akkoord van de producteigenaar in de chat van de
bèta-integrator. Geheimen en wachtwoorden typt alleen de producteigenaar, in het dashboard of bij een verborgen prompt.
Ze komen nooit in de chat of in dit document.

## 1. Stand op 2 december 2026

- **Besluit O1, opzet II:** de bèta krijgt een eigen project in een nieuwe organisatie op Pro. Staging blijft gratis in
  de organisatie Thuisplanner.
- **Wat er gebeurd is:** Supabase Pro is per ongeluk geactiveerd op de organisatie **Thuisplanner**, waarin
  `thuisplanner-staging` (`mcyjpnnjqxlqfwqhkqrl`) staat.
  - De producteigenaar heeft Supabase Support gevraagd om een terugbetaling of verrekening.
  - De spend cap staat aan; dat is gecontroleerd.
- **Het bètaproject bestaat nog niet.** In `thuisplanner/omgevingen.json` staat `beta.supabaseRef` daarom nog op
  `null`. Daardoor weigeren alle scripts en de bètabuild de bèta. Dat is bewust zo.
- **Afspraak van de producteigenaar (2 december):** nog geen betaalde projecten of organisaties aanmaken. Werk dat niet
  van het nieuwe project afhangt, gaat wel door.

## 2. Wat al klaar is (en lokaal nagekeken op 2 december)

Alles hieronder staat op `thuisplanner-staging` (8874f7e).

| Onderdeel | Stand |
| --- | --- |
| Omgevingsbewaking | `omgevingen.json` kent `beta` (Pages `thuisplanner-app`, `https://app.mijnthuisplanner.nl/`, afzender `Thuisplanner <noreply@mail.mijnthuisplanner.nl>`). Een bèta zonder kenmerk, of met het kenmerk van staging, wordt geweigerd. Tests groen |
| Buildmodus | `npm run build:beta` bestaat, met kenmerkbewaking en het vangnet voor nog niet uitgerolde migraties (P1, V3) |
| Migraties | `verbinding.ps1 -Ref <kenmerk> -Omgeving beta` (dry-run, daarna `-Push`). Op deze stand zijn het **28** migraties, t/m `20261201120000_schema_versie` (staging had er bij stap B 26) |
| Edge Functions | `functies.ps1 -Ref <kenmerk> -Omgeving beta [-Deploy]`, met de getypte bevestiging `deploy beta <kenmerk>` |
| Nacontrole | De foutieve afwijking met publishable keys is opgelost in PR #84: de schemacontrole gebruikt nu een tabel-adres. Daarmee is het open punt vóór B8 weg. Tests groen |
| Testerslijst | `thuisplanner/supabase/staging/testers.sql` (P6) |
| Toegangspoort | Registratie alleen op uitnodiging: migratie `20261125120000` (P2) |
| Scheiding | Het API-scheidingsscript (P5), voor de Access-poort (V7) |

## 3. Wat nu al kan, zonder het nieuwe Supabase-project

| # | Wat | Wie | Akkoord |
| --- | --- | --- | --- |
| N1 | Dit draaiboek en de planning bijwerken | bèta-integrator | regel A (Draft PR) |
| N2 | **Cloudflare Turnstile:** een nieuwe, gratis widget voor de hostname `app.mijnthuisplanner.nl`, modus "Managed". De sitekey is geen geheim en gaat later naar Pages (`VITE_TURNSTILE_SITEKEY`). De geheime sleutel bewaar je alleen in je wachtwoordmanager, tot B4 | PO, in het dashboard | eigen akkoord (gratis) |
| N3 | **Cloudflare Pages:** het project `thuisplanner-app` aanmaken, zonder uitrol. Previews op **None**. Access op `thuisplanner-app.pages.dev`. De eerste build mislukt bewust zolang het bètakenmerk ontbreekt | PO, met de checklist hieronder | eigen akkoord (gratis) |
| N4 | **DNS:** `app.mijnthuisplanner.nl` als CNAME naar `thuisplanner-app.pages.dev`. Tijdens het inrichten zet je Access op `app` (O3/C) | PO | eigen akkoord |
| N5 | **Lettermint:** nagaan of de bèta een eigen API-token krijgt. Advies: ja, anders dan op staging (§2.1: nieuwe geheimen) | PO | – |
| N6 | **De 28 migraties op een lege database:** de CI (`thuisplanner-db.yml`) zet ze bij elke PR al op een lege lokale stack, met de tests van de toegangspoort. B2 is daarna de dry-run op het echte, lege project | CI | – |

N3 en N4 kunnen ook wachten tot het project er is. Er is geen haast, zolang ze vóór B5 klaar zijn.

## 4. Zodra het bètaproject bestaat (deel 1 en 2)

**Deel 1, de producteigenaar in het Supabase-dashboard:**
- de organisatie op Pro, met de spend cap aan en de DPA getekend;
- het project `thuisplanner-beta`: Frankfurt (eu-central-1), Micro, het databasewachtwoord alleen in de
  wachtwoordmanager;
- daarna de instellingen vóór de migraties:
  - Data API: alleen `public` en `graphql_public`;
  - `pg_graphql` uit;
  - Realtime "Allow public access" uit;
  - Email aan, Confirm email aan, sign-up aan;
  - Site URL `https://app.mijnthuisplanner.nl`.

Daarna meldt de producteigenaar in de chat de **organisatienaam, het projectkenmerk, de regio en "spend cap aan"**.
Nooit een wachtwoord of sleutel.

**Deel 2, elke stap met een eigen akkoord:**

| # | Stap | Online | Wie typt geheimen |
| --- | --- | --- | --- |
| B1 | `beta.supabaseRef` in `omgevingen.json` (featurebranch, Draft PR) | nee | – |
| B2 | Dry-run `verbinding.ps1 -Ref <kenmerk> -Omgeving beta` (leeg project, 28 migraties) | nee | PO |
| B3 | Hetzelfde met `-Push`, de getypte bevestiging en de nacontrole | **schema** | PO |
| B4 | Geheimen, hook, Turnstile, Lettermint-webhook en Vault (checklist §5) | **instellingen** | PO |
| B5 | `functies.ps1 -Ref <kenmerk> -Omgeving beta -Deploy` (na B3) | **functies** | – |
| B6 | Auth-instellingen (§2.5): JWT 3600 s, rotatie van refresh-tokens met 10 s marge, geen time-box, geen inactiviteitslimiet, geen single session, "Token refresh" ≥ 150 per 5 min, OTP 10/600, captcha aan | **instellingen** | PO |
| B7 | Schakelaars (`wachtwoordsessies` uit, `sessiecontrole` aan, `huishouden_open` uit, `onderhoud` leeg) en `testers.sql` | **gegevens** | – |
| B8 | Nacontrole `verbinding-controle.mjs na` met `KG_OMGEVING=beta`, plus een schermafdruk van de Auth-instellingen (testpunt 12) | nee | PO |
| B9 | Eerste eigen export plus de hersteltoets (§4, laag 2 en 4) | nee | PO |

Daarna komen de handelingen 6–12 uit §2.5: de app uitrollen, de Access-poort (V7), back-ups en herstel (V9), de
verhuizing van Bas en Sanne, en de korte reeks van "Eén keer inloggen".

## 5. Checklist B4: geheimen voor de bèta

Elke waarde is **nieuw en anders dan op staging**. Je maakt elke willekeurige waarde met het commando uit
`docs/thuisplanner-staging-overstap.md` stap 6, in je eigen PowerShell-venster. De waarde gaat rechtstreeks naar het
klembord; daarna leeg je het klembord. `<kenmerk>` is het projectkenmerk van de bèta.

**Edge Functions → Secrets (13):**

| Naam | Waarde voor de bèta |
| --- | --- |
| `K1_PEPPER` | nieuw, 32 bytes base64 |
| `K1_SLEUTEL` | nieuw, 32 bytes base64, een andere waarde |
| `K1_HOOK_SECRET` | het geheim dat Supabase maakt bij de Send Email-hook |
| `K1_CAPTCHA` | `aan` |
| `TURNSTILE_SECRET` | de geheime sleutel van de widget uit N2 |
| `MAIL_ADAPTER` | `lettermint` |
| `MAIL_AFZENDER` | `Thuisplanner <noreply@mail.mijnthuisplanner.nl>` |
| `LETTERMINT_TOKEN` | het token voor de bèta (N5) |
| `LETTERMINT_WEBHOOK_GEHEIM` | het `whsec_…` van de nieuwe webhook |
| `LETTERMINT_IDEMPOTENT_BEWEZEN` | `ja`, maar alleen als een proefmail vanaf de bèta ook voor SPF, DKIM en DMARC `pass` geeft (zoals stap 3 op staging); anders weglaten |
| `LETTERMINT_ROUTE` | alleen als het niet de standaardroute is |
| `APP_URL` | `https://app.mijnthuisplanner.nl` |
| `WACHTRIJ_GEHEIM` | nieuw, 32 bytes base64; dezelfde waarde gaat in Vault |

**Send Email-hook:** HTTPS naar `https://<kenmerk>.supabase.co/functions/v1/stuur-code`. Met "Generate secret" maak je
het geheim; dat zet je bij `K1_HOOK_SECRET`.

**Lettermint-webhook:**
- adres `https://<kenmerk>.supabase.co/functions/v1/mail-bezorging?aanbieder=lettermint`;
- gebeurtenissen: `message.delivered`, `message.hard_bounced`, `message.failed`, `message.suppressed` en
  `message.policy_rejected`.

Dit kan pas ná B5.

**Vault** (alleen in de SQL-editor):
- `thuisplanner_wachtrij_url` = `https://<kenmerk>.supabase.co/functions/v1/stuur-uitnodiging`; het adres moet met
  `https://` beginnen (L5);
- `thuisplanner_wachtrij_geheim` = dezelfde waarde als `WACHTRIJ_GEHEIM`.

## 6. Planning en risico

- **Afhankelijkheid:** spoor C (V2, V7, V9) en de verhuizing wachten op het bètaproject. Dat project komt in een
  nieuwe organisatie op Pro, en die maakt de producteigenaar pas aan na een eigen akkoord. Het antwoord van Supabase
  Support hoeft daar niet op te wachten: de nieuwe organisatie staat los van de terugbetaling op Thuisplanner.
- **Inschatting:** na het aanmaken kosten B1–B9 met de Pages-uitrol ongeveer 1 tot 2 werkdagen, als de
  producteigenaar beschikbaar is voor de geheimen en de akkoorden. Daarna duren de Access-poort, de hersteloefening, de
  verhuizing en de korte reeks samen nog enkele dagen (roadmap, "Versnelling").
- **Gevolg voor 14 december:** bestaat het bètaproject uiterlijk **maandag 7 december**, dan blijft de start haalbaar.
  Later dan ongeveer 9 december schuift de start van het eerste gezin op.
- **De 8-dagenproef** (uiterlijk 5 december, §2.5) hangt hier niet van af: die loopt op staging.
- **Kosten:** zolang Thuisplanner op Pro staat en de nieuwe organisatie er ook komt, betaal je tijdelijk dubbel (2 × $25
  per maand). Thuisplanner terugzetten naar Free hangt af van het antwoord van Support. Dat is een besluit van de
  producteigenaar.
