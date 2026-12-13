# Supabase-inrichting en back-ups: beslispakket (13 december 2026)

Opgesteld door de bèta-integrator op verzoek van Bas (inbox, 13 december 08:46). Dit document is **geen akkoord** voor
een upgrade of een andere betaalde wijziging. Pro activeren doet Bas zelf. Dit pakket vervangt de bordkaart
"pro-activeren" (besluit B "wacht op Support"; het tegoed van $24,19 is overgezet).

Hoe gecontroleerd: alleen lezend, op 13 december, via de Supabase-koppeling en de repository. De prijzen komen van de
openbare pagina's van Supabase, gelezen op 13 december:

- supabase.com/pricing
- /docs/guides/platform/backups
- /docs/guides/platform/cost-control
- /docs/guides/platform/manage-your-usage/compute
- /docs/guides/platform/org-based-billing

## 1. Advies in één alinea

Activeer Pro **nu**, alleen op de organisatie **Thuisplanner Beta**, met één project `thuisplanner-beta` op Micro.
Daarmee is de verhuizing op 21 december haalbaar, en heeft jullie echte gezinsdata vanaf die datum dagelijkse
back-ups. Staging blijft **Free**. De totale kosten zijn **$25 per maand**; de eerste maand valt grotendeels weg
tegen het tegoed van $24,19.

Supabase maakt geen back-up van bestanden: foto's en documenten bij Mijn spullen zitten niet in de dagelijkse
back-ups. Daarom komt er een tweede laag bij: een wekelijkse export met bestanden via het bestaande script. De derde
laag is een versleutelde kopie op USB. Zolang jullie nog op staging werken, maak je vóór de verhuizing één
handmatige export. Op staging bestaat nu **geen enkele automatische back-up**.

## 2. Wat er nu is (13 december)

| Omgeving | Waar | Plan | Stand |
| --- | --- | --- | --- |
| Ontwikkeling | lokaal, Docker (`supabase start`) | gratis | Per sessie een eigen stack; de CI draait alle migraties op een lege stack. Kost niets. |
| Staging | organisatie **Thuisplanner**, project `thuisplanner-staging` (Frankfurt) | **Free** | ACTIVE_HEALTHY. Database 28 MB van de 500 MB. Eén bucket, 0 bestanden. 3 accounts, 1 huishouden. 29 migraties. **Hier staat jullie echte gezinsdata, want de eigen gezinstest loopt al.** |
| Bèta | organisatie **Thuisplanner Beta** | Free, met $24,19 tegoed | Nog geen project. De Supabase-koppeling ziet deze organisatie niet; de stand komt uit Bas' eigen melding van 4 december. |
| Productie | dezelfde omgeving als de bèta (besluit: de bèta wordt productie) | — | Geen apart project nodig. |

**Wat Free betekent voor staging:**

- Geen automatische back-ups. Supabase raadt zelf aan om `supabase db dump` te draaien.
- Het project pauzeert na één week zonder activiteit. Bij dagelijks gebruik gebeurt dat niet.
- Grenzen: 500 MB database, 1 GB bestanden, 5 GB egress, 50.000 MAU.
- Je mag maximaal 2 actieve gratis projecten hebben, geteld over al je organisaties. Met alleen staging zit je op 1.

## 3. Voorstel voor de inrichting

| Omgeving | Plan | Kosten per maand | Waarom |
| --- | --- | --- | --- |
| Ontwikkeling | lokaal | $0 | Testgegevens, geen back-up nodig. |
| Staging | Free, organisatie Thuisplanner, ongewijzigd | $0 | Na de verhuizing alleen testgegevens en verzonnen accounts. Een gepauzeerd project is binnen een paar minuten weer actief. |
| Bèta en productie | **Pro**, organisatie Thuisplanner Beta, één project op Micro, Frankfurt | **$25** | Het Pro-tegoed van $10 voor rekenkracht dekt precies één Micro-project. Dagelijkse back-ups, 7 dagen bewaard, en het project pauzeert nooit. Ruim binnen de grenzen: 8 GB database, 100 GB bestanden, 250 GB egress, 100.000 MAU. |
| **Totaal** | | **$25 per maand** | De eerste factuur grotendeels tegen het tegoed van $24,19. |

**Waarom niet anders:**

- *Het bètaproject in de organisatie Thuisplanner (bij staging).* Dan moet die hele organisatie op Pro, want plannen
  zijn niet te mengen binnen één organisatie. Twee Micro-projecten kosten **$35 per maand**, en staging gaat dan
  geld kosten zonder dat het iets oplevert. Dit wijkt ook af van besluit O1.
- *PITR (herstel naar elk moment).* Kost $100 per maand per 7 dagen bewaren. Niet in verhouding voor 1 tot 5 gezinnen;
  de dagelijkse back-up plus de wekelijkse export volstaat. Bovendien stopt PITR de dagelijkse back-ups.
- *Alles op Free houden.* Afgeraden. Dan heeft echte gezinsdata geen automatische back-up en kan het project
  pauzeren. Dat botst met je voorkeur voor een betrouwbare back-up vóór de externe gezinsbèta, en met V9 en E-11.
- *Pro pas begin januari.* Bespaart ongeveer $12. Dan blijft jullie echte data wel tot januari op staging, zonder
  automatische back-up, en schuift de verhuizing naar 4 januari. Dat is optie B hieronder.

## 4. Back-ups: drie lagen

| Laag | Wat | Wat zit erin | Hoe vaak | Waar |
| --- | --- | --- | --- | --- |
| 1 | Dagelijkse back-up van Supabase (Pro) | De **database**, inclusief de accounts. **Geen bestanden:** "Database backups do not include objects you store via the Storage API" (Supabase-documentatie). | dagelijks, 7 dagen bewaard | bij Supabase; niet te downloaden |
| 2 | Export met het eigen script (`thuisplanner/supabase/staging/export.mjs`) | Alle tabellen uit `public` en `private`, de accounts uit `auth` (zonder sessies of tokens) **en de bestanden**, met een manifest, controlesommen en de migratieversies | wekelijks, en vóór elke migratie of verhuizing | lokaal, buiten de repository, in een versleutelde map (persoonsgegevens) |
| 3 | Kopie van laag 2 op een versleutelde USB-stick (BitLocker) | hetzelfde als laag 2 | maandelijks, en na elke hersteltest | offline, thuis |

Laag 2 is in deze opzet het enige vangnet voor bestanden. Zolang er weinig bestanden zijn (nu 0), is dat licht.

## 5. Herstelprocedure en hersteltest

**Herstel bij een echt incident** (alleen met een akkoord van Bas, met datum en tijd):

1. Vaststellen wat er mis is en welke versie goed was. Schrijven naar de database stoppen: een melding in de app,
   of Bas vraagt de gezinnen te wachten.
2. *Alleen de database is fout:* bij voorkeur eerst **terugzetten in een nieuw project** (Duplicate Project vanuit de
   back-up), daar controleren en dan omschakelen. Direct terugzetten in het bètaproject kan ook, maar dat vervangt de
   database en het project is tijdens het terugzetten **onbereikbaar**. Alles wat na de back-up is ingevoerd, gaat dan
   verloren. Daarna de opdracht voor verwijderingen na een herstel (keuze A van 30 november): accounts die na de
   back-up verwijderd waren, opnieuw verwijderen.
3. *Bestanden kwijt:* terugzetten uit laag 2 met `export.mjs herstel-bestanden` en `vergelijk-bestanden`.
4. Nacontrole met `verbinding-controle.mjs na`, het scheidingsscript, en een inlogproef op twee telefoons.
5. Bij persoonsgegevens: volg de incidentprocedure (E-10). Bij een datalek: melding bij de AP binnen 72 uur.

**Hersteltest (E-11, bundel V):**

- **A.** `hersteltoets.sh`: de export van laag 2 terugzetten in een **lege lokale** database met dezelfde migraties,
  met alle bestanden op inhoud vergeleken. Online kost dat niets en het is zonder risico. Het script bestaat en is
  eerder geslaagd.
- **B.** Eén keer de Supabase-back-up van laag 1 terugzetten in een **nieuw, tijdelijk project**, controleren en
  binnen een paar uur weer verwijderen. Kosten: rekenkracht per uur, ongeveer $0,01 per uur voor Micro. Die valt
  **niet** onder de spend cap, dus vooraf een eigen akkoord en een einddatum. Zonder B weten we niet of de
  Supabase-terugzetting echt werkt.
- De uitkomst wordt vastgelegd: wat is teruggezet, hoe lang het duurde en wat ontbrak. Daarna wordt de test
  herhaald: A maandelijks, B elk kwartaal.

## 6. Risico's tijdens de overstap naar Pro

| Risico | Maatregel |
| --- | --- |
| Pro op de verkeerde organisatie, zoals op 2 december | In het dashboard eerst de organisatienaam controleren: **Thuisplanner Beta**. De bèta-integrator zet de stappen klaar en controleert achteraf, voor zover hij die organisatie kan inzien. |
| Kosten buiten de spend cap: rekenkracht, PITR, eigen domein, IPv4, branching, read replicas, extra schijf-IOPS | Micro laten staan. PITR, Custom Domain, IPv4, Branching en Read Replicas niet aanzetten. Een eventueel tijdelijk hersteltestproject (5B) direct na de test verwijderen. |
| Het project wordt aangemaakt vóór Pro actief is | Eerst Pro, dan het project. Een project in een Free-organisatie telt mee voor de limiet van 2 en pauzeert. |
| Echte data op staging zonder back-up tot de verhuizing | Vóór de verhuizing een handmatige export van staging (laag 2) met `export.mjs`, versleuteld bewaard. Dat is akkoord S2 (alleen lezen, lokaal). |
| Migraties vóór de verhuizing | Zie K3 in het beslispakket voor de verhuizing: geen nieuwe migratie naar staging tot na de verhuizing. |
| Dagelijkse back-up nog niet aanwezig op de eerste dag | Bundel V wacht op de eerste nachtelijke back-up. Zit al in de planning. |

## 7. Instellingen tegen onverwachte kosten

- **Spend cap: aan.** Standaard bij Pro, niet uitzetten. Gebruik boven de grenzen wordt dan geweigerd in plaats van
  gefactureerd.
- Rekenkracht: **Micro**. Niet verhogen zonder akkoord.
- Uit laten: PITR, Custom Domain, IPv4, Branching, Read Replicas en Log Drains.
- De organisatie Thuisplanner (staging) blijft op Free, zonder betaalmethode als dat kan.
- Het mailadres voor facturen controleren en één keer per maand naar de pagina Usage kijken. Na de eerste factuur
  controleert Bas of het bedrag klopt.
- Mailen loopt via Lettermint, niet via Supabase. Een ruimere mailgrens voor Auth (E-8) kost bij Supabase niets extra.

## 8. Keuze voor Bas

| Optie | Letterlijke antwoordtekst | Kosten | Gevolg |
| --- | --- | --- | --- |
| **A (advies)** | "Supabase A: Pro nu activeren, alleen op Thuisplanner Beta met één Micro-project; staging blijft Free; back-uplagen 1–3 zoals voorgesteld; vóór de verhuizing een handmatige export van staging." | $25 per maand vanaf nu; de eerste maand grotendeels via het tegoed | Verhuizing op 21 december haalbaar, met back-ups vóór de externe gezinsbèta. |
| B | "Supabase B: Pro pas begin januari activeren; tot dan wekelijks een handmatige export van staging." | $25 per maand vanaf januari | De verhuizing wordt 4 januari en de gezinnen 18 januari. Tot dan alleen laag 2. |
| C | "Supabase C: alles op Free houden." | $0 | Afgeraden: geen automatische back-ups en het project kan pauzeren; botst met V9 en E-11. |

Op basis van dit pakket blijft Pro activeren een actie van Bas zelf, met bevestiging in de chat van de
bèta-integrator. Het geeft geen toestemming voor kosten of upgrades. Een kostenvraag krijgt op het bord geen knoppen;
Bas kiest in de chat van de bèta-integrator.
