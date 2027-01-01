# n8n: automatiseringslaag (pilot "thuisplanner · voortgang")

n8n draait lokaal op de pc van de producteigenaar (Community Edition in Docker, alleen `127.0.0.1:5678`). Deze map
bevat de bron van de workflows, de tests en de Docker-instellingen. **Deze repository is openbaar:** hier staan geen
geheimen, geen echte bordgegevens en geen uitvoer.

## Pilot: thuisplanner · voortgang

Elk half uur van 08:00 tot en met 23:00 (Europe/Amsterdam) leest de workflow de openbare GitHub-API (alleen GET,
geen token) en schrijft de gewenste actuele stand naar
`%USERPROFILE%\automatisering\uitvoer\thuisplanner\overzicht.json` (in de container `/files/thuisplanner/`).

| Bron | Waarvoor |
| --- | --- |
| Logboek-issue #95 (datablok van de poortwachter, `tools/automerge`) | technisch oordeel per PR: `uitzonderingen` (Bas), `klaar`, `wachten` |
| `pulls?state=open` | dekking, laatste commit, concept, blokkades in titel of beschrijving |
| `pulls?state=closed` | opgeleverd: `merged_at` in de laatste 7 dagen |
| check-runs en PR-reacties | alleen voor uitzonderingen op de actuele commit: CI en Codex-review klaar? (gecachet per commit) |

Uitvoer (`schema_versie: 1`): `bas_acties` (`beoordeling_nodig`, `merge_akkoord_mogelijk`), `ai_werk`
(`wachten`, `ci_rood`, `wacht_op_migratie` (alleen `migraties-online` faalt), `ci_bezig`, `ci_ontbreekt`, `codex_bevindingen`, `codex_ontbreekt`, `logboek_achter`,
`niet_beoordeeld`, `geparkeerd`), `onbekend` (PR-nummers waarvan de stand nu niet vast te stellen is: niets aan
veranderen), `opgeleverd`, plus `volledig` en `fouten`. Bij `volledig: false` sluit de afnemer niets.

Een kaart is nooit een toestemming. Merge, uitrol en database blijven altijd een besluit van de producteigenaar in de
chat of op GitHub.

## Bestanden

- `thuisplanner-voortgang/kern.js`: alle logica (pure JavaScript, zonder imports).
- `thuisplanner-voortgang/n8n-code.js`: het n8n-deel van de Code-node (HTTP via `this.helpers.httpRequest`, cache in
  de static data).
- `thuisplanner-voortgang/workflow.json`: **gegenereerd**, niet met de hand wijzigen: `node maak-workflow.mjs`.
- `docker-compose.yml`: de container (vaste versie, telemetrie uit, alleen de uitvoermap gekoppeld).
- `proef-lokaal.mjs`: dezelfde kern zonder n8n, met Node's `fetch`.

## Testen

```powershell
cd tools/n8n
node --test "test/*.test.mjs"
node maak-workflow.mjs --controleer
node proef-lokaal.mjs $env:TEMP\overzicht-proef.json
```

## Installeren en bijwerken (alleen met akkoord van de producteigenaar)

```powershell
$map = "$env:USERPROFILE\automatisering"
mkdir "$map\n8n\import", "$map\uitvoer\thuisplanner" -Force
copy tools\n8n\docker-compose.yml "$map\n8n\"
"AUTOMATISERING_MAP=$($map -replace '\\','/')" | Out-File -Encoding ascii "$map\n8n\.env"
docker compose -f "$map\n8n\docker-compose.yml" up -d
```

Daarna eenmalig `http://localhost:5678` openen en het eigenaarsaccount aanmaken. Workflow importeren en publiceren:

```powershell
copy tools\n8n\thuisplanner-voortgang\workflow.json "$map\n8n\import\"
docker exec -u node n8n n8n import:workflow --input=/import/workflow.json
docker exec -u node n8n n8n publish:workflow --id=TpVoortgang00001
docker restart n8n
```

Uitzetten: `docker stop n8n`. Helemaal weg: `docker compose -f "$map\n8n\docker-compose.yml" down`
(het volume `automatisering_n8n_data` blijft bestaan tot je het zelf verwijdert).

## Bekende beperkingen (pilot)

- De poortwachter bewaart bij een uitzondering alleen de Bas-redenen, niet of CI en Codex al klaar zijn. Daarom kijkt
  deze kern zelf naar de check-runs (alle afgerond, geen rode, minstens `migraties-online` geslaagd) en de
  Codex-samenvatting. De **padafhankelijke** verplichte checks en losse commit-statussen kent alleen de poortwachter.
  Beter (vervolgstap): het datablok van de poortwachter uitbreiden met `technisch_klaar`, de technische wachtredenen
  en de beoordeelde basiscommit per uitzondering; dan vervalt dit deel hier.
- Zonder token zijn er 60 GitHub-verzoeken per uur per IP-adres, gedeeld met alles op deze pc. Een ronde met lege
  cache kost 3 + 2 per uitzondering. Bij te weinig verzoeken blijven PR's `onbekend` (er verandert dan niets).
- n8n overschrijft het bestand direct (niet atomisch). De afnemer accepteert alleen geldige JSON met
  `schema_versie: 1` en een recente `gegenereerd_iso`.

- Merge-conflicten zijn niet zichtbaar bij uitzonderingen: dat kost één extra verzoek per PR. Ook dit hoort in het
  uitgebreide datablok van de poortwachter.
- Planningsafspraken buiten GitHub (bijvoorbeeld een merge die bewust wacht) kent n8n niet; de regie toetst daarop.

## Later een tweede project

Per project een eigen map hier (`<project>-voortgang/`), een eigen uitvoermap (`uitvoer/<project>/`) en een eigen
kaart-naamruimte op het bord (`gh-<project>-*`). Privéprojecten gaan nooit naar het openbare regiebord en hebben een
token met alleen leesrechten nodig (apart akkoord). Persoonlijke automatiseringen en klanten van het bureau krijgen een
aparte installatie.
