# De vier weergaven van Vandaag

Opdracht van Bas, 29 december 2026: de vier goedgekeurde weergaven uit het Vandaag Designlab. Stand: gebouwd op
`claude/vandaag-weergaven`, lokaal getest, niet gemerged en niet uitgerold. De migratie staat op geen enkele online omgeving.

## 1. Wat er is

| Weergave | Waarvoor |
|---|---|
| Tijdlijn | De dag van vroeg naar laat; daaronder "Flexibel vandaag" voor wat niet aan een tijd vastzit |
| Gezinsfocus | Eerst wat aandacht vraagt, dan per gezinslid, en "Later op de dag" ingeklapt |
| Compact | Agenda, taken en boodschappen in korte regels |
| Mijn Vandaag | Eigen kaarten: tonen, verbergen, verslepen, heel of half formaat, in- en uitklappen, standaard herstellen |

Ze staan in het menu Weergave, naast de zes indelingen die er al waren. Niemand krijgt ongevraagd een andere indeling.

- **Eén bron.** Elke weergave leest dezelfde items (`screens/overzicht/gegevens.ts`, `dag.tsx`). Afvinken wijzigt het item zelf en
  geldt dus overal. Er wordt niets gekopieerd.
- **Persoonsstrook.** Kiezen voor één gezinslid filtert alleen wat je ziet, tot je de pagina verlaat. Wat voor iedereen is, blijft staan.
  Een privé-afspraak van een ander blijft "Bezet".
- **Persoonlijke instellingen (besluit 20).** Tijdlijn, Gezinsfocus en Compact volgen de onderdelen die iemand onder Overzicht aan of
  uit zette. Mijn Vandaag heeft eigen kaarten; daar geldt die keuze niet en staat de link ernaartoe niet in het menu.
- **Slepen** gaat met de greep en werkt met een vinger. De pijltjes doen hetzelfde zonder slepen, ook met een schermlezer.

## 2. Bewaren per gebruiker

De gekozen weergave en Mijn Vandaag staan op het toestel én bij het account: kolom `account_preferences.overzicht`, geschreven via
`set_overview_layout` (migratie `20261218120000_overzicht_weergave.sql`). Alleen het eigen account leest en schrijft die; de
database accepteert alleen bekende weergaven en kaarten, geen vrije tekst (KG-T102, met drie tegenproeven).

- Een keuze geldt meteen en gaat na een korte pauze naar de server. Lukt dat niet, dan gaat ze later alsnog mee.
- Zonder de migratie werkt alles, maar alleen op dat toestel.
- Bij twee toestellen wint de laatste keuze. Een ander toestel haalt haar op bij het openen en bij terugkeren in de app.
- Stijl, kleur en licht of donker blijven per toestel.
- De AVG-export bevat de keuze (`weergave_vandaag`).

**Volgorde bij uitrol:** eerst de migratie (eigen akkoord van Bas), dan de merge naar staging; de controle `migraties-online` dwingt dat af.

## 3. Productkompas

| Vraag | Antwoord |
|---|---|
| Rust (besluit 19) | Lijsten zijn begrensd, lege onderdelen verdwijnen bij een leeg huishouden, "Later op de dag" is ingeklapt |
| Geen scores per persoon (principe 9) | Het getal bij een gezinslid telt wat er vandaag nog is, niet wat iemand deed; er is geen vergelijking of volgorde |
| Privé (besluit 14) | Zelfde regels als elders: alleen "Bezet" |
| Geen AI (besluit 13) | Vaste regels |

## 4. Verschillen met het Designlab

- De kleuren volgen de gekozen stijl; het groen van het Designlab is dat van Standaard en Flow.
- De bestaande onderdelen (bijzondere dag, vakantie, suggestie, uitnodigingen) blijven staan. In Mijn Vandaag is er daarom een negende
  kaart, "Vakantie en suggestie", die standaard uit staat.
- Knoppen zijn minstens 44 punten hoog; daardoor is de compacte weergave iets ruimer dan in het ontwerp.
- "Design Standard 1.0" is niet als document gevonden; gevolgd zijn het Designlab, de bestaande stijlen en het Premium Design Manifest.
