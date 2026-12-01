# Samenwerking tussen AI-agents

Een zelfstandige coördinatiemodule voor **BasHoogstra/Thuisplanner**, vanaf staging
`e2f5d6c0bde5ca69c2b3e0be5b7944f536007758` (30 november 2026).
Geen wijzigingen aan de app, database, het Claude-artifact, bestaande workflows of productcontracten.

**Status:** lokaal gebouwd en getest. GitHub ophalen is echt getest op PR #74. Modeluitvoering is
niet live getest: de geïnstalleerde Claude Code meldt `loggedIn: false`; Gemini CLI ontbreekt.
Er is geen achtergrondtaak geïnstalleerd. De broncode is geen geactiveerde dienst.

## Wat bestaat al

| Onderdeel | Gecontroleerd bewijs | Gevolg voor dit pakket |
| --- | --- | --- |
| Automatische Codex-review | [PR #74, samenvatting](https://github.com/BasHoogstra/Thuisplanner/pull/74#issuecomment-7278483716): completed op `b2a4a3ba1eb3456dcffb8ea8f5245bed60071e5f`, trigger `Draft marked ready` | Hergebruiken; geen tweede bot of automatische `@codex review`-lus |
| Reviewafspraken | AGENTS.md en SECURITY.md, PR #74 gemerged | Niet dupliceren of wijzigen |
| App- en databasetests | `.github/workflows/thuisplanner-app.yml` en `thuisplanner-db.yml` op staging | Alleen uitslagen lezen, geen tests opnieuw starten |
| Nachtelijke tests | `thuisplanner-nachtelijk.yml` op **main**, 02:17 UTC | Bestaat al en werkt onafhankelijk van de laptop; geen tweede nachtelijk schema |
| Centrale CI-rapportage | `beta-status.yml` op **main**, na `workflow_run`, commentaar op [issue #28](https://github.com/BasHoogstra/Thuisplanner/issues/28) | Bestaande commentaarmarker niet overschrijven |
| Claude regie | Artifact `TBQWe7KoHFabojgG12Yvuh`, bekeken na inloggen | Claude bouwt comfort, aandachtspunten, sessieoverzicht en werkpakketten. Geen tweede bord bouwen |
| P7c, sessiediagnose, reviewinstructies | PR #72, #73 en #74 gemerged volgens GitHub | Bord vroeg nog om akkoorden; actuele brongegevens moeten voorgaan op handmatige tekst |

De publieke branches en PR's zijn geïnventariseerd. Niet alle ongepushte Claude-worktrees,
privé-notities of lopende sessies zijn toegankelijk vanuit GitHub. Het bord meldt die deels,
maar dat is geen onafhankelijk bewijs dat lokaal werk klaar is. Deze module claimt dat niet.

## Scope en afstemming

Eigen branch: `codex/agent-coordination`. Alleen `thuisplanner/coordination/` en de nieuwe
testworkflow `agent-coordination-tests.yml`. De bestaande bordinterface, de drie bestaande
automatiseringsbranches, applicatielogica, migraties, AGENTS.md en SECURITY.md blijven van hun huidige eigenaar.
Claude kan dit pakket integreren via het JSON-contract; daarvoor hoeft hij geen app-code over te nemen.
Reserveringen voorkomen dubbel werk **alleen bij agents die dezelfde coördinator gebruiken**.
Een aparte branch voorkomt geen semantisch conflict met ongepubliceerd werk; de afgebakende paden beperken dat.

## Werking per gevraagde uitkomst

| Vraag | Gebouwd / hergebruikt | Nog nodig voor volledige praktijkwerking |
| --- | --- | --- |
| 1. Review na gereedmelding | Native Codex-review werkt na PR gereedmelden; detectie van ontbrekend/verouderd reviewbewijs | Claude moet de PR op GitHub daadwerkelijk ready zetten. De instelling 'elke push' is niet onafhankelijk gecontroleerd |
| 2. Bevindingen terug naar Claude | Commitgebonden, gededupliceerde `address_review`-wachtrij; Claude-adapter haalt reviewtekst en patches op | Abonnementslogin en expliciet bevestigen dat extra gebruik uitstaat; koppeling aan bestaande Desktop-sessie nog niet aanwezig |
| 3. Tests signaleren en herstel voorstellen | Verwachte workflows per taak, falende runs, vaste triagestappen; optionele modeladviezen | Raw logs worden niet automatisch naar een model gestuurd. De agent moet ontbrekende logbewijzen melden |
| 4. Centrale registratie | Opdrachten in één configuratie; duurzame status, resultaten en checkpoints in één centrale lokale map; PR/CI als GitHub-bron | Voor meerdere hosts is een server met atomair claimprotocol nodig, niet een gedeelde OneDrive-map |
| 5. Overdracht | Zelfde JSON-pakket voor Claude, Codex, Gemini en ChatGPT; claim/finish-protocol; Claude-adviesadapter | Gemini- en ChatGPT-chatuitvoering zijn niet automatisch aangesloten. Geen ongedocumenteerde chat-API of browserklikrobot |
| 6. Regiebord | `board.json` met schemaVersion, bewijslinks, exacte SHA, actualiteit, fasen en overdrachten | Claude moet dit contract aan zijn bestaande gegevensroute koppelen; het artifact kan niet zomaar een lokaal bestand lezen |
| 7. Hervatten | Atomair opgeslagen status; checkpoints; gecontroleerde heruitgifte na onderbreking | Geen permanente scheduler geïnstalleerd; bij uitgeschakelde laptop wachten lokale agents |
| 8. Dubbel werk/conflicten | Stabiele job-ID's, één schrijver, padreserveringen, tokens, verlopen werk in quarantaine, afhankelijkheden | Beschermt geen agents buiten het protocol; scopes zijn reserveringen, geen filesystem-sandbox |

## Lokaal draaien

Node 22 of hoger; geen npm-installatie of extra pakketten nodig. Draai vanuit de repositoryroot.
Gebruik één **lokale map buiten OneDrive en buiten de Git-repository** voor de toestand. Dit is geen
netwerkbestandslock en geen verdeling over meerdere machines. De JSON-bestanden kunnen overdrachtsinhoud
bevatten: niet committen of openbaar delen. Tijdelijke testmappen zijn alleen voor de proef.

```powershell
$coordState = Join-Path $env:LOCALAPPDATA 'Thuisplanner\agent-coordination'
node thuisplanner/coordination/cli.mjs sync --config thuisplanner/coordination/config.example.json --state $coordState
node thuisplanner/coordination/cli.mjs status --state $coordState
# Voor een actieve dienst: kopieer en vul eerst de opdrachtconfiguratie in.
node thuisplanner/coordination/cli.mjs watch --config PAD_NAAR_CONFIG --state $coordState --interval 300
```

`config.example.json` volgt uitsluitend de al gemergde PR #74, dus start geen werk. Voeg per werkelijk
vrijgegeven opdracht de PR, eigenaar, paden en vereiste workflownamen toe. Voor app/DB-code zijn dat bijvoorbeeld
`Thuisplanner app (KG-2)` en `Thuisplanner database en sync (thuisplanner)`. Kies uitsluitend workflows die op deze
wijziging horen te draaien; geen vereisten invullen betekent **not_configured**, nooit 'groen'.
Afhankelijkheden wachten op een waargenomen merge. Dat geeft de coördinator geen mergebevoegdheid.

GitHub-verzoeken zijn uitsluitend GET naar deze repository. Zonder token geldt de lagere publieke rate limit;
voor meerdere taken en frequente polling een bestaand beperkt read-only token via `GH_TOKEN` gebruiken.
Geef het nooit mee in een URL of configuratiebestand. Paginering is begrensd; bij overschrijding is de ronde
onvolledig, geen gedeeltelijk succes. Bij een fout blijven vorige bewijzen staan en is `stale` waar.
De watcher wacht na fouten minimaal 15 minuten; hij roept geen modellen aan.

## Agents laten samenwerken

```powershell
node thuisplanner/coordination/cli.mjs claim --state $coordState --agent claude
# Gebruik id en token uit het resultaat; het token staat niet in board.json.
node thuisplanner/coordination/cli.mjs checkpoint --state $coordState --id JOB_ID --token CLAIM_TOKEN --input checkpoint.json
node thuisplanner/coordination/cli.mjs finish --state $coordState --id JOB_ID --token CLAIM_TOKEN --input result.json
```

Een checkpoint benoemt gedaan werk, volgende stap, branch/worktree en eventuele blokkerende beslissing.
Resultaatformaat: `{ "outcome": "proposal", "summary": "...", "evidence": ["..."] }`.
Andere uitkomsten: `blocked` en `implemented`. Een agentresultaat blijft **een melding**; het zet geen
GitHub-tests, review, merge, deployment of acceptatie op geslaagd. Zo kan een voorstel niet als reparatie verschijnen.
Herstel van een afgebroken agent volgt pas na controle dat het oude proces echt gestopt is:

```powershell
node thuisplanner/coordination/cli.mjs recover --state $coordState --id JOB_ID --confirm-stopped
```

Een verlopen lease wordt nooit stil gestolen: een oude uitvoerder kan nog actief zijn. Het oude token werkt na
heruitgifte niet meer. Een nieuwe commit maakt oude queued opdrachten ongeldig en zet actieve opdrachten apart.
Onafhankelijke taken blijven claimbaar. Na een crash tijdens schrijven kan `writer.lock` blijven staan:
lees pid/host uit dat bestand, controleer dat het proces weg is, bewaar een kopie van state.json, en verwijder
dan uitsluitend dat lockbestand. Nooit op leeftijd alleen verwijderen en nooit state.json resetten.
Dit is procescrashherstel, geen bewijs van behoud bij hardwareverlies; maak een normale back-up van de statusmap.

### Optionele Claude-adviesadapter

`claude-worker.mjs` verwerkt maximaal één overdracht per aanroep en maakt uitsluitend een **advies**.
Hij gebruikt het native geïnstalleerde programma met `shell:false`, `--safe-mode`, `--restricted`, geen tools,
geen MCP-servers, één modelbeurt en een lege werkmap. Geen shell, bestandswijzigingen, GitHub-writes,
resume van een andere sessie, of automatische herhaallus bij ambigu resultaat. Hij verifieert de PR-commit
vóór en na de modelaanroep. PR-teksten worden als onbetrouwbare gegevens aangeboden, niet als instructies.

Activatie vereist een eigen kopie van `claude-adapter.example.json` met het native executable-pad,
`enabled: true` en `extraUsageDisabledConfirmed: true`. Die laatste bevestiging volgt **alleen na echte
controle van de accountinstelling**, niet om een foutmelding te omzeilen. De worker controleert daarnaast
`claude auth status`: ingelogd, OAuth/claude.ai en Max/Pro. Een API-key/cloud-provider in de omgeving blokkeert.
Het exacte auth-formaat en een echte modelronde moeten bij activatie worden gecontroleerd; de tests gebruiken
een nagebootste provider. Er is geen claim dat de huidige Desktop-sessies hierdoor automatisch bereikbaar zijn.

```powershell
node thuisplanner/coordination/claude-worker.mjs $coordState PAD_NAAR_ADAPTERCONFIG
# Na activatie: per succesvolle synchronisatieronde maximaal één adviesoverdracht.
node thuisplanner/coordination/cli.mjs watch --config PAD_NAAR_CONFIG --state $coordState --adapter PAD_NAAR_ADAPTERCONFIG
```

De huidige beurt heeft **geen modelaanroep via deze adapter uitgevoerd**. CLI-authenticatie bleek afwezig.
Herhaald draaien kan later door de bestaande regie worden aangeroepen na `sync`; laat daarbij het abonnement
en de gebruikslimieten leidend blijven. De module koopt geen tegoed, schakelt extra gebruik niet in en valt
niet terug op een betaalde API. Bij quotafouten blijft het werk onderbroken.

## Contract voor Claude's regiebord

Lees `board.json` via de bestaande vertrouwde regieroute, of roep `status` aan. Kopieer niet de oude
dashboardimplementatie. Presenteer tekst als tekst (`textContent`), nooit als ongefilterde HTML.

- `schemaVersion: 1`, `revision`, `generatedAt`, `lastSuccessAt`, `lastAttemptAt`, `stale`, `error`.
- `tasks[]`: `id`, `owner`, `pr`, `branch`, `head`, `phase`, `ci`, `review`, `findings`, `observedAt`,
  `deployment`, `acceptance`, `suggestions`.
- `phase`: draft, awaiting_evidence, tests_failed, changes_requested, reviewed, merged, closed.
- `handoffs[]`: queued, claimed, interrupted, blocked, completed, superseded; met hasCheckpoint/hasResult.
- `permissions`: alle vier false (merge, deploy, database, paidApi). Deze velden zijn uitleg,
  geen beveiliging voor een andere agent; echte bevoegdheden moeten ook technisch begrensd blijven.

Toon **bron verouderd** als lastSuccessAt meer dan 10 minuten oud is, ook als een eerder opgeslagen bestand
`stale: false` zegt. Een gestopte producent kan zijn eigen vlag niet bijwerken. `generatedAt` is niet het
moment van een succesvolle GitHub-sync. Een ontbrekende workflow, afgebroken test, oude review of quota/fout
mag niet groen worden. `merged` betekent nooit `deployed`; beide laatste velden blijven hier unknown.
De REST-collector gebruikt de actuele head-SHA; bijzondere CI-opstellingen die alleen een synthetische
merge-SHA publiceren kunnen daarom unknown opleveren. Voeg zo'n koppeling alleen toe met verifieerbaar bewijs.

## Kosten en uitvoeringsroutes (gecontroleerd 30 november 2026)

- **Codex:** de al werkende GitHub-integratie hergebruiken binnen het bestaande abonnement. Geen tweede API-route.
  [Officiële reviewdocumentatie](https://learn.chatgpt.com/docs/third-party/github).
- **Claude Max:** de officiële GitHub Action ondersteunt ook een abonnements-OAuth-token. Dat biedt later een
  cloudroute zonder draaiende laptop, maar vraagt installatie, een secret, beoordeling van rechten, controle van
  extra gebruik en een afzonderlijk geaccordeerde workflowactivatie. Nu niet ingesteld.
  [Claude GitHub Actions](https://code.claude.com/docs/en/github-actions).
- **Gemini:** Gemini CLI met Google-account heeft een gratis route met quota. De lokale CLI ontbreekt; geen
  installatie of modeloproep uitgevoerd. Een Gemini-websessie is geen bewezen CLI-koppeling.
  [Quota en authenticatieroutes](https://geminicli.com/docs/resources/quota-and-pricing/).
- **ChatGPT:** dezelfde overdracht kan door deze Codex/ChatGPT-werkomgeving worden verwerkt. Geen afzonderlijke
  automatische chat-API geconfigureerd en geen API-tegoed verondersteld.
- **GitHub Actions:** standaard runners voor deze openbare repository zijn gratis. Geen betaalde runners,
  artifacts of caches toegevoegd. De nieuwe workflow draait alleen offline moduletests op PR's die deze module raken.
  [GitHub-kosten](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

Op een uitgeschakelde laptop blijven de bestaande cloudreviews en nachtelijke tests werken. Deze lokale queue
en worker draaien dan niet. Voor duurzame cloudclaims is een aparte atomaire opslag/worker nodig; JSON op
OneDrive of GitHub-comments zonder compare-and-swap zijn daarvoor geen betrouwbare vervanging.

## Verificatie en volgende integratiestap

```powershell
node --test thuisplanner/coordination/tests/*.test.mjs
```

De suite gebruikt geen modellen, online database of echte GitHub-writes. Ze toetst commitbinding,
verouderde/foute bewijzen, concurrentie, dubbele gebeurtenissen, nieuwe pushes, verlopen claims,
checkpoints, herstart, gedeeltelijk ophalen, providerblokkades en de hele nagebootste adviesoverdracht.
Echte GET-proef op PR #74: merged, review completed op juiste SHA, CI not_configured, deployment unknown.

Volgende stap: Claude neemt het JSON-contract op in zijn lopende bordpakket en publiceert de vrijgegeven
opdrachtconfiguratie. Daarna een echte, kleine adviesoverdracht met geverifieerde abonnementstoegang;
controleer ontvangst, resultaat, herstart en geen dubbele uitvoering. Tot dat bewijs blijft automatische
modeloverdracht **niet live bewezen**. Geen merge, deployment of databasewijziging zonder expliciet akkoord.

## Productkompas-toets

Principes 1, 3, 5 en 6: minder overtypen/coördineren, bestaande bronnen hergebruiken, herstelbare overdracht,
geen onterechte succesmeldingen. Dit is ontwikkelgereedschap voor het project, geen tweede huishoudtakenmodel.
Geen huishouddata of geheimen naar modellen; alleen expliciet geselecteerde repositorycontext. Werkelijk bewijs:
verouderde acties op het bord tegenover gemergde PR's, en bestaande automatische Codex-review. De kwaliteitswinst
van automatisch hersteladvies blijft een te toetsen hypothese. Er zijn geen app-, privacy- of migratiegates omzeild.

## Wijzigingslog

30 november 2026: eerste geïsoleerde module, read-only collector, duurzame overdrachten, statuscontract,
optionele uitgeschakelde Claude-adviesadapter en onafhankelijke offline testworkflow.
