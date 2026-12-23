# Bèta-omgeving (V2): draaiboek en stand

Opgesteld door de bèta-integrator op 2 december 2026. Dit is een werkdocument. Het bindende kader staat in
`docs/thuisplanner-beta-voorbereiding.md` §2.1, §2.5, §3 en §4, in besluit O1 (§10) en in `docs/roadmap.md`
(voorwaarde V2). Bij een verschil gaan die documenten voor.

**Niets hieronder is uitgevoerd.** Elke online stap vraagt een eigen akkoord van de producteigenaar in de chat van de
bèta-integrator. Geheimen en wachtwoorden typt alleen de producteigenaar, in het dashboard of bij een verborgen prompt.
Ze komen nooit in de chat of in dit document.

## 1. Stand op 4 december 2026

- **Besluit O1, opzet II:** de bèta krijgt een eigen project in een nieuwe organisatie op Pro. Staging blijft gratis in
  de organisatie Thuisplanner.
- **2–3 december:** Pro werd per ongeluk geactiveerd op de organisatie Thuisplanner (staging). Die is teruggezet naar
  Free. De organisatie **Thuisplanner Beta** is aangemaakt, op Free.
- **4 december:** Supabase Support heeft bevestigd dat er **$24,19 aan tegoed** is overgezet naar Thuisplanner Beta
  (gemeld door de producteigenaar).
  - De volgende stap is dat de producteigenaar zelf **Pro activeert** in Thuisplanner Beta en het project aanmaakt
    (§4, deel 1).
  - Met het tegoed is de eerste maand Pro ($25) bijna helemaal gedekt.
- **Alleen lezend nagekeken op 4 december:**
  - De organisatie Thuisplanner staat op **Free**, met één project: `thuisplanner-staging`, ACTIVE_HEALTHY.
  - Thuisplanner Beta en het tegoed zijn **niet zichtbaar** voor de koppeling van de bèta-integrator, die alleen toegang
    heeft tot de organisatie Thuisplanner. Het tegoed controleert de producteigenaar zelf, onder Organization settings →
    Billing van Thuisplanner Beta.
- **Het bètaproject bestaat nog niet.** `beta.supabaseRef` staat op `null`, dus alle scripts en de bètabuild weigeren
  de bèta.
- **De gratis stappen G1–G5 (§3a):** gemeld als gedaan op 3 december, maar de controle van 3 en 4 december vindt geen
  `app.mijnthuisplanner.nl` en geen `thuisplanner-app.pages.dev` in de DNS. Op `thuisplanner-beta` staat ook geen
  Pages-build. G3 en G4 zijn dus nog niet aantoonbaar. G1, G2 en G5 zijn van buitenaf niet te zien.
- **Afspraak van de producteigenaar (4 december):** "Geen deployments of databasewijzigingen zonder mijn expliciete
  akkoord." Pro activeren doet hij zelf.

## 2. Wat al klaar is (en lokaal nagekeken op 2 december)

Alles hieronder staat op `thuisplanner-staging` (8874f7e; op 3 december bef0d04).

| Onderdeel | Stand |
| --- | --- |
| Omgevingsbewaking | `omgevingen.json` kent `beta` (Pages `thuisplanner-app`, `https://app.mijnthuisplanner.nl/`, afzender `Thuisplanner <noreply@mail.mijnthuisplanner.nl>`). Een bèta zonder kenmerk, of met het kenmerk van staging, wordt geweigerd. Tests groen |
| Buildmodus | `npm run build:beta` bestaat, met kenmerkbewaking en het vangnet voor nog niet uitgerolde migraties (P1, V3) |
| Migraties | `verbinding.ps1 -Ref <kenmerk> -Omgeving beta` (dry-run, daarna `-Push`). Op deze stand zijn het **28** migraties, t/m `20261201120000_schema_versie`. Komt P2 (`20261202120000`, PR #97) eerst op staging, dan gaan er **29** naar de bèta |
| Edge Functions | `functies.ps1 -Ref <kenmerk> -Omgeving beta [-Deploy]`, met de getypte bevestiging `deploy beta <kenmerk>` |
| Nacontrole | De foutieve afwijking met publishable keys is opgelost in PR #84: de schemacontrole gebruikt nu een tabel-adres. Daarmee is het open punt vóór B8 weg. Tests groen |
| Testerslijst | `thuisplanner/supabase/staging/testers.sql` (P6) |
| Toegangspoort | Registratie alleen op uitnodiging: migratie `20261125120000` (P2) |
| Scheiding | Het API-scheidingsscript (P5), voor de Access-poort (V7) |

## 3. Wat nu al kan, zonder het nieuwe Supabase-project

| # | Wat | Wie | Akkoord |
| --- | --- | --- | --- |
| N1 | Dit draaiboek en de planning bijwerken | bèta-integrator | regel A (Draft PR) |
| N2–N5 | De vier gratis stappen: Turnstile, Access en Pages, het domein `app`, en een Lettermint-token. Zie §3a | PO, in de dashboards | **één gebundeld akkoord** (§3a) |
| N6 | **De 28 migraties op een lege database:** de CI (`thuisplanner-db.yml`) zet ze bij elke PR al op een lege lokale stack, met de tests van de toegangspoort. B2 is daarna de dry-run op het echte, lege project | CI | – |

**Correctie op §2.1 van de voorbereiding:** daar staat "CNAME `app` bij TransIP". Sinds 28 oktober staat de DNS van
`mijnthuisplanner.nl` bij **Cloudflare**; de zone is actief. Het domein `app` koppel je dus in Pages zelf, en
Cloudflare maakt het DNS-record aan. Bij TransIP hoeft niets.

### 3a. De vier gratis stappen (gebundeld akkoord "Akkoord gratis stappen bèta")

Alles is gratis:
- Turnstile is gratis.
- Pages is gratis.
- Access is gratis tot 50 gebruikers.
- Een Lettermint-token kost niets; de mails tellen wel mee in het gedeelde maandtegoed, maar pas vanaf de eerste
  bètamail.

Er komt **geen werkende app online**, om twee redenen:
- de build van `thuisplanner-app` mislukt bewust zolang het bètakenmerk ontbreekt;
- Access staat vóór elk adres.

Doe de stappen in deze volgorde, zodat `app` nooit zonder Access bestaat.

**G1. Turnstile** (Cloudflare → Turnstile → Add widget)
- Widget name: `Thuisplanner app (bèta)`.
- Hostnames: alleen `app.mijnthuisplanner.nl`. Niet de website, niet `pages.dev`.
- Widget mode: **Managed**. Pre-clearance: **No**.
- Bewaar de **geheime sleutel** alleen in je wachtwoordmanager, tot B4. Die gaat naar `TURNSTILE_SECRET` en naar de
  Auth-captcha.
- Meld in de chat alleen de **sitekey** (die is openbaar, `0x4…`). Ik zet hem later als `VITE_TURNSTILE_SITEKEY` in de
  instellingen.

**G2. Access** (Cloudflare Zero Trust → Access → Applications → Add an application → Self-hosted)
- Application name: `Thuisplanner app (bèta, tijdens inrichten)`.
- Domeinen, drie regels:
  - `app.mijnthuisplanner.nl`;
  - `thuisplanner-app.pages.dev`;
  - `*.thuisplanner-app.pages.dev`.
- Policy: **dezelfde** als die van staging (Allow, alleen jouw adres en dat van Sanne).
- Session duration: zoals staging.
- Later, na de groene Access-poort (V7, een eigen akkoord), gaat alleen `app.mijnthuisplanner.nl` eraf. De twee
  `pages.dev`-regels blijven altijd (§2.5).

**G3. Pages-project** (Workers & Pages → Create → Pages → Connect to Git)
- Repository: `BasHoogstra/Thuisplanner`. Project name: **`thuisplanner-app`** (precies zo; `omgevingen.json`).
- Production branch: `thuisplanner-beta`.
  - Die branch bestaat al op GitHub, maar staat nog op een oude stand (4a1a965, 20 november) zonder `build:beta`.
  - De eerste build mislukt daardoor. Dat is goed: er komt niets online.
  - Pas bij de uitrol zet ik de branch vooruit naar een groene stand van `thuisplanner-staging`; dat is een eigen akkoord.
- Framework preset: None. Root directory: `thuisplanner/app`.
- Build command: `npm ci && npm run build:beta`. Build output: `dist`.
- Environment variables (Production): alleen `NODE_VERSION` = `22`.
  - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` en `VITE_TURNSTILE_SITEKEY` komen pas na B1.
  - **Nooit** een service-rolsleutel, databasewachtwoord of `VITE_DEMO_*`.
- Na het aanmaken, onder Settings → Builds:
  - Branch control: automatische uitrol voor de productiebranch **aan**;
  - **Preview branches: None**;
  - Build watch paths: include `thuisplanner/app/*` en `thuisplanner/sync/*`.

**G4. Het domein `app`** (Pages-project `thuisplanner-app` → Custom domains → Set up a custom domain)
- `app.mijnthuisplanner.nl`. Cloudflare stelt een CNAME naar `thuisplanner-app.pages.dev` voor in de zone
  `mijnthuisplanner.nl`. Bevestig die.
- Raak de bestaande records niet aan:
  - de website (apex en `www`);
  - de mail: MX en SPF van Migadu, DKIM, DMARC;
  - Lettermint en het subdomein `mail`.

**G5. Lettermint-token** (Lettermint → het bestaande project → API tokens → New token)
- Naam: `Thuisplanner Bèta - app`. Rechten: alleen versturen, zoals het token van staging.
- Bewaar het **alleen in je wachtwoordmanager**, tot B4 (`LETTERMINT_TOKEN`). Niet in de chat.
- Er komt geen nieuw Lettermint-project bij. Op het gratis plan is er één project, gedeeld met staging en de website
  (§2.4).

**Wat ik daarna controleer** (alleen lezend, zonder inloggen):
- `app.mijnthuisplanner.nl`, `thuisplanner-app.pages.dev` en een willekeurig preview-adres geven alle drie het
  Access-scherm of geen site.
- De DNS van `app` wijst naar `thuisplanner-app.pages.dev`.
- De website en de mailrecords zijn ongewijzigd: `controleer-online --publicatie` op `mijnthuisplanner.nl`.

Daarna meld jij in de chat:
- de sitekey;
- "G1–G5 gedaan";
- eventuele afwijkingen in het dashboard. ⚠️ De namen van knoppen en schermen kunnen in het dashboard net anders heten.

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

### 4a. De verhuizing: online terugzetten in de bèta (F-2)

`staging/herstel-online.ps1 -Ref <bèta-kenmerk> -ExportMap <map> [-MetBestanden] [-Vergelijk]` zet een export uit
`verbinding.ps1 -Export` terug in het bètaproject (`export.mjs herstel-online`, met dezelfde terugzetlogica als het
lokale herstel). Vóór er iets geschreven wordt, weigert het:
- elk ander project dan `beta.supabaseRef` (staging, productie, Huisplan, een onbekend kenmerk; nu dus alles, want het
  kenmerk staat op `null`);
- andere migraties of een andere schemavorm dan in het manifest;
- een doel dat niet leeg is: alle tabellen uit de export, `auth.users`, `auth.identities` en de bucket `documenten`. Alleen
  de vier instellingentabellen die de migraties zelf vullen (`private.instellingen`, `k1_grenzen`, `k1_verzending`,
  `uitnodigingsmail_grenzen`) mogen hun ene rij hebben. Die rij wordt vervangen door die van de export, dus ná het
  terugzetten staan de schakelaars en grenzen van staging in de bèta: controleer ze met de nacontrole (B7/B8);
- zonder de getypte bevestiging `herstel beta <kenmerk>`.

Het wachtwoord en de service-rolsleutel gaan alleen via een verborgen prompt; sessies en verversingstokens gaan bewust
niet mee.

- **Bundel V (proef):** eerst `DB_URL=<lokale stack> node export.mjs proefexport <map>`: een export met alleen verzonnen
  gegevens (de lokale database verandert niet). Dan `herstel-online.ps1 -Ref <kenmerk> -ExportMap <map> -Proef`, met de
  bevestiging `proef beta <kenmerk>`: dezelfde controles, hetzelfde schrijven en dezelfde vergelijking als bundel VI, in één
  transactie die altijd wordt teruggedraaid. Er hoeft dus niets te worden gewist. `-Proef` weigert een echte export en
  bundel VI weigert een proefexport. Niet gedekt: inloggen met een overgezet account, en bestanden.
- **Bundel VI (echt):** de verse export van staging (`verbinding.ps1 -Ref <staging> -Export -ExportMap …`, met
  `-MetBestanden` als er bestanden zijn), daarna hetzelfde commando met `-MetBestanden` als de export bestanden bevat,
  en dan `-Vergelijk` en de nacontrole. Verwijder de exportmap daarna.

Open punten voor bundel V:
- Mag `postgres` op het gehoste project `session_replication_role = replica` zetten, en in `auth.users` en
  `auth.identities` schrijven?
- Werkt TLS met `supabase-root-ca.crt` ook op de directe host `db.<kenmerk>.supabase.co`?

### 4b. B4, B6 en de controles in één keer (`beta-inrichten.ps1`)

Dit vervangt het handwerk van B4 (§5) en B6, de nacontrole van B8 en de proef van bundel V. Eerst moeten de widget van
Turnstile, het Lettermint-token en de Lettermint-webhook (§5) bestaan.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-inrichten.ps1 -Ref <kenmerk> -Uitvoeren
```

- **Zonder `-Uitvoeren` is het de proefstand:** alleen lezen en tonen wat er zou veranderen. Met `-Uitvoeren` komt eerst
  hetzelfde overzicht, en wordt er pas na de getypte bevestiging `inrichten beta <kenmerk>` geschreven.
- **Invoer (zes waarden, de geheime verborgen):** tijdelijk Supabase-token, databasewachtwoord, Turnstile-sitekey en
  -geheim, Lettermint-token en webhookgeheim. De overige geheimen maakt het script zelf.
- **Rechten van het token** (alleen dit project): *Read and write* voor **Project settings**, **Auth config** en **Edge function
  secrets**; *Read only* voor **Edge Functions**, **API keys**, **API key secrets** en **Connection pooling**. Het script toetst ze
  allemaal vooraf, ook het schrijven (met een lege opdracht, die niets verandert), en noemt alles wat ontbreekt in één keer.
- **`K1_PEPPER`** komt eenmalig op het klembord. Bewaar hem in de wachtwoordmanager: `verwijderen.ps1` heeft hem nodig en
  hij is later niet op te vragen. Het script laat hem terugplakken voordat het iets schrijft. Ging het kopiëren of plakken mis,
  kies dan `K`: dezelfde waarde komt opnieuw op het klembord, zonder de andere waarden opnieuw in te voeren.
- **Verkeerde invoer:** slaagt de controle vooraf niet, dan voer je alleen die ene waarde opnieuw in (1 t/m 6) en controleer
  je opnieuw met `C`. Ook de getypte bevestiging mag over. Alle waarden blijven alleen in het geheugen van het script.
- **Volgorde:** Vault, de elf geheimen, inloginstellingen met hook en captcha, de functies met de nieuwe geheimen (zonder
  mail), nacontrole, proefverhuizing (teruggedraaid), scheiding met tegenproef, en de controle dat het project leeg is.
- **Mislukt er iets halverwege,** dan meldt het wat wel en niet is gedaan en blijft het wachten met alle waarden in het geheugen.
  Overleg eerst; kies daarna `C` om verder te gaan. Een al bewaarde `K1_PEPPER` mag opnieuw gebruikt worden. Opnieuw draaien mag: `K1_PEPPER`, `K1_SLEUTEL` en
  het wachtrijgeheim uit Vault blijven staan. Alleen het geheim van de mail-hook wordt elke keer op beide plekken nieuw.
- **Breekt de scheidingsproef af,** dan kunnen verzonnen accounts en huishoudens achterblijven. De volgende controle vooraf
  herkent ze en ruimt ze na de getypte bevestiging op. Dat gebeurt alleen als élk account en huishouden van de proef is en het
  project daarna helemaal leeg is; anders blijft alles staan. De beheersleutel heeft op de bèta geen tabelrechten; dat hoort zo.
- **Alleen de laatste stappen over?** `beta-herstel.ps1 -Ref <kenmerk>` vraagt twee geheimen (Supabase-token en databasewachtwoord).
  Het controleert dat de eerdere stappen goed staan, ruimt na de bevestiging `herstel beta <kenmerk>` de verzonnen testgegevens op
  en draait de scheiding, de tegenproef en de leegcontrole. Het wijzigt geen geheim, instelling of recht. Ctrl+C sluit het niet.
- **Staan er al testaccounts?** Gebruik `-NietLeeg`; de proefverhuizing en de leegcontrole vervallen dan.
- `LETTERMINT_IDEMPOTENT_BEWEZEN` wordt niet gezet (pas na de bewezen proefmail).

Aan het eind toont het de drie openbare waarden voor Cloudflare Pages. Trek daarna het token in.

### 4c. Na het testen: back-up, testaccounts weg, leeg (`beta-afronden.ps1`)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-afronden.ps1 -Ref <kenmerk> -Uitvoeren
```

- Zonder `-Uitvoeren` is het de proefstand. Invoer: tijdelijk Supabase-token, databasewachtwoord, `K1_PEPPER` en **alle**
  testadressen, ook genodigden en adressen op de testerslijst. Bevestiging: `verwijder testaccounts beta <kenmerk>`.
- **Er verdwijnt niets** als er een account, tester of uitnodiging in staat die niet is genoemd, of een account dat ouder is
  dan het bètaproject. Dat laatste zijn verhuisde, echte gegevens, ook als het adres wel is genoemd.
- Volgorde: back-up met bestanden, huishoudens en bestanden weg, per adres de bestaande verwijderprocedure
  (`verwijderen.mjs`) met haar controle, technische tellers weg, leegcontrole, de back-up als proef terugzetten
  (teruggedraaid) en de nacontrole.
- **Gaat er iets mis,** dan blijft het venster wachten met alle waarden: `1` t/m `4` = die waarde opnieuw, `C` = opnieuw
  controleren en verder, `STOP` = stoppen. Ctrl+C sluit het niet. De bevestiging is elke keer opnieuw nodig. Een back-up wordt
  nooit overschreven; een volgende poging krijgt een eigen map.
- **Herstelproef:** het bestaande `hersteltoets.sh` volstaat. Het script toont aan het eind het volledige commando. Verwijder
  de back-up daarna zelf; er staan alleen testgegevens in.

### 4d. De verhuizing in één script (`beta-verhuizen.ps1`)

Dit bundelt de export van staging en bundel VI (§4a). Vanaf de start voert niemand meer iets in op staging.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-verhuizen.ps1 -Ref <kenmerk> -Uitvoeren
```

- Zonder `-Uitvoeren` is het de proefstand. Invoer: tijdelijk Supabase-token en de databasewachtwoorden van staging en de
  bèta. Bevestiging: `verhuis staging naar beta <kenmerk>`.
- **Staging wordt alleen gelezen:** alleen GET, en databasetransacties die op alleen-lezen staan.
- Volgorde: export, proef (teruggedraaid), rijen, bestanden, alles vergelijken, nacontrole. Het weigert bij wachtende
  uitnodigingsmails op staging, want de bèta zou die nog eens versturen.
- **Gaat er iets mis,** dan blijft het venster wachten, zoals bij 4c. Met `C` gaat het verder met dezelfde export. Is staging
  sinds die export gewijzigd en is de bèta nog leeg, dan maakt het vanzelf een verse. Staan de rijen er al, dan meldt het de
  wijziging alleen. Een achtergebleven oudere export noemt het aan het eind; verwijder die map zelf.
- **Is het venster toch gesloten,** dan blijft de export staan. Na overleg: hetzelfde commando met `-ExportMap <map van de eerste
  poging>`. Staan de rijen er al gelijk in, dan gaat het verder met de bestanden. Een gewijzigde bèta wordt nooit overschreven.
- **De tijdelijke export verwijderen** kan pas na een geslaagde vergelijking, en nadat de versleutelde kopie veilig staat:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-verhuizen.ps1 -Ref <kenmerk> -VerwijderExport -ExportMap <map>
```

Beide scripts zijn van begin tot eind te toetsen met `thuisplanner/supabase/tests/integratie/beta-vervolg.sh` (eigen stack,
verzonnen gegevens).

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
| `TURNSTILE_SECRET` | de geheime sleutel van de widget uit G1 |
| `MAIL_ADAPTER` | `lettermint` |
| `MAIL_AFZENDER` | `Thuisplanner <noreply@mail.mijnthuisplanner.nl>` |
| `LETTERMINT_TOKEN` | het token voor de bèta (G5) |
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

## 6. Akkoorden na Pro, gebundeld

Doel: zo weinig mogelijk vragen, en toch voor elke database- of uitrolstap een uitdrukkelijk akkoord in de chat van de
bèta-integrator. Elke bundel heeft een eigen zin. Binnen een bundel stopt alles bij de eerste fout. Het script vraagt
daarbij nog steeds de getypte bevestiging.

| Bundel | Akkoordzin | Inhoud | Online |
| --- | --- | --- | --- |
| I | "Akkoord bundel I bèta" | B1 (kenmerk in `omgevingen.json`, Draft PR) en B2 (dry-run van alle migraties) | nee |
| II | "Akkoord bundel II bèta" | B3 (migraties met `-Push` en de nacontrole), B5 (de zes functies), B7 (de schakelaars en de testerslijst) | **database en functies** |
| III | door de producteigenaar zelf, in het dashboard | B4 (geheimen, hook, Vault, Lettermint-webhook ná B5) en B6 (Auth-instellingen). Daarna controleer ik met B8 | instellingen |
| IV | "Akkoord bundel IV bèta" | `thuisplanner-beta` vooruit zetten naar een groene stand van `thuisplanner-staging`; de Pages-variabelen (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITEKEY`) zet de producteigenaar zelf; daarna de eerste uitrol van de app achter Access | **uitrol** |
| V | "Akkoord bundel V bèta" | B9 (eigen export en hersteltoets), de Access-poort (V7: scheidingsscript, H1–H19, verwijderproef) en de hersteloefening (V9) | testgegevens op de bèta |
| VI | eigen akkoord, met datum | de verhuizing van Bas en Sanne (export en import), daarna de korte reeks "Eén keer inloggen" (V11) | **gegevens** |

Access van `app.mijnthuisplanner.nl` halen en het eerste gezin uitnodigen blijven elk een apart besluit.

## 7. Planning en risico (bijgewerkt 4 december)

**Kritiek pad naar het eerste gezin:**
1. Pro activeren en het project aanmaken (PO).
2. G3 en G4 alsnog afronden (PO, 30 minuten).
3. Bundel I–IV (1 tot 1,5 werkdag, met de PO erbij voor de geheimen).
4. Bundel V: Access-poort en herstel. Een Pro-back-up bestaat pas na de eerste nacht; reken op 1 tot 2 dagen.
5. Bundel VI: de verhuizing en de korte reeks (1 dag).
6. Go/no-go en de uitnodiging.

**Wat los daarvan moet:**
- de 8-dagenproef op staging, begin uiterlijk 5 december (V11);
- P2 groen en op staging (PR #97, eigen akkoord voor de migratie);
- O6 schriftelijk (V5);
- de DPA van Supabase voor de nieuwe organisatie en de bedrijfsgegevens in de privacyverklaring (V8);
- de acceptatietest (V1).

**Herbeoordeling 14 december:** haalbaar, maar **zonder speling**.
- Staan Pro en het project er op **maandag 7 december**, dan kunnen bundel I–IV op 8 en 9 december, bundel V op 10 en
  11 december, en de verhuizing en de korte reeks op 11 tot 13 december.
- Elke dag later in stap 1 schuift het eerste gezin een dag op. Na een go/no-go op vrijdag 11 december kan een nieuwe
  datum nog vóór de feestdagen vallen (bijvoorbeeld 16 of 17 december).
- Of het later in januari wordt, is een besluit van de producteigenaar. Bij de besluiten van 25 november stond: geen
  start en support in de feestdagen.

**Kosten:** Pro $25 per maand. Het tegoed van $24,19 dekt de eerste maand bijna helemaal. Staging blijft gratis.
