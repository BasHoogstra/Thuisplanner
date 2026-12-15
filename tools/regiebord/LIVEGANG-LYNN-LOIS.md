# Livegang Lynn en Loïs (eerste liveversie)

Status: gebouwd en getest op de branch, nog niet live. Livegang alleen na Bas' akkoord.

## Wat er live gaat

| Onderdeel | Hoe | Nieuw of hergebruikt |
| --- | --- | --- |
| Gesprek met Lynn en Loïs | `sample` (claude.ai-abonnement van de eigenaar), instructie uit prototype v2.3 | v6 |
| **Lynn · Te doen** | De open vragen van agents staan vanzelf bij Lynn: besluitkaarten met keuzes (`wacht`) en inboxberichten met `status: vraag`. Ze tonen een schatting van de tijd, de aanbeveling van de regie, een schermafdruk (`wacht.beelden`), links en keuzeknoppen. | Antwoorden gaan via de bestaande paden (`stuurAntwoord`, inboxformulier); er is geen eigen logica |
| **Loïs · Opgeleverd** | `meta/opgeleverd` (regie), anders onderdelen die de afgelopen 14 dagen gebouwd, getest, goedgekeurd of live zijn. Toont stappen, beeld of voor/na, demo- of prototypelinks (alleen https), voorkeur en feedback. Technische details staan ingeklapt. | Nieuw; de voor/na-vergelijker is hergebruikt |
| Beeld in het gesprek | Hulpmiddel `toon_beeld(id)`: Loïs zet het beeld van de actie of oplevering in het gesprek | Nieuw |
| Gebruiksbewaking | Het bord telt de vragen per dag (`assistent/geheugen.gebruik`) en stopt bij 80 per dag. Er zijn geen API-kosten. | Nieuw |
| Geheugen per project | Een voorkeur die je vastlegt terwijl een project gekozen is, krijgt dat project; Lynn ziet alleen de algemene feiten en die van het huidige project | Nieuw |
| Inbox, acties, alle bestaande functies | Ongewijzigd; de inbox blijft bovenaan de zijkolom | — |

## De keten: vraag → antwoord → verwerking → hervatting

De centrale regielaag bestaat al: het bord is de wachtrij (`wacht` en `inbox` in de database van het bord). Er komt
geen tweede wachtrij. Zo loopt de keten:

1. **Vraag.** Een agent vraagt iets aan de regie. De regie zet een `wacht`-kaart met `keuzes` en `sessie_id`, of zet
   een inboxbericht op `status: vraag`. Bij een vervolgvraag op hetzelfde document zet ze ook `vraag_op`.
2. **Bij Lynn.** De vraag staat vanzelf onder Lynn · Te doen en blijft ook in de gewone lijst staan.
3. **Antwoord.**
   - Bij een besluit: `wacht.antwoord`, `antwoord_op` en `antwoord_verwerkt: false`.
   - Bij een inboxvraag: een inboxbericht met `soort: antwoord` en `antwoord_op_bericht`, plus `beantwoord_op` en
     `laatste_antwoord` op de vraag zelf.
4. **Verwerking (regie).** De regie haalt nieuwe antwoorden op (zie hieronder) en stuurt ze letterlijk naar de sessie
   met `sessie_id`, met SendMessage. Daarna zet ze `antwoord_verwerkt: true`.
5. **Hervatting.** De agent werkt verder met het antwoord; Bas hoeft niets in Claude te plakken. De regie sluit de
   vraag af: `wacht.status: afgehandeld` of `inbox.status: klaar`. De kaart verdwijnt van het bord.
6. **Geen herhaling.** Een beantwoorde vraag komt niet terug, ook niet na verversen of op een ander toestel, want het
   bord leidt dat af uit de database. Alleen een nieuwere `vraag_op` opent hem opnieuw.

**Ophaalronde voor de regie (alleen lezen, elke 5 minuten):**

- `wacht` waar `antwoord_op` gezet is en `antwoord_verwerkt` false is: doorsturen naar `sessie_id`.
- `inbox` waar `soort == "antwoord"` en de status nieuw is: doorsturen naar de sessie van het bericht in
  `antwoord_op_bericht` (veld `aan`).
- `inbox` waar `soort == "opdracht"` en `bron == "lynn-lois"`: routeren naar `aan`, dan `status: doorgezet` en, als
  het klaar is, `terugkoppeling`.

Wat het bord niet kan: een agent zelf wekken. Het doorsturen naar de sessie doet de regie; dat staat al in de
werkwijze ("binnen 5 minuten letterlijk door"). Zonder die ronde blijft het antwoord netjes in de database staan tot
de volgende regieronde.

## Getest (Playwright, desktop 1440 en iPhone 402)

`test/lynn-lois-keten.spec.mjs` test de keten zelf:

- Een besluit staat bij Lynn en Bas beantwoordt het met één klik. Het antwoord staat in `wacht`, de regie verwerkt het
  en sluit de kaart af, en de vraag komt niet terug.
- Een akkoord met keuzes staat niet bij Lynn (blijft altijd mens).
- Een antwoord op een inboxvraag via Lynn wordt één keer opgeslagen en aan de vraag gekoppeld. Een vervolgvraag
  (`vraag_op`) verschijnt opnieuw.
- Loïs toont stappen, voor/na en alleen https-links, met de details ingeklapt. Een voorkeur gaat als besluit naar de
  inbox.
- Zonder opleverlijst toont Loïs alleen echte, recente onderdelen.
- `toon_beeld` zet het beeld in het gesprek en de teller staat in de database.
- Een niet-eigenaar ziet niets hiervan.

## Herstelplan

- **Terug naar de vorige versie:** publiceer de vorige versie van het bord opnieuw. Dat duurt een minuut en de
  database verandert niet mee.
- **Wat in de database achterblijft:** de collectie `assistent` en de optionele `meta/opgeleverd` en `wacht.beelden`.
  De vorige versie leest die niet en heeft er geen last van. Opruimen is niet nodig.
- **Alleen Lynn en Loïs uitzetten, de rest van v6 behouden:** haal `sample` weg uit de capabilities. Het bord toont
  dan "Niet beschikbaar"; Te doen, Opgeleverd en alle andere functies blijven werken.
- **Signalen om terug te gaan:** de inbox laadt niet, er kunnen geen antwoorden worden opgeslagen, of er verschijnen
  dubbele vragen. Controleer na de livegang: de inbox staat er, één besluit beantwoorden lukt, en er staat precies één
  schrijfactie in `wacht`.

## API-tegoed bij het Max-abonnement (onderzocht)

Bron: Anthropic-documentatie "API credits for Max, Ultra, and Team plans", gelezen op 13 december 2026.

- Max krijgt $100 per maand aan API-tegoed. Het vervalt aan het eind van elke periode en schuift niet door.
- Het tegoed geldt voor de Claude API, dus ook voor een eigen beveiligde verbinding zoals een Worker. Het geldt niet
  voor Claude Code of extra gebruik in de apps.
- Is het tegoed op, dan stoppen de verzoeken tot de volgende maand. Er wordt niets van het abonnement afgeschreven.
  Bijkopen en automatisch opwaarderen moet je zelf aanzetten.

**Advies: nu niet nodig voor de livegang.**

- `sample` werkt al op het abonnement van de eigenaar, zonder sleutel, zonder kosten en zonder geheim om te beheren.
- Het API-tegoed wordt pas nuttig als iets moet draaien zonder dat Bas het bord open heeft, bijvoorbeeld automatisch
  routeren of een dagstart (zie de roadmap).

**Wat Bas dan zelf doet (niet nu):**

1. Op claude.ai: Instellingen, Facturering, API-tegoed, en kies of maak een Console-organisatie.
2. Op platform.claude.com: een aparte werkruimte voor het regiebord met een eigen bestedingslimiet. Laat automatisch
   opwaarderen uit en koop geen tegoed bij.
3. Maak zelf een sleutel en zet die als geheim in de Worker. Die sleutel komt nooit op het bord of in de repository.

## Projectonafhankelijk (basis, geen uitbreiding van de livegang)

| Wat Bas wil | Zit er al | Wat ontbreekt |
| --- | --- | --- |
| Projecten toevoegen en wisselen | Ja: veld `project` op elk document, projectkeuze bovenaan, werkt ook voor nieuwe projecten | — |
| Eén inbox met routering per project | Ja: één inbox, het bord raadt het project (`project_auto`) en de regie overrulet | — |
| Gescheiden geheugen | Nieuw: feiten krijgen het project mee | — |
| Gescheiden rechten | Nee | Rechten in de database gaan per pad, niet per project. Echte scheiding is een bord of database per project. Dat is pas nodig als een ander dan Bas een project beheert. |

## Toekomstvisie v2 (later, niet nu)

| Punt | Inschatting |
| --- | --- |
| Animaties en gezichtsuitdrukkingen (uit te zetten) | eenvoudig: de basis (praten, denken, luisteren, minder beweging) staat er al |
| Reacties tijdens denken, luisteren en spreken | eenvoudig |
| Begroeting bij openen | eenvoudig |
| Dagstart en dagafsluiting door Lynn en Loïs | eenvoudig zolang Bas het bord opent; automatisch vraagt extra voorzieningen (API-tegoed en een Worker) |
| Proactieve signalen (deadline, iets geblokkeerd, nieuw resultaat) | eenvoudig op het bord; als melding op de telefoon vraagt het extra voorzieningen |
| Zelf de inbox routeren | vraagt extra voorzieningen (iets dat zonder open bord draait, plus vaste regels voor wat wel en niet mag) |
| Agents coördineren binnen de bevoegdheden | vraagt extra voorzieningen (zelfde basis; akkoorden blijven altijd bij Bas) |
| Presentaties | eenvoudig voor een korte toelichting met beelden; een hele presentatie vraagt meer |
| Bewaking van kosten en deadlines | eenvoudig: `meta/kosten` en de deadlines staan al op het bord |
| Meerdere projecten met gescheiden rechten | vraagt extra voorzieningen (een bord of database per project) |

## Beslispakket voor Bas (één wacht-kaart)

1. **Livegang van deze versie van het regiebord.** Daar horen deze handelingen bij:
   - publiceren naar het bestaande adres;
   - de databaseregel `{"path":"assistent","read":"owner","write":"owner"}` vastleggen;
   - optioneel `tts: {}` (gesproken antwoorden).

   Advies: ja, na de acceptatietest. Terugdraaien kan in een minuut.
2. **Merge van PR #111 naar thuisplanner-staging**, na jouw `@codex review`. Advies: eerst de review.
3. **De agenda-ontwerpen (#109) onder Opgeleverd zetten.** De prototypes staan al als privépagina; daar heeft Bas
   akkoord voor gegeven. Voor Opgeleverd is nog nodig: twee vergelijkingsbladen in de bijlagen van het bord en één
   document `meta/opgeleverd`. Beide zijn wijzigingen aan het live bord. Het document staat klaar in de gedeelde
   notities van de regie. Advies: ja, samen met de livegang. Er wordt niets in Thuisplanner gebouwd.
4. **Delen van het bord beperken:** het bord is nu via een link openbaar. Dit regel je zelf in claude.ai. Advies: ja,
   alleen voor jou en Sanne.
5. **API-tegoed:** nu niet nodig. Advies: niet activeren tot de roadmap er om vraagt.

## Acceptatietest (hoogstens tien minuten)

Op de computer:

1. Open het bord: de inbox staat bovenaan de zijkolom, Lynn en Loïs staan bovenaan het Overzicht.
2. Onder Lynn · Te doen staat een open vraag van een agent. Tik op een keuze: de vraag verdwijnt bij Lynn en staat onder
   "Wacht op anderen".
3. Vraag aan Lynn: "Wat doe ik eerst?" Het antwoord is in gewone taal, met labels voor feit, aanname en advies, en
   met knoppen voor vervolgvragen. Tik op een vervolgvraag.
4. Vraag aan Loïs: "Wat is er opgeleverd?" Ze noemt echte onderdelen. Onder Opgeleverd staan stappen en de details
   zijn ingeklapt.
5. Zeg: "Onthoud dat ik besluiten liefst 's ochtends neem."

Op de iPhone:

6. Open het bord. Hetzelfde gesprek en dezelfde afspraak staan er. Spreek een vraag in met de microfoon.
7. De vraag van stap 2 staat niet opnieuw bij Lynn.

Achteraf (regie):

8. Je antwoord van stap 2 is bij de juiste sessie aangekomen en die werkt verder. De kaart is weg van het bord.
