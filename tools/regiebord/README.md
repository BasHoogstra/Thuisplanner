# Regiebord (bron)

Bron van het regiebord: de persoonlijke AI-werkplek van de producteigenaar. Het bord draait als privé claude.ai-artifact
met een eigen database (collecties `meta`, `wacht`, `pakketten`, `speerpunten`, `historie`, `mijlpalen`, `migraties`,
`inbox`, `acceptatie` en, nieuw, `regietijd`). De regiesessie houdt die gegevens bij; deze map bevat alleen de pagina
en de tests.

**Deze repository is openbaar.** Hier staan nooit echte bordgegevens, sessie-id's of het adres van het bord. De tests
gebruiken een fictieve set (`test/fixture.mjs`). Een momentopname van het echte bord blijft buiten de repository
(`momentopname/` en `*.momentopname.json` staan in `.gitignore`).

## Testen

```powershell
cd tools/regiebord
npm install
npx playwright test
```

De tests draaien in Chromium op desktopbreedte (1440 px) en iPhone-breedte (402 px, aanraakscherm) tegen een
nagebootste `window.claude` (`test/mock-claude.js`), die elke schrijfactie vastlegt. Ze controleren onder meer dat
alles uit de database komt, dat lege toestanden eerlijk zijn, dat antwoorden, "Gedaan", inbox, nieuw werkpakket,
zoeken, zelfstandig doorwerken en de regietijdmeting naar de juiste documenten schrijven, en dat er geen horizontale
scroll is.

## Publiceren (alleen met akkoord van de producteigenaar)

Het live bord vervangen is een uitrol en vraagt Bas' eigen akkoord. Werkwijze:

1. Lees de live versie (`Artifact` read) en neem kleine wijzigingen die de regie sinds deze branch aan de live pagina
   deed over in `regiebord.html`.
2. Publiceer `regiebord.html` naar het bestaande artifact-adres (de gegevens blijven staan; alleen de pagina wisselt).
3. Capabilities: de bestaande negen db-regels, plus `{"path":"regietijd","read":"view","write":"owner"}`, en
   `assets: {}`, `user: {}` (eigenaar herkennen voor de regietijdmeting) en `dictation: {}` (inspreken waar het toestel
   dat aanbiedt).
4. Terugdraaien kan door de vorige versie opnieuw te publiceren; de database verandert niet mee.

## Nieuwe, optionele velden

De pagina werkt zonder deze velden en toont dan "niet beschikbaar" of de oude weergave.

| Waar | Velden | Wie schrijft |
| --- | --- | --- |
| `meta/autonoom` | `aan`, `gezet_op`; de regie zet `regie_gezien_iso` | pagina (schakelaar); regie bevestigt |
| `meta/kosten` | `posten: [{naam, bedrag, per, bron, status, bijgewerkt}]` | regie |
| `meta/snelkoppelingen` | `lijst: [{naam, url}]` (alleen https) | regie |
| `regietijd/<dag>_<apparaat>-<tabblad>` | `dag`, `apparaat`, `seconden`, `bijgewerkt` | pagina (alleen voor de eigenaar) |
| `wacht.niveau` | `autonoom` \| `een_klik` \| `mens` | regie; akkoorden, kosten, uitrol en database blijven altijd `mens` |
| `inbox.soort` | `opdracht`, `vraag`, `idee`, `bug`, `besluit`, `werkpakket` (+ `werkpakket: {titel, doel, criteria, modus, project}`) | pagina |
| `wacht.geparkeerd_tot` (+ `geparkeerd_op`) | tijdstip; tot dan staat de actie onder "Geparkeerd" | pagina |
| `wacht.geparkeerd_tot_voorwaarde`, `geparkeerd_vrij` | mijlpaal of afhankelijkheid; de regie zet `geparkeerd_vrij` | regie |
| `*.project` | projectnaam; zonder veld: spoor "Regiebord" → Regiebord, anders Thuisplanner | regie |

Zie `docs/regiebord-werkpakketten.md` voor de planning en de verdeling tussen bord, regie en Codex.
