# Thuisplanner: de uitrolblokkade (eerst de migratie, dan de merge)

- **Status:** gebouwd en lokaal getest op 30 november 2026, na het akkoord van Bas op het P1-vervolgvoorstel §2 ("Bouw beide
  beveiligingslagen en test deze"). Niets gemerged, uitgerold of online gemigreerd.
- **Aanleiding:** op 29 november werd #68 om 20:18 gemerged naar `thuisplanner-staging`. Cloudflare Pages bouwde en
  publiceerde de app meteen, terwijl de migratie `20261127120000` (P7c) nog niet online stond. De app kreeg HTTP 400 op
  `trips` en `tasks`, en staging was tot de migratie de volgende ochtend onbruikbaar.

## 1. De regel

Een merge naar een omgevingstak is meteen een uitrol. Daarom geldt altijd:

1. **Eerst de migratie** (met `verbinding.ps1 -Bijwerken`, en een afzonderlijk akkoord);
2. **dan de merge** (= de uitrol, ook met een afzonderlijk akkoord).

Migraties zijn altijd **uitbreidend**: een oude app moet met de nieuwe database blijven werken. Een rollback van alleen de
app is dan veilig. Andersom (een nieuwe app op een oude database) wordt niet ondersteund. Sinds 30 november toont de app in
dat geval "Thuisplanner wordt bijgewerkt. Probeer het later opnieuw." (P7c).

## 2. Twee lagen

| Laag | Waar | Wanneer | Wat er gebeurt bij een migratie die nog niet online staat |
| --- | --- | --- | --- |
| 1 | GitHub-job `migraties-online` (`.github/workflows/thuisplanner-migraties-online.yml`) | op elke PR naar `thuisplanner-staging` | de job wordt rood; als verplichte check in de ruleset kan de PR niet gemerged worden |
| 2 | de Pages-build (`app/scripts/staging-kenmerk.mjs`, draait bij `build:staging`, `build:beta`, `build:productie`) | bij elke build, ook een handmatige "Retry deployment" | de build stopt; de vorige uitrol blijft staan |

Beide gebruiken dezelfde regels (`supabase/staging/migraties-online.mjs`):

- **online gelijk aan of verder dan de repository:** in orde. Online verder kan gebeuren als een migratie van een andere
  PR al is toegepast; dat is veilig, want migraties zijn uitbreidend.
- **de repository heeft een migratie die online nog niet staat:** fout, met de ontbrekende versies in de melding.
- **de online stand is niet te lezen** (geen verbinding, verkeerde sleutel, een serverfout): fout, nooit stil goedkeuren.

## 3. Hoe "wat staat online" gelezen wordt

- De migratie `20261201120000_schema_versie` (nummer gereserveerd door de regie) maakt
  `public.schema_versie()`. Die geeft alleen de hoogste toegepaste migratieversie terug, of null zonder
  migratiegeschiedenis (de nabootsing in de tests).
- De functie is `security definer` met een vast, leeg `search_path`, en is uitvoerbaar voor `anon` en `authenticated`.
- Dat zijn twee bewuste, smalle uitzonderingen op de huisregels: geen `security definer` in `public`, en geen functies
  voor `anon`. Ze zijn vastgelegd in `tests/statisch.js` (alleen `schema_versie`) en in KG-T74 (`kg_zonder_poort`).
- KG-T101 bewaakt de functie met tegenproeven:
  - het antwoord klopt, voor `anon` en voor `authenticated`;
  - `anon` krijgt geen toegang tot `private` en leest geen rijen;
  - de functie is niet uitvoerbaar voor PUBLIC;
  - het `search_path` is leeg;
  - er is geen andere `security definer` in `public`.
- Gelezen wordt met de **publieke (anon-)sleutel**. Die staat al in de gebouwde app; er gaat geen databasewachtwoord of
  service-rolsleutel naar GitHub of Pages.
  - **GitHub:** de repositoryvariabele (of het secret) `THUISPLANNER_STAGING_ANON_KEY`. Bas zet die zelf.
  - **Pages:** de bestaande `VITE_SUPABASE_ANON_KEY` van de build.

## 4. De eerste keer (voordat `schema_versie` online staat)

De controle mag niet onterecht blokkeren, maar ook niet stil goedkeuren:

- **GitHub-job (met de basis van de PR):** ontbreekt de functie online, dan geldt:
  - een PR **zonder** nieuwe migraties wordt doorgelaten, met een waarschuwing. Zo blokkeert de check geen ander werk
    zolang de functie nog niet bestaat;
  - een PR **met** nieuwe migraties wordt tegengehouden: die migraties staan dan zeker niet online. Dat geldt ook voor
    de PR die `schema_versie` zelf toevoegt, en dat is terecht.
- **Pages-build (zonder basis):** een ontbrekende functie is altijd een fout. Na de merge van deze PR staat de functie al
  online, want eerst de migratie, dan de merge.

**Volgorde voor deze PR zelf:**
1. de migratie `schema_versie` op staging (met akkoord, `verbinding.ps1 -Bijwerken`);
2. de job `migraties-online` op de PR opnieuw starten (Re-run): die wordt dan groen;
3. de merge (met akkoord).

Daarna zet Bas de job als verplichte check in de ruleset van `thuisplanner-staging`. Later komt dezelfde migratie op de bèta,
met een eigen akkoord. Dan krijgt de job ook die tak, met de sleutel van de bèta.

## 5. Tests

- `app/tests/migraties-online.test.ts`: het oordeel (repository vóór, gelijk aan en achter op online; de incidentstand van
  #68; een ontbrekende functie met en zonder nieuwe migraties; een onverwacht antwoord), het lezen via een nagebootste
  PostgREST op 127.0.0.1 (een versie, PGRST202, 401, 500, geen verbinding, geen sleutel) en het script zoals de job het
  aanroept.
- `app/tests/staging-kenmerk.test.ts`: de build gaat door als alles online staat. Ze stopt bij een migratie die nog niet
  online staat, bij een ontbrekende functie, een verkeerde sleutel, een serverfout, geen verbinding of geen sleutel. De
  testingang `KG_MIGRATIES_ONLINE_URL` werkt alleen naar 127.0.0.1; een uitschakelaar is er niet.
- `supabase/tests/rls_tests.sql`: KG-T101 met 4 tegenproeven. De nacontrole kent de nieuwe stand: public +1 functie.
- Op een lokale stack (1 december 2026), in de volgorde van een echte uitrol:
  - **zonder `schema_versie`** (27 migraties): de job houdt de PR met `20261201120000` tegen, laat een PR zonder nieuwe
    migraties door ("doorgelaten zonder vergelijking"), en de build weigert;
  - **na de migratie** (28): `anon` leest `"20261201120000"`; de job en de build zijn groen; met een verkeerde sleutel
    weigert de build (401);
  - **de repository vóór online** (een tijdelijke extra migratie): de job en de build weigeren beide, met precies die
    versie in de melding; zonder die migratie weer groen;
  - **achterwaartse compatibiliteit:** de RLS-matrix 101 van 101 (KG-T101 met een echte migratiegeschiedenis), nacontrole
    en integratie 15 van 15 (waaronder "anon krijgt niets"), en de lokale e2e van de app (synchronisatie en vakantietaken)
    15 geslaagd op de database met `schema_versie`.
