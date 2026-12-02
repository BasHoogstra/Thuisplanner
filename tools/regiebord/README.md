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
   `assets: {}`, `user: {}` (eigenaar herkennen voor de regietijdmeting), `dictation: {}` (inspreken waar het toestel
   dat aanbiedt) en, vanaf v5.1, `sample: {}` (de projectassistent; claude.ai vraagt de kijker bij de eerste vraag om
   toestemming, en het verbruik telt mee op het account van die kijker).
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
| `inbox.soort_auto`, `inbox.project_auto` | `true` als het bord soort of project zelf heeft geraden (woordherkenning, geen AI); de regie mag het overrulen | pagina |
| `meta/ontwerp` | `titel`, `toelichting`, `voor: {id, naam}`, `na: {id, naam}` (schermafdrukken in de bijlagenopslag), optioneel `besluit`, `project` | regie |
| `wacht.stappen` | `[{id, titel, uitleg, waar, link, link_tekst, waarden: [{label, waarde} \| {label, geheim: true, bron}], controle: "regie"?, controle_tekst, sessie, sessie_id}]` (P1) | regie |
| `wacht.links` | `[{naam, url}]` extra directe links (alleen https); PR-nummers (#57) in de tekst worden vanzelf een GitHub-link | regie |
| `wacht.bundel` | naam; acties met dezelfde bundel staan als één kaart en worden achter elkaar begeleid | regie |
| `wacht.geverifieerd_iso`, `wacht.vervalt_iso`, `wacht.actueel` | wanneer de regie nakeek of de actie nog nodig is; na `vervalt_iso` of bij `actueel: false` verdwijnt de actie | regie |
| `wacht.voortgang` | `{stappen: {<stap-id>: tijdstip}, bijgewerkt}`; bij de laatste stap zonder regiecontrole ook `gemeld_gereed` | pagina |
| `wacht.controles` | `{<stap-id>: {uitkomst: "ok" \| "mislukt", tekst, op}}`; zijn alle stappen klaar, dan verdwijnt de actie vanzelf | regie |
| `inbox` met `soort: "hulpvraag"` | `actie_id` (of `test:<id>`), `stap_id`, `stap_titel`, `sessie`, `sessie_id`; de regie stuurt door en zet `antwoord` (+ `beantwoord_door`) en `status: klaar` | pagina; regie antwoordt |

## Ontwerp v5.1 (stand van de app)

- **Stand van de app** bovenaan Overzicht: een onderdeel is een werkpakket, "gereed" is uitgerold (`fase: live`). De
  voortgang is het aandeel uitgerolde onderdelen, met het aantal erbij; er komt geen percentage zonder bron. De strip
  toont de laatst gehaalde en de volgende mijlpalen plus de acceptatietests.
- **Projectassistent** (`sample`): alleen voor de eigenaar. Hij krijgt alleen de gegevens van dit bord mee, schrijft
  niets en geeft nooit een akkoord. Op de iPhone heeft hij een eigen tabblad; Historie staat daar in het snelmenu.
- **Voor en na** op Ontwerp & Test: uit `meta/ontwerp`, of met twee eigen beelden. Die blijven in de browser en worden
  niet geüpload. Goedkeuren stuurt een inboxbericht met soort `besluit` en is nooit een akkoord voor merge of uitrol.

## Actiebegeleider (P1)

- **Zelfverklarend.** Elke actie heeft een knop "Begeleid mij" (of "Hoe doe ik dit?"). Die toont wat, waarom, waar en hoe,
  directe links, het advies en wat er gebeurt als je wacht. Wat de regie niet invulde, staat er eerlijk als "niet
  ingevuld". Zonder `stappen` maakt de pagina de stappen uit `actie`, `waar`, `link`, `stuur_tekst` en `keuzes`.
- **Stap voor stap** met kopieerbare waarden. De voortgang staat in de database: later verder gaan kan op elk toestel
  ("Verder bij stap 2 van 3").
- **Ik kom er niet uit** staat bij elke stap en elke acceptatietest, met vraag en schermafdruk. Het bericht gaat als
  inbox-`hulpvraag` naar de verantwoordelijke sessie, en het antwoord verschijnt bij dezelfde stap.
- **Automatisch klaar.** Een stap met `controle: "regie"` blijft op "Regie controleert" staan tot de regie `controles`
  zet. Zijn alle stappen klaar, dan verdwijnt de actie uit de lijst. Een actie die niet meer nodig is
  (`actueel: false`, `vervalt_iso`), toont het bord niet.
- **Bundels.** Acties met dezelfde `bundel` (bijvoorbeeld de notitiebesluiten NT1–NT9) staan als één kaart in de lijst
  en worden achter elkaar afgehandeld.
- **Geen geheimen.** Tekst die op een token, sleutel of wachtwoord lijkt, toont het bord als "[verborgen]" en kan niet
  worden verstuurd: niet via de inbox, een antwoord, een hulpvraag of een testopmerking. Een waarde met `geheim: true`
  verschijnt nooit; het bord noemt alleen waar die vandaan komt (`bron`). Schermafdrukken controleert het bord niet;
  daarvoor staat er een waarschuwing bij.
- De begeleider geeft nooit een akkoord. Merge, uitrol, database en kosten blijven "Jouw besluit" op GitHub of in de
  chat.

Zie `docs/regiebord-werkpakketten.md` voor de planning en de verdeling tussen bord, regie en Codex.
