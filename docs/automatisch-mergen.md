# Automatisch mergen van pull requests

- **Status:** voorstel, gebouwd en lokaal getest op 2 december 2026. **Niet actief.** Geen auto-merge aangezet, geen
  ruleset gewijzigd, niets gemerged. Tot het akkoord van Bas gelden de bestaande merge- en uitrolafspraken.
- **Doel (Bas):** niet langer iedere reguliere PR met de hand mergen, zonder de veiligheid van de huidige werkwijze op te
  geven.
- **Botsing met de roadmap (gemeld vóór activering):** `docs/roadmap.md` zegt "Elke commit, merge, migratie, deployment en
  elk gezin houdt een afzonderlijk akkoord." Een automatische merge naar `thuisplanner-staging` is een merge én een
  staginguitrol zonder akkoord per PR. Activeren kan dus pas na een expliciet besluit van Bas dat deze regel voor de
  PR's binnen de regels van §3 vervangt door één akkoord op die regels. Migraties, productie/bèta en alles buiten §3
  houden hun eigen akkoord.

## 1. Inventarisatie (2 december 2026)

### Workflows (`.github/workflows`)

| Workflow | Tak van het bestand | Wanneer | Job(s) = checknaam |
| --- | --- | --- | --- |
| Thuisplanner app (KG-2) | staging | PR met `thuisplanner/app/**`, `thuisplanner/sync/**` | `app` |
| Thuisplanner database en sync | staging | PR met `thuisplanner/**`, `tests/thuisplanner.test.js` | `database`, `supabase-integratie`, `supabase-tegenproeven` |
| Thuisplanner migraties online | staging | elke PR naar `thuisplanner-staging` | `migraties-online` |
| Regiebord | staging | PR met `tools/regiebord/**` | `bord` |
| Agent coordination tests | staging | PR met `thuisplanner/coordination/**` | `coordination` |
| Thuisplanner beta-status | main | `workflow_run` van app/database | werkt issue #28 bij |
| Nachtelijke testronde | main | schedule 02:17 UTC | roept app en database aan op staging |

Geen enkele workflow merget, rolt uit of schrijft naar een online database.

### Rulesets en branch protection

| Ruleset | Takken | Regels |
| --- | --- | --- |
| Bescherming main — Thuisplanner | `main` | niet verwijderen, geen force-push, PR verplicht (0 goedkeuringen), gesprekken afgehandeld, extra goedkeuring bij niet-toegeschreven wijzigingen |
| Vangnet main en staging | `main`, `thuisplanner-staging` | niet verwijderen, geen force-push, PR verplicht (0 goedkeuringen) |

- **Er zijn geen verplichte statuschecks.** Een rode of ontbrekende check houdt een merge nu niet tegen; dat doet alleen
  de discipline van wie merget. (De uitrolblokkade-documentatie noemt `migraties-online` als toekomstige verplichte check;
  die is nog niet ingesteld.)
- Geen bypass-actoren. Klassieke branch protection: alleen `main` en `thuisplanner-staging` staan als beschermd.
- Repository-instellingen: `allow_auto_merge` staat **aan** (de GitHub-knop "Enable auto-merge" is dus al beschikbaar),
  merge, squash en rebase toegestaan, "update branch" uit, branches niet automatisch verwijderd.

### Wie is wie op GitHub

- Alle PR's van Claude-sessies staan op naam van **BasHoogstra**: de sessies gebruiken Bas' `gh`-login. GitHub ziet
  Claude en Bas dus als dezelfde persoon. Een goedkeurende review van "een ander" bestaat daardoor niet, en een
  ruleset kan Claude niet van Bas onderscheiden (zie §5, restrisico 1).
- Codex reviewt als `chatgpt-codex-connector[bot]` (type Bot). Dat account kan niemand anders gebruiken. Codex zet een
  samenvatting met `<!-- codex-review-state:v1 {...} -->` (`commit_sha`, `status`, `has_any_findings`,
  `has_unresolved_findings`, plus een aparte `security_review`) en werkt die bij elke review bij.

### Cloudflare Pages en andere uitrol

| Tak | Uitrol bij een merge | Gemeten |
| --- | --- | --- |
| `thuisplanner-staging` | **Ja, altijd**: Cloudflare Pages bouwt en publiceert staging (check-run "Cloudflare Pages" van de app `cloudflare-workers-and-pages` op de mergecommit) | Ook PR's met alleen `tools/regiebord` of documentatie (#76, #79, #80, #83) gaven een uitrol. De build watch paths beperken dus niets, of staan op alles. Mislukte build gemeten bij #78 (uitrolblokkade, laag 2). |
| `main` | **Ja**: GitHub Pages (legacy, root van `main`) publiceert de Huisplan-site | deployments `github-pages` op `main` |
| `thuisplanner-beta` | bèta/productie (`app.mijnthuisplanner.nl`), apart Pages-project | niet automatisch: buiten deze regeling |

Conclusie: **elke automatische merge naar `thuisplanner-staging` is een staginguitrol.** De poortwachter meldt dat bij
elke merge, stapelt geen merges op een lopende of mislukte uitrol, en leest de uitkomst van de uitrol terug.

Nog te bevestigen bij de eerste echte merge: dat Cloudflare ook bouwt als de merge door `github-actions[bot]` gebeurt
(de beperking "GITHUB_TOKEN start geen nieuwe runs" geldt voor GitHub Actions, niet voor webhooks naar GitHub-apps zoals
Cloudflare). Bouwt Cloudflare dan niet, dan blijft de uitrol op "bezig" staan en merget de poortwachter niets meer
(veilig falen); het logboek laat dat zien.

## 2. Hoe het werkt

```
CI klaar / Codex-review / elk kwartier
        │  (starter op main: .github/workflows/automatisch-mergen-start.yml)
        ▼
ronde op thuisplanner-staging (.github/workflows/automatisch-mergen.yml → tools/automerge/start.mjs)
        │  checkt alleen thuisplanner-staging uit, nooit code van een PR
        ▼
per open PR naar thuisplanner-staging: beoordeel()  →  mergen | wachten | bas
        │
        ├─ modus "proef" (standaard): niets mergen, alleen melden
        ├─ modus "aan": hoogstens één merge per ronde, met de commit-sha als slot
        ▼
logboek-issue "Automatisch mergen: logboek en uitzonderingen" (+ JSON voor de regie)  →  regie  →  regiebord
```

- **Het oordeel** staat in `tools/automerge/beslis.mjs`, de regels in `tools/automerge/regels.mjs`. Puur, zonder
  netwerk, met tests per voorwaarde (`tools/automerge/test/`).
- **Modus:** de repositoryvariabele `AUTOMERGE_MODUS`. Alleen precies `aan` merget; leeg of iets anders is de
  proefmodus. Uitzetten = de variabele weghalen (werkt bij de volgende ronde).
- **Merge:** `PUT /pulls/{n}/merge` met `merge_method: merge` (zoals nu) en `sha` = de beoordeelde commit. Is de PR
  intussen veranderd, dan weigert GitHub (409) en volgt de volgende ronde.
- **Eén per ronde:** na een merge wachten de andere PR's tot de staginguitrol klaar is én tot ze zijn bijgewerkt met de
  nieuwe basis (dan draaien CI en Codex opnieuw op de echte combinatie).
- **Meldingen:** op een PR die naar Bas gaat of gemerged wordt, één reactie met de redenen (bijgewerkt, niet
  herhaald). In het logboek-issue een overzicht, en een nieuwe reactie (= een melding voor wie het issue volgt) alleen
  bij een merge, een nieuwe uitzondering of een mislukte uitrol.

## 3. De regels (ter goedkeuring)

Een PR wordt **alleen** automatisch gemerged als alles hieronder waar is. Wat niet te lezen is, telt nooit als
geslaagd.

**Voorwaarden (anders: wachten op de maker)**

1. De PR is open, geen concept, naar `thuisplanner-staging`, uit deze repository (geen vork).
2. **CI:** alle check-runs en statussen op de laatste commit zijn geslaagd (`success`, `neutral` of `skipped`; niet
   `cancelled`, `timed_out` enz.), en de verplichte checks voor de gewijzigde paden bestaan én zijn geslaagd:
   `migraties-online` altijd; `app` bij app/sync; `database`, `supabase-integratie`, `supabase-tegenproeven` bij
   `thuisplanner/**`; `bord` bij het regiebord; `coordination` bij agentcoördinatie. Een ontbrekende check is niet groen.
3. **Codex:** een review van `chatgpt-codex-connector[bot]` van precies de laatste commit, status `completed`, zonder
   bevindingen (`has_any_findings` en `has_unresolved_findings` beide `false`). Alleen dat bot-account telt.
4. **Bevindingen afgehandeld:** geen open reviewdraden (ook verouderde niet), geen openstaande "wijzigingen gevraagd".
5. **Geen conflicten** (`mergeable` waar) en **bij met de basis** (0 commits achter): anders zagen CI en Codex een oude
   basis.
6. De vorige staginguitrol is geslaagd en niet meer bezig.

**Uitzonderingen (altijd Bas, ook als alles groen is)**

7. **Database:** alles onder `supabase/` (migraties, functies, RLS, databasetests en -scripts) en elk `.sql`-bestand.
8. **Beveiliging en privacy:** bestanden met in het pad o.a. auth, inlog, sessie, privacy, privé, beveilig, geheim,
   token, toegang, rechten, RLS, policy, CSP, Turnstile, uitnodiging, account, leden, push, melding, service worker,
   omgeving, export, import, verwijder, diagnose, analytics (ook bij hernoemen); een beveiligingsbevinding van Codex.
9. **Uitrol en leveringsketen:** `.github/`, `tools/automerge/` (deze regeling zelf), `package.json`/`package-lock.json`,
   build- en testconfiguratie, `thuisplanner/app/public/` en `scripts/`, `omgevingen.json`, `.env*`, `_headers`.
10. **Productkompas en instructies:** `PRODUCT_PRINCIPLES.md`, `docs/productkompas-beslissingen.md`, `docs/roadmap.md`,
    `AGENTS.md`, `SECURITY.md`, `CLAUDE.md`.
11. **Groot:** meer dan 300 gewijzigde functionele regels, meer dan 12 functionele bestanden of meer dan 40 bestanden
    (documentatie en tests tellen niet mee voor de eerste twee).
12. **Tests verzwakken:** een testbestand wordt verwijderd.
13. **Onbekend pad:** alles buiten de toegestane lijst (documentatie, `CHANGELOG.md`, de bordpagina en haar tests,
    `thuisplanner/app/src`, app-tests, `thuisplanner/sync`, `thuisplanner/coordination`). Dus ook de Huisplan-site, de
    website en `.gitattributes`.
14. **Productie-uitrol:** een andere basistak dan `thuisplanner-staging` (`main` = Huisplan-site live, de bèta).
15. **Signalen:** labels `niet-automatisch`, `database`, `beveiliging`, `security`, `privacy`, `uitrol`, `productie`,
    `akkoord-bas`; titelwoorden migratie, database, beveilig, security, privacy, RLS, uitrol, productie, bèta, geheim.
16. **Twijfel:** een onleesbare Codex-status, onleesbare reviewdraden, een onvolledige bestandenlijst, een onbekende
    of mislukte staginguitrol.

Wat er bij een uitzondering gebeurt: niets. De PR blijft open, krijgt een reactie met de reden en staat in het logboek
onder "Aandacht van Bas nodig". Bas merget zelf, zoals nu, na zijn eigen akkoord in de chat.

## 4. Waarom Claude zijn eigen werk niet kan goedkeuren

- **Wie merget:** de workflow, met het `GITHUB_TOKEN` van de run, niet een Claude-sessie. Claude zet geen auto-merge aan
  en merget niet zelf (dat blijft verboden zonder Bas' akkoord).
- **Het onafhankelijke oordeel:** Codex van de laatste commit. Alleen reacties van het bot-account tellen; een
  gekopieerde `codex-review-state` van Bas' account (waarmee Claude werkt) wordt genegeerd (test). Een nieuwe commit
  maakt een oude review ongeldig.
- **De regels zelf:** een PR die `tools/automerge/` of `.github/` wijzigt, gaat nooit automatisch, en de ronde draait
  altijd de versie van `thuisplanner-staging`, nooit die van de PR. Claude kan de poort dus niet via een PR
  versoepelen zonder dat Bas die PR zelf merget.
- **Geen label als goedkeuring:** labels kunnen alleen een PR tegenhouden, nooit doorlaten.
- **Draden afhandelen** doet de maker (dat kan Claude zijn). Daarom telt dat niet als goedkeuring: de review van Codex
  op de laatste commit moet daarna zonder bevindingen zijn.

## 5. Restrisico's en aanbevelingen

1. **Claude werkt met Bas' GitHub-identiteit.** Technisch kan een sessie daarmee nog steeds zelf mergen, de variabele
   `AUTOMERGE_MODUS` zetten of een draad sluiten. Deze regeling verandert dat niet; de afspraak "Claude merget niet"
   blijft de bescherming. Aanbeveling (apart besluit): een eigen GitHub-account of fine-grained token voor Claude
   zonder merge- en beheerrechten, en dan in de ruleset alleen Bas en de workflow laten mergen.
2. **Geen verplichte checks in de ruleset.** De poortwachter controleert de checks zelf, maar een merge met de hand kan
   nog steeds met rode CI. Aanbeveling (apart besluit): `migraties-online` als verplichte check op
   `thuisplanner-staging` (zoals al gepland in `docs/thuisplanner-uitrolblokkade.md`).
3. **Codex is het enige onafhankelijke oordeel.** Valt Codex uit of reviewt het niet, dan merget er niets (veilig).
   Codex meldt alleen "major issues"; kleine punten kunnen erdoor.
4. **De padregels zijn een benadering.** Een beveiligingsrelevante wijziging in een bestand met een onschuldige naam
   (bijvoorbeeld een scherm dat gegevens toont) valt onder "functioneel". Daartegen: de AGENTS.md-reviewregels van
   Codex (privacy en beveiliging als P1), de grens van 300 regels, de volledige CI (RLS-matrix, tegenproeven) en
   staging achter Cloudflare Access.
5. **Staging is gedeeld.** Een automatische merge rolt uit naar staging, ook als Bas daar net iets test. Terugval: in
   Pages terug naar de vorige deployment; migraties zijn uitbreidend.
6. **Het regiebord** wordt niet door GitHub zelf bijgewerkt (GitHub kan niet bij het claude.ai-artifact). De regie
   leest het logboek-issue in haar rondes en zet het op het bord; tussen twee rondes zie je het alleen in het issue
   (en in GitHub-meldingen als je het issue volgt).

## 6. Activeren (elke stap met een eigen akkoord van Bas)

1. Akkoord op de regels van §3 en op het besluit dat deze regels voor deze PR's de regel "elke merge en deployment een
   afzonderlijk akkoord" vervangen.
2. Merge van deze PR naar `thuisplanner-staging` (zelf een uitrol; geen app-code).
3. Een kleine PR naar `main` met `tools/automerge/main/automatisch-mergen-start.yml` als
   `.github/workflows/automatisch-mergen-start.yml` (een merge naar `main` publiceert de Huisplan-site opnieuw, met
   dezelfde inhoud).
4. Proefperiode: zonder `AUTOMERGE_MODUS`. Het logboek toont wat er gemerged zou worden; Bas vergelijkt dat met zijn
   eigen oordeel.
5. Aanzetten: Bas zet zelf de repositoryvariabele `AUTOMERGE_MODUS` op `aan` (Settings → Secrets and variables →
   Actions → Variables). Uitzetten: de variabele weghalen.
6. De regie leest het logboek-issue in haar rondes en zet merges en uitzonderingen op het regiebord.

## 7. Tests

- `node --test tools/automerge/test/*.test.mjs`: 48 tests. Per voorwaarde een tegenproef (precies die voorwaarde niet
  vervuld → geen merge), de uitzonderingen per categorie, de nep-Codex van een ander account, en een hele ronde tegen
  een nagebootste GitHub-API (proef merget nooit; "aan" merget één PR met de sha als slot; een geweigerde merge; geen
  schrijfacties in de alleen-lezen-modus; logboek en meldingen niet dubbel).
- Mutatieproef: het weghalen van de bot-controle, de basis-controle, de sha-controle van Codex of de controle op
  lopende checks laat telkens een test falen.
- **Alleen lezen tegen de echte repository** (2 december): `node tools/automerge/start.mjs` met Bas' token. #84
  (concept, databasebestanden, nog geen Codex-review) → Bas. Niets geschreven.
- **Terugblik op #70–#83** (alsof ze open waren, met de huidige regels): geen enkele PR met database, uitrol, workflows,
  afhankelijkheden of sessie/diagnose zou automatisch gegaan zijn (#71, #73–#76, #82 → Bas). De kleine regiebord- en
  app-PR's (#70, #72, #77, #79, #80, #83) zouden in aanmerking komen, maar wachtten nog op een Codex-review van de
  laatste commit, op open draden of op `migraties-online` (bestond toen nog niet).
