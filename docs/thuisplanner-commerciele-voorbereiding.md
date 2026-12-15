# Thuisplanner: commerciële voorbereiding (TP-13, deel 2)

**Status:** 📝 voorstel, geen besluit (15 december 2026). Er is niets gekocht, aangevraagd, geopend of gebouwd. Betaalde
diensten, abonnementen en marketinguitgaven wachten op een akkoord van de producteigenaar.

**Legenda:** ✅ = gelezen op de pagina van de aanbieder of toezichthouder (peildatum 15 december 2026). ⚠️ = aanname, alleen
via een zoekresultaat of andere site, of tegenstrijdig. 👤 = hier hoort een deskundige mee te kijken.

## Samenvatting

**Kan Thuisplanner zichzelf bedruipen? Ja, maar niet met de eerste 100 gezinnen.** De techniek is goedkoop. Wat telt, is hoeveel
gezinnen betalen, en de vaste kosten van een onderneming.

| | 10 gezinnen | 100 | 1.000 | 5.000 |
| --- | --- | --- | --- | --- |
| Hosting en mail per actief gezin per maand (middenscenario ⚠️) | € 2,32 | € 0,33 | € 0,09 | € 0,05 |
| Totale kosten per jaar, met € 514 vaste kosten | € 792 | € 912 | € 1.597 | € 3.767 |
| **Betalende gezinnen nodig** bij € 29,99 per jaar | 33–39 | 38–45 | 67–78 | 157–182 |
| Dat is van alle actieve gezinnen | kan niet | 38–44% | 7–8% | 3–4% |

De laagste waarde is verkoop via de eigen website, de hoogste via een app-winkel met 15% commissie. De eigen uren van de
producteigenaar zitten er niet in.

- **Markt:** vergelijkbare gezinsapps vragen vaak € 30 tot € 40 per jaar. Klender, de meest
  directe concurrent, zit op € 29,99.
- **Voorstel:** organiseren blijft gratis. Premium, per huishouden, neemt werk uit handen: foto's en documenten omzetten,
  tweerichtingskoppelingen en extra opslag. Richtprijs € 29,99 per jaar.
- **Break-even:** betaalt 5% van de gezinnen, dan ligt het punt rond 1.600 (website) tot 2.100 (app-winkel) actieve gezinnen. Bij
  3% ligt het boven de 5.000. Zie §5.
- **AI** is met een klein model bijna gratis, en met een groter model ruim € 7 per gezin per jaar. De keuze van het model weegt dus
  zwaarder dan het aantal gezinnen. AI wacht op de gate van besluit 13.
- **De eerste 100 gezinnen** leveren bewijs op, geen inkomsten. Reken op € 500 tot € 2.000 eigen geld per jaar.
- **Juridisch:** zodra er een prijs komt, komen inschrijving, btw, consumentenrecht en de status van handelaar tegelijk. Vóór die
  tijd verandert er niets (#106).

### Vijf keuzes voor Bas

| # | Keuze | Advies | Wanneer |
| --- | --- | --- | --- |
| **C1** | **Verdienmodel:** gratis met Premium per huishouden, een vrijwillige gezinsbijdrage, of advertenties | **Gratis met Premium per huishouden.** Een bijdrage zonder extra's is sympathiek maar onvoorspelbaar. Advertenties passen niet bij principe 6 en 10 | Als richting nu; vastleggen na de bèta |
| **C2** | **Richtprijs** om in de gesprekken te toetsen | **€ 29,99 per jaar of € 2,99 per maand.** Bij € 19,99 zijn er 50% meer betalende gezinnen nodig; boven € 40 wordt Thuisplanner duurder dan de meeste alternatieven | Richtprijs nu; prijs pas na de gesprekken (§6) |
| **C3** | **Agendakoppelingen:** gratis of Premium | **Meelezen gratis, tweerichting Premium.** Dubbel invoeren is gedoe dat ook de gratis versie moet wegnemen | Vóór de koppelingen naar gezinnen gaan |
| **C4** | **Waar verkopen we het eerst:** eigen website of app-winkels | **Eerst de website.** Per betaler blijft er ongeveer € 3,40 per jaar meer over, en de 14 dagen bedenktijd is zelf te regelen. Wel eerst de winkelregels voor de hybride app laten nakijken (§7) | Bij de herbeoordeling rond 1 februari 2027 |
| **C5** | **Wanneer gaan we echt verkopen** | **Pas als aan vier voorwaarden is voldaan** (§9): blijvend gebruik, bewezen Premium-waarde, veiligheid op orde, en een deskundige toets. Tot dan geen inschrijving, geen prijspagina en geen betaaldienst | Beslissen na de gezinsbèta |

Geen van deze keuzes houdt de ontwikkeling of de bèta op.

---

## 1. Kaders en aandachtspunten

- **Principe 10 en beslissing 3 zijn leidend:** gratis helpt organiseren, Premium neemt werk uit handen. Geen verkoop van
  gegevens, en gezinsgegevens worden niet gegijzeld. Een planner die na een proefperiode op slot gaat, is al afgewezen.
- **Planning:** besluit 21 zette het marktonderzoek op half februari 2027. De producteigenaar heeft het op 15 december naar voren
  gehaald. De prijs en de verkoop blijven achter de productvalidatie.
- **Open in de roadmap:** "Gratis of Premium" voor koppelingen is uitgesteld. C3 geeft een advies en legt niets vast.
- **De live website** zegt nu dat er niets wordt verkocht en dat prijzen volgen zodra ze bekend zijn. Dat klopt en kan blijven.

## 2. Wat vragen andere gezinsapps?

Peildatum 15 december 2026. De functies en beoordelingen staan in `docs/agenda-ux-onderzoek/12-apps.md` (#109). Een Nederlandse
App Store-pagina toont vaak alle prijsvarianten die ooit golden, zonder uitleg.

| App | Per maand | Per jaar | Per gezin? | Gratis versie |
| --- | --- | --- | --- | --- |
| **Klender** (NL) ✅ | € 2,99 | **€ 29,99** | Ja | Drie maanden alles. Daarna eigen reclame en minder functies. Eerste jaar nu € 14,99 |
| **TimeTree** ✅ | € 2,99 ⚠️ | **€ 29,99** ⚠️ | Niet vermeld | Ruim, met advertenties |
| **FamilyWall** ✅/⚠️ | € 4,99 of € 6,99 | € 39,99 of € 52,99 | Ja | Agenda, lijsten, berichten. Premium 30 dagen op proef |
| **Gezinsplanner** (NL, start begin 2027) ✅ | € 4,99 | **€ 39,99** | Ja | "Voor altijd"; inhoud niet vermeld. Vroege aanmelders € 24,99 per jaar |
| **Famlio** (NL) ✅ | € 3,95 | Niet vermeld | Niet vermeld | 1 gezin, 2 agendafeeds, agenda, taken en boodschappen |
| **Qudoo App Only** (NL) ✅ | € 5,99 | € 64,99 | "Hele gezin" | Geen; 14 dagen op proef |
| **HOMNIA** ✅ | € 7,99 | € 79 | Ja | Agenda, taken, boodschappen, weekmenu, 25 recepten |
| **Miiro** ✅/⚠️ | € 9,99 | € 59,99 of € 69,99 | "Voor jullie samen" | 20 AI-acties |
| **Cozi Gold / Max** (VS) ✅ | – | $ 39 / $ 79 | Ja | Agenda en lijsten met advertenties; volgens andere sites 30 dagen vooruit ⚠️ |
| **Bring!** (boodschappen) ✅ | € 1,99 | € 9,99 | Niet vermeld | Kern gratis, met advertenties |

**Wat hieruit volgt**

1. **De markt betaalt per gezin, niet per persoon.** Dat past bij principe 7.
2. **€ 30 tot € 40 per jaar is het normale gebied.** Duurdere apps verkopen AI of horen bij een scherm aan de muur.
3. **De gratis versies zijn vaak beperkt** met advertenties of minder functies na verloop van tijd. Een rustige gratis versie zonder
   advertenties is dus een echt verschil, en past bij wat Thuisplanner wil zijn.
4. **Er komen Nederlandse aanbieders bij.** Alleen "Nederlands" onderscheidt niet meer.

**Niet bevestigd:** hoeveel gezinnen bij deze apps betalen, en welke winkelprijs bij FamilyWall en Miiro nu geldt.

## 3. Voorstel: gratis en Premium

### 3.1 De verdeling

| | **Gratis: helpt organiseren** | **Premium: neemt werk uit handen** |
| --- | --- | --- |
| Basis | Vandaag, Agenda, Taken, Boodschappen, Vakanties, Plannen en Verjaardagen, zonder maximum aantal afspraken | Alles van gratis |
| Huishouden | Onbeperkt leden, kinderen zonder account, uitnodigen, rollen | Geldt voor het hele huishouden: één betaalt, iedereen heeft het |
| De slimme + | Eén zin typen, zoals nu (zonder AI) | Een foto, brief of document omzetten in afspraken en taken (na de gate van besluit 13) |
| Koppelingen | Externe agenda's meelezen (C3) | Tweerichting met Google, Apple en Outlook |
| Spullen en documenten | Een ruime basis, bijvoorbeeld 500 MB ⚠️ | Meer opslag, bijvoorbeeld 10 GB ⚠️, en automatisch herkennen |
| Herinneringen | De gewone herinneringen | Slimme voorbereiding: sjablonen en voorstellen die het huishouden kennen |
| Gescheiden ouders | De gratis variant uit besluit 12 (optie A) | Optie B eventueel later |

**Altijd gratis, in elke versie:** privé en "bezet", rechten en rollen, beveiliging, export, account en huishouden verwijderen,
en hulp bij problemen. Dit zijn rechten en geen extra's.

### 3.2 Als Premium stopt

Alles wat het gezin heeft ingevoerd blijft zichtbaar, aanpasbaar en te exporteren. Boven de gratis opslag kan het gezin niets
nieuws uploaden, maar wel alles openen en downloaden. Koppelingen gaan terug naar meelezen. Niets wordt gewist omdat een betaling
stopt.

### 3.3 Toets aan het Productkompas

| Vraag | Antwoord |
| --- | --- |
| Welke principes? | 1, 2, 6, 7 en vooral 10; beslissing 3 |
| Neemt het werk weg? | Premium wel: overtypen en dubbel bijhouden vervallen |
| Kunstmatige frustratie? | Nee: geen maximum op afspraken, leden of geschiedenis. ⚠️ Opslag is de enige grens, en die volgt echte kosten |
| Aandacht | Geen advertenties en geen terugkerende Premium-pop-ups. Eén rustige uitleg op de plek waar een Premium-functie hoort |
| Privacy | Geen verkoop van gegevens, en geen privacyfunctie achter betaling |
| Bewijs of hypothese? | **Hypothese.** Geen enkel gezin heeft dit nog getoetst; zie §6 |
| Gates | AI: besluit 13. Koppelingen, spullen en meldingen: hun eigen gates |

**Het zwakke punt:** de Premium-functies bestaan nog niet of zijn niet bewezen. Er is nu dus niets om te verkopen. Dat is de
belangrijkste reden voor C5.

## 4. Kosten

### 4.1 Bewezen prijzen

Alles zonder btw, tenzij anders vermeld. Omgerekend met $ 1,08 per euro ⚠️ (ECB 11 december: 1,0820, via een zoekresultaat).

| Post | Prijs | Bron |
| --- | --- | --- |
| Supabase Pro | $ 25 per maand, met $ 10 rekentegoed. Inbegrepen: 100.000 gebruikers per maand, 8 GB database, 100 GB bestanden, 250 GB verkeer | ⚠️ zoekresultaat van supabase.com, gelijk aan eerder onderzoek in de repo |
| Rekenkracht bij Supabase | Micro $ 10, Small $ 15, Medium $ 60, Large $ 110 per maand. 2XL en groter niet nagekeken | ⚠️ idem |
| Boven de bundel | Database $ 0,125, bestanden $ 0,0213 en verkeer $ 0,09 per GB; functies $ 2 per miljoen | ⚠️ idem |
| Cloudflare | Vaste bestanden gratis en onbeperkt. Workers Paid minimaal $ 5 per maand | ✅ |
| Lettermint | 300 mails per maand gratis; € 10 voor 10.000; € 40 voor 50.000 | ⚠️ zoekresultaat van lettermint.co |
| Apple Developer Program | € 99 per jaar | ⚠️ eerder onderzoek in de repo |
| Google Play | $ 25 eenmalig | ⚠️ idem |
| KvK-inschrijving | € 85,15 eenmalig (bedrag 2026) | ✅ #106 |
| Betalen via de eigen website (Mollie) | iDEAL € 0,32, incasso € 0,35 per betaling | ⚠️ mogelijk verouderd |

**Let op de bestedingslimiet (spend cap).** Die staat aan. Boven de bundel komt er dan geen rekening, maar een waarschuwing en
daarna een beperking van de dienst. Voor een bèta is dat veilig. Vóór een publieke lancering is een bewuste keuze nodig: limiet
uit met bewaking, of limiet aan met het risico dat de app hapert.

### 4.2 Aannames per actief gezin per maand ⚠️

Er is nog geen meting met gezinnen. Daarom drie scenario's.

| | Laag | Midden | Hoog |
| --- | --- | --- | --- |
| Accounts | 2 | 2,5 | 4 |
| Database (blijvend) | 2 MB | 5 MB | 15 MB |
| Foto's en documenten (blijvend) | 50 MB | 200 MB | 1 GB |
| Verkeer | 100 MB | 300 MB | 1,5 GB |
| Mails | 2 | 4 | 10 |
| Serverfuncties | 200 | 600 | 2.000 |
| Rekenkracht bij 10 / 100 / 1.000 / 5.000 gezinnen | Micro / Micro / Small / Medium | Micro / Micro / Medium / Large | Micro / Small / Large / ±$ 210 |

De rekenkracht is de onzekerste aanname en bepaalt bij 1.000 en 5.000 gezinnen het grootste deel van de rekening. Een
belastingtest vóór de lancering maakt dit concreet.

### 4.3 Hosting en mail, zonder AI

| Per maand | 10 gezinnen | 100 | 1.000 | 5.000 |
| --- | --- | --- | --- | --- |
| Laag | € 23 | € 23 | € 42 | € 108 |
| **Midden** | **€ 23** | **€ 33** | **€ 90** | **€ 271** |
| Hoog | € 23 | € 38 | € 253 | € 976 |
| **Per gezin, midden** | **€ 2,32** | **€ 0,33** | **€ 0,09** | **€ 0,05** |
| Per gezin, laag tot hoog | € 2,32 | € 0,23–0,38 | € 0,04–0,25 | € 0,02–0,20 |

Dit is één productieproject, met staging gratis. Draait er een tweede betaald project naast, dan komt er ongeveer € 9 per maand bij.

### 4.4 AI, als apart scenario

Er draait nu geen AI. Aanname ⚠️: een zin kost 900 tokens in en 450 uit (uit de kwaliteitsproef), een foto of document 3.000 in en
800 uit, plus 30% marge. "Normaal" is 60 zinnen en 8 foto's per gezin per maand, "zwaar" 200 en 40.

| Model (prijs per miljoen tokens in / uit) ⚠️ | Normaal, per gezin per jaar | Zwaar, per gezin per jaar | Normaal, 1.000 gezinnen per maand |
| --- | --- | --- | --- |
| Klein, bijvoorbeeld Claude Haiku 5.5 ($ 0,10 / $ 0,50) | € 0,35 | € 1,31 | € 29 |
| Groter, bijvoorbeeld Claude Sonnet 5.5 ($ 2 / $ 10) | € 7,08 | € 26,29 | € 590 |

- Met een klein model is AI geen kostenprobleem. Met een groter model kan een zware gebruiker meer kosten dan Premium na btw en
  commissie oplevert. Een redelijk maandmaximum hoort dus bij het ontwerp.
- Dit zijn rekenvoorbeelden, geen modelkeuze. De kwaliteitsproef, verwerking in de EU en het kostenplafond van besluit 13 gaan voor
  en kunnen een andere aanbieder en prijs opleveren.

### 4.5 Vaste kosten per jaar

| | Kaal | **Licht** | Ruim |
| --- | --- | --- | --- |
| Domein ⚠️ | € 15 | € 15 | € 15 |
| Apple Developer | € 99 | € 99 | € 99 |
| Boekhouding en verzekering ⚠️ | € 0 | € 400 | € 1.500 |
| **Totaal** | **€ 114** | **€ 514** | **€ 1.614** |

"Licht" is zelf boekhouden met een eenvoudig pakket en een kleine verzekering. "Ruim" is een eenmanszaak met boekhouder en
verzekering. Een bv is duurder en zit er niet in. Offertes ontbreken nog.

**Eenmalig en niet meegerekend** ⚠️: inschrijving, juridische toets, externe beveiligingsreview van het inloggen, en eventueel een
merk (Benelux vanaf € 244, EU € 850). Samen al snel enkele duizenden euro's. Vraag offertes aan vóór C5.

## 5. Break-even

### 5.1 Wat blijft er over van € 29,99 per jaar?

| Verkoop via | Na btw en commissie |
| --- | --- |
| Eigen website, met de kleineondernemersregeling (KOR) | € 29,64 |
| Eigen website, met 21% btw | € 24,44 |
| Google Play, 10% + 5% (EER, sinds 30 juni 2026) ✅ | € 21,07 ⚠️ |
| App Store, 15% (Small Business Program) ✅ | € 21,07 |
| App Store, 26% (gewoon EU-tarief sinds 1 oktober 2026) ✅ | € 18,34 |

- Een particuliere ontwikkelaar mag meedoen aan het Small Business Program, maar moet zich ervoor aanmelden ✅.
- Apple rekent de commissie over de prijs zonder btw ✅. Bij Google is dat aangenomen ⚠️.
- **De KOR helpt minder dan het lijkt.** Je rekent geen btw, maar krijgt de btw op kosten ook niet terug. Daardoor is het
  break-evenpunt vrijwel gelijk aan verkoop met btw; het voordeel groeit pas met het aantal betalers. De KOR stopt boven € 20.000
  omzet, bij € 29,99 is dat na 666 betalende gezinnen. Btw op diensten van buiten Nederland blijft een aandachtspunt 👤.

### 5.2 Betalende gezinnen nodig

Bij € 29,99 per jaar, het middenscenario, en een klein AI-model voor betalers.

| Vaste kosten | Verkoop via | 10 actief | 100 | 1.000 | 5.000 |
| --- | --- | --- | --- | --- | --- |
| Kaal (€ 114) | Website met btw | 17 | 22 | 50 | 140 |
| | App-winkel 15% | 19 | 25 | 58 | 163 |
| **Licht (€ 514)** | **Website met btw** | **33** | **38** | **67** | **157** |
| | **App-winkel 15%** | **39** | **45** | **78** | **182** |
| | App Store 26% | 45 | 51 | 89 | 210 |
| Ruim (€ 1.614) | Website met btw | 79 | 84 | 112 | 203 |
| | App-winkel 15% | 92 | 98 | 131 | 235 |

**Volle bandbreedte**, van het laagste gebruik met kale kosten tot het hoogste gebruik met ruime kosten (website tot app-winkel
15%): **17–100** betalende gezinnen bij 100 actieve, **26–225** bij 1.000 en **59–644** bij 5.000.

### 5.3 Hoeveel actieve gezinnen zijn daarvoor nodig?

Vaste kosten licht, middenscenario, tussen de rekenpunten recht doorgetrokken. Boven 5.000 gezinnen is het een
ruwe verlenging.

| Deel van de actieve gezinnen dat betaalt | Website met btw | App-winkel 15% |
| --- | --- | --- |
| 10% | ± 500 | ± 650 |
| 5% | ± 1.600 | ± 2.100 |
| 4% | ± 2.500 | ± 3.700 |
| 3% | ± 5.900 | Niet realistisch |
| 2% | Niet haalbaar binnen dit scenario | Niet haalbaar binnen dit scenario |

**Hoe realistisch is 5%?** Onbekend. RevenueCat meldt voor apps met een gratis versie een mediaan van 2,1% ⚠️, maar telt daarbij alle
downloads na 35 dagen. Hier gaat het om gezinnen die al actief zijn, dus het percentage hoort hoger te liggen. Volgens dezelfde bron
verlengt maar 28% van de jaarabonnees na een jaar ⚠️. Blijven verkopen is dus nodig, of een product dat gezinnen echt niet kwijt
willen.

### 5.4 Wat doet de prijs?

Betalende gezinnen nodig bij 1.000 actieve, vaste kosten licht:

| Prijs per jaar | Website met btw | App-winkel 15% |
| --- | --- | --- |
| € 19,99 | 101 | 117 |
| **€ 29,99** | **67** | **78** |
| € 39,99 | 50 | 58 |

### 5.5 De eigen uren, apart

"Financieel zelfstandig" betekent hier: de kosten zijn gedekt. Een vergoeding voor eigen tijd is een ander doel. Als voorbeeld ⚠️:
5 uur per week tegen € 50 is € 13.000 per jaar, dus ongeveer 540 **extra** betalende gezinnen via de website.

## 6. Betalingsbereidheid onderzoeken in de bèta

**Grenzen:** geen betaling, geen toezegging, geen nieuwe meting in de app, en geen druk op gezinnen die gratis meehelpen.

| Wanneer | Wat | Wat het oplevert |
| --- | --- | --- |
| Bij de start | Eén vraag: welke apps en abonnementen gebruiken jullie nu voor het gezin, en wat kosten ze? | Wat ze **echt** uitgeven zegt meer dan wat ze zeggen te willen betalen |
| Na 4 weken gebruik | Gesprek van 20–30 minuten, liefst met beide volwassenen: wat is er minder gedoe geworden, wat zou je missen, wat doe je nog dubbel? | Waar de waarde zit, nog zonder over geld te praten |
| In hetzelfde gesprek | Kaartjes met functies leggen: "hoort gratis", "hier zou ik voor betalen", "hoeft niet" | Toetst de verdeling uit §3 |
| Na 8 weken | Vier prijsvragen: te duur, duur maar het overwegen waard, een koopje, te goedkoop om te vertrouwen | Een gebied, geen prijs |
| Daarna | Een voorbeeldblad met gratis en Premium, duidelijk gemarkeerd als voorbeeld: "Wat zou je kiezen, en waarom?" | Of € 29,99 begrijpelijk voelt |

**Eerlijk over de waarde:** 3 tot 5 gezinnen geven richting, geen bewijs. Bekenden zijn bovendien aardig, en mensen zeggen eerder
dat ze willen betalen dan dat ze het doen. Schrijf daarom op wat ze nu doen en uitgeven, niet alleen wat ze beloven.

**Signaal om door te gaan:** minstens drie gezinnen gebruiken Thuisplanner na 8 weken nog wekelijks uit zichzelf, en noemen
ongevraagd hetzelfde dat ze zouden missen. Noemt niemand een Premium-functie, dan past het model nog niet.

**Privacy:** vooraf vragen of notities mogen, opschrijven zonder namen of gezinsdetails, en wissen na de verwerking.

**Niet gebruiken:** de adressen van de lanceringsmelding. Die mensen gaven toestemming voor één e-mail bij de lancering, niet voor
onderzoek.

## 7. De eerste 100 gezinnen

Zonder uitgaven. Elke openbare uiting en elke uitnodiging blijft een eigen akkoord.

| Stap | Gezinnen | Hoe | Door naar de volgende stap als |
| --- | --- | --- | --- |
| 1. Gezinsbèta | 3–5 | Persoonlijk, zoals gepland vanaf 11 januari | De meeste gezinnen na 8 weken nog wekelijks meedoen |
| 2. Via via | tot ± 20 | Elk tevreden gezin nodigt één ander gezin uit. Persoonlijke uitleg, samen instellen | Een gezin zonder hulp van ons binnen een paar minuten start |
| 3. Nabije kringen | tot ± 50 | Ouders delen het zelf in hun eigen klas, sportclub of buurt. Eén korte uitleg met één voorbeeld | Vragen en fouten bij te houden zijn naast het ontwikkelwerk |
| 4. Lancering | tot ± 100 | De ene e-mail aan de lanceringsmelding; een eerlijke vergelijkingspagina op de website; een persoonlijk bericht aan een paar ouderplatforms en redacties | Genoeg gezinnen blijven |

**Reken achteruit ⚠️:** rondt de helft van de aanmeldingen de start af, en blijft daarvan de helft, dan zijn er 400 aanmeldingen nodig
voor 100 actieve gezinnen. De start verbeteren helpt dan meer dan extra bereik.

**De boodschap:** één herkenbaar moment ("de brief van school staat al in de agenda") werkt beter dan een lijst functies. Alleen
tonen wat echt werkt.

**Waarom geen advertenties:** met ongeveer € 24 per betalend gezin per jaar, en 5% dat betaalt, mag een actief gezin hooguit zo'n
€ 1,20 kosten om in één jaar terug te verdienen. Dat lukt met betaalde advertenties vrijwel zeker niet ⚠️.

**App-winkels:** zonder bedrijf publiceren kan als persoon; Google vraagt nieuwe persoonlijke accounts om 12 testers gedurende 14
dagen (#106). Nog uit te zoeken 👤: of een app in de App Store een Premium mag tonen die alleen op de website te koop is. Apple
rekent commissie over aanbiedingen met een klikbare link (10% voor kleine ontwikkelaars) ✅. Of een aankoop op de eigen site
zonder zo'n link vrij is, staat niet op de gelezen pagina.

## 8. Juridisch en administratief: wat verandert er met een prijs?

Aanvulling op `docs/thuisplanner-kvk-rechtsvorm-advies.md` (#106), dat de rechtsvorm, de naam, het merk en de belastingen behandelt.

| # | Wat | Regel | Wat Thuisplanner nodig heeft |
| --- | --- | --- | --- |
| J1 | **Inschrijven** | Bij de start van de bedrijfsactiviteiten, van een week ervoor tot een week erna ✅ | Rechtsvorm kiezen 👤, dan pas een prijspagina of betaaldienst |
| J2 | **Handelaar of niet** | Apple noemt als aanwijzing: inkomsten uit de app (ook in-app-aankopen), reclame, een btw-registratie. Een hobbyist zonder commercieel doel is mogelijk geen handelaar ✅ | Gratis bèta: waarschijnlijk geen handelaar ⚠️. Met Premium: **wel**. Dan staan adres, telefoon en e-mail zichtbaar in de App Store. Kies vooraf een zakelijk adres en nummer |
| J3 | **Btw** | 21% op het abonnement ⚠️. Google draagt de btw af bij betaling via Google Play ✅. Bij Apple regelt bijlage B van het contract dit; Nederland daarin niet bevestigd ⚠️ | Op de eigen website zelf btw afdragen, of de KOR. Boven € 10.000 aan klanten in andere EU-landen: btw van dat land, via het eenloketsysteem 👤 |
| J4 | **Bedrijfsgegevens** | Naam, adres, e-mail, telefoon, KvK- en btw-nummer, makkelijk te vinden vóór de aankoop ✅ | De pagina Bedrijfsgegevens aanvullen; een telefoonnummer is nieuw |
| J5 | **14 dagen bedenktijd** | Geldt voor een online dienst. Start Premium meteen en stopt iemand binnen 14 dagen, dan betaalt die alleen het gebruikte deel, **als** hij daar vooraf mee instemde. Anders alles terug. Verkeerd geïnformeerd: een jaar langer bedenktijd ✅ | Instemming bij het afsluiten, en een bevestiging per mail. Simpeler: binnen 14 dagen altijd alles terug |
| J6 | **Herroepingsknop** | Verplicht sinds juni 2026 (de ACM noemt zowel 19 als 25 juni). Goed zichtbaar, zonder verplicht account, met een online bevestiging ✅ | Inbouwen in de website vóór de eerste verkoop |
| J7 | **Opzeggen** | Stilzwijgend verlengen mag alleen als dat vooraf is gezegd. Daarna hoogstens 1 maand opzegtermijn, en opzeggen kan op dezelfde manier als afsluiten ✅ | Een opzegknop in de app. Advies: een herinnering vóór elke jaarverlenging |
| J8 | **Bestelknop en prijs** | Duidelijk dat bestellen betalen betekent; prijs inclusief btw ⚠️ (niet op de gelezen pagina's) | Tekst laten toetsen 👤 |
| J9 | **Administratie** | 7 jaar bewaren, 10 jaar bij het eenloketsysteem ✅ | Boekhoudpakket, gescheiden van gezinsgegevens |
| J10 | **Privacy** | Nieuwe verwerkers (betaaldienst, winkels) en betaalgegevens. Verandert de verantwoordelijke van persoon naar bedrijf, dan is dat een overdracht ⚠️ | Privacyverklaring, verwerkingsregister en overeenkomsten bijwerken 👤 |
| J11 | **Voorwaarden** | Nodig voor het abonnement, de bèta-overgang en de aansprakelijkheid ⚠️ | Opstellen 👤 |

**Volgorde, pas na C5:** deskundige toets en rechtsvorm → inschrijving → btw, zakelijke rekening en boekhouding → voorwaarden en
privacyverklaring → betaaldienst of winkelcontract → herroeping en opzeggen testen → prijs tonen.

**Nu al nuttig, zonder kosten:** facturen bewaren, en niets over prijzen toezeggen aan bètagezinnen. Eén ding wel vooraf zeggen: de
bèta is gratis, en niemand gaat vanzelf over naar een betaald abonnement.

## 9. Wanneer gaan we verkopen? (C5)

| Voorwaarde | Wanneer gehaald |
| --- | --- |
| **Blijvend gebruik** | De meeste bètagezinnen gebruiken Thuisplanner na 8 weken nog wekelijks, zonder aandringen |
| **Premium-waarde** | Minstens één Premium-functie werkt aantoonbaar bij gezinnen, en zij noemen die zelf als waardevol |
| **Veilig en af** | De eisen van mijlpaal 3 zijn gehaald, waaronder export, verwijderen, back-ups en de externe review |
| **Juridisch en financieel** | Deskundige toets gedaan (besluit 21, B6), offertes bekend, en §4 bijgewerkt met echte metingen |

De herbeoordeling rond 1 februari 2027 komt waarschijnlijk te vroeg voor een prijsbesluit: gezinnen die op 11 januari starten, hebben
hun 8 weken pas rond 8 maart.

## 10. Wat nog onzeker is

1. **Gebruik per gezin.** Alle aannames in §4.2 vervangen door echte cijfers uit het Supabase-dashboard na een paar weken bèta. Daarvoor
   is geen nieuwe meting in de app nodig.
2. **Rekenkracht** bij 1.000 gezinnen en meer: pas bekend na een belastingtest.
3. **Het percentage dat betaalt:** pas bekend na echte verkoop. De gesprekken in §6 voorspellen dit niet.
4. **Tarieven van Supabase, Lettermint, Mollie en AI** komen uit zoekresultaten van hun eigen sites. Vóór een besluit op de pagina zelf
   nakijken.
5. **Winkelregels** voor een abonnement dat buiten de winkel is gekocht, en de btw-afdracht door Apple in Nederland.
6. **Kosten** van boekhouder, verzekering, juridische toets en beveiligingsreview: schattingen zonder offerte.

## 11. Rekenwijze

- Kosten per jaar = vaste kosten + 12 × (Supabase + Cloudflare + mail).
- Supabase per maand = $ 25 − $ 10 tegoed + rekenkracht + gebruik boven de bundel. Cloudflare $ 5 vanaf 1.000 gezinnen.
- Mail: gratis tot 300, € 10 tot 10.000, daarna € 1,50 per 1.000 tot hoogstens € 40 bij 50.000 ⚠️.
- Netto per betaler = prijs ÷ 1,21, min 15% of 26%, of min € 0,35 per incasso; daarna min € 0,35 AI per jaar.
- Betalende gezinnen = kosten per jaar ÷ netto per betaler, naar boven afgerond. Bij de KOR zijn de kosten 21% hoger.
- Alle betalers kiezen een jaarabonnement, en alle verkoop loopt via één kanaal. In het echt is het een mix.

## 12. Bronnen

Geraadpleegd op 15 december 2026.

**Zelf gelezen**
- Prijzen: [Klender](https://www.klender.nl/), [Gezinsplanner](https://gezinsplanner.app/), [Famlio](https://famlio.nl/),
  [Qudoo](https://qudoo.nl/pages/qudoo-app-only), [HOMNIA](https://myhomnia.app/), [Cozi](https://www.cozi.com/),
  [FamilyWall](https://www.familywall.com/), en de Nederlandse App Store-pagina's van
  [Klender](https://apps.apple.com/nl/app/klender-gedeelde-gezinsagenda/id898322781),
  [FamilyWall](https://apps.apple.com/nl/app/familywall-family-organizer/id496889629),
  [TimeTree](https://apps.apple.com/nl/app/timetree-shared-calendar/id952578473),
  [Miiro](https://apps.apple.com/nl/app/miiro-koppel-gezinsplanner/id6759159052) en
  [Bring!](https://apps.apple.com/nl/app/bring-shopping-list-recipes/id580669177)
- Apple: [tarieven in de EU](https://developer.apple.com/support/apps-in-the-eu/),
  [Small Business Program](https://developer.apple.com/app-store/small-business-program/),
  [Schedule 2, versie 13 oktober 2026](https://developer.apple.com/support/downloads/terms/schedules/Schedule-2-and-3-English.pdf)
  (§3.2 en §3.4), [handelaarsstatus](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/) (deels)
- Google Play: [servicekosten](https://support.google.com/googleplay/android-developer/answer/112622),
  [btw](https://support.google.com/googleplay/android-developer/answer/138000)
- Cloudflare: [Workers](https://developers.cloudflare.com/workers/platform/pricing/),
  [Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/)
- ACM: [bedenktijd (consument)](https://consument.acm.nl/aankoop-dienst-annuleren/bedenktijd),
  [bedenktijd en herroepingsknop (ondernemer)](https://www.acm.nl/nl/verkoop-aan-consumenten/klantenservice/bedenktijd),
  [abonnement opzeggen](https://consument.acm.nl/aankoop-dienst-annuleren/abonnement-opzeggen),
  [bedrijfsgegevens vermelden](https://www.acm.nl/nl/verkoop-aan-consumenten/consumenten-informeren/bedrijfsgegevens-vermelden)
- Ondernemersplein: [administratie bewaren](https://ondernemersplein.overheid.nl/wetten-en-regels/administratie-bijhouden-en-bewaren/)

**Alleen via zoekresultaten** ⚠️
- [Supabase: prijzen](https://supabase.com/pricing) en
  [rekenkracht](https://supabase.com/docs/guides/platform/manage-your-usage/compute),
  [Lettermint](https://lettermint.co/pricing), [Mollie](https://www.mollie.com/pricing),
  [Claude API](https://platform.claude.com/docs/en/about-claude/pricing)
- [RevenueCat: cijfers 2026](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026)
- [ECB: referentiekoers 11 december 2026](https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2026/12/20261211.pdf)
- [ACM: oproep herroepingsknop (19 juni)](https://www.acm.nl/nl/publicaties/acm-roept-online-retailers-op-zich-voor-te-bereiden-op-herroepingsknop)
- Belastingdienst: [KOR](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/hoe_werkt_de_btw/nieuwe-kleineondernemersregeling/),
  [diensten aan particulieren in de EU](https://www.belastingdienst.nl/wps/wcm/connect/nl/btw/content/btw-diensten-particulieren),
  [goederen en diensten met 21% btw](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/tarieven_en_vrijstellingen/goederen_diensten_21_btw/goederen_diensten_21_btw)

**Uit de repo:** `docs/agenda-ux-onderzoek/12-apps.md` (#109), `docs/thuisplanner-mailaanbieder-keuze.md`,
`docs/thuisplanner-ai-kwaliteitsproef.md`, `docs/thuisplanner-kvk-rechtsvorm-advies.md` (#106),
`docs/thuisplanner-masterplan-2027-uitvoeringsplan.md`.
