# Thuisplanner: KvK, rechtsvorm, naam, merk en belastingen (advies)

**Status:** 📝 advies (13 december 2026, gecorrigeerd op 15 december 2026: §7 en de punten die daarop steunden). Alleen onderzoek: er is niets ingeschreven, aangevraagd of gewijzigd.

**Geen juridisch of fiscaal advies op maat.** Dit document zet officiële bronnen naast de situatie van Thuisplanner.
Waar staat **"👤 deskundige"** hoort een jurist, fiscalist of boekhouder mee te kijken voordat er iets wordt besloten.

**Legenda:**
- ✅ = bevestigd op een officiële pagina (zie §9);
- ⚠️ = afgeleid, tegenstrijdig in de bronnen, of niet op de officiële pagina zelf gelezen.

**Uitgangspunt (besluit van Bas, 13 december 2026):** de KvK-inschrijving valt onder TP-13 (de commerciële
introductie, Masterplan 2027) en blokkeert de productontwikkeling niet, tenzij er een concrete wettelijke of technische
reden voor is. Dit advies zoekt precies naar zulke redenen.

## 0. In het kort

1. **Een KvK-nummer is nu wettelijk niet nodig.** Bas kan als natuurlijk persoon de verwerkingsverantwoordelijke zijn,
   een privacyverklaring publiceren en de verwerkersovereenkomsten van Supabase en Cloudflare aangaan. De AVG geldt wél:
   de huishoudelijke uitzondering dekt een app voor andere gezinnen niet.
2. **Technisch ook niet**, voor wat nu op de planning staat:
   - de Google-merkverificatie vraagt een homepage, een privacyverklaring en een geverifieerd domein, geen KvK of
     D-U-N-S;
   - Apple: een eenmanszaak **moet** zich als persoon inschrijven. Een KvK-inschrijving als eenmanszaak levert bij Apple
     dus niets op. "Apple als organisatie" vraagt een rechtspersoon (bv) met D-U-N-S.
3. **De website is hier al op ingericht.** Ze is sinds 28 oktober 2026 live als privéproject zonder KvK-nummer (§7). Alleen
   het concept van de privacyverklaring van de app noemt nog een bedrijfsnaam en KvK.
4. **Inschrijven wordt nodig** zodra Thuisplanner geld gaat vragen, of in de aanloop daarnaartoe: een betaalde versie,
   een abonnement, een prijs in de App Store of Play, advertenties of een zakelijke klant (§6).
5. **De naam "Thuisplanner"** is op het web niet als product of bedrijf gevonden. De registers moet Bas zelf nakijken
   (KvK/BOIP-naamchecker, TMview). Let op: de naam is erg beschrijvend ("thuis" + "planner"). Een merkregistratie kan
   daarop stranden. 👤 deskundige vóór een merkaanvraag.

## 1. Eerdere besluiten in de repo en de notities

| Waar | Wat | Gevolg van dit advies |
| --- | --- | --- |
| **B-p2** (notitie `agendakoppelingen-parallel-plan.md` §7) | "Bedrijfsvorm (KvK) en D-U-N-S nu aanvragen", omdat dit Apple als organisatie, Play zonder de 12-testersregel en de Microsoft-uitgeververificatie bepaalt | **Bijstellen.** Een eenmanszaak telt bij Apple niet als organisatie; Apple verwijst haar naar een inschrijving als persoon ✅. Voor Apple en Play als organisatie is een **bv** met D-U-N-S nodig. Met een eenmanszaak alleen verandert er voor Apple niets |
| **B-p4** (zelfde notitie) | Apple Developer-account voor TestFlight in januari; "als persoon als B-p2 langer duurt, later omzetten" | **Blijft staan, als persoon.** Daarvoor is geen KvK of D-U-N-S nodig ✅. Omzetten naar een organisatie kan later via Apple-support ✅ (alleen zinvol met een bv) |
| **B-l5** (notitie `lanceringsscenarios-agenda.md`) | "KvK/D-U-N-S en de Google-merkverificatie vóór half december" | **Loskoppelen.** De Google-merkverificatie heeft geen KvK of D-U-N-S nodig ✅. Wat wel nodig is: de openbare homepage, de privacyverklaring en het geverifieerde domein |
| Notitie `app-architectuur-en-agendakoppelingen.md` S4 | De Microsoft-uitgeververificatie vraagt een geverifieerd account in het Microsoft AI Cloud Partner Program | ⚠️ Niet opnieuw nagelopen. Dit is de enige koppeling waarvoor een bedrijfsvorm écht eerder nodig kan zijn. Eerst nagaan of een eenmanszaak daar volstaat (was al open) |
| `docs/thuisplanner-beta-voorbereiding.md` §5.1 | "Verantwoordelijke: de bedrijfsnaam, KvK en het contactadres" | **Aanpassen** (§7): de wet vraagt de identiteit en contactgegevens, geen KvK-nummer |
| `thuisplanner/website/bouw.mjs`, `gegevens.json` | Op de branch `thuisplanner-website` (de live versie) is een KvK-nummer alleen verplicht als `bedrijf.ingeschreven` op `true` staat | Geen actie. Op `thuisplanner-staging` en `thuisplanner-beta` staat nog de oudere versie, die wel een KvK-nummer eist |
| Werkafspraak | "Nooit verzonnen bedrijfsgegevens" | Blijft. Dit advies vraagt geen gegevens, het stelt voor de echte gegevens van Bas als persoon te gebruiken |

## 2. Ondernemer of niet?

### 2.1 KvK (Handelsregister) ✅

Je moet je inschrijven als je aan **alle drie** de ondernemerscriteria voldoet:

1. je levert zelfstandig producten of diensten, of je bereidt dat voor;
2. je vraagt een prijs waarmee je geld verdient;
3. je levert regelmatig aan anderen dan familie of vrienden.

Bij twijfel stelt KvK vier hulpvragen (tijd of geld investeren, regelmatig en langdurig werken, meerdere klanten of
actief zoeken, zelf bepalen hoe en wanneer). Inschrijven gebeurt op het moment dat de bedrijfsactiviteiten beginnen: van
een week vóór tot een week na de start. Niet inschrijven terwijl je aan de criteria voldoet is strafbaar (Wet op de
economische delicten). Een eerste inschrijving kost eenmalig € 85,15 (bedrag van juni 2026; wordt jaarlijks aangepast).

**Toepassing op Thuisplanner nu:**

| Criterium | Nu (besloten test, gratis) |
| --- | --- |
| 1. Zelfstandig een dienst leveren | Ja, of in voorbereiding |
| 2. Een prijs vragen | **Nee**: gratis, geen betaalde versie, geen advertenties |
| 3. Regelmatig aan anderen dan familie of vrienden | Vanaf januari deels: 3–5 externe gezinnen. ⚠️ Of dat "familie of vrienden" zijn, maakt voor criterium 2 niet uit |

Criterium 2 ontbreekt, dus nu geen inschrijfplicht. ⚠️ De KvK-pagina noemt ook "je voorbereiden" als levering. Wie
aantoonbaar een commerciële start voorbereidt (prijzen, een betaalpagina, een merkaanvraag "voor de verkoop"), schuift
naar het moment van inschrijven. Zie §6.

### 2.2 Belastingdienst

De Belastingdienst toetst los van de KvK, en voor de btw en de inkomstenbelasting apart.

- **Btw** ✅: ondernemer is wie zelfstandig een bedrijf of beroep uitoefent; winst maakt niet uit; de rechtsvorm ook
  niet. Wie "incidenteel of alleen in besloten kring" werkt, is in het algemeen geen btw-ondernemer. Een gratis,
  besloten test is dus geen btw-ondernemerschap. ⚠️ Zonder vergoeding is er ook geen btw-belaste dienst.
- **Inkomstenbelasting** ✅: ondernemer, of "resultaat uit overig werk", of geen van beide. Bij resultaat uit overig werk
  betaal je belasting over de inkomsten min de kosten, maar zonder ondernemersaftrek. De Belastingdienst verwijst naar de
  **OndernemersCheck**. Zonder inkomsten speelt dit nu niet.

## 3. Rechtsvorm: eenmanszaak of bv

| | Eenmanszaak | Bv |
| --- | --- | --- |
| Oprichten | Inschrijven bij KvK, € 85,15 ✅ | Via een notaris, volgens KvK ± € 500–1.500 notariskosten ✅, plus hogere jaarlijkse kosten (jaarrekening, administratie) |
| Aansprakelijkheid | Bas is privé aansprakelijk voor schulden en schade ✅ | Eerst de bv; privé alleen bij onder meer handelen vóór de oprichting of kennelijk onbehoorlijk bestuur ✅ |
| Belasting | Inkomstenbelasting, met ondernemersaftrek als aan de eisen is voldaan | Vennootschapsbelasting, en loon of dividend voor Bas. Volgens KvK pas gunstiger vanaf een zeker winstniveau ✅ |
| Apple Developer | **Als persoon** (naam van Bas als verkoper) ✅ | Als organisatie, met D-U-N-S ✅ |
| Google Play | Persoonlijk account: nieuwe accounts moeten eerst een gesloten test met 12 testers, 14 dagen ✅ | Organisatie-account met D-U-N-S, zonder die testregel ✅ |
| Privacy van Bas | ⚠️ Naam en (eventueel afgeschermd) adres staan bij KvK en, als handelaar, in de App Store | De bv staat op de voorgrond; het D-U-N-S-adres staat in de App Store ✅ |

**Advies:** nu geen van beide. Bij TP-13 eerst kiezen tussen:

- **eenmanszaak**: goedkoop en snel; past bij een kleine start en de ondernemersaftrek; Apple blijft "als persoon";
- **bv**: past als Bas privé beter beschermd wil zijn (aansprakelijkheid voor een app met kindergegevens weegt hier
  mee), als Apple/Play onder een bedrijfsnaam moet, of als er later investeerders of een verkoop komen.

👤 deskundige: de keuze tussen eenmanszaak en bv (fiscaal en voor de aansprakelijkheid), en of een
beroepsaansprakelijkheids- of cyberverzekering past.

## 4. Handelsnaam en merk

### 4.1 Handelsnaam ✅

- Een handelsnaam is beschermd door **gebruik**, niet door de inschrijving bij KvK: wie hem als eerste actief voert,
  is beschermd door de Handelsnaamwet. Die bescherming geldt waar de naam bekend is; online kan dat landelijk zijn.
- KvK controleert een handelsnaam niet op merkconflicten. Een naam die al als merk van een ander bestaat, kan toch een
  inbreuk zijn.
- Controleren: de gezamenlijke **naamchecker van KvK en BOIP** (handelsnamen én merken).

**"Thuisplanner":** een zoekopdracht op het web vond geen bedrijf of product met die naam; wel algemene
"thuiszorgplanning"- en "planner"-resultaten. ⚠️ Dat is geen registercontrole. Bas kijkt zelf na, zonder iets in te
schrijven:

1. de KvK/BOIP-naamchecker op "Thuisplanner" en varianten ("Thuis Planner", "Mijn Thuisplanner");
2. het BOIP-merkenregister en **TMview** (EU-breed) in de klassen 9 (software) en 42 (SaaS);
3. de App Store en Google Play op gelijkende appnamen;
4. of er domeinnamen of apps zijn die erg lijken op "Huisplan" en "Thuisplanner" (beide namen zijn van Bas).

### 4.2 Merk (BOIP of EUIPO)

| | Benelux (BOIP) ✅ | Europese Unie (EUIPO) ✅ |
| --- | --- | --- |
| Kosten | Vanaf € 244 (1 klasse); 2e klasse € 27; vanaf de 3e € 81 per klasse | € 850 online (1 klasse); 2e klasse € 50; vanaf de 3e € 150 |
| Looptijd | 10 jaar, verlengbaar | 10 jaar, verlengbaar |
| Bewaking | Geen automatische controle op oudere merken; oudere houders kunnen oppositie instellen | Idem (⚠️ EUIPO stuurt wel een zoekrapport) |
| Tegemoetkoming | – | Het **SME Fund** kan 75% vergoeden, maar is voor ondernemingen ⚠️ (eenmanszaak telt mee; een privépersoon waarschijnlijk niet) |

**Aandachtspunt: onderscheidend vermogen.** Een merk moet onderscheiden. "Thuisplanner" beschrijft vrijwel letterlijk
wat de app is (een planner voor thuis). Het risico bestaat dat BOIP of EUIPO het woordmerk weigert voor klassen 9 en 42,
of dat de bescherming smal blijft. Een beeldmerk (logo met naam) of een meer eigen naam is sterker.
👤 deskundige (merkengemachtigde) vóór een aanvraag.

**Advies:** nu niets aanvragen. Wel nu de registercontrole van §4.1 doen: een conflict is goedkoper om te weten vóór de
externe gezinnen de naam leren kennen. Een merkaanvraag past bij TP-13 (en kan ook als persoon, maar het SME Fund niet).

## 5. Fiscale aandachtspunten

| Onderwerp | Nu (gratis, besloten) | Bij een commerciële introductie |
| --- | --- | --- |
| **Btw** ✅ | Geen btw-ondernemer; geen aangifte | 21% over abonnementen. **KOR**: tot € 20.000 omzet per jaar geen btw rekenen en geen aangifte, maar ook geen btw terugvragen. Klanten in andere EU-landen: boven € 10.000 per jaar aan digitale diensten de btw van het land van de klant, via het eenloketsysteem (OSS) ⚠️ (drempel niet voor 2026 op de pagina bevestigd). Via de App Store en Play draagt het platform de btw meestal af ⚠️ (Apple/Google als "deemed supplier"; 👤 deskundige) |
| **Inkomstenbelasting** ✅ | Geen inkomsten; niets aan te geven | Winst uit onderneming óf resultaat uit overig werk (OndernemersCheck). Alleen als ondernemer, met het **urencriterium (1.225 uur per jaar)**: zelfstandigenaftrek (2026: € 1.200), startersaftrek (2026: € 2.123, hoogstens 3 keer in de eerste 5 jaar). Daarnaast de mkb-winstvrijstelling (2026: 12,7%), die geen urencriterium heeft ⚠️ (alleen voorwaarde: ondernemer) |
| **Kosten nu** ⚠️ | Supabase, Cloudflare, Lettermint, Apple (€ 99 per jaar), het domein | Kosten vóór de start kunnen soms als **aanloopkosten** van de onderneming gelden. Bewaar nu alle facturen. 👤 deskundige: of en hoe |
| **Urencriterium** ✅ | – | Alle uren aan de onderneming tellen, ook bouwen en administratie. 1.225 uur naast een baan is veel; reken niet op de zelfstandigenaftrek zonder dat na te gaan |

## 6. Wanneer wordt inschrijven nodig? (signalen)

Inschrijven is nodig zodra alle drie de KvK-criteria gelden. In de praktijk komt dat door een van deze signalen, en het
moment is **de eerste activiteit**, niet de eerste euro:

1. **Geld vragen** in welke vorm ook: een abonnement, een betaalde versie of extra, een vrijwillige bijdrage met
   tegenprestatie, in-app-aankopen, of een prijs in de App Store of Play.
2. **Advertenties, affiliate-links of een sponsor.**
3. **Voorbereiden op verkoop**: een prijspagina, het instellen van betalingen (Stripe, App Store-contracten voor betaalde
   apps), een verkoopcampagne of een merkaanvraag met verkoop als doel ⚠️ (KvK telt voorbereiden mee).
4. **Openstellen voor het publiek** met een plan om later te laten betalen. ⚠️ Gratis blijven sluit ondernemerschap
   niet altijd uit als het een "freemium"-opzet is; bij een publieke lancering is inschrijven het veilige uitgangspunt.
5. **Een zakelijke klant of partner**: een school, werkgever, gemeente of andere organisatie die betaalt of een contract
   wil met een onderneming.
6. **Een platform vraagt "trader"-status**: de EU-Digital Services Act vraagt Apple en Google om handelaars te tonen met
   adres, telefoon en e-mail ✅ (Apple). Wie zich als handelaar meldt, is ondernemer; als persoon komen dan Bas' eigen
   gegevens openbaar in de App Store.
7. **Een dienst die een bedrijfsvorm eist**: de Microsoft-uitgeververificatie ⚠️, Apple of Play als organisatie (bv +
   D-U-N-S), een bankrekening op naam van een bedrijf.
8. **Personeel of een vaste opdrachtnemer** inhuren voor Thuisplanner.

**Geen signaal** (zolang het gratis en besloten blijft): 3–5 externe testgezinnen, een openbare website zonder prijzen,
een privacyverklaring, de Google-merkverificatie, een Apple-account als persoon voor TestFlight.

## 7. De website en de privacyverklaring

De AVG vraagt de "identiteit en contactgegevens" van de verwerkingsverantwoordelijke (art. 13 lid 1 sub a AVG), geen
KvK-nummer.

**Correctie (15 december 2026).** De eerste versie van dit advies noemde de publicatiebouw van de website een blokkade. Dat
klopte niet: ik las een oudere stand van de code. De werkelijke stand:

- De website is sinds 28 oktober 2026 live als privéproject, met een naam als verantwoordelijke en een contactadres, en met
  de vermelding dat er geen KvK-inschrijving is. De publicatiebouw kent daarvoor `bedrijf.ingeschreven: false`.
- Open is alleen `docs/thuisplanner-beta-voorbereiding.md` §5.1. Dat concept voor de privacyverklaring van de **app** noemt
  nog "de bedrijfsnaam, KvK en het contactadres". Neem daar dezelfde gegevens over als op de website.

👤 deskundige: of een e-mailadres als contactgegeven volstaat zonder postadres.

## 8. Antwoorden op de drie vragen

### 8.1 Is een KvK-nummer nodig voor de privacyverklaring en de verwerkersovereenkomsten?

**Nee.**

- **Bas kan als natuurlijk persoon de verwerkingsverantwoordelijke zijn** ✅: de AVG noemt "een natuurlijke persoon of
  rechtspersoon" (art. 4 punt 7).
- **De AVG geldt wel** ✅: de huishoudelijke uitzondering is er voor "louter persoonlijke of huishoudelijke" activiteit.
  Ze geldt volgens overweging 18 niet voor wie de middelen levert voor zo'n activiteit. Thuisplanner levert die middelen
  aan andere gezinnen. Dus ook in de gratis test: een privacyverklaring, verwerkersovereenkomsten, een register van
  verwerkingen (art. 30) ⚠️, beveiliging, rechten van betrokkenen en datalekken melden.
- **Verwerkersovereenkomsten**:
  - Cloudflare: de DPA maakt deel uit van de Self-Serve Subscription Agreement en geldt zonder handtekening ⚠️ (FAQ;
    in het dashboard te bekijken en te aanvaarden);
  - Supabase: de DPA wordt aangevraagd en ondertekend (`thuisplanner-beta-voorbereiding.md` §5.3). Bas tekent dan op
    eigen naam, als "Customer";
  - Lettermint: de DPA geldt automatisch.

  ⚠️ Deze overeenkomsten zijn geschreven voor zakelijke klanten. Een natuurlijk persoon die een dienst voor anderen
  aanbiedt, kan ze aangaan. Bij Supabase de naam van Bas invullen waar "company" staat. 👤 deskundige als een aanbieder
  uitdrukkelijk een rechtspersoon eist.
- **Aandachtspunt: kindergegevens.** Thuisplanner bevat gegevens van kinderen zonder account. Dat maakt de
  aansprakelijkheid van Bas als privépersoon zwaarder (geen bv ertussen). Een reden om bij TP-13 de bv serieus te
  overwegen, geen reden om nu in te schrijven. 👤 deskundige: of een DPIA nodig is.

### 8.2 Is KvK of D-U-N-S technisch nodig voor Google en Apple?

| Dienst | KvK of D-U-N-S nodig? | Wat wel | Vanaf wanneer |
| --- | --- | --- | --- |
| **Google OAuth-merkverificatie** ✅ | **Nee** | Homepage op een eigen, in Search Console geverifieerd domein; privacyverklaring op hetzelfde domein, gelinkt vanaf de homepage en het toestemmingsscherm; actuele contactgegevens van het project. Gevoelige scopes (agenda): ook een demovideo; beperkte scopes: een jaarlijkse beveiligingsbeoordeling | Niet nodig in de status "Testing" (hoogstens 100 testgebruikers; refresh-tokens verlopen na 7 dagen bij andere scopes dan naam, e-mail en profiel). Wel nodig om te publiceren met een eigen naam en logo, en voor gevoelige scopes |
| **Apple Developer Program, als persoon** ✅ | **Nee** | Apple-account met tweestapsverificatie, de wettelijke naam, e-mail, telefoon en adres (geen postbus). De naam van Bas staat als verkoper in de App Store | Kan nu (TestFlight, B-p4) |
| **Apple, als organisatie** ✅ | **Ja: D-U-N-S van een rechtspersoon** | Een eenmanszaak telt niet: "enroll as an individual". Handelsnamen en DBA's worden niet geaccepteerd | Alleen met een bv (of andere rechtspersoon). D-U-N-S tot 5 werkdagen, daarna tot 2 werkdagen tot Apple het ziet |
| **Apple, DSA-handelaarsstatus** ✅/⚠️ | Nee, maar | Elke ontwikkelaar verklaart of hij handelaar is. Handelaar: adres, telefoon en e-mail zichtbaar in de EU-App Store. Een hobbyist zonder commerciële bedoeling is mogelijk geen handelaar ⚠️ | Bij publicatie in de App Store (niet voor TestFlight ⚠️) |
| **Google Play, persoonlijk** ✅ | Nee | Wettelijke naam, adres, e-mail. Nieuwe accounts: eerst een gesloten test met ≥ 12 testers die 14 dagen achter elkaar meedoen | Pas bij publicatie in Play; de Android-proef kan als testinstallatie zonder account (B-p7) |
| **Google Play, organisatie** ✅ | **Ja: D-U-N-S** | D-U-N-S aanvragen is gratis; kan tot 30 dagen duren | Alleen als Play zonder de 12-testersregel of onder een bedrijfsnaam moet |
| **Microsoft-uitgeververificatie** ⚠️ | Waarschijnlijk een geverifieerd bedrijf (Partner Program) | Niet opnieuw nagelopen | Alleen voor de Outlook-koppeling |

**Conclusie:** voor de plannen tot en met de gezinsbèta (Google-verificatie, TestFlight als persoon, Android als
testinstallatie) is geen KvK of D-U-N-S nodig. KvK als eenmanszaak helpt bij Apple niet. Wie Apple en Play onder een
bedrijfsnaam wil, heeft een bv nodig; dat hoort bij de rechtsvormkeuze van TP-13.

### 8.3 Welke signalen betekenen dat inschrijving nodig wordt?

Zie §6. Kort: **geld vragen of daarvoor voorbereiden**, advertenties, een zakelijke klant, een handelaarsstatus in een
store, of een dienst die een bedrijfsvorm eist.

## 9. Twee lijsten van wettelijke verplichtingen

### (a) Nu: besloten test, gratis, met eigen gezin en 3–5 externe gezinnen

| # | Verplichting | Bron | Stand |
| --- | --- | --- | --- |
| a1 | AVG geldt; Bas is de verwerkingsverantwoordelijke als natuurlijk persoon | AVG art. 4(7), overweging 18 | Vastleggen in de privacyverklaring |
| a2 | Privacyverklaring vóór de eerste externe familie: identiteit en contactgegevens, doelen, grondslagen, bewaartermijnen, verwerkers, doorgifte buiten de EU, rechten, klachtrecht bij de AP | AVG art. 12–14 | Concept in `thuisplanner-beta-voorbereiding.md` §5.1; aanpassen (§7) |
| a3 | Verwerkersovereenkomsten met Supabase, Cloudflare, Lettermint | AVG art. 28 | Supabase tekenen; Cloudflare nagaan; Lettermint geldt |
| a4 | Doorgifte buiten de EU (Supabase Pte. Ltd. Singapore, Cloudflare VS): standaardcontractbepalingen of DPF | AVG hoofdstuk V | In de DPA's; noemen in de verklaring |
| a5 | Register van verwerkingen ⚠️ | AVG art. 30 (de uitzondering voor < 250 medewerkers geldt niet bij niet-incidentele verwerking) | Klein register opstellen |
| a6 | Passende beveiliging | AVG art. 32 | Gate 9, RLS, back-ups (bestaat) |
| a7 | Datalekken: binnen 72 uur melden bij de AP en, bij hoog risico, aan de betrokkenen; elk lek vastleggen | AVG art. 33–34 | Een korte werkwijze vastleggen ⚠️ |
| a8 | Rechten van betrokkenen binnen een maand | AVG art. 12, 15–22 | `thuisplanner-beta-voorbereiding.md` §5.4 |
| a9 | DPIA bij hoog risico ⚠️ (kindergegevens, gezinsleven) | AVG art. 35 | 👤 deskundige: nodig of niet |
| a10 | Cookies en tracking: geen toestemming nodig zonder tracking; alleen functionele opslag | Telecommunicatiewet art. 11.7a | Geen tracking (bestaat) |
| a11 | **Geen** KvK-inschrijving, **geen** btw-aangifte, **geen** winstaangifte | §2 | Opnieuw toetsen bij elk signaal uit §6 |
| a12 | Bètavoorwaarden ⚠️: geen wettelijke plicht, wel verstandig (aansprakelijkheid beperken, "zoals het is") | – | 👤 deskundige: tekst en de grenzen van uitsluiting tegenover consumenten |

### (b) Bij een commerciële introductie (TP-13)

| # | Verplichting | Bron |
| --- | --- | --- |
| b1 | Inschrijven in het Handelsregister (eenmanszaak of bv), op de start van de activiteiten | KvK ✅ |
| b2 | Aanmelden bij de Belastingdienst voor de btw (gaat bij een eenmanszaak via de KvK-inschrijving ⚠️); kiezen voor de KOR of niet | Belastingdienst ✅ |
| b3 | Btw over abonnementen; EU-klanten boven € 10.000: OSS (of via de stores) | Belastingdienst ✅/⚠️ |
| b4 | Administratie bijhouden en 7 jaar bewaren ⚠️ | AWR art. 52 |
| b5 | Aangifte inkomstenbelasting (winst of resultaat) of vennootschapsbelasting | Belastingdienst ✅ |
| b6 | Bedrijfsgegevens op de website: naam, adres, e-mail, KvK-nummer, btw-id als die er is ⚠️ | BW art. 3:15d; Handelsregisterbesluit |
| b7 | Consumentenrecht bij abonnementen: informatie vooraf, 14 dagen bedenktijd, een herroepingsknop (sinds juni 2026), en na een stilzwijgende verlenging opzeggen met hoogstens 1 maand opzegtermijn, op dezelfde manier als het afsluiten. Uitwerking: `docs/thuisplanner-commerciele-voorbereiding.md` §8 | ACM ✅ |
| b8 | Algemene voorwaarden die ter hand worden gesteld vóór het sluiten | BW art. 6:233–234 |
| b9 | Prijzen inclusief btw tonen | BW art. 6:230m ⚠️ |
| b10 | DSA: als handelaar in App Store en Play contactgegevens tonen; voor de eigen dienst een contactpunt en heldere voorwaarden ⚠️ | Digital Services Act |
| b11 | Toegankelijkheid: de European Accessibility Act geldt voor bepaalde diensten; micro-ondernemingen (< 10 personen, ≤ € 2 mln) die diensten leveren zijn uitgezonderd ⚠️ | EAA / Implementatiewet |
| b12 | Alles van lijst (a), aangepast naar de nieuwe verwerkingsverantwoordelijke (de bv, als die er komt) en de nieuwe verwerkers (betaaldienst, AI-verwerker) | AVG |
| b13 | Merk (geen plicht): BOIP of EUIPO na de naam- en merkcontrole | BOIP/EUIPO ✅ |

👤 deskundige vóór TP-13: rechtsvorm, btw via de stores, de algemene voorwaarden, het consumentenrecht bij abonnementen
en de overdracht van de gegevens als de verwerkingsverantwoordelijke wisselt (Bas → bv).

## 10. Advies

1. **Nu niet inschrijven.** Er is geen wettelijke of technische reden die de productontwikkeling of de gezinsbèta
   blokkeert. Het besluit van 13 december blijft dus overeind.
2. **B-p2 en B-l5 bijstellen**: de Google-merkverificatie los van KvK; Apple als persoon (B-p4). Wie "Apple als
   organisatie" wil, kiest voor een bv bij TP-13.
3. **In het concept van de privacyverklaring van de app** de bedrijfsnaam en KvK vervangen door dezelfde gegevens als op de
   live website (§7). Aan de website zelf is niets nodig.
4. **Nu de naamcontrole doen** (§4.1, alleen zoeken, niets inschrijven).
5. **Facturen bewaren** vanaf nu (§5).
6. **Bij TP-13**: 👤 deskundige voor de rechtsvorm (bv vanwege aansprakelijkheid en kindergegevens tegenover een
   goedkope eenmanszaak), de merkaanvraag en lijst (b).

## 11. Bronnen

Geraadpleegd op 13 december 2026.

**KvK**
- [Moet je je bedrijf inschrijven bij KVK?](https://www.kvk.nl/starten/moet-ik-mijn-bedrijf-inschrijven-bij-kvk/)
  (bijgewerkt 30 oktober 2026)
- [Inschrijfvergoeding](https://www.kvk.nl/inschrijven/inschrijfvergoeding/) (bijgewerkt 11 juni 2026)
- [Eenmanszaak of bv: zo kies je je rechtsvorm](https://www.kvk.nl/starten/een-eenmanszaak-of-bv-als-rechtsvorm-kiezen/)
- [De besloten vennootschap](https://www.kvk.nl/starten/de-besloten-vennootschap-bv/)
- [Verschil tussen handelsnaam en merknaam](https://www.kvk.nl/starten/wat-is-het-verschil-tussen-handelsnaam-en-merknaam/)
- [Een bedrijfsnaam kiezen](https://www.kvk.nl/starten/alles-wat-je-moet-weten-over-een-bedrijfsnaam-kiezen/)
- [KVK Naamchecker](https://www.kvk.nl/starten/naamchecker/tool/#/nl)
- [Je merk registreren](https://www.kvk.nl/wetten-en-regels/je-merk-registreren-dit-zijn-de-voordelen/)

**Belastingdienst**
- [Wanneer bent u ondernemer voor de inkomstenbelasting?](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/wanneer_bent_u_ondernemer_voor_de_inkomstenbelasting/)
- [Urencriterium](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/inkomstenbelasting_voor_ondernemers/voorwaarden_urencriterium)
- [Zelfstandigenaftrek 2026](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/veranderingen-inkomstenbelasting-2026/ondernemersaftrek-2026/zelfstandigenaftrek-2026)
- [Startersaftrek](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/inkomstenbelasting_voor_ondernemers/ondernemersaftrek/startersaftrek)
- [Mkb-winstvrijstelling 2026](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/veranderingen-inkomstenbelasting-2026/mkb-winstvrijstelling-2026)
- [Kleineondernemersregeling (KOR)](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/hoe_werkt_de_btw/nieuwe-kleineondernemersregeling/)
- [Ik lever diensten aan particulieren in de EU](https://www.belastingdienst.nl/wps/wcm/connect/nl/btw/content/btw-diensten-particulieren)
- [Inkomsten uit overig werk](https://www.belastingdienst.nl/wps/wcm/connect/fisin/fisin2025/inkomsten_uit_overig_werk)

**Autoriteit Persoonsgegevens en AVG** (de website van de AP zelf gaf een foutmelding; gelezen via de documenten van
de AP)
- [AVG, tekst van de verordening (AP)](https://autoriteitpersoonsgegevens.nl/uploads/imported/verordening_2016_-_679_definitief.pdf)
  (art. 4(7), overweging 18, art. 13, 28, 30, 33–35)
- [Handleiding AVG (AP)](https://autoriteitpersoonsgegevens.nl/uploads/imported/handleiding_avg.pdf)
- [Algemene verordening gegevensbescherming (AP)](https://www.autoriteitpersoonsgegevens.nl/algemene-verordening-gegevensbescherming-avg)

**Merken**
- [BOIP: tarieven merken](https://www.boip.int/nl/ondernemers/merken/tarieven)
- [EUIPO: fees and payments](https://www.euipo.europa.eu/en/trade-marks/before-applying/fees-payments)

**Google**
- [Submit for brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
- [Verification requirements](https://support.google.com/cloud/answer/13464321)
- [Manage App Audience (Testing, 100 gebruikers)](https://support.google.com/cloud/answer/15549945)
- [Using OAuth 2.0 (refresh-token 7 dagen in Testing)](https://developers.google.com/identity/protocols/oauth2)
- [Play Console: soort ontwikkelaarsaccount en D-U-N-S](https://support.google.com/googleplay/android-developer/answer/13628312)
- [Play Console: testeisen voor nieuwe persoonlijke accounts](https://support.google.com/googleplay/android-developer/answer/14151465)

**Apple**
- [Apple Developer Program: enroll](https://developer.apple.com/programs/enroll/)
- [D-U-N-S Number](https://developer.apple.com/help/account/membership/D-U-N-S/)
- [EU Digital Services Act trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
  (deels gelezen)

**Verwerkers**
- [Supabase DPA](https://supabase.com/legal/dpa)
- [Cloudflare Customer DPA v6.3](https://cf-assets.www.cloudflare.com/slt3lc6tev37/3LmXORq5FW5EuJ0OT1B871/f466268011407efbc07f4fadbd1af466/Cloudflare_Customer_DPA_v6.3_June_20__2025.pdf)

**Niet officieel nagelopen** (⚠️ in de tekst): de Microsoft-uitgeververificatie, het Handelsregisterbesluit en BW
3:15d, het consumentenrecht bij abonnementen, de EAA-uitzondering, de bewaarplicht, en het EU-btw-regime via de stores.
