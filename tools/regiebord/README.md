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
   toestemming, en het verbruik telt mee op het account van die kijker). Vanaf v6 (Lynn en Loïs) daarbij de db-regel
   `{"path":"assistent","read":"owner","write":"owner"}` (geheugen en gesprek, alleen de eigenaar) en, als gesproken
   antwoorden gewenst zijn, `tts: {}`. Declareer de regel vóór het publiceren; zonder regel slaat het bord niets op.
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
| `wacht.titel_kort`, `wacht.kort` | Korte titel en korte uitleg (hoogstens twee regels) voor de kaart; optioneel | regie |
| `wacht.stappen` | `[{id, titel, uitleg, waar, link, link_tekst, waarden: [{label, waarde} \| {label, geheim: true, bron}], controle: "regie"?, controle_tekst, sessie, sessie_id}]` (P1) | regie |
| `wacht.links` | `[{naam, url}]` extra directe links (alleen https); PR-nummers (#57) in de tekst worden vanzelf een GitHub-link | regie |
| `wacht.bundel` | naam; acties met dezelfde bundel staan als één kaart en worden achter elkaar begeleid | regie |
| `wacht.geverifieerd_iso`, `wacht.vervalt_iso`, `wacht.actueel` | wanneer de regie nakeek of de actie nog nodig is; na `vervalt_iso` of bij `actueel: false` verdwijnt de actie | regie |
| `wacht.voortgang` | `{stappen: {<stap-id>: tijdstip}, bijgewerkt}`; bij de laatste stap zonder regiecontrole ook `gemeld_gereed` | pagina |
| `wacht.controles` | `{<stap-id>: {uitkomst: "ok" \| "mislukt", tekst, op}}`; zijn alle stappen klaar, dan verdwijnt de actie vanzelf | regie |
| `inbox.antwoord_op_bericht`, `inbox.soort: "antwoord"` | id van de vraag waarop Bas antwoordt (via "Beantwoorden") | pagina |
| `inbox.beantwoord_op`, `inbox.laatste_antwoord` | tijdstip en tekst van Bas' laatste antwoord op deze vraag | pagina |
| `inbox.vraag_op`, `wacht.vraag_op` | tijdstip waarop de regie een (nieuwe) vraag op dit document stelde; alleen een antwoord daarna telt | regie |
| `wacht.status: "geparkeerd"` (+ `startvoorwaarde`, `werkpakket`) | nog niet aan de orde; alleen in de ingeklapte lijst "Later (met startvoorwaarde)"; de regie zet `status: open` zodra de voorwaarde is gehaald | regie |
| `meta/stand.fase_masterplan`, `fase_masterplan_naam` | huidige fase van het masterplan (1–6); staat als chip naast de dagstart | regie |
| `wacht.beelden` | `[{id, naam}]` schermafdrukken in de bijlagenopslag; de eerste staat op de besliskaart bij Lynn | regie |
| `meta/opgeleverd` | `lijst: [{id, titel, samenvatting, fase, project, beelden, voor, na, demo_url, demo_naam, demos: [{naam, url}], pr, details, voorkeur_vragen, keuzes}]` voor Loïs · Opgeleverd (alleen https-links) | regie |
| `assistent/geheugen.gebruik` | `{dag, vragen}`: vragen aan Lynn en Loïs vandaag (daglimiet 80) | pagina |
| `inbox` met `soort: "hulpvraag"` | `actie_id` (of `test:<id>`), `stap_id`, `stap_titel`, `sessie`, `sessie_id`; de regie stuurt door en zet `antwoord` (+ `beantwoord_door`) en `status: klaar` | pagina; regie antwoordt |

## Lynn en Loïs (v6)

Lynn (regie, blauw) en Loïs (resultaten, mintgroen) vervangen de projectassistent en staan op elk scherm bovenaan het
Overzicht; het tabblad Assistent is weg (`#assistent` opent het Overzicht). Ze antwoorden via `sample` met de actuele
gegevens van het bord, inclusief open acties met id, onderdelen, sessies en je eigen inboxberichten.

- **Gesprek**: de instructie komt uit het prototype (v2.3), getest met de echte Claude. Lynn redeneert en adviseert,
  Loïs analyseert en duidt. Ze herhalen geen bordtekst of codes, markeren zinnen met Feit, Aanname of Advies (als label
  in de bel) en stellen zelf een vervolgvraag. Een laatste regel `Vervolg: a | b | c` wordt knoppen onder het gesprek;
  die regel wordt niet getoond, uitgesproken of bewaard. Het gesprek stuurt de laatste zes rondes mee.
- **Grote figuren** (ontwerp uit ChatGPT, beweging uit prototype v2.3): Lynn en Loïs links en rechts, met begroeting,
  dagoverzicht en "Start mijn dag". Ze ademen, knipperen, denken (bolletjes), luisteren en veren op bij een antwoord.
  Ze praten nooit ongevraagd. "Animaties uit" (onthouden per toestel) en "minder beweging" van het toestel zetten alles
  stil. De figuren (640 × 950, webp) staan als bijlage op het bord; vul bij publiceren `LL_FIGUUR` met hun `/_blob/…`.
  Zonder figuur toont het bord het huidige portret groot en rond.
- **Te doen en Opgeleverd**: Lynn toont de open vragen van agents (besluiten en inboxvragen) en Bas beantwoordt ze daar,
  via de bestaande antwoordpaden. Loïs toont echte opleveringen (`meta/opgeleverd`, anders recente onderdelen) met de
  details ingeklapt. De keten, het herstelplan en het beslispakket staan in [LIVEGANG-LYNN-LOIS.md](LIVEGANG-LYNN-LOIS.md).
- **Alleen de eigenaar**: anders geen gesprek, geen terugkoppeling en geen illustraties (dan alleen initialen). De
  gezichten komen uit de bijlagen van het bord (`/_blob/…`); er komt geen beeld in deze repository.
- **Opdrachten**: Claude zet met `stel_opdracht_voor` hoogstens een concept klaar. Pas na "Verstuur naar de regie"
  schrijft het bord een inboxbericht met `soort: "opdracht"`, `bron: "lynn-lois"`, `aan` en `actie_id`. Tekst die op een
  geheim lijkt, gaat niet weg. Een opdracht is nooit een akkoord voor commit, merge, uitrol, database of kosten.
- **Terugkoppeling**: de status en `terugkoppeling` van een verstuurde opdracht verschijnen live bij het concept. Loïs
  meldt bij een volgend bezoek wat er veranderde aan je opdrachten en aan de fase van onderdelen; "Gezien" zet de stand.
- **Geheugen** (`assistent/geheugen`: feiten, opdrachten, gezien) en **gesprek** (`assistent/gesprek`: laatste 20
  beurten) staan in de database, zodat desktop en iPhone hetzelfde zien.
- **Inspreken**: `dictation` waar claude.ai die aanbiedt; anders de spraakherkenning van de browser (Safari op iPhone,
  `nl-NL`); lukt ook dat niet, dan een verwijzing naar de microfoon van het toetsenbord.
- **Hulpmiddelen** `onthoud`, `open_tab` en `begeleid_acties`. Weigert de runtime hulpmiddelen, dan volgt één gewone
  vraag zonder hulpmiddelen.

## Ontwerp v5.1 (stand van de app)

- **Stand van de app** bovenaan Overzicht: een onderdeel is een werkpakket, "gereed" is uitgerold (`fase: live`). De
  voortgang is het aandeel uitgerolde onderdelen, met het aantal erbij; er komt geen percentage zonder bron. De strip
  toont de laatst gehaalde en de volgende mijlpalen plus de acceptatietests.
- **Projectassistent** (`sample`): alleen voor de eigenaar. Hij krijgt alleen de gegevens van dit bord mee, schrijft
  niets en geeft nooit een akkoord. Opgevolgd door Lynn en Loïs (v6, hierboven); Historie staat op de iPhone in het snelmenu.
- **Voor en na** op Ontwerp & Test: uit `meta/ontwerp`, of met twee eigen beelden. Die blijven in de browser en worden
  niet geüpload. Goedkeuren stuurt een inboxbericht met soort `besluit` en is nooit een akkoord voor merge of uitrol.

## Vereenvoudigd overzicht (3 dec)

Doel: binnen vijf seconden zien wat aandacht vraagt. Met de momentopname van 2 december is de zichtbare tekst op het Overzicht 62% korter: 5.400 in plaats van 14.100 tekens. Er is geen functie verdwenen.

- **Kaart:**
  - **Titel en uitleg:** een korte titel (`titel_kort`, anders `wat`), één regel 'wanneer' en hoogstens twee regels uitleg (`kort`, anders `waarom`).
  - **Knoppen:** één hoofdknop (de weblink, anders de begeleider; bij een besluit zijn de keuzes de hoofdactie), daarnaast 'Gedaan' en het ⋯-menu.
  - **⋯-menu:** uitstellen, parkeren en de overige acties.
  - **Details:** waar, verstuurtekst, advies, gevolg van wachten, planning en achtergrond. In 'Start mijn acties' staat alles open.
- **Waarschuwingen:** de algemene akkoordwaarschuwing staat één keer boven de acties. Specifieke waarschuwingen, zoals geheimen in een verstuurtekst, blijven bij de actie.
- **Risicoradar:** toont standaard alleen urgente risico's. Acties over hun datum zijn samengevat in één regel; de rest staat onder 'Andere risico's'.
- **Wacht op anderen:** wat bij een ander loopt (`stap: uitvoering`, of beantwoord) staat apart onder 'Wacht op anderen'.
- **Inbox:** staat bovenaan de zijkolom, met een telling (vragen aan jou). Per bericht één korte regel en details uitklapbaar. Afgeronde berichten staan in Historie.
- **Uitklapbaar:** 'Deze week', 'Later', 'Binnenkort op je telefoon', 'Kosten', de onderdelenlijst en de legenda.
- **Mobiel:** eerst de dagstart en je acties, daarna de stand van de app.

## Vragen aan jou (13 dec)

Een beantwoorde vraag komt niet terug. Het bord leidt dat af uit de database, dus verversen, synchroniseren of herstarten verandert er niets aan.

- **Inbox:** een bericht met status `vraag` staat onder "Vraag aan jou" tot er een antwoord van Bas op is. Dat herkent het bord aan `beantwoord_op`, aan een inboxbericht met `antwoord_op_bericht` = id van de vraag, of aan een ouder antwoordbericht "Antwoord op mijn bericht van … ("<begin van de vraag>…"): …". Daarna toont het bord status **Beantwoord** met het antwoord erbij, tot de regie het bericht op `klaar` zet; dan gaat het naar de historie.
- **Wacht:** een kaart met keuzes blijft beantwoord, ook nadat de regie `antwoord_verwerkt` op true zet. Tot de regie de kaart afsluit (`status: afgehandeld`), staat hij onder "Wacht op anderen".
- **Vervolgvraag:** maak bij voorkeur een nieuw inboxbericht of een nieuwe wacht-kaart. Stelt de regie toch een nieuwe vraag op hetzelfde document, dan zet zij `vraag_op`; alleen een antwoord daarna sluit die vraag.
- **Werkwijze regie:** een verwerkt antwoord sluit de vraag af (inbox `status: klaar`, wacht `status: afgehandeld`) met een historie-item. Zo blijft de vraag- en antwoordhistorie bewaard.

## Fase-afhankelijke acties (13 dec)

Acties die pas later aan de orde zijn, zoals KvK, abonnementen en marketing vóór de commerciële fase, krijgen van de regie `status: "geparkeerd"` met een `startvoorwaarde`. Ze tellen niet mee in "Jouw aandacht nodig", de dagstart of de risicoradar. Ze staan ingeklapt onder **Later (met startvoorwaarde)**, met het werkpakket (TP-nr.) en de voorwaarde erbij. Is de voorwaarde gehaald, dan zet de regie de status terug op `open`. Dat geldt ook voor toekomstige projecten.

Productkompas-toets: het regiebord is intern gereedschap. Naar analogie raakt deze stap principe 2 (rust boven volledigheid) en 6 (aandacht besparen). Ze neemt denkwerk weg, want acties die nog niet aan de orde zijn hoeft Bas niet te wegen. Ze is zo eenvoudig mogelijk, met één status en één tekstveld, en raakt geen privacy. Er geldt geen gate, er is geen botsing.

## Open chat ↗

Elke actie- en besluitkaart heeft de knop **Open chat ↗**. Het bord haalt de chat uit `wacht.sessie_link` (`claude://claude.ai/epitaxy/local_<uuid>`) of uit `wacht.sessie_id` (`local_<uuid>`). Met alleen een id maakt het bord de link zelf.

- **Laptop:** de knop is een directe link die de sessie opent in de Claude-app. Onder de knop staat de naam van de sessie, uit `meta/sessies`, anders `sessie` of `van`.
- **iPhone en iPad:** een lokale sessie is daar niet te openen. De knop opent een venster met twee keuzes: "Stel je vraag via het bord" (de begeleider, met hulpvraag aan dezelfde sessie) en "Kopieer chatlink voor de laptop".
- **Geen of twijfelachtige link:** bij een ongeldige link, of als link en id naar verschillende sessies wijzen, opent het bord niets. Liever geen chat dan de verkeerde. Het venster legt uit dat de regie de link herstelt.
- **Bundel:** een bundel krijgt de knop alleen als alle leden naar dezelfde chat wijzen.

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
