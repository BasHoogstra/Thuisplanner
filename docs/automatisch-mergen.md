# Automatisch mergen van pull requests

- **Status:** gebouwd en lokaal getest op 2 december 2026. **Besluit van Bas (2 december 2026, keuze A in de chat):
  akkoord op de regels van §3 en op het roadmapbesluit hieronder; activeren in stappen ná een geslaagde Codex-review.**
  **Nog niet actief.** Geen auto-merge aangezet, geen ruleset gewijzigd. De code staat sinds 2 december 2026 (13:31,
  PR #85) op `thuisplanner-staging`, maar draait nergens: de starter op `main` en de variabele `AUTOMERGE_MODUS`
  ontbreken. De bevindingen van de Codex-review (3 december) zijn in een vervolg-PR verwerkt. Elke verdere
  activeringsstap (§6: de starter op `main`, de variabele `AUTOMERGE_MODUS`) vraagt nog een eigen akkoord van Bas. Tot
  de regeling actief is, gelden de bestaande merge- en uitrolafspraken.
- **Doel (Bas):** niet langer iedere reguliere PR met de hand mergen, zonder de veiligheid van de huidige werkwijze op te
  geven.
- **Botsing met de roadmap (gemeld vóór activering):** `docs/roadmap.md` zegt "Elke commit, merge, migratie, deployment en
  elk gezin houdt een afzonderlijk akkoord." Een automatische merge naar `thuisplanner-staging` is een merge én een
  staginguitrol zonder akkoord per PR. **Besloten (Bas, 2 december 2026):** voor PR's die aan alle regels van §3
  voldoen, vervangt één akkoord op die regels het akkoord per merge en per staginguitrol, zodra de regeling actief is.
  Migraties, productie/bèta en alles buiten §3 houden hun eigen akkoord. De roadmap verwijst hiernaar.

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
Cloudflare). Tot 15 minuten na een eigen merge telt een nog ontbrekende Cloudflare-check als "bezig"; verschijnt hij
daarna nog steeds niet, dan wordt de stand "onbekend" en gaat alles naar Bas (veilig falen); het logboek laat dat zien.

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
   `cancelled`, `timed_out` enz.); ook de gecombineerde commitstatus, en alle statussen moeten gelezen zijn. De verplichte checks voor de gewijzigde paden bestaan als run van GitHub Actions en
   staan op precies `success` (overgeslagen telt niet): `migraties-online` altijd; `app` bij app/sync; `database`,
   `supabase-integratie`, `supabase-tegenproeven` bij `thuisplanner/**`; `bord` bij het regiebord; `coordination` bij
   agentcoördinatie. Een ontbrekende check is niet groen.
3. **Codex:** de samenvatting van `chatgpt-codex-connector[bot]` hoort bij precies de laatste commit, met status
   `completed` en zonder bevindingen (`has_any_findings` en `has_unresolved_findings` beide `false`). Heeft Codex ook een
   beveiligingsreview gedraaid, dan moet die bij dezelfde commit horen, klaar zijn en niets gevonden hebben. Alleen dat
   bot-account telt, en alleen één samenvatting die met de merkers van Codex begint.
4. **Bevindingen afgehandeld:** geen open reviewdraden (ook verouderde niet), geen openstaande "wijzigingen gevraagd".
5. **Geen conflicten** (`mergeable` waar) en **bij met de basis** (0 commits achter de vastgelegde basiscommit). Vlak
   vóór de merge wijst de basistak nog naar diezelfde commit: anders zagen CI, Codex of de uitrolcontrole een oude basis.
6. De staginguitrol van die basiscommit is geslaagd en niet meer bezig.

**Uitzonderingen (altijd Bas, ook als alles groen is)**

7. **Database:** alles onder `supabase/` (migraties, functies, RLS, databasetests en -scripts) en elk `.sql`-bestand.
8. **Beveiliging en privacy**, op drie manieren:
   - het pad bevat o.a. auth, inlog, sessie, privacy, privé, beveilig, geheim, token, toegang, rechten, RLS, policy,
     CSP, Turnstile, uitnodiging, account, leden, push, melding, service worker, omgeving, export, import, verwijder,
     diagnose of analytics (ook bij hernoemen);
   - bekende gevoelige bestanden met een onschuldige naam: `src/lib/lokaal/`, `src/pwa/`, `main.tsx`, `App.tsx`,
     `lib/context.tsx`, `Captcha.tsx`, `HuishoudenBeheer.tsx`, de syncclient, en de agentrechten in
     `thuisplanner/coordination` (`claude-worker`, `github`, `cli`);
   - **de inhoud:** de toegevoegde regels van een functioneel bestand bevatten o.a. supabase, `auth.`, `.rpc(`,
     `.from('…')`, `fetch(`, een URL, `localStorage`/`sessionStorage`/`indexedDB`/cookies, `innerHTML`, `eval`,
     `import.meta.env`/`process.env`, service worker, Turnstile, `spawn`/`exec`, token, secret, wachtwoord of e-mail.
     Een functioneel bestand zonder leesbare wijziging (binair of te groot) gaat ook naar Bas.
   - en: een bevinding van de beveiligingsreview van Codex.
9. **Uitrol en leveringsketen:** `.github/`, `tools/automerge/` (deze regeling zelf), `package.json`/`package-lock.json`,
   `.npmrc`, build- en testconfiguratie, `thuisplanner/app/public/` en `scripts/`, `omgevingen.json`, `.env*`, `_headers`.
10. **Productkompas en instructies:** `PRODUCT_PRINCIPLES.md`, `docs/productkompas-beslissingen.md`, `docs/roadmap.md`;
    `AGENTS.md`, `CLAUDE.md` en `SECURITY.md` **op elke plek** (een genest bestand stuurt de Codex-review van die map);
    `.claude/`-, `.codex/`-mappen; en de bindende documentatie (`docs/automatisch-mergen.md`, `dataformaat-v1`,
    `fase*`-notities, uitrolblokkade, migratievolgorde, nachtwerkprotocol).
11. **Groot:** meer dan 300 gewijzigde functionele regels, meer dan 12 functionele bestanden of meer dan 40 bestanden
    (documentatie en tests tellen niet mee voor de eerste twee).
12. **Plafond:** al 3 automatische merges in de laatste 24 uur, of samen meer dan 600 functionele regels. Zo helpt
    opknippen in kleine PR's niet. De historie komt uit het logboek (ook als dat gesloten is) én uit Git (de
    mergecommits met de titel van de workflow). Een automatische merge die alleen in Git staat, telt mee met de volle 600
    regels (de omvang is onbekend). Is een bestaand logboek onleesbaar of Git niet volledig te lezen, dan gaat alles naar
    Bas; het onleesbare logboek wordt niet overschreven en de workflow faalt zichtbaar tot het hersteld is.
13. **Tests verzwakken:** een testbestand wordt verwijderd, hernoemd tot een gewoon bestand of naar een andere map
    verplaatst (dan valt het mogelijk buiten de testselectie). Een `*.test.ts` onder `thuisplanner/app/src` geldt als
    gewone app-code: de app-tests draaien alleen `tests/**`, en een module onder `src` kan door de app geïmporteerd
    worden.
14. **Onbekend pad:** alles buiten de toegestane lijst (documentatie, `CHANGELOG.md`, de bordpagina en haar tests,
    `thuisplanner/app/src`, app-tests, `thuisplanner/sync`, `thuisplanner/coordination`). Dus ook de Huisplan-site, de
    website en `.gitattributes`.
15. **Productie-uitrol:** een andere basistak dan `thuisplanner-staging` (`main` = Huisplan-site live, de bèta).
16. **Signalen:** labels `niet-automatisch`, `database`, `beveiliging`, `security`, `privacy`, `uitrol`, `productie`,
    `akkoord-bas`; titelwoorden migratie, database, beveilig, security, privacy, RLS, uitrol, productie, bèta, geheim.
17. **Twijfel:** een onleesbare Codex-status (ook: meer dan één statusreactie), onleesbare reviewdraden, een
    onvolledige bestandenlijst, onvolledig gelezen reacties of reviews, een PR die niet te lezen is, een onbekende of
    mislukte staginguitrol, een onleesbare mergehistorie.

Wat er bij een uitzondering gebeurt: niets. De PR blijft open, krijgt een reactie met de reden en staat in het logboek
onder "Aandacht van Bas nodig". Bas merget zelf, zoals nu, na zijn eigen akkoord in de chat.

## 4. Waarom Claude zijn eigen werk niet kan goedkeuren

- **Wie merget:** de workflow, met het `GITHUB_TOKEN` van de run, niet een Claude-sessie. Claude zet geen auto-merge aan
  en merget niet zelf (dat blijft verboden zonder Bas' akkoord).
- **Het onafhankelijke oordeel:** Codex van de laatste commit. Alleen het bot-account telt; een gekopieerde
  `codex-review-state` van Bas' account (waarmee Claude werkt) wordt genegeerd. Ook een statusregel die Codex op verzoek
  in een antwoord herhaalt telt niet: alleen één samenvatting die met de merkers van Codex begint. Een nieuwe commit
  maakt een oude review ongeldig.
- **De regels en de reviewregels zelf:** een PR die `tools/automerge/`, `.github/`, of een `AGENTS.md`/`CLAUDE.md`
  (ook genest) wijzigt, gaat nooit automatisch. De ronde draait altijd de versie van `thuisplanner-staging`, nooit die
  van de PR. Claude kan de poort of de Codex-reviewregels dus niet via een PR versoepelen zonder dat Bas die PR zelf
  merget.
- **Geen label als goedkeuring:** labels kunnen alleen een PR tegenhouden, nooit doorlaten.
- **Draden afhandelen** doet de maker (dat kan Claude zijn). Daarom telt dat niet als goedkeuring: de review van Codex
  op de laatste commit moet daarna zonder bevindingen zijn.

## 5. Restrisico's en aanbevelingen

1. **Claude werkt met Bas' GitHub-identiteit.** Technisch kan een sessie daarmee nog steeds zelf mergen, de variabele
   `AUTOMERGE_MODUS` zetten, een label als `niet-automatisch` weghalen of een draad sluiten. Deze regeling verandert dat
   niet; de afspraak "Claude merget niet" blijft de bescherming. Aanbevelingen (elk een apart besluit):
   - een eigen GitHub-account of fine-grained token voor Claude zonder merge- en beheerrechten, en dan in de ruleset
     alleen Bas en de workflow laten mergen;
   - de repository-instelling `allow_auto_merge` **uitzetten**: zonder verplichte checks is `gh pr merge --auto` nu
     gelijk aan direct mergen, en deze regeling heeft die knop niet nodig.
2. **Geen verplichte checks in de ruleset.** De poortwachter controleert de checks zelf, maar een merge met de hand kan
   nog steeds met rode CI. Aanbeveling (apart besluit): `migraties-online` als verplichte check op
   `thuisplanner-staging` (zoals al gepland in `docs/thuisplanner-uitrolblokkade.md`).
3. **Codex is het enige onafhankelijke oordeel.** Valt Codex uit of reviewt het niet (bijvoorbeeld bij de
   gebruikslimiet, zoals op 2 december), dan merget er niets (veilig). Codex meldt alleen "major issues"; kleine punten
   kunnen erdoor.
4. **De pad- en inhoudsregels zijn een benadering.** Ze zijn bewust ruim (ook regiebord-PR's met `sessionStorage` of een
   URL gaan naar Bas), maar een beveiligingsrelevante wijziging zonder herkenbaar woord blijft mogelijk. Daartegen: de
   AGENTS.md-reviewregels van Codex (privacy en beveiliging als P1, en die regels kunnen niet automatisch veranderen),
   de grens van 300 regels, het dagplafond, de volledige CI (RLS-matrix, tegenproeven) en staging achter Cloudflare
   Access.
5. **Staging is gedeeld.** Een automatische merge rolt uit naar staging, ook als Bas daar net iets test. Terugval: in
   Pages terug naar de vorige deployment; migraties zijn uitbreidend.
6. **Het regiebord** wordt niet door GitHub zelf bijgewerkt (GitHub kan niet bij het claude.ai-artifact). De regie
   leest het logboek-issue in haar rondes en zet het op het bord; tussen twee rondes zie je het alleen in het issue
   (en in GitHub-meldingen als je het issue volgt).

## 6. Activeren (elke stap met een eigen akkoord van Bas)

1. Akkoord op de regels van §3 en op het besluit dat deze regels voor deze PR's de regel "elke merge en deployment een
   afzonderlijk akkoord" vervangen.
2. Merge van deze PR naar `thuisplanner-staging` (zelf een uitrol; geen app-code). Gebeurd op 2 december 2026 (#85,
   commit `d446b5d`); de verwerking van de Codex-bevindingen volgt in een eigen PR, met een eigen akkoord.
3. Een kleine PR naar `main` met `tools/automerge/main/automatisch-mergen-start.yml` als
   `.github/workflows/automatisch-mergen-start.yml` (een merge naar `main` publiceert de Huisplan-site opnieuw, met
   dezelfde inhoud).
4. Proefperiode: zonder `AUTOMERGE_MODUS`. Het logboek toont wat er gemerged zou worden; Bas vergelijkt dat met zijn
   eigen oordeel.
5. Aanzetten: Bas zet zelf de repositoryvariabele `AUTOMERGE_MODUS` op `aan` (Settings → Secrets and variables →
   Actions → Variables). Uitzetten: de variabele weghalen.
6. De regie leest het logboek-issue in haar rondes en zet merges en uitzonderingen op het regiebord. Het datablok
   (`<!-- automatisch-mergen-data:v1 {...} -->`, direct onder de eerste regel) bevat `gemerged` (met de
   staginguitrol per merge), `uitzonderingen` (met redenen), `klaar`, `wachten` en `fouten`.

## 7. Tests en review

- `node --test tools/automerge/test/*.test.mjs`: 76 tests. Per voorwaarde een tegenproef (precies die voorwaarde niet
  vervuld → geen merge), de uitzonderingen per categorie (ook geneste AGENTS.md, gevoelige inhoud, het plafond), de
  nep-Codex van een ander account en de nagemaakte statusregel, en een hele ronde tegen een nagebootste GitHub-API:
  proef merget nooit; "aan" merget één PR met de sha als slot; een geweigerde merge; een basis die vlak vóór de merge
  verandert; een leesfout na een merge (de merge blijft in het logboek); geen schrijfacties in de alleen-lezen-modus;
  een PR-titel kan het datablok niet vervangen; meldingen niet dubbel.
- Mutatieproef: het weghalen van de bot-controle, de basis-controle, de sha-controle van Codex of de controle op
  lopende checks laat telkens een test falen.
- **Alleen lezen tegen de echte repository** (2 december): #84 (concept, databasebestanden), #85 (deze regeling) en
  #86 (groot) → Bas. Niets geschreven.
- **Terugblik op #70–#83** (alsof ze open waren, met de huidige regels): alles met database, uitrol, workflows,
  afhankelijkheden, opstarten of sessie/diagnose gaat naar Bas (#70, #71, #73–#76, #82), net als regiebord-PR's die
  opslag of URL's toevoegen (#79, #80). Kleine app- en bord-PR's (#72, #77, #83) zouden in aanmerking komen, maar
  wachtten nog op een Codex-review van de laatste commit, open draden of `migraties-online`.
- **Codex** (2 december): de review van #85 liep eerst vast op de gebruikslimiet van Codex. De review van de
  mergecommit (2–3 december) gaf 9 bevindingen (P2), alle verwerkt met een eigen tegenproef. Die proeven falen op de
  oude code. De bevindingen: commitstatussen buiten de eerste pagina; een onleesbaar logboek als lege historie; een
  verplaatste test buiten de testselectie; een toegevoegde regel die met `++` begint; onvolledig gelezen reacties of
  reviews; een merge die na een schrijffout uit het logboek valt (nu ook uit Git herleid); `*.test.ts` onder `src` als
  test; een staginguitrol die niet aan een vaste basiscommit hing; en een gesloten logboek. De review van #92 vond nog
  één punt: de alleen-lezen-proef las het logboek niet en gaf daardoor andere oordelen; verwerkt, met tegenproef.
- **Onafhankelijke review** (2 december, een aparte reviewer zonder de conclusies van de bouwer): 3 hoge, 3 middel en 7
  lage bevindingen, alle verwerkt: geneste agentinstructies, gevoelige code met een onschuldige naam (nu ook een
  inhoudscontrole), een nagemaakte Codex-status via een Codex-antwoord, injectie in het logboek via een PR-titel, een
  leesfout na een merge, een beveiligingsreview van een oude commit, een verschoven basis vlak vóór de merge, een
  hernoemde test, gelijktijdige rondes, de uitrolstand kort na een merge, acties op een vaste commit, overgeslagen
  verplichte checks en een dagplafond.
