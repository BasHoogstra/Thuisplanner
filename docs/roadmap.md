# Huisplan roadmap

De permanente roadmap van Huisplan. Leidend zijn:

- het Productkompas in `PRODUCT_PRINCIPLES.md`;
- de beslissingen en harde randvoorwaarden in `docs/productkompas-beslissingen.md`.

Waar deze roadmap daarvan afwijkt, gaan het Productkompas en de beslissingen voor. Meld zo'n
afwijking dan eerst.

**Leesvolgorde:**
1. `PRODUCT_PRINCIPLES.md`
2. `docs/productkompas-beslissingen.md`
3. `docs/roadmap.md` (dit document)
4. de relevante fase- of technische documentatie, zoals `docs/identiteit-en-items.md`,
   `docs/ontwerp-1.4.2.md`, `docs/fase1-notities.md`, `docs/dataformaat-v1.md` en
   `supabase/README.md`
5. pas dan de implementatie

**Wat hier wel en niet staat:**
- Deze roadmap bevat wat, waarom, volgorde, afhankelijkheden, status en gates.
- Concrete implementatie, uitgebreide tests en migratie-instructies staan in de fase- of technische
  documentatie, niet hier.

- **Bron:** de uitvoeringsroadmap zoals vastgesteld op 2 oktober 2026, met dezelfde fases, stappen
  en volgorde.
- **Bijgewerkt:** 5 oktober 2026, met de beslissingen 1–10 en de aanvullingen daarop uit
  `docs/productkompas-beslissingen.md`. Op 6 oktober 2026 aangevuld met stap 1.4.2 en de zeven
  architectuurbesluiten uit `docs/identiteit-en-items.md` (sectie 7, vastgesteld op 6 oktober
  2026). Wat daarbuiten nog een voorstel is, is gemarkeerd als 📝.
  De status van 1.4.1 is bijgewerkt naar live. Daarna aangevuld met besluit 8 (herbruikbaar
  verhuisslot; 1.5 en 1.12 blijven afzonderlijke migraties) bij 1.4.2, 1.5 en 1.12, en met besluit 9
  (na de review van het 1.4.2-plan) bij 1.4.2. Stap 1.14 is gemarkeerd als follow-up.
- **Bijgewerkt op 9 oktober 2026:** de voorlopige ontwikkelrichting Thuisplanner (zie de sectie
  "Ontwikkelrichting Thuisplanner" hieronder en besluit 11). Waar die sectie afwijkt van fase 1, gaat
  die sectie voor; de overige tekst van fase 1 is bewust niet herschreven.
- **Bijgewerkt op 26 oktober 2026:** de releasegerichte streefplanning voor Thuisplanner (optie A), zie
  "Releaseplanning Thuisplanner" hieronder. De besluiten 13–16 staan in `docs/productkompas-beslissingen.md`.
  Op 27 oktober 2026 is mijlpaal 1 aangepast: Sanne start op de huidige geteste stand; KG-5E licht en herhalende taken
  volgen als update (mijlpaal 1b). Op 28 oktober 2026 is Mijn spullen & Documenten (besluit 17) toegevoegd als
  mijlpaal 2d, in ontwikkeling. Stap 2.10 hieronder (Huisplan-spoor) gaat daarin op voor Thuisplanner.
- **Bijgewerkt op 4 november 2026:** Plannen (besluit 18) als mijlpaal 2e, eerst alleen als demo.
- **Bijgewerkt op 13 december 2026:** Masterplan 2027 (TP-01 t/m TP-13) ingepast, en de adviezen B1–B8 van het
  uitvoeringsplan zijn besloten (besluit 21). Zie "Masterplan 2027" hieronder. De agendakoppelingen (fase A) en de
  streefdatum van de publieke lancering zijn daarop aangepast.
- **Status:** volgens `CHANGELOG.md`.

**Legenda**

| Status | Betekenis |
| --- | --- |
| **Live** | Afgerond en in de live-app (`index.html`). |
| **Afgerond** | Afgerond zonder app-wijziging (backend of documentatie). |
| **Open PR** | Gebouwd, maar nog niet gemerged. |
| **Gepland** | Nog niet begonnen. |

| Markering | Betekenis |
| --- | --- |
| ⛔ **Gate** | Harde randvoorwaarde: moet aantoonbaar zijn geregeld vóór het genoemde moment. |
| 🔁 **Later herbeoordelen** | Bewust nog niet opgelost. Bij het genoemde moment opnieuw beoordelen. |
| ✏️ **Aangepast** | Gewijzigd door een expliciete beslissing over het Productkompas. |
| 📝 **Voorstel** | Nog niet besloten; geldt pas na een besluit van de producteigenaar. |

## Ontwikkelrichting Thuisplanner (voorlopig, besluit van 9 oktober 2026)

De producteigenaar heeft op 9 oktober 2026 voorlopig gekozen voor een nieuwe ontwikkelrichting
(besluit B1, optie b uit het Thuisplanner MVP-bouwplan). De productnaam is **Thuisplanner** (definitief sinds
18 oktober 2026). Het besluit staat ook als addendum in
`docs/productkompas-beslissingen.md` (besluit 11). Het Productkompas zelf verandert niet.

**De richting:**
- De nieuwe gezinsapp wordt **technisch gescheiden** van de bestaande Huisplan-app gebouwd, met
  **Supabase** als backend.
- Dezelfde GitHub-repository, maar een **eigen map `thuisplanner/`** met een eigen Supabase-configuratie,
  eigen migraties en eigen tests.
- De bestaande Huisplan-app (`index.html`, `test/index.html`), de map `supabase/`, de bestaande
  Supabase-projecten, Firebase en alle gebruikersgegevens blijven **ongewijzigd**.
- PR #16, #17 en #18 blijven open. Ze worden niet gemerged en niet gesloten.

**Wat er verandert in fase 1:**

| Stap(pen) | Was | Wordt |
| --- | --- | --- |
| 1.4.2, 1.5, 1.6 | Firebase-spoor: voorbereiding, persoonsmigratie en ledenbeheer in de huidige data | **Gepauzeerd**, niet geschrapt. Er wordt niet aan verder gebouwd tot een nieuw besluit. PR #16 (1.4.2/E3), #17 en #18 blijven open. Of 1.5 vóór de import nog nodig is, of dat de import zelf namen naar leden vertaalt, is een open besluit (zie hieronder). |
| 1.7–1.11 | Inloggen, huishouden, uitnodigen, synchronisatie en foto's op het bestaande schema in `supabase/` | **Vervangen** door de Thuisplanner-fasen F1–F10 in `thuisplanner/`, met een eigen schema. Het bestaande schema en de bestaande projecten worden niet gebruikt of gewijzigd. |
| 1.12–1.15 | Import, overstap-wizard, bevriezen, uitrol | **Blijven het doel** voor bestaande planners, maar dan naar Thuisplanner. Pas na een apart besluit en met alle gates hieronder. |
| 1.1–1.4.1 | Afgerond of live | Ongewijzigd. Bewezen patronen uit `supabase/migrations` worden hergebruikt (gekopieerd, niet gewijzigd). |

**Thuisplanner-fasen** (uit het MVP-bouwplan; elke fase een eigen, kleine PR):

| Fase | Inhoud | Status |
| --- | --- | --- |
| F0 | Besluiten en ontwerp (alleen documenten) | Deels: B1 voorlopig genomen (dit besluit); B2–B4 open |
| F1 = **KG-1** | Fundament: accounts/profielen, huishoudens, leden, uitnodigingen, rollen en toegangsrechten; RLS met testmatrix; alleen lokaal | **Open PR**, verstevigd in KG-5B (`docs/thuisplanner-fundament.md`) |
| F2 | App-skelet en onboarding (op staging) | Gepland; wacht op B2, B3 en B4 |
| F3 | Boodschappen | Gepland ⛔ (gate 9) |
| F4 | Taken | Gepland ⛔ (gate 9) |
| F5 | Agenda, met privacy gedeeld/bezet/privé | Gepland ⛔ (gate 9) |
| F6 | Vandaag | Gepland |
| F7 | Centrale invoer (tekst) | Gepland |
| F8 | Vakantie | Ontwerp V1 besloten op 21 oktober 2026 (`docs/thuisplanner-vakanties.md`); V1.1 (database, RLS, tests) lokaal gebouwd en getest op 21 oktober 2026 (gate 9-bewijs KG-T76–T83), niet gecommit; V1.2 en V1.3 open ⛔ (gate 9) |
| F9 | Slimme aandachtspunten | Gepland |
| F10 | Abonnement-voorbereiding en AVG-basis | Gepland |
| F11 | Meldingen, herinneringen en ondersteuningsniveaus (Rustig, Behulpzaam, Actief): één centraal systeem onder *Instellingen → Meldingen en herinneringen*, voorkeuren en niveau persoonlijk per account, pushtoestemming per apparaat. Verwant met F9 en de oude stappen 4.1–4.2 (Huisplan-spoor) | Productvereiste en -richting vastgelegd op 26 oktober 2026 (`docs/thuisplanner-meldingen.md`); niets gebouwd ⛔ (gate 9 voor de nieuwe gegevens). F11 is een faseaanduiding, geen besluit om herinneringen pas aan het einde te bouwen: vóór de eerste test met Sanne beoordelen we welke basisherinneringen nodig zijn |

**Technisch bouwplan KG-5A (10 oktober 2026):** `docs/thuisplanner-bouwplan.md` werkt de techniek voor
deze fasen uit in negen kleine bouwstappen (KG-5B t/m KG-5J): eerst het fundament verstevigen en op een
echte lokale Supabase testen, dan de inhoudstabellen (privé-afspraken als aparte detailtabel, gate 9),
realtime op de server, en pas daarna de koppeling van de app. Productbeslissingen van 10 oktober 2026:
gedeelde afspraken, taken en boodschappen mag ieder actief lid wijzigen; privé-afspraken van anderen
verschijnen alleen als "Bezet"; taken en boodschappen zijn voorlopig alleen gedeeld.

| Bouwstap | Inhoud | Status |
| --- | --- | --- |
| KG-5B (stap 1) | PR #19 verstevigen: tests op echte lokale Supabase, account-ID's afgeschermd, account en huishouden verwijderen, limiet | **Gebouwd** als vervolgcommits op PR #19; herstelronde 1 (vijf reviewbevindingen) gedaan; wacht op review |
| KG-5C (stap 2) | Inhoudsschema: afspraken (privé als "Bezet"), taken, boodschappen, met RLS (gate 9 voor deze domeinen) | **Gebouwd** als aparte PR boven op PR #19; wacht op review (`docs/thuisplanner-inhoud.md`) |
| KG-5D (stap 3) | Realtime op de server (seintjes zonder inhoud, toegang per huishouden) + synchronisatiemodule en ontwikkelpagina met twee accounts | **Gebouwd** als aparte PR boven op PR #21; herstelronde 1 (vier reviewbevindingen) herstelronde 2 (drie idempotentieproblemen) en herstelronde 3 (twee idempotentiefouten) verwerkt; privacybeslissingen P1, P2 en P4 besloten en lokaal gebouwd op 19 oktober 2026 (`docs/thuisplanner-sync.md` §10), P5 open; wacht op een nieuwe review (`docs/thuisplanner-sync.md` §7–9) |
| React-integratie (deel van stap 5–8, lokaal) | Prototype uit PR #20 gekoppeld aan de sync-module uit PR #22: lezen, schrijven, testinloggen met fictieve accounts en realtime, alleen tegen een lokale stack | **Gebouwd** als aparte PR boven op PR #22 (`docs/thuisplanner-app.md`); bibliotheken: alleen `@supabase/supabase-js` (React Query en react-router bewust niet); P1, P2 en P4 ingevoerd op 19 oktober 2026 (`docs/thuisplanner-app.md` §6), P5 open; wacht op review. 13 oktober 2026: eerste proef met twee echte telefoons geslaagd (lokaal, fictief; zie `docs/thuisplanner-app.md` §2a) |
| Toevoegen: rustiger venster en toevoegen in één zin | Deel A: rustiger Toevoegen-venster. Deel B: toevoegen in één zin (F7 naar voren gehaald in het prototype, besluit V6) | Besloten op 14 oktober 2026 (V1–V6, `docs/thuisplanner-snelinvoer.md`); deel A **gebouwd** (ook de lokale e2e groen), deel B gepland |
| Herstelronde architectuurcontrole (15 oktober 2026) | K1: afvinken op de dag van de app in plaats van UTC. K2: index op `event_exceptions` per huishouden. K3: archiveren gescheiden van verwijderen (`docs/thuisplanner-architectuurcontrole.md` §7) | K1 en K2 **gebouwd** (alleen lokaal); K3 besloten op 15 oktober 2026 (variant A, 30 dagen; `docs/thuisplanner-k3-archiveren.md`) en **gebouwd** (alleen lokaal) |
| Staging voorbereiden (KG-5J, deel 1) | Stagingmodus in de app, buildbewaking, beveiligingsheaders, sessie op de telefoon, scripts voor testers en voor de controle van de verwijdering; besluiten van 16 oktober 2026 (Cloudflare Pages, Supabase in Frankfurt, Access, twee testers, alleen gratis) | Lokaal **gebouwd** (`docs/thuisplanner-staging.md`); database (11 migraties) en de afgeschermde site staan online (16 oktober 2026) |
| KG-5H deel 1: onboarding | Eerste huishouden aanmaken, uitnodigen (link, 7 dagen, partner als beheerder), accepteren (ook na inloggen), wisselen; alleen bestaande functies en RLS (`docs/thuisplanner-onboarding.md`). Deel 2 (e-mailcode, zelf een account) na B4 | Besloten op 16 oktober 2026; deel 1 lokaal **gebouwd**, nog niet op staging |
| KG-5H deel 1b: uitnodigingen op e-mailadres | Uitnodigen op een bevestigd e-mailadres; de genodigde ziet de uitnodiging na het inloggen zonder link; weigeren; stabiele foutcodes TPU01–TPU10; adres weg bij sluiten en na verlopen (`docs/thuisplanner-uitnodiging-email.md`) | Besloten op 17 oktober 2026; lokaal **gebouwd**, nog niet op staging |
| KG-5H deel 2: registratie en inloggen met e-mailcode | Zelf aanmelden en inloggen met een eenmalige code (K1, eigen codelaag), toegangspoort op de manier van inloggen (geen wachtwoordsessies), besloten test (G1), account en adres wijzigen, uitnodigingsmail (D6). Prioriteit vóór externe testers | Bouwscope goedgekeurd op 17 oktober 2026; lokaal **gebouwd** (`docs/thuisplanner-deel2-bouwverslag.md`); nog niet gepusht en niet op staging. Vóór testers (bouwverslag §6): versterkte poortbewaking (lokaal gebouwd), automatische verzending van uitnodigingsmails (lokaal gebouwd, bouwverslag §8; keuze mailaanbieder en Supabase-abonnement voor productie open), domein en mailaanbieder, staging intern bijwerken en de gehoste tests H1–H18, en daarna een **aparte bèta** (eigen Supabase- en Cloudflare Pages-project; staging blijft intern achter Cloudflare Access) met dezelfde tests, S1/S2 en een proef op echte telefoons |
| Publieke website en gedeelde ontwerpbasis | De website op mijnthuisplanner.nl (uitleg, voordelen, hoe het werkt, privacy, veelgestelde vragen, "Meedoen met de bèta"), zonder JavaScript of tracking; één ontwerpbasis (`thuisplanner/ontwerp`) voor app en website; Lettermint als mailaanbieder; de omgevingen in `thuisplanner/omgevingen.json` | Akkoord op 18 oktober 2026; lokaal **gebouwd** (`docs/thuisplanner-website.md`). Nog niet gepubliceerd: bedrijfsgegevens, de DNS-overstap, het Pages-project en het koppelen van het domein, elk met een eigen akkoord |
| F8 Vakanties, V1 | Vakanties via Meer en Vandaag; paklijst per lid + Gezamenlijk, overnemen zonder overschrijven; voorbereidingen als gewone taken (`tasks.trip_id`); boodschappen via een koppeltabel; afspraken koppelen in V2 (privacytoets). Geen budget, bestemmingstips, categorieën of aantallen | Ontwerp besloten op 21 oktober 2026 (V0, `docs/thuisplanner-vakanties.md`); V1.1 (database, RLS, tests) lokaal **gebouwd** (83 van 83, alle tegenproeven gevangen), niet gecommit en niet op staging; daarna V1.2 (sync) en V1.3 (app) |
| Agenda vernieuwen (A1–A12, stappen 0–10) | Laptop-week in zeven rijen, iPhone-week als weekstrip met de gekozen dag en de rest van de week, één dagblok, een rustige maand met vakanties als periode, afgerond en zonder datum ingeklapt, de centrale + met de gekozen datum. Herziet W2-besluiten D5 en D6. Productrichting: later koppelingen met Google, Microsoft en waar haalbaar Apple (nu niets bouwen; gate 9 opnieuw voor die gegevens, na het besluit B-data). *Bijgewerkt 25 november 2026: tweerichting met Apple, Google én Outlook vóór de publieke lancering, via één motor; zie "Agendakoppelingen en hybride app".* | Voorlopig productakkoord op 26 oktober 2026 (`docs/thuisplanner-agenda.md`); stap 0 t/m 4 lokaal gecommit op `thuisplanner-agenda` (niet gepusht, niet op staging); praktijktest door Sanne volgt |
| KG-5E t/m KG-5J (stap 4–9) | Frontend herindelen, lezen, schrijven, inloggen, realtime in de app, staging | Lezen, schrijven en realtime lokaal gebouwd (zie hierboven); nog open: herindeling (stap 4), echte inlogpagina's met e-mailcode, huishouden en uitnodigen (stap 7, na akkoord), staging (stap 9, na B2) |

**Wat er verandert aan de gates, en wat niet:**

| Gate (beslissing of architectuurbesluit) | Gevolg van de nieuwe richting |
| --- | --- |
| **Beslissing 9 (privacy):** RLS moet gedeelde en afgeschermde huishouddata veilig onderscheiden | **Blijft volledig.** Het moment verschuift: van "vóór 1.10 (`SupabaseStore`)" naar **"vóór de eerste Thuisplanner-inhoudstabel met huishouddata"** (F3, en voor ieder volgend domein opnieuw voor de gegevens van dat domein). Privacy wordt nooit alleen door de UI afgedwongen. KG-1 legt het primitief (`private.can_read`) en bewijst het met tests; dat is nog geen ontwerp voor "bezet zonder details" (F5). |
| **Architectuurbesluit 4 (classificatie van de data)** | **Blijft**, en geldt nu ook vóór de import van bestaande planners naar Thuisplanner. |
| **Architectuurbesluit 5 (1.4.2 afgerond vóór 1.5)** | Geldt ongewijzigd zolang 1.5 bestaat. Voor de import geldt minimaal: een herstelkopie buiten het toestel met hersteloefening, het beslislogboek waar nodig, en het bewezen mechanisme om oude schrijvers uit te sluiten. Welke onderdelen van E1–E6 precies vóór de import af moeten, wordt besloten bij het importbesluit. |
| **Beslissing 6 (activiteit maakt niemand lid)** | **Blijft** voor de import: de import maakt alleen leden van echte huishoudleden uit het gecontroleerde register. In Thuisplanner is lidmaatschap altijd een expliciete handeling (aanmaken of uitnodiging accepteren); KG-1 dwingt dat af. |
| **Architectuurbesluit 7 (oude Firebase-schrijvers aantoonbaar uitgesloten; Firebase-configuratie alleen na apart akkoord)** | **Blijft volledig** vóór de migratie-schrijfactie van de import, inclusief het herbruikbare verhuisslot (besluit 8 uit `docs/identiteit-en-items.md`). |
| **Beslissing 8 (ledenregister op de echte planner gecontroleerd)** | **Blijft** vóór de import. |
| **Beslissing 2 (navigatie getoetst aan werkelijk gebruik)** | **Blijft**, nu vóór de keuze voor de definitieve navigatie van Thuisplanner (uiterlijk vóór F6). |
| "Nog uit te werken: Supabase-schema aangepast aan het contract" | Geldt nu voor het **Thuisplanner-schema**. KG-1 volgt `docs/identiteit-en-items.md` 5.2 waar het van toepassing is. Het bestaande schema in `supabase/` krijgt geen nieuwe migratie. |

**Wat blijft gelden, zonder uitzondering:**
- Bestaande data gaat nooit verloren; elke import is versie-gebonden, met back-up, terug te draaien
  en met een bewaartermijn voor de oude data.
- Migraties worden nooit op de echte planner getest; alleen op synthetische data of een kopie.
- Geen verbinding met of migraties naar bestaande Supabase-projecten, en geen deploy, zonder apart
  besluit (B2).
- Geen secrets in de repository.

**Open besluiten voor Thuisplanner** (blokkeren de genoemde fase, niet KG-1):

| Besluit | Keuze | Nodig voor |
| --- | --- | --- |
| B2 | Omgevingen: nieuwe Supabase-projecten voor Thuisplanner, of de bestaande (lege) projecten opnieuw inrichten. Advies: nieuwe projecten; de bestaande niet stil hergebruiken. | F2 (eerste deploy) |
| B3 | Techniek van de app (build, framework, adres). | F2 |
| B4 | Inlogmethode. Advies: e-mailcode; Apple/Google later. | F2 |
| Import | Of Huisplan nog stap 1.5 doet, of de import naar Thuisplanner namen zelf naar leden vertaalt; welke delen van 1.4.2 dan vóór de import af moeten; wat er met PR #16–#18 gebeurt. | Import (1.12–1.15) |
| Merknaam | Besloten op 18 oktober 2026: **Thuisplanner** is de enige productnaam; de oude werknaam is uit het project gehaald (behalve in de al uitgevoerde migraties 1–11 en de git-geschiedenis). | Afgerond |

### Releaseplanning Thuisplanner (26 oktober 2026, optie A)

Besluit van de producteigenaar op 26 oktober 2026: de ontwikkeling richt zich op een eerste echte lancering, in drie
mijlpalen. De producteigenaar koos **optie A**: een kleinere eerste bèta op het oorspronkelijke streefmoment, met daarna
direct Maaltijden & Recepten.

**Alle weken zijn streefperiodes**, geen harde deadlines. Ze hangen af van de integratie en de testresultaten. Kwaliteit,
privacy en veiligheid gaan voor de datum: liever iets minder functies dan half werk. Week 1 is de week van 26 oktober
2026.

**Uitgangspunten:**
- **De centrale slimme + blijft het uitgangspunt voor nieuwe invoer**, ook voor receptenlinks en later voor projecten.
- Eén samenhangend datamodel: Agenda, Vandaag, Taken, Boodschappen, Vakanties en Maaltijden zijn weergaven van dezelfde
  onderliggende gegevens, geen losse datasilo's.
- Slimme projecten, huishoudkennis en herinneringen (besluiten 13, 14 en 16) blijven essentieel voor de commerciële
  richting, en volgen na de eerste test van Sanne.
- Supabase Pro wordt voorbereid, niet aangeschaft zonder apart akkoord. V1 werkt **online eerst**, met duidelijke
  foutafhandeling bij verbindingsverlies.
- KG-5E licht (één datapad, de AI-aansluitpunten) komt vóór nieuwe domeinen, zodat niets twee keer wordt gebouwd.
  Uitzondering: de demo van Plannen (besluit 18) mag eerder; het echte pad wacht wel op KG-5E licht.

**Mijlpalen:**

| Mijlpaal | Streefperiode | Inhoud |
| --- | --- | --- |
| 1. Sanne gebruikt een eerste versie | **Zodra de gebundelde uitrol en stap 10–11 klaar zijn** (streven week 1–2) | ✏️ Aangepast op 27 oktober 2026: Sanne start op de **geteste stand** van de hoofdlijn `thuisplanner-vakanties` (echte iPhone-test geslaagd op 27 oktober). Daarin: Agenda (stap 0–4), Vakanties V1 met extra inpaklijsten, Later nodig, de slimme + met het herontwerp, en de foutgrens (ErrorBoundary). Eén gebundelde uitrol naar staging (stap 9b), daarna stap 10 en 11 van de staging-overstap. Geen nieuwe functies; alleen stabiliteit, veiligheid en gebruiksgemak. |
| 1b. Update voor Sanne | **Streven week 3–5**, vóór bèta 1 | KG-5E licht (één datapad, de AI-aansluitpunten) en daarna herhalende taken (besluit 15), plus de kleine afwerking (naam van een lid wijzigen, teksten, beginscherm). Als update op staging, met de evaluatie van Sanne als input. |
| 2. Bèta 1 met een kleine groep externe gezinnen (3–5) | **Rond week 6** | Een **stabiele en veilige basis**: alles uit mijlpaal 1 en 1b, op een eigen bèta-omgeving, met back-ups en een hersteloefening, een gepubliceerde privacyverklaring, gate 9 voor alle domeinen, een minimale app-versie, bewaking, een feedbackkanaal en de acceptatiepoort (mobiele UX, privacy, onboarding). ✏️ Op 23 november 2026 besloten: pakket 1–4 van het UX-voorstel "Vandaag en Agenda rustiger" (compacte Agenda-kop, één afspraakrij, Vandaag met ingeklapte delen, verwijderen zichtbaar) valt onder de acceptatiepoort "mobiele UX" en komt vóór bèta 1; de rest (weekstrip in Dag, stippen in lidkleur, maand met daglijst, één toevoegknop) blijft bij Agenda-stap 5–7 in mijlpaal 2c |
| 2b. Maaltijden & Recepten (R1–R3) | **Week 7–9** | R1: het weekmenu via de + en op Vandaag en in de Agenda. R2: het receptenboek, omrekenen en ingrediënten naar Boodschappen. R3: een link of tekst plakken in de +, met de import van ondersteunde receptensites. Eerst bij Sanne op staging, daarna als update voor de bèta. |
| 2d. Mijn spullen & Documenten (besluit 17) | **In ontwikkeling** sinds 28 oktober 2026, met hoge prioriteit; **bedoeld voor bèta 1** (3–5 gezinnen), mits beveiliging, documentopslag, huishoudrechten, verwijderprocedure en tests aantoonbaar in orde zijn. Is de functie dan nog niet veilig of stabiel genoeg, dan start bèta 1 zonder deze functie. | Aankoopdossiers en documenten, gekoppeld zonder duplicaten; PDF- en foto-invoer met handmatige correctie; zoeken en vragen via de + ("Welk modelnummer heeft onze vaatwasser?"); een demoflow met een verzonnen vaatwasser. Wordt lokaal gebouwd in een eigen worktree (`Thuisplanner-spullen`), met de echte opslag direct veilig ontworpen (privé-bucket per huishouden, RLS, bestandscontrole, verwijderen en back-up). Een migratie, bucket of uitrol alleen na een eigen akkoord; de bestaande onderdelen en de bèta-voorbereiding blijven ongemoeid. Uitwerking: `docs/thuisplanner-spullen-documenten.md`. |
| 2e. Plannen (besluit 18) | **Demo: na een eigen akkoord**, zonder bèta-belofte en zonder 1b, bèta 1 of Maaltijden te vertragen. **Echte versie: niet vóór bèta 1**, na KG-5E licht, op zijn vroegst bij 2c. *Bijgewerkt 11 november 2026 (aanvulling op besluit 18): de echte versie hoort in de gezinsbèta, na KG-5E licht; v1 met één verantwoordelijke en zonder bijlagen, online achter `VITE_PLANNEN`.* | Demo: plannen met taken, voortgang, optionele onderdelen, meer verantwoordelijken en nagespeelde bijlagen; plan-taken zonder datum in een inklapbare groep in de Agenda. Alleen in de demomodus, niet op staging. Plek: **voorlopig onder Meer**, te evalueren na gebruikerstesten. ⛔ De gates "Plannen" en "Meerdere verantwoordelijken". Uitwerking: `docs/thuisplanner-plannen.md`. |
| 2c. Bèta 2 | **Vanaf week 10**, gefaseerd | Minimale herinneringen (na de pushproef), huishoudkennis en contacten met verjaardagen, slimme projecten (sjablonen, en AI na de kwaliteitsproef; ze komen terecht in Plannen, mijlpaal 2e), Instagram-tekst plakken, Agenda-stap 5–7, Vandaag versie 2 |
| 3. Publieke lancering | ✏️ **Na de productvalidatie**; herbeoordeling van de datum rond 1 februari 2027 (besluit 21, B4, 13 december 2026). De streefdatum "begin juni 2027" vervalt, omdat de KvK geparkeerd is (B-l5). *Bijgewerkt 25 november 2026 (besluit scenario 2). Tweerichting met Apple, Google en Outlook is een eis voor de lancering (zie "Agendakoppelingen en hybride app" en "Planning publieke lancering"); de eerdere inschatting week 12–16 vervalt.* | Een productieproject met back-ups, export en account verwijderen in de app, quota, een externe review van het inloggen, privacyverklaring en voorwaarden, monitoring, een eigen domein zonder Access, en een privé-repository of licentie |

**Bewust later:** offline werken, abonnementen (F10), co-ouderschap (besluit 12), de import vanuit Huisplan, en
Instagram-video of -beeldherkenning (pas na een proef die laat zien dat het mag en werkt).

📝 De uitwerking staat in `docs/thuisplanner-beta-voorbereiding.md` en `docs/thuisplanner-ai-kwaliteitsproef.md`
(concepten). Voor de bèta-omgeving zijn nog besluiten nodig: Pro in een eigen organisatie (T2), en of het bètaproject
later het productieproject wordt (T3).

### Besloten bèta op uitnodiging (besluit van de producteigenaar, 25 november 2026)

Mijlpaal 2 wordt een **besloten bèta op uitnodiging, zonder openbare registratie**: vijf geselecteerde gezinnen, daarna
gecontroleerd uitbreiden. Doel is praktijkervaring, geen afgewerkt product: alleen wat nodig is voor privacy,
beveiliging, gegevensintegriteit en herstelbaarheid blokkeert de start. Deze sectie gaat voor op de streefperiode
"rond week 6" in de tabel hierboven. Alle eisen uit `docs/thuisplanner-beta-voorbereiding.md` (§2.3 Access-poort, §4
back-ups, §5.4 verwijderen op verzoek, §5.5, §8) blijven gelden.

- **Streefdatum:** de eerste 1–2 gezinnen op **maandag 14 december 2026**; de andere 3 na een week zonder ernstige
  fouten, bij voorkeur begin januari 2027 (geen start en support in de feestdagen).
- **Omgeving (T2/O1):** in principe akkoord op Supabase Pro voor de bèta, in een eigen organisatie; staging blijft
  gratis in de organisatie Thuisplanner (betaald en gratis kunnen niet in één organisatie). Kosten: Pro $25 per maand,
  inclusief één Micro-project (het rekentegoed van $10 dekt dat); staging, Cloudflare en Lettermint (gratis tegoed)
  $0. Totaal **$25 per maand**, plus btw als Supabase die rekent. De bèta wordt later productie (T3/O2, besloten 28
  oktober), dus geen extra project. De betaalde activatie vraagt een afzonderlijk akkoord.
  ✏️ **Stand 3 december 2026:** Pro was op 2 december per ongeluk geactiveerd op de organisatie Thuisplanner;
  die staat weer op Free. De organisatie Thuisplanner Beta bestaat (Free). Pro wordt geactiveerd zodra Supabase Support
  de overdracht van het tegoed bevestigt (keuze B van de PO). Intussen de vier gratis stappen (Turnstile, Access en
  Pages, domein `app`, Lettermint-token) met één gebundeld akkoord. Draaiboek en planning:
  `docs/thuisplanner-beta-omgeving-draaiboek.md`. Staan Pro en het project er uiterlijk 7 december, dan blijft 14
  december haalbaar (inschatting).
- **Toegang alleen voor uitgenodigden:** de testerslijst (G1) voor de eerste volwassene per gezin, `huishouden_open`
  uit, partners via een uitnodiging op hun eigen adres. Nieuw, vóór de start: **registratie alleen op uitnodiging** in
  de codelaag (een account alleen voor een adres op de testerslijst of met een open uitnodiging), samen met L1. Daarmee
  kan Access na de Access-poort uit (besluit O3).

**Voorwaarden vóór het eerste gezin (blokkeren de start):**

| # | Voorwaarde | Pakket |
| --- | --- | --- |
| V1 | Gezinsbèta Bas en Sanne: acceptatietest op twee telefoons; export en herstelproef mét bestanden | PO + Claude |
| V2 | Bèta-omgeving: Pro, organisatie, project, Pages `app.mijnthuisplanner.nl` (CNAME), Turnstile, nieuwe geheimen, Auth met een ruime mailgrens per uur. *Stand 3 december: wacht op de overdracht van het tegoed en dan Pro; gratis stappen voorbereid (zie hierboven)* | PO + C |
| V3 | Buildmodus `beta` en `productie` met kenmerkbewaking; nooit als demo (A1, N4, N5); `functies.ps1 -Omgeving beta`; L8. **Afhankelijkheid (besluit 26 november 2026):** de manifest, pictogrammen, beginscherm-tags en service worker uit PR #57 in de bèta-build (zie V11) | P1 + PR #57 |
| V4 | Registratie alleen op uitnodiging, L1, R4 en L4 (de enige pakket met een migratie), en eerlijke meldingen bij de limieten van Supabase Auth | P2 |
| V5 | Stagingreview L5 en L6; onafhankelijke review, of het resterende risico schriftelijk geaccepteerd door de PO (O6), met een risico-overzicht | P3 + PO |
| V6 | Verwijderen op verzoek (A9, met Mijn spullen), AVG-inzage (`avg-export.sql`) en het dagoverzicht (`dagoverzicht.sql`) | P4 |
| V7 | Access-poort online op de bèta: het API-scheidingsscript met tegenproef, H1–H19, de verwijderproef | P5 + C |
| V8 | Privacyverklaring van de app gepubliceerd (bedrijfsgegevens ingevuld); DPA Supabase getekend; Cloudflare en Lettermint vastgelegd; uitleg voor testers en "Feedback of hulp" in Meer | P6 + PO |
| V9 | Back-uplagen 1–3 en de hersteloefening op de bèta, mét bestanden | C + PO |
| V10 | Acceptatiepoort: mobiele UX-check (met pakket 1–4 "Vandaag en Agenda rustiger", besluit 23 november), onboardingtest met een nieuwe gebruiker | PR #55 + PO |
| V11 | **Eén keer inloggen** (besluit 26 november 2026): op `app.mijnthuisplanner.nl` zonder Access na één code-inlog per toestel geen inlog- of Access-scherm na update, herstart, offline en minstens 8 dagen niet openen (iPhone-beginscherm-app en desktop). De 13 testpunten en de 8-dagenproef (begin uiterlijk **5 december**); Auth-instellingen vastgelegd; technische hostnamen afgeschermd. Uitwerking en handelingen: `docs/thuisplanner-beta-voorbereiding.md` §2.5 | P1 + PR #57 + C + PO |

**Eén keer inloggen (V11, besluit van de producteigenaar, 26 november 2026: "Alle drie").** De voorwaarde is een bèta-gate vóór 14 december. Overbrugging tot de verhuizing: de Access-sessieduur op staging tijdelijk op het maximum (de PO doet dat zelf). PR #57 (manifest, pictogrammen, beginscherm-tags, service worker; niet de pushproef) komt vóór 14 december in de bèta-build, als afhankelijkheid van P1. De 8-dagenproef begint uiterlijk 5 december; kan dat nog niet op `app.mijnthuisplanner.nl`, dan op staging als beginscherm-app met de manifest, met een korte herhaling op de bèta na de verhuizing. **Groen voor 14 december** (besluit van de producteigenaar, 26 november 2026: "Ja, zo"): de 8-dagenproef op staging geslaagd, plus de korte reeks op de bèta (testpunt 1–5 en 8–13) vóór 14 december; de tweede 8-dagenproef op de bèta loopt vanaf de verhuizing en moet groen zijn voordat er nieuwe gezinnen bij komen (besluit van de producteigenaar, 26 november 2026: "Ja"; §2.5). Elke handeling (Access, DNS, project, uitrol, verhuizing) houdt een afzonderlijk akkoord.

**Tijdens de bèta, als update (blokkeren de start niet):** pushmeldingen en herinneringen, Bestellingen, Maaltijden en
Recepten, herhalende taken, Overzicht en persoonlijke instellingen (besluiten 19 en 20; uitwerking van personalisatie
en meldingen in `docs/thuisplanner-bijlage-personalisatie-meldingen.md`, PR #61), Agenda-stap 5–7, Vandaag
versie 2, eigen export en account verwijderen in de app, huishoudkennis, AI, taakstatus en opvolgen (P8). Elke functie
alleen na zijn eigen gate.
**Paklijsten (besluit van de producteigenaar, 25 november 2026; vervangt D11 in `docs/thuisplanner-vakanties.md`):**
paklijsten behouden hun indeling per gezinslid, met daarbinnen automatische categorisering; de gebruiker kan items
altijd anders indelen en eigen categorieën aanmaken. Pakket P7, eerst bij Sanne op staging; **P7 mag de start van de
besloten bèta niet vertragen**. Vóór de bèta, als het past: (1) bestaande items wijzigen (beter vindbaar, ook bij
voorbereidingen, boodschappen en extra lijsten); (2) automatische categorisering via een lokale woordenlijst, kopjes
pas bij twee of meer categorieën; (3) een item handmatig aan een andere categorie toewijzen (vraagt een kleine,
additieve migratie, met de RLS-tegenproeven). Tijdens de bèta: uitgebreid categoriebeheer (eigen categorieën
toevoegen, hernoemen, volgorde, verwijderen) en het onthouden van categorisatievoorkeuren (voorstel van 25 november
2026).

**Taken: status, notitie en opvolgen (gebruiksverbetering op verzoek van de producteigenaar, 25 november 2026; in de
roadmap opgenomen op 25 november).** Het doel is dat het gezin in één oogopslag ziet wat er loopt, binnen het bestaande
takensysteem. Dit is een gebruiksverbetering en **mag de start van de besloten bèta niet vertragen**. Pakket P8, eerst
bij Bas en Sanne op staging.

- **T1, zonder migratie** (`tasks.started_on` bestaat al): de status Te doen, Bezig of Afgerond voor álle taken, niet
  alleen voor plan-taken. Op de plan-pagina een compacte samenvatting per status, de taken gegroepeerd op status (Bezig,
  In afwachting, Nog te doen, Afgerond), Afgerond standaard ingeklapt, en statussen herkenbaar aan kleur én tekst. De
  onderdelenstructuur en de voortgangsberekening blijven ongewijzigd. Vóór de bèta als het past, anders als update.
- **T2, met één kleine, additieve migratie** (na P2, P7 en de voorkeurenmigratie; RLS-tegenproeven, gate 9 voor de
  uitbreidingen van taken): de status **In afwachting** (`waiting_since`, hoogstens één lopende stand, en afvinken maakt
  die leeg), een optionele **notitie** (`notes`, ≤ 2000 tekens, zichtbaar voor het huishouden en nooit in meldingen, AI
  of koppelingen) en een optionele **opvolgdatum** (`follow_up_on`). Op die datum komt de taak terug op het **Overzicht**
  (besluit 19, binnen de 5 taken) en in Agenda → Taken, met het label "Opvolgen". Het is geen melding. Bij lopende taken
  staan de notitie en de opvolgdatum direct op de rij. Tijdens de bèta, als update.
- Geen nieuwe handeling in het `Acties`-contract (alles loopt via `bijwerken` en `wissel`), geen tweede takensysteem, en
  invoer via de + blijft ongewijzigd. Oude clients overschrijven niets; de server laat Bezig winnen van In afwachting.
- Schatting: T1 ± 2,5–3 werkdagen, T2 ± 5 werkdagen. Open beslispunten B1–B6 staan in het bouwvoorstel van 25 november
  2026. Elke commit, migratie en uitrol houdt een afzonderlijk akkoord. De uitrol gaat via `verbinding.ps1` (dry-run en
  nacontrole), na een generale repetitie op een kopie van de laatste export.

**Parallel werken (zonder concessies):** de pakketten P1–P6 raken elk eigen bestanden en lopen tegelijk, elk in een
eigen worktree en een eigen PR met volledige CI, tegenproeven en review. Alleen P2 voegt vóór de start een migratie
toe (P7 daarna, met het volgende versienummer); elke migratie wordt eerst gerepeteerd op een kopie van de laatste
export (generale repetitie). Elk pakket dat een lokale Supabase-stack nodig heeft, gebruikt een eigen `project_id` en
eigen poorten, en stopt die stack na zijn testronde (Docker is krap). Spoor C (de bèta-omgeving inrichten,
met Access aan) begint direct na de betaalde activatie, zodat de online controles (V7, V9) kunnen zodra de pakketten
gemerged zijn. Elke commit, merge, migratie, deployment en elk gezin houdt een afzonderlijk akkoord. Uitzondering
(besluit van Bas, 2 december 2026): zodra de regeling actief is, mogen PR's naar `thuisplanner-staging` die aan alle
regels van `docs/automatisch-mergen.md` §3 voldoen automatisch gemerged (en dus naar staging uitgerold) worden; daarvoor
geldt één akkoord op die regels. Migraties, productie/bèta en alles buiten die regels houden hun eigen akkoord.

**Versnelling:** (1) de bèta-omgeving deze week inrichten, met Access aan; (2) P1–P6 tegelijk; (3) O6 voor de besloten
bèta via een schriftelijk geaccepteerd risico, de externe review vóór de lancering (mijlpaal 3); (4) de gezinnen
gespreid. Eerder dan 14 december is niet verantwoord: na het mergen van de laatste pakketten kosten de online poort, de
hersteloefening en het opruimen van de testaccounts samen nog enkele dagen.

### Notities (besluit 22, 13 december 2026)

Centrale notities (titel, tekst en afvinklijst; gedeeld of privé) met een rij onder Meer, hoogstens twee regels op
Boodschappen, koppelingen met vakanties en plannen, en de + op een uitdrukkelijk signaal. Stap A en B samen.

- **Status:** gebouwd en lokaal getest, achter `VITE_NOTITIES`; niet gecommit, niet op staging of de bèta. Het
  oorspronkelijke moment (januari 2027, na taakstatus T2) is voor het bouwen vervroegd; **de uitrol is nog niet
  besloten** en schuift geen lopend pakket van de besloten bèta op.
- **⛔ Gate:** "notities" (besluit 22). Migratie `20261213120000` (tijdelijk nummer; na de laatste migratie die bij de
  merge bestaat).
- **Productkompas-toets:** `docs/thuisplanner-notities-voorstel.md` §5.1 (bewijs: nog een hypothese, één vraag van één
  gebruiker).

### Agendakoppelingen en hybride app (besluiten van de producteigenaar, 25 november 2026)

Bij de publieke lancering moet Thuisplanner **betrouwbaar in twee richtingen** synchroniseren met **Apple Agenda,
Google Agenda en Outlook**. Gebruikers houden hun eigen agenda-app en voeren niets dubbel in. Alle koppelingen
gebruiken **één gemeenschappelijke motor** (koppelrijen, driewegs vergelijken, outbox, grenzen). De **PWA blijft** de
basis; er komt **geen volledig native app** met aparte codebases. **Deze sporen vertragen de besloten bèta van 14
december 2026 niet:** vóór de start alleen besluiten en aanvragen door de producteigenaar, geen ontwikkelwerk.

- **Google en Outlook:** op de server (Google Calendar API, Microsoft Graph met delta en webhooks).
- **Apple:** **geen app-specifieke wachtwoorden** zolang niet aantoonbaar is dat de rechten beperkt zijn tot de
  benodigde agendagegevens (B-i1). Daarom via **EventKit in een hybride app (Capacitor)**. Gezinsafspraken bereiken de
  iPhone via een **abonnementsagenda in iCloud** (privé-URL, intrekbaar per lid, privé = "Bezet"): dat is een
  **kanaal binnen de tweerichtingssync**, geen alleen-lezen eindoplossing (B-p3). Afspraken met een externe bron wijzigt
  alleen de eigenaar.
- **Lanceringsnorm Apple (B-p1):** de achtergrondsync van iOS is niet gegarandeerd, dus de norm wordt meetbaar
  vastgelegd, bijvoorbeeld 95% van de wijzigingen op de iPhone binnen 1 uur in Thuisplanner en 100% bij het openen van
  de app. Die wordt in de bèta gemeten; haalt de bèta de norm niet, dan beslist de producteigenaar vóór de lancering
  opnieuw. Niet stil afzwakken.
- **Niet:** alleen-lezen ICS als definitieve oplossing; een verplichte overstap naar Google Agenda (B-i10);
  commerciële diensten die het iCloud-wachtwoord vragen (Nylas, Cronofy, Nango en vergelijkbaar).
- **Hybride app al tijdens de besloten bèta beproeven:** Android eerst als testinstallatie zonder Play-account (B-p7);
  iOS via TestFlight (intern, voor Bas en Sanne) zodra het Apple Developer-account er is (B-p4). Geen universal links in
  de bèta, zodat er geen uitzondering in Cloudflare Access nodig is; uitnodigingen lopen via de code (B-p8). De
  web-pushproef (besluit 16) gaat door voor de PWA; de hybride app krijgt later APNs/FCM, en de gate voor meldingen geldt
  dan opnieuw voor dat toesteltype.
- **A2 + A3 als bèta-update in januari 2027 (B-p6):** eigen migratie, gate 9 en generale repetitie, na V1 en de
  bèta-start. Hier begint het kritieke pad naar de lancering.
- **Accounts en kosten regelt of keurt de producteigenaar zelf, elk apart:** bedrijfsvorm (KvK) en D-U-N-S (B-p2, als
  eerste, want die bepalen Apple als organisatie, Google Play zonder de regel "12 testers, 14 dagen" en de
  uitgeververificatie van Microsoft), het Apple Developer-account (€99 per jaar), interesse voor de OAuth-pilot van
  Apple (B-p5, niet op bouwen), het Google Cloud-project met merkverificatie, Microsoft Partner Center en de Play
  Console. Uitsluitend echte bedrijfsgegevens.
- **Privacy:** een DPIA-aanvulling en de privacyverklaring vóór de proef met bètagezinnen: agendagegevens van het
  toestel (alleen de gekozen agenda's), de abonnements-URL als geheim, Apple (APNs) en Google (FCM) als verwerkers van
  pushtokens. App Store-privacylabels, privacymanifest en Play Data safety.
- **Gratis of Premium:** uitgesteld.

✏️ **Aangepast op 13 december 2026 (besluit 21, B3):** fase A begint op **maandag 4 januari 2027** in plaats van 16
december. Het Google-prototype in de kerstweek vervalt, zolang het Google-project geparkeerd is. Tweerichting met
Apple, Google en Outlook blijft een eis voor de lancering. De oorspronkelijke tekst hieronder blijft staan als
achtergrond.

**Start agendawerk, beperkt (besluit van de producteigenaar, 25 november 2026: "Ja, start agendawerk beperkt op 16
december"):** fase A begint op **16 december 2026** met één sessie, alleen lokaal; geen migratie op staging vóór ±11
januari 2027. Het Google-prototype draait in de kerstweek intern op staging (uitrol met een eigen akkoord). De
producteigenaar zet het Google-project en de merkverificatie op tussen 7 en 18 december; de verificatieaanvraag bij
Google volgt rond 5–8 januari 2027. De bèta-start op 14 december blijft ongewijzigd. Uitwerking:
`agenda-start-december.md` (notitiemap van de regie).

| Spoor | Inhoud | Afhankelijk van | Indicatie |
| --- | --- | --- | --- |
| S0 | Besluiten en aanvragen (PO): bedrijfsvorm, D-U-N-S, Apple Developer, Google-project + merkverificatie (7–18 december), Microsoft Partner Center, Play Console | – | vóór en rond de bèta-start |
| S1 | Proeven: Google, Graph, EventKit en CalendarContract (met meting van de achtergrond) | S0 | januari 2027 |
| S2 | Hybride schil (Capacitor iOS + Android), TestFlight en interne Play-test | S0 (Android kan zonder account) | januari 2027 |
| S3 | A2 + A3 als bèta-update (eigen migratie, gate 9) | V1 en de bèta-start | januari 2027 |
| S4 | Motor (gate 9 voor het domein "agendakoppelingen") | S3 | februari 2027 |
| S5 | Google, Outlook en Apple/EventKit parallel, elk in een eigen worktree en PR; de Google-verificatie indienen | S4 (+ S2 voor Apple) | maart – begin april 2027 |
| S6 | Proef met bètagezinnen (incl. de meting tegen B-p1), lanceringspoort, review in de app-winkels | S5 | april – mei 2027 |

**Vroegst lanceringsklaar eind mei 2027; streefdatum begin juni 2027** (scenario 2, zie hieronder), met tegenslag bij
de externe verificaties (Google OAuth, Microsoft-uitgeververificatie, App Review) later. Omdat tweerichting vóór de
publieke lancering een eis is, bepaalt dit spoor de streefperiode van mijlpaal 3. Elke commit, migratie, account, abonnement en uitrol houdt een
afzonderlijk akkoord. Uitwerking: `agendakoppelingen-parallel-plan.md` (notitiemap van de regie), met als achtergrond
de notities over CalDAV, EventKit en de app-architectuur; waar die botsen, gaan deze besluiten voor (CalDAV vervalt).

### Planning publieke lancering (besluit van de producteigenaar, 25 november 2026: scenario 2)

Besloten na bespreking van de volledige vergelijking van de drie scenario's ("Scenario 2 is bevestigd, begin juni
2027"). De technische voortgang (de sporen hierboven en de besloten bèta) staat los van de lanceringsdatum.

De publieke lancering vraagt betrouwbare tweerichting met Apple, Google en Outlook. Drie scenario's zijn doorgerekend,
met de ontwikkeltijd, de externe wachttijd en de veiligheids- en acceptatietests apart. De interne proef van ≥14 dagen
per koppeling, de proef met gezinnen, gate 9 en de externe review van het inloggen worden in geen enkel scenario
ingekort.

| Scenario | Alle koppelingen | App in de winkels | Lancering verantwoord |
| --- | --- | --- | --- |
| 1. Huidige capaciteit (4 sporen) | ±begin juni 2027 | ±eind juni | ±eind juni – juli 2027 |
| **2. Maximaal verantwoord parallel (5 sessies, Codex-reviews) — gekozen** | **±begin mei 2027** | **±eind mei** | **±eind mei – begin juni 2027** |
| 3. Versneld met een iOS-specialist (betaald) | ±eind april 2027 | ±half mei | ±half – eind mei 2027 |

- ✏️ **Aangepast op 13 december 2026 (besluit 21, B4):** de streefdatum begin juni 2027 vervalt, omdat de KvK
  geparkeerd is (B-l5). De lancering volgt na de productvalidatie, met een herbeoordeling rond 1 februari 2027, samen
  met B-l3 hieronder. De scenario's blijven staan als rekenbasis.
- **Werkplan: scenario 2**, streefdatum voor de publieke lancering **begin juni 2027**, vroegst eind mei (B-l1).
- **Terugval:** valt de EventKit-proef in januari tegen, dan beslist de producteigenaar rond **1 februari 2027** over het
  inhuren van een iOS-specialist (B-l3; kosten met een eigen akkoord).
- **Geen commerciële integratiedienst** zoals Cronofy (B-l4): die lost Apple niet op, versnelt het kritieke pad niet en
  voegt een verwerker toe.
- **KvK/D-U-N-S en de Google-merkverificatie vóór half december 2026** (B-l5): elke week later schuift het kritieke pad
  een week op. Accounts en kosten keurt de producteigenaar apart goed.
- **Codex-review op elke agenda-PR** (B-l6), zodat scenario 2 binnen de reviewcapaciteit blijft.
- **Afgewezen (B-l2):** lanceren rond half april met alleen Google en Outlook (persoonlijk) en Apple als update eind
  mei. Apple hoort bij de lancering. Februari of maart 2027 is niet haalbaar zonder concessies aan kwaliteit, privacy
  of betrouwbaarheid.
- **Kritiek pad:** de bedrijfsgegevens (KvK, D-U-N-S) → het Apple Developer-account → de app-schil; agenda fase A → de
  motor → de EventKit-adapter → de proeven → App Review.
- **Push en personalisatie** volgen de centrale bèta-planning. Voor pushmeldingen geldt sinds 3 december 2026
  **planning A** (besluit 20, aanvulling; `docs/thuisplanner-pushmeldingen-ontwerp.md` §8):
  - lokaal bouwen vóór 14 december;
  - intern vanaf ±17 december;
  - gezinnen 11 januari;
  - afwijken per afspraak of taak 18 januari.
  
  De oude stand "B1 14 december, B2/P2 4 januari, B3 11 januari" vervalt voor de meldingen. Native
  push (APNs) komt met de app-schil via TestFlight (±februari 2027).
- Elke commit, migratie, account, kostenpost en uitrol houdt een afzonderlijk akkoord. Uitwerking:
  `lanceringsscenarios-agenda.md` (notitiemap van de regie).

### Masterplan 2027: werkpakketten TP-01 t/m TP-13 (besluit van de producteigenaar, 13 december 2026)

Op 13 december 2026 heeft de producteigenaar het "Thuisplanner Masterplan 2027" (versie 1.0) als centrale
productstrategie aanvaard. Het masterplan beschrijft de volledige ambitie, maar is geen opdracht om alles direct te
starten: toekomstig werk heeft een startvoorwaarde (bericht van de producteigenaar, 13 december).

**Besloten op 13 december 2026:** de producteigenaar nam alle adviezen B1–B8 van het uitvoeringsplan over ("Uitvoeringsplan:
ik neem alle adviezen B1–B8 over.", via het regiebord); vastgelegd als besluit 21. Het Productkompas en de besluiten
1–20 blijven leidend. De streefdata in de tabel zijn streefdata, geen harde deadlines. Het volledige uitvoeringsplan staat in
`docs/thuisplanner-masterplan-2027-uitvoeringsplan.md`: botsingen, aansluiting op het bestaande werk, en per pakket de
status, uitvoerder, afhankelijkheden, acceptatiecriteria en het opleveringsmoment.

**Stand van de mijlpalen:** mijlpaal 1 (Sanne en Bas gebruiken Thuisplanner dagelijks) is **bereikt**, en Huisplan
wordt niet meer gebruikt. De verhuizing van staging naar de bèta-omgeving is een andere stap en staat nog open
(beslispakket K1–K5, voorstel 21 december).

| TP | Werkpakket | Prio | Past in de roadmap bij | Voorgesteld opleveringsmoment |
| --- | --- | --- | --- | --- |
| TP-01 | Stabiliteit en de boodschappenbug | P1 | Acceptatiepoort bèta (V1); P2-verbeterpunt "kan nu niet laden" | Herstel op staging 17 december, vóór de verhuizing |
| TP-02 | Concurrentieonderzoek | P1 | Nieuw: input voor de navigatietoets (beslissing 2) en Agenda-stap 5–7 | Rapport 18 december |
| TP-03 | Agenda 2.0 | P1 | Agenda-stap 5–7 (mijlpaal 2c) gaat erin op; Belangrijke dagen O1–O9 | Prototypes 22 december; keuze 8 januari; bouw januari–februari 2027 |
| TP-04 | UX 2.0 | P1/P2 | Acceptatiepoort mobiele UX (V10), Notities, taakstatus (P8); ⛔ gate beslissing 2 voor de navigatie | Audit 8 januari; ontwerpen 22 januari; realisatie februari–maart 2027 |
| TP-05 | Slimme invoer (Inbox) | P1 onderzoek / P2 | Fase 3 (centrale +, 3.4 en 3.8); ⛔ gate besluit 13 vóór AI | Onderzoek 22 december; stap 1 zonder AI februari 2027 |
| TP-06 | Native iPhone-integratie | P1 onderzoek | Agendakoppelingen S2 (hybride schil, besluit 25 november) | Advies 22 december; besluit begin januari |
| TP-07 | Externe agendakoppelingen | P2 | Agendakoppelingen S0–S6 | Fase A vanaf 4 januari (was 16 december); S1–S6 na de herbeoordeling van de lancering |
| TP-08 | Digitale gezinsassistent | P2/P3 | Pushmeldingen (planning A), Evenementen, herhalende taken (besluit 15), Plannen en slimme projecten (besluiten 13 en 18) | Push bij de gezinnen 11 januari; herhalende taken januari 2027; ontwerp van de rest maart 2027 |
| TP-09 | Persoonlijke gebruikservaring | P2 | Besluit 20; ⛔ gate "Persoonlijke instellingen" | Meldingenvoorkeuren 11 januari; weergave februari 2027 |
| TP-10 | Externe gezinsbèta | P1 | Mijlpaal 2 (besloten bèta): V1–V11 en E-1 t/m E-11 | Verhuizing 21 december (anders 4 januari); gezinnen 11 januari (anders 18 januari) |
| TP-11 | Privacy en betrouwbaarheid | P1 | V5–V9, E-1 t/m E-11 | E-1 15 december; de rest vóór 11 januari |
| TP-12 | Regiebord en AI-samenwerking | P1 | Proces (geen app-stap) | Lynn en Loïs als prototype 21 december; meting van de regietijd tot 10 januari |
| TP-13 | Commerciële voorbereiding | P3 | Mijlpaal 3 (publieke lancering), fase 4.5 | KvK-onderzoek 18 december; marktonderzoek na de productvalidatie (vroegst half februari 2027) |

**Besloten wijzigingen in deze roadmap (besluit 21):**
- **B3:** tweerichting blijft een eis voor de lancering. Fase A van de agendakoppelingen begint op 4 januari 2027 in
  plaats van 16 december. Het Google-prototype in de kerstweek vervalt, zolang het Google-project geparkeerd is.
- **B4:** de streefdatum "begin juni 2027" voor de publieke lancering (scenario 2) vervalt, nu de KvK geparkeerd is
  (B-l5). Nieuwe norm: lanceren na de productvalidatie, met een herbeoordeling rond 1 februari 2027.
- **B5:** de volgorde tot 11 januari: TP-10/11, TP-01, het onderzoek, dan TP-12. Hoogstens vijf actieve sessies naast
  de regie, en geen nieuwe starts van 24 december tot en met 3 januari.
- **B2:** offline blijft "bewust later". TP-05 komt niet als nieuwe hoofdmodule, en TP-06 onderzoekt binnen het besluit
  van 25 november.

**Wat niet verandert:** het Productkompas, de besluiten 1–20 en alle gates, en de regel dat elke commit, merge,
migratie, uitrol, kostenpost en elk gezin een afzonderlijk akkoord vraagt.

## Productkompas-toets (werkwijze vanaf nu)

Elke nieuwe stap of wijziging van een stap wordt vóór de start kort getoetst. Leg de antwoorden
vast in de notities van de fase (bijvoorbeeld `docs/fase1-notities.md`).

1. Welke principes uit `PRODUCT_PRINCIPLES.md` raakt deze stap?
2. Neemt dit daadwerkelijk werk of denkwerk weg?
3. Hoort dit bij organiseren, onthouden of uitvoeren van het huishouden?
4. Kan het eenvoudiger?
5. Is aandacht, controle en privacy goed beschermd?
6. Is er werkelijk gebruik of bewijs, of testen we nog een hypothese?
7. **Ultieme toets:** hoeft het huishouden hierdoor minder te onthouden, regelen of organiseren?

Controleer daarnaast of er een ⛔ gate voor de stap geldt en of die is gehaald. Is een gate niet
gehaald, of botst de stap met het Productkompas, dan stoppen we en melden we dat vóór de
implementatie.

De toets hoeft niet met terugwerkende kracht te worden ingevuld voor bestaande of afgeronde stappen.

## Uitgangspunten

- **Niets verdwijnt in deze roadmap.**
  - Functies die de audit wilde heroverwegen, krijgen een andere plek, worden instelbaar of worden
    een gefilterde weergave. Ze blijven werken.
  - Of iets definitief weggaat, beslissen we later op basis van werkelijk gebruik (stap 2.14,
    beslissing 10).
- **Bestaande data gaat nooit verloren.** Elke stap met een datamigratie:
  - maakt eerst een back-up;
  - is versie-gebonden;
  - kan worden teruggedraaid;
  - laat de oude data een bewaartermijn lang staan.
- **Eén stap is één afgeronde wijziging:**
  - een eigen branch en commit, of een kleine reeks;
  - groene tests en een regel in de changelog;
  - eerst in de testversie (`test/index.html`).
- **Supabase is de nieuwe backend.** ✏️ Sinds 9 oktober 2026 (voorlopig) bouwt de nieuwe app
  Thuisplanner op een eigen schema in `thuisplanner/supabase/`. Het bestaande schema in `supabase/` blijft
  ongewijzigd (zie "Ontwikkelrichting Thuisplanner").
- **Eerst leden, dan backend.** De lastigste datawijziging (van 'ik' en 'partner' naar member-ID's)
  gebeurt in de huidige data, los van de wissel naar Supabase. Zo veranderen er nooit twee dingen
  tegelijk.
- **Migraties niet testen op de echte planner.** De testversie in `/test/` gebruikt dezelfde
  Firebase-data als de live-app. Stappen met een datamigratie worden eerst getest op een kopie van
  de data, nooit via `/test/` op de echte planner.
- **Automatisering** ✏️ (beslissing 1):
  - Bij twijfel vraagt Huisplan één keer. Na voldoende zekerheid en toestemming kan het de
    handeling voortaan zelfstandig uitvoeren.
  - Hoe groter het gevolg van een fout, hoe meer bevestiging nodig is.
  - Automatisering moet zichtbaar, voorspelbaar en eenvoudig terug te draaien zijn.
  - De risicogrenzen uit principe 5 blijven leidend.
- **Verdienmodel** ✏️ (beslissing 3):
  - De gratis versie blijft bruikbaar voor organiseren.
  - Premium verkoopt extra gemak, automatisering, AI en koppelingen.
  - Bestaande huishouddata worden niet gegijzeld.
  - Een Premium-proefperiode blijft mogelijk. Wat vervalt, is dat de hele planner na afloop
    alleen-lezen of onbruikbaar wordt.

## Overzicht van de gates

| Gate | Geldt vóór | Beslissing |
| --- | --- | --- |
| Activiteit of auteurschap maakt iemand niet automatisch huishoudlid. 1.5 respecteert deze regel en verspreidt het bekende probleem met externe gebruikers niet verder; 1.6 lost het structureel op. | 1.5 (persoonsmigratie) en 1.6 (centraal ledenbeheer) | 6 |
| Het ledenregister op de echte planner is gecontroleerd. | Start van 1.5 | 8 |
| Vóór `SupabaseStore` huishouddata gaat lezen/schrijven, moet de Supabase-autorisatie/RLS het onderscheid tussen gedeelde en afgeschermde huishouddata veilig kunnen ondersteunen voor de gegevens waarvoor dat op dat moment nodig is (security/privacy-gate). | 1.10 | 9 |
| De navigatie is getoetst aan werkelijk gebruik. | 3.1 | 2 |

**Gates uit de architectuurbesluiten** (`docs/identiteit-en-items.md`, sectie 7, vastgesteld op
6 oktober 2026):

| Gate | Geldt vóór | Besluit |
| --- | --- | --- |
| Stap 1.4.2 is afgerond: E1 t/m E6 (herstelkopie buiten het toestel met hersteloefening, veilig schrijven, gedrag bij opslagfouten, beslislogboek, classificatie van de data, en het bewezen mechanisme om oude schrijvers uit te sluiten) | de start van 1.5 | 5 |
| Oude Firebase-clients kunnen aantoonbaar niet meer schrijven, ook niet met oude of gekopieerde markeringen en niet met schrijfacties die al onderweg zijn. Een wijziging aan de Firebase-configuratie gebeurt alleen na apart, expliciet akkoord. | de migratie-schrijfactie van 1.5 | 7 |
| De bestaande data is geclassificeerd | de itemmigratie (fase 2) | 4 |

📝 **Nog uit te werken:** het Supabase-schema aangepast aan het contract, via een nieuwe migratie
(sectie 5.2). Besluit 4 legt de richting vast; de concrete wijzigingen worden apart goedgekeurd,
vóór de eerste echte Supabase-schrijver (uiterlijk vóór 1.8 in productie).

## Fase 0: Huidige app afronden en opruimen

**Doel:** een stabiele, consistente Huisplan op de huidige Firebase-opslag, met een vangnet voor
alles wat daarna komt.

**Status: Live** (versie 1.0.19).

Alles in deze fase gebeurt in de bestaande app en het bestaande dataformaat. De stappen 0.3–0.12
zijn onderling onafhankelijk.

| Stap | Titel | Doel | Status |
| --- | --- | --- | --- |
| 0.1 | Vangnet: automatische tests en versienummer | Elke volgende stap kunnen bouwen en controleren zonder dat er ongemerkt data verdwijnt. | Live |
| 0.2 | Bewaking van versie en verhuizing | Zorgen dat elk toestel straks netjes meeverhuist naar Supabase, en dat een verouderde versie nooit over nieuwere data heen schrijft. | Live |
| 0.3 | Losse bugs uit de audit | Bekende fouten weg, zonder gedrag te veranderen dat mensen gewend zijn. | Live |
| 0.4 | Verwijderen en vegen overal gelijk | Eén voorspelbare manier van verwijderen, met ongedaan maken, en geen acties die alleen met vegen kunnen. | Live |
| 0.5 | Oude taken zichtbaar in plaats van stil verplaatst | Geen taak meer die onopgemerkt verdwijnt of van datum verandert. | Live |
| 0.6 | Dagvenster in het design system | Het venster dat opent bij 'Dag openen', de plusknop in Week en tikken in Maand ziet eruit en werkt als Vandaag. | Live |
| 0.7 | Maandweergave leesbaar op een telefoon | In één oogopslag zien welke dagen druk zijn, en wat er op een dag staat. | Live |
| 0.8 | Invoerformulieren achter een knop | Schermen openen op de inhoud, niet op een leeg formulier. | Live |
| 0.9 | Design system op de oudere schermen | Elk scherm voelt als dezelfde app. | Live |
| 0.10 | Teksten, toon en eerlijke herinneringen | De app belooft niets wat hij niet doet, en spreekt overal dezelfde taal. | Live |
| 0.11 | Extra lagen instelbaar maken | Wie de ochtendbriefing, seizoenstip of weekscore niet wil, kan ze uitzetten, zonder dat ze voor anderen verdwijnen. | Live |
| 0.12 | Aantoonbaar ongebruikte code verwijderen | Een kleiner, overzichtelijker bestand, zonder dat er een functie verdwijnt. | Live |
| 0.13 | Het huidige dataformaat vastleggen | Een exacte beschrijving van de Firebase-data als basis voor de migratie in fase 1. | Live |

## Fase 1: Commerciële fundering

**Doel:** accounts, één huishouden met meerdere leden (volwassenen en kinderen) en centrale opslag in
Supabase, met een veilige overstap voor bestaande planners.

De volgorde is bewust:

1. eerst leden en member-ID's in de huidige data (1.4–1.6), zodat de grootste datawijziging los
   staat van de wissel van backend. Daarbinnen geldt: **eerst 1.4.2, daarna pas 1.5.** 1.5 start
   niet voordat 1.4.2 is afgerond (besluit 5);
2. daarna de backend (1.7–1.11);
3. pas dan de overstap van echte data (1.12–1.15).

Tot en met 1.15 blijft de Firebase-versie werken.

✏️ **Sinds 9 oktober 2026 (voorlopig):** 1.4.2–1.6 zijn gepauzeerd en 1.7–1.11 zijn vervangen door
de Thuisplanner-fasen. Zie "Ontwikkelrichting Thuisplanner". De statussen in de tabel hieronder zijn daarom
niet bijgewerkt; de sectie "Ontwikkelrichting Thuisplanner" is leidend.

| Stap | Titel | Doel | Afhankelijk van | Migratie | Status |
| --- | --- | --- | --- | --- | --- |
| 1.1 | Supabase-omgevingen en migraties in de repo | Een herhaalbare, controleerbare backend met een aparte testomgeving. | – | Nee | Afgerond |
| 1.2 | Schema aanvullen voor leden, kinderen en betrouwbare sync | Het schema geschikt maken voor leden zonder account, stabiele member-ID's en veilige synchronisatie. | 1.1 | Ja (lege tabellen) | Afgerond (staging en productie, beide leeg) |
| 1.3 | Opslaglaag in de app scheiden | De app los maken van Firebase, zodat een tweede opslag ernaast kan. | 0.1, 0.2 | Nee | Live (1.3.0) |
| 1.4 | Ledenregister in de huidige data | Iedereen in het huishouden krijgt een vast member-ID, nog vóór de overstap. | 1.3 | Ja (nieuw veld) | Live (1.4.0) |
| 1.4.1 | Alleen echte huishoudleden in het ledenregister | Correctie op 1.4: niet elke naam in de planner wordt een huishoudlid. | 1.4 | Ja (registerversie 2) | Live (1.4.1) |
| 1.4.2 | Voorbereiding 1.5 | De migratie van 1.5 veilig en corrigeerbaar maken (E1 t/m E6). Gedragswijzigingen in de code, geen datamigratie. | 1.4.1 | Nee | Gepland (eerstvolgende stap) |
| 1.5 | Verwijzingen omzetten van naam naar member-ID | Toewijzen, auteurs en per-persoon-data hangen aan een vast ID in plaats van aan een naam of 'ik'/'partner'. | 1.4.2 (afgerond), 1.4, 0.2 | Ja (versie-gebonden, met back-up) | Gepland ⛔ |
| 1.6 | Kinderen en meer volwassenen in de app | Elk huishouden past: alleen, stel, gezin met kinderen, of meer volwassenen. | 1.5 | Nee | Gepland ⛔ |
| 1.7 | Inloggen met een account | Mensen kunnen een account maken en inloggen, eerst alleen op staging. | 1.1, 1.2 | Nee | Gepland |
| 1.8 | Huishouden aanmaken en leden beheren | Een nieuw huishouden start volledig in Supabase, zonder Firebase. | 1.7, 1.6 | Nee | Gepland |
| 1.9 | Uitnodigen en toegang beheren | Toegang die je kunt geven én intrekken, in plaats van een link die voor altijd werkt. | 1.8 | Nee | Gepland |
| 1.10 | Synchronisatie met Supabase | Dezelfde app, met Supabase als opslag, live tussen toestellen en bruikbaar offline. | 1.3, 1.8 | Nee | Gepland ⛔ |
| 1.11 | Foto's naar bestandsopslag | Foto's van garanties en onderhoud niet meer als tekst in de data, zodat synchroniseren snel blijft. | 1.10 | Ja (via de import) | Gepland |
| 1.12 | Importfunctie voor bestaande planners | Een volledige, controleerbare kopie van een Firebase-planner in een Supabase-huishouden. | 1.2, 1.5, 1.10, 1.11 | Ja | Gepland |
| 1.13 | Overstap-wizard in de app | Een bestaand huishouden verhuist zelf, stap voor stap, zonder hulp van een ontwikkelaar. | 1.12, 1.9 | Ja (via 1.12) | Gepland |
| 1.14 | Firebase-planner bevriezen en late wijzigingen meenemen | Na de overstap schrijft niemand meer in Firebase, en gaat niets verloren van toestellen die nog offline waren. | 1.13, 0.2 | Ja (markering in Firebase) | Gepland 📝 (follow-up: aansluiten op het verhuisslot, zie 1.12) |
| 1.15 | Uitrol en uitfaseren | Gecontroleerd overgaan, eerst met jullie eigen huishouden. | 1.14 | Ja (per huishouden) | Gepland |

### Fase 1: gates en beslissingen per stap

**1.4.1 (PR #8, live)**
- **Bekend probleem, bewust niet opgelost in 1.4.1** (beslissing 6). Een externe gebruiker, gast of
  oppas die iets toevoegt, kan huishoudlid worden. PR #8 blijft hiervoor ongewijzigd en het
  probleem blijft expliciet gedocumenteerd.
  - Het open punt staat in `docs/fase1-notities.md`, punt 11 (op `main` sinds de merge van PR #8).
- **Tijdelijke migratie-UX geaccepteerd** (beslissing 7). De vragen komen één voor één in losse
  dialogen, met een rode bevestigingsknop. Er komt geen extra UI-scope bij PR #8.
- **Een foutief "nee" is nog niet te herstellen. Tijdelijk geaccepteerd** (beslissing 8).
  Structureel herstel hoort in het centrale ledenbeheer (1.6).
  - 🔁 **Later herbeoordelen** als het centrale ledenbeheer (1.6) sterk wordt uitgesteld.

**1.5**
- ⛔ **Gate** (beslissing 8): het ledenregister op de echte planner is gecontroleerd vóór de start
  van 1.5.
- ⛔ **Gate** (beslissing 6): activiteit of auteurschap maakt iemand niet automatisch huishoudlid.
  1.5 moet deze regel al respecteren en mag het bekende probleem met externe gebruikers niet
  verder verspreiden. De structurele oplossing volgt in 1.6.
- ⛔ **Gate** (besluit 5): 1.5 start pas als 1.4.2 is afgerond.
- ⛔ **Gate** (besluit 7): geen migratie-schrijfactie voordat aantoonbaar server-side is geborgd dat
  oude clients niet meer kunnen schrijven.
- **Vastgesteld** (`docs/identiteit-en-items.md`, architectuurbesluiten 1–3, 5 en 7):
  - de member-UUID wordt de blijvende identiteit. Voor bestaande leden is die deterministisch
    afgeleid (UUIDv5), zodat gelijktijdige of hervatte migraties dezelfde UUID's opleveren. Nieuwe
    leden krijgen UUIDv4. `m_…` blijft als alias, zodat de verwijzingen maar één keer worden
    omgezet;
  - labels worden via een labelkaart vertaald. `resolveMember()` maakt nooit een lid aan en geeft
    bij twijfel `null`;
  - een beslislogboek met een lijst voorgangers (`basedOn`) vervangt "nee wint". Er wordt niet op
    de klok beslist, en het oplossen van een conflict bouwt voort op alle conflicterende koppen;
  - oude schrijvers worden aan de serverkant uitgesloten. Het mechanisme wordt in 1.4.2 (E6)
    onderzocht en bewezen. Hun offline wijzigingen worden na de update met dezelfde mapping
    omgezet;
  - 1.5 blijft een afzonderlijke migratie binnen Firebase en wordt niet samengevoegd met 1.12
    (besluit 8). Ze gebruikt het verhuisslot uit 1.4.2. Het wijzigen van de Firebase-regels en het
    activeren van het slot voor 1.5 vereisen een afzonderlijk, expliciet akkoord;
  - personen in velden: `memberIds[]`, `byMember`/`byLabel` en `forLabel`.

**1.4.2 Voorbereiding 1.5** (besluit 5; de eerstvolgende stap)
- Voorwaarden E1 t/m E6 uit `docs/identiteit-en-items.md`, sectie 5.1: werkende
  gedragswijzigingen in de code, maar geen datamigratie. De omzetting gebeurt pas in 1.5, onder de
  schrijfblokkade.
- Bewust niet in 1.4.2: items, relaties, herhaling, het wijzigen van Vandaag, de parser, en de
  schermen voor ledenbeheer.
- Tot 1.6 loopt een correctie via de bestaande dialoog of het ontwikkelhulpmiddel. De schermen voor
  beheer, herstel en samenvoegen komen in 1.6.
- E6: het mechanisme om oude Firebase-clients server-side uit te sluiten wordt hier onderzocht en
  in een geïsoleerde omgeving bewezen (besluit 7). Het principe ligt vast (besluit 8): een
  herbruikbaar server-side verhuisslot per bronpad, zodat hetzelfde principe in 1.12 opnieuw kan
  worden toegepast. Het concrete mechanisme is nog niet gekozen.
  - 1.4.2 ontwerpt en bewijst het mechanisme alleen, in een geïsoleerde omgeving. Er worden geen
    Firebase-regels gewijzigd, er wordt geen slot geactiveerd, en productiegegevens en de
    live/testplanner worden niet aangeraakt.
  - Hoe de app bepaalt waar een planner staat (`resolveLocation()`) en het exacte slotformaat horen
    bij het ontwerp. Ze worden alleen vastgelegd voor zover ze nodig zijn als contract
    (`docs/identiteit-en-items.md`, 3.1, eis 4).
  - Een wijziging aan de Firebase-configuratie gebeurt niet zonder apart, expliciet akkoord.
- **Besluit 9** (na de review van het 1.4.2-plan; `docs/identiteit-en-items.md`, 7.1):
  - zonder bruikbare ETag wordt niet geschreven;
  - `same`/`different` krijgt een afzonderlijk semantisch contract naast `member`/`notMember`;
  - optie A is de onderzoeksrichting voor E6; dat is geen toestemming om Firebase-regels te
    wijzigen of een slot te activeren;
  - het bewijs gebeurt in de Firebase Emulator met een harde lokale netwerkallowlist; een echt
    Firebase-testproject vraagt een afzonderlijk akkoord;
  - vóór het E6-bewijs worden de werkelijke Firebase-regels alleen-lezend gecontroleerd, en de
    Firebase-projecten en historische clientversies geïnventariseerd;
  - E5 gebeurt lokaal en geanonimiseerd, ook op ruwe data, caches en bases;
  - ⛔ geen praktijktest van E2/E3 op echte huishouddata; het herstelprotocol wordt eerst volledig
    ontworpen;
  - de UUIDv5-namespace en de exacte invoercodering worden vóór gebruik vastgelegd en getest.
- **Ontwerp:** `docs/ontwerp-1.4.2.md` (ontwerp, geen contract; met de open vragen P1-1 t/m
  P1-10).

**1.6 (centraal ledenbeheer)**
- ⛔ **Gate** (beslissing 6): hier wordt de gast/oppas-regel structureel opgelost. Activiteit of
  auteurschap maakt iemand niet automatisch huishoudlid.
- Hier hoort ook het structurele herstel van een foutief "nee" (beslissing 8).

**1.10 Synchronisatie met Supabase**
- ⛔ **Security/privacy-gate vóór 1.10** (beslissing 9):
  > Vóór `SupabaseStore` huishouddata gaat lezen/schrijven, moet de Supabase-autorisatie/RLS het
  > onderscheid tussen gedeelde en afgeschermde huishouddata veilig kunnen ondersteunen voor de
  > gegevens waarvoor dat op dat moment nodig is.
- Aanleiding:
  - de huidige Row Level Security geeft elk huishoudlid zicht op alle items;
  - claims op verlanglijstjes worden alleen client-side verborgen.
- Dit betekent niet dat alle toekomstige privacyfuncties vóór 1.10 gebouwd moeten worden.
- De oplossing is nog niet ontworpen. Ontwerp en implementatie volgen pas wanneer daartoe wordt
  besloten.
- 📝 **Uit te werken schemavoorwaarden** (`docs/identiteit-en-items.md`, sectie 5.2). Besluit 4
  legt de richting vast; de concrete wijzigingen worden apart goedgekeurd. Ze moeten zijn
  doorgevoerd **vóór de eerste echte Supabase-schrijver**: op staging vóór de tests met data in
  1.7–1.8, en in productie uiterlijk vóór 1.8 (het eerste echte huishouden).
  - `items`: de sleutel wordt `(household_id, id)` met een UUID, en een typewissel gaat alleen
    via een conversie;
  - `household_members`: `status` (`active`/`archived`) en `legacy_ids`; `is_member()` en
    `is_owner()` tellen alleen actieve leden;
  - een account ontkoppelen gaat via overdracht van beheer. Een kale `set null` is niet genoeg,
    door de check op beheerders;
  - `households.created_by` mag accountverwijdering niet blokkeren;
  - een vertaling voor `kind = 'unknown'`;
  - contracten voor grafstenen en revisies;
  - relaties blijven binnen hetzelfde huishouden.

  Nu wordt geen Supabase-migratie uitgevoerd.

**1.12 Importfunctie voor bestaande planners**
- 1.12 blijft een afzonderlijke migratie naar Supabase. Ze wordt niet samengevoegd met 1.5
  (besluit 8).
- Bij de overgang naar Supabase wordt hetzelfde principe als in 1.5 opnieuw toegepast: het
  server-side verhuisslot per bronpad uit 1.4.2 (`docs/identiteit-en-items.md`, 3.1, eis 4). Het
  acceptatiescenario wordt daarbij opnieuw bewezen, nu met Supabase als doel.
- ⛔ **Gate** (besluiten 7 en 8): dat het slot herbruikbaar is, geeft geen toestemming vooraf. Het
  wijzigen van de Firebase-regels en het activeren van een slot vereisen ook hier een afzonderlijk,
  expliciet akkoord.
- 📝 **Follow-up (nog niet verwerkt):** stap 1.14 noemt nu nog "markering in Firebase". Een
  markering is volgens `docs/identiteit-en-items.md` (3.1) niet genoeg als slot. 1.14 moet later
  naar het server-side verhuisslot verwijzen. Dat gebeurt in een aparte wijziging.

## Fase 2: Eén samenhangend model

**Doel:** één soort taak, alles met een datum op één tijdlijn, en een rustiger Meer, zonder functies
weg te halen.

Bestaande schermen blijven bestaan, maar worden gefilterde weergaven van hetzelfde model. Elke
migratiestap:
- is versie-gebonden;
- maakt eerst een back-up;
- bewaart de oude rijen 60 dagen voordat 2.13 ze opruimt.

| Stap | Titel | Doel | Afhankelijk van | Migratie | Status |
| --- | --- | --- | --- | --- | --- |
| 2.1 | Eén tijdlijn voor alles met een datum | Vandaag, Week en Maand tonen alles wat op een dag speelt. | Fase 1 | Nee | Gepland |
| 2.2 | Taakmodel ontwerpen en testen | Een vastgelegd model voor alle soorten taken, met bewezen conversie, voordat er iets wordt omgezet. | 2.1 | Nee | Gepland |
| 2.3 | De app leest taken via één taken-laag | Alle schermen halen taken op dezelfde manier op, zodat de opslag daarna stap voor stap kan veranderen. | 2.2 | Nee | Gepland |
| 2.4 | Losse en meerdaagse taken omzetten | Het eerste en grootste deel van de taken in het nieuwe model. | 2.3 | Ja | Gepland |
| 2.5 | Vaste taken omzetten | Vaste taken zijn gewone taken met een herhaling, bewerkbaar en toewijsbaar. | 2.4 | Ja | Gepland |
| 2.6 | Onderhoud omzetten | Onderhoud verschijnt als taak op het moment dat het aan de beurt is. | 2.5 | Ja | Gepland |
| 2.7 | Backlog wordt 'Ooit' | Ideeën zonder datum horen bij de taken, en zijn met één tik in te plannen. | 2.4 | Ja | Gepland |
| 2.8 | Vakantie-to-do's worden taken | Een to-do voor de vakantie verschijnt ook op Vandaag als hij een datum krijgt. | 2.4 | Ja | Gepland |
| 2.9 | Eén taakeditor | Elke taak heeft dezelfde bewerkmogelijkheden, waar je hem ook opent. | 2.5–2.8 | Nee | Gepland |
| 2.10 | Documenten en vervaldata samenbrengen | Garanties en de vervaldata-kluis op één plek. | 2.1 | Nee (eventueel later) | Gepland |
| 2.11 | Eten: maaltijdplanner en recepten samen | Plannen wat je eet en je recepten op één plek, verbonden met Week en Boodschappen. | 2.1 | Nee | Gepland |
| 2.12 | Meer wordt Ons huis | Een rustig archief met alles erin, logisch gegroepeerd en met één zoekveld. | 2.10, 2.11 | Nee | Gepland |
| 2.13 | Oude structuren opruimen | De data bevat alleen nog het nieuwe model. | 2.4–2.8 plus 60 dagen | Ja (opruimen) | Gepland |
| 2.14 | Gebruik meten, als basis voor latere keuzes | Pas beslissen over Vaste lasten, Gewoonten, Wie is waar en andere secundaire functies als bekend is hoe vaak ze gebruikt worden. | Fase 1 | Nee | Gepland |

### Fase 2: beslissingen per stap

**2.1 en 2.2: items en relaties**
- **Vastgesteld** (architectuurbesluiten 4 en 6):
  - items krijgen uiteindelijk een UUID die niet van de collectie afhangt;
  - er komt geen universele alles-entiteit: elk type houdt zijn eigen betekenisvolle velden;
  - een typewissel gaat alleen via een bewuste conversie;
  - ⛔ vóór de itemmigratie wordt de bestaande data eerst geclassificeerd (sectie 3.4);
  - Vandaag is definitief een niet-schrijvende weergave: alleen renderen mag geen huishouddata
    wijzigen. Het huidige doorschuiven van taken wordt op het passende moment omgebouwd; dat
    blokkeert 1.5 niet.
- 📝 **Voorstel** (`docs/identiteit-en-items.md`, sectie 4 en 5.3):
  - het minimale itemcontract vóór 2.1 vastleggen, zodat 2.1 Vandaag direct als projectie bouwt
    zonder tijdelijke conversielogica;
  - drie vaste relaties (`context`, `about`, `supports`); herkomst volgt in fase 3;
  - een klein contract voor herhaling en afgeleide datums;
  - hulpregel bij handelingen: "Als het ene klaar is, is het andere dan per definitie ook klaar?"
    - Ja: één item met meerdere weergaven.
    - Nee: twee gekoppelde items.

**2.14 en de bestaande functies**
- 🔁 **Later herbeoordelen** (beslissing 10). Er wordt niets verwijderd op basis van alleen het
  Productkompas. Werkelijk gebruik bepaalt mede wat blijft, verandert of minder prominent wordt.
  Dit geldt onder meer voor:
  - Gezins-DNA met verdeling per persoon;
  - weekscore en Koppelgesprek;
  - toasts over wijzigingen door anderen;
  - de vanzelf openende briefing;
  - seizoenstips.
- 2.14 levert hiervoor de gebruiksgegevens. Ook de navigatietoets vóór 3.1 (beslissing 2) kan
  daarop steunen.

## Fase 3: Centrale invoer

**Doel** ✏️ (beslissing 1): één plek om iets vast te leggen. Huisplan stelt voor waar het hoort.
Bij twijfel vraagt Huisplan één keer. Na voldoende zekerheid en toestemming kan het de handeling
voortaan zelfstandig uitvoeren. Hoe groter het gevolg van een fout, hoe meer bevestiging nodig is.
Automatisering is zichtbaar, voorspelbaar en eenvoudig terug te draaien. De risicogrenzen uit
principe 5 blijven leidend.

> Was: "Huisplan stelt voor waar het hoort en vraagt altijd om bevestiging."

Deze fase werkt pas goed op het model van fase 2 (één taaksoort, leden met ID's). Elke stap komt
eerst in de testversie en wordt met een paar huishoudens geprobeerd.

| Stap | Titel | Doel | Afhankelijk van | Migratie | Status |
| --- | --- | --- | --- | --- | --- |
| 3.1 | Navigatie onderzoeken | Vaststellen of Vandaag \| Boodschappen \| + \| Ons huis beter werkt dan de huidige balk. | 2.12 | Nee | Gepland ⛔ 🔁 |
| 3.2 | Taalherkenning uitbreiden | Zinnen als 'stofzuigen elke vrijdag voor Lynn' goed begrijpen. | 2.9 | Nee | Gepland |
| 3.3 | Voorstelvenster: Goed of Anders… | Bij twijfel één keer een voorstel ter bevestiging tonen, volgens het automatiseringsuitgangspunt van beslissing 1. | 3.2 | Nee | Gepland ✏️ |
| 3.4 | Nog uitzoeken | Bij twijfel bewaren in plaats van gokken. | 3.3 | Nee | Gepland |
| 3.5 | Centrale + in de navigatie | De + is de primaire manier om iets vast te leggen. | 3.1, 3.4 | Nee | Gepland |
| 3.6 | Leren van correcties | Huisplan onthoudt keuzes van het huishouden ('pindakaas' is een boodschap, 'Lyn' is Lynn). | 3.3 | Nee | Gepland |
| 3.7 | Spraak | Inspreken zonder te typen. | 3.5 | Nee | Gepland |
| 3.8 | Foto en AI (laatste uitbreiding) | Een foto van een bon, paspoort of recept wordt een voorstel. | 3.5, 4.6 | Nee | Gepland 🔁 |

### Fase 3: gates en beslissingen per stap

**3.2 tot en met 3.5: centrale `+`** 📝 Voorstel
- De parser levert een lijst acties met relaties op, zodat één invoer meerdere gekoppelde acties
  kan opleveren.
- Automatisering volgt beslissing 1:
  - binnen expliciet verleende toestemming mag een actie, ook een wijziging, zelfstandig worden
    uitgevoerd, zichtbaar en herstelbaar;
  - zonder die toestemming, of bij wezenlijke gevolgen, wordt een wijziging aan een bestaand plan
    voorgesteld in plaats van stil uitgevoerd (`docs/identiteit-en-items.md`, sectie 4.5).
- Een prototype van deze stroom moet echt geïsoleerd zijn van de echte planner. `/test/` is dat
  niet (sectie 5.3).

**3.1 Navigatie**
- ⛔ **Gate** (beslissing 2): vóór 3.1 wordt de navigatie getoetst aan werkelijk gebruik.
- 🔁 **Later herbeoordelen.** Er zijn drie indelingen en geen ervan is een definitief ontwerp:

  | Bron | Indeling | Status |
  | --- | --- | --- |
  | Oorspronkelijke roadmap | Vandaag \| Boodschappen \| + \| Ons huis | Te onderzoeken |
  | Productkompas, principe 8 | Vandaag, Agenda, Boodschappen, +, Taken, Vakantie | Hypothese |
  | Huidige app | Vandaag, Bakje, Boodschappen, Meer | Huidige situatie |

- De uitkomst bepaalt 3.5.

**3.3 Voorstelvenster** ✏️ (beslissing 1)
- Was: "Nooit iets stil ergens neerzetten."
- Voortaan geldt het automatiseringsuitgangspunt (zie Uitgangspunten):
  - Bij twijfel vraagt Huisplan één keer. Na voldoende zekerheid en toestemming kan het de
    handeling voortaan zelfstandig uitvoeren.
  - Hoe groter het gevolg van een fout, hoe meer bevestiging nodig is.
  - Automatisering moet zichtbaar, voorspelbaar en eenvoudig terug te draaien zijn.
  - De risicogrenzen uit principe 5 blijven leidend.
- Hoe dat in 3.3–3.6 wordt uitgewerkt, is nog niet ontworpen. Dat volgt bij de Productkompas-toets
  van deze stappen.

**3.8 Foto en AI**
- 🔁 **Herprioriteren bij de eerstvolgende roadmapreview** (beslissing 5).
  - Een foto of document omzetten in relevante huishoudinformatie is een belangrijk voorbeeld van
    de kernbelofte van Huisplan.
  - Het houdt niet automatisch de laagste prioriteit omdat het historisch achteraan stond.
  - De plaats in de volgorde en de titel "(laatste uitbreiding)" zijn bewust nog niet veranderd.
    Dat gebeurt bij de roadmapreview.
  - Nu niet implementeren.

## Fase 4: Commercieel product

**Doel:** alles wat nodig is om Huisplan te verkopen en betrouwbaar te laten draaien.

Een deel kan parallel aan fase 2 en 3. Zodra fase 1 in productie draait (na 1.15), kunnen 4.1 → 4.2,
4.5, 4.6 en 4.7–4.9 parallel.

| Stap | Titel | Doel | Afhankelijk van | Migratie | Status |
| --- | --- | --- | --- | --- | --- |
| 4.1 | Echte pushmeldingen | Meldingen komen aan, ook als de app dicht is. | Fase 1 | Nee | Gepland 🔁 |
| 4.2 | Herinneringen via de server | Een herinnering gaat op tijd af, op het juiste toestel. | 4.1, 2.9 | Nee | Gepland |
| 4.3 | Onboarding | Een nieuw huishouden is binnen twee minuten op weg. | 1.8, 3.5 | Nee | Gepland |
| 4.4 | Uitnodigingen afronden | Uitnodigen werkt zoals mensen het van andere apps kennen. | 1.9, 4.3 | Nee | Gepland |
| 4.5 | Abonnement en betalen | Huishoudens kunnen een abonnement afsluiten en beheren. | Fase 1 | Nee | Gepland ✏️ |
| 4.6 | Privacy, account verwijderen en data-export | Voldoen aan de AVG en vertrouwen geven. | Fase 1 | Nee | Gepland |
| 4.7 | Monitoring en foutmeldingen | Problemen zien voordat gebruikers ze melden. | Fase 1 | Nee | Gepland |
| 4.8 | Back-ups en herstel | Geen data kwijt, ook niet bij een fout van ons. | Fase 1 | Nee | Gepland |
| 4.9 | Productieomgeving en releaseproces | Voorspelbaar en veilig uitbrengen. | 0.1, 1.1 | Nee | Gepland |
| 4.10 | Lanceervereisten | Klaar om te verkopen. | 4.1–4.9 | Nee | Gepland |

### Fase 4: beslissingen per stap

**4.1 Pushmeldingen**
- 🔁 **Later herbeoordelen** (beslissing 4). Push blijft mogelijk.
- Bij het ontwerp wordt push getoetst aan principe 6: alleen aandacht vragen wanneer de melding
  daadwerkelijk waarde heeft.

**4.5 Abonnement en betalen** ✏️ (beslissing 3)
- Vervallen: het model waarbij de hele planner na afloop van een proefperiode alleen-lezen of
  onbruikbaar wordt.
- Een Premium-proefperiode blijft een open mogelijkheid. Een mogelijke richting:
  Premium-proefperiode, daarna terug naar een bruikbare Gratis-versie.
- Richting:
  - De gratis versie moet bruikbaar blijven voor organiseren.
  - Premium verkoopt extra gemak, automatisering, AI en koppelingen.
  - Bestaande huishouddata worden niet gegijzeld.
- Welke functies precies premium zijn, staat nog open (zie Beslispunten).

## Beslispunten

Deze keuzes liggen bij de producteigenaar. Ze blokkeren de roadmap niet direct, maar wel de stap
die erachter staat. De kolom "Oorspronkelijk advies" komt uit de roadmap van 2 oktober.

| Keuze | Nodig voor | Oorspronkelijk advies | Stand na beslissingen 1–10 |
| --- | --- | --- | --- |
| Inlogmethoden | 1.7 | Start met een e-mailcode (geen wachtwoord); Apple en Google in fase 4. | Ongewijzigd open. |
| Bewaartermijn van de oude Firebase-data | 1.15 | 90 dagen na de overstap, daarna kan het huishouden het eigen project opruimen. | Ongewijzigd open. |
| Navigatie | 3.1, 3.5 | Beslissen na het onderzoek in 3.1, niet vooraf. | 🔁 Vóór 3.1 toetsen aan werkelijk gebruik (beslissing 2). Plannen staat voorlopig onder Meer; dat is geen vaste keuze en wordt na gebruikerstesten geëvalueerd (besluit 18). |
| Prijsmodel en welke functies betaald zijn | 4.5 | Eén abonnement per huishouden, onbeperkt leden, met proefperiode; eventueel AI-foto's als extra. | ✏️ Vervallen: de hele planner alleen-lezen of onbruikbaar na een proefperiode (beslissing 3). Een Premium-proefperiode blijft mogelijk, bijvoorbeeld met daarna een terugval naar een bruikbare Gratis-versie. Het prijsmodel zelf staat nog open. |
| AI-dienst voor foto's en de kosten daarvan | 3.8 | Pas kiezen als 3.1–3.7 bewezen zijn; verwerking in de EU en geen opslag bij de dienst. | 🔁 De prioriteit van 3.8 wordt herbeoordeeld bij de eerstvolgende roadmapreview (beslissing 5). |
| Alleen web-app of ook in de app-winkels | 4.10 | Eerst als web-app; app-winkels pas als pushmeldingen op iPhone een probleem blijken. | ✏️ Besloten op 25 november 2026: de PWA blijft de basis, met een **hybride app (Capacitor)** voor de app-winkels, nodig voor de Apple-agendakoppeling via EventKit; al tijdens de besloten bèta beproefd. Geen volledig native app met aparte codebases (zie "Agendakoppelingen en hybride app"). |
| Welke secundaire functies definitief blijven na 2.14 | Na 2.14 | Na minimaal drie maanden gebruikscijfers per functie beslissen. | 🔁 Op basis van werkelijk gebruik (beslissing 10). |

## Functies die voorlopig blijven

De audit adviseerde bij deze onderdelen om ze te heroverwegen of minder prominent te maken. In deze
roadmap blijven ze allemaal bestaan. Of ze blijven, veranderen of minder prominent worden, bepaalt
werkelijk gebruik mede (🔁 beslissing 10).

| Functie | Plek en verandering in de roadmap |
| --- | --- |
| Vaste lasten | Blijft volledig, onder Ons huis → Huis. |
| Gewoonten | Blijft, ook op Vandaag. Optioneel per lid (1.6). |
| Koppelgesprek | Blijft een optionele vaste taak met gespreksvragen; na 2.5 een gewone herhalende taak. |
| Vakanties | Alle tabbladen blijven. Personen worden leden (1.6), to-do's worden gekoppelde taken (2.8), datums komen in de kalender (2.1). |
| Wie is waar | Blijft als scherm. Werkt met alle leden (1.6) en voedt de kalender (2.1). |
| Ochtendbriefing | Blijft, standaard aan, uit te zetten (0.11). |
| Seizoenstip en weekscore | Blijven, standaard aan, uit te zetten (0.11). Mildere toon (0.10). |
| Gezins-DNA, Statistieken, Weekoverzicht | Blijven, samen onder Terugkijken (2.12). |
| Huisgeheugen | Blijft; het zoekveld van Ons huis zoekt er ook in (2.12). |
| "Wat eten we?"-spinner | Blijft en wordt beter bereikbaar, als knop in Eten (2.11). |
| Emoji-reacties en confetti | Blijven zoals nu. |
| Backlog | Blijft als scherm; de items worden taken met 'ooit' (2.7). |
| Onderhoud | Blijft als scherm met voortgangsbalken; items worden herhalende taken (2.6). |
| Garanties en Vervaldata-kluis | Beide blijven; één gezamenlijk scherm met filters (2.10). |
| Maaltijdplanner en Recepten | Beide blijven; samen in Eten (2.11). |
| Bestellingen, Verlanglijstje, Notitieboek, Verjaardagen | Blijven; verlanglijstjes per lid (1.6), datums in de kalender (2.1). |
| Toevoegen (inbox) | Blijft; wordt 'Nog uitzoeken' achter de centrale + (3.4, 3.5). |
| Dagnotitie, themakleur, back-up | Blijven ongewijzigd. |
