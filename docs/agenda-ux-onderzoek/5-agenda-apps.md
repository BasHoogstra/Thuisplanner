# Ontwerponderzoek agenda: Apple Agenda versus vier alternatieven (iPhone)

Datum onderzoek: 13 december 2026. Uitgangspunt: Apple Agenda (Calendar) op de iPhone is de referentie. De andere apps dienen alleen als bron van aantoonbare verbeteringen.

## Leeswijzer en betrouwbaarheid

- **[bron]** = bewering gestaafd met de URL ernaast.
- **[waarneming]** = gangbaar, bekend gedrag van de app dat niet letterlijk in de geraadpleegde documentatie staat. Controleer dit op een toestel voordat het als ontwerpspecificatie geldt.
- **[onzeker]** = tegenstrijdige of verouderde bronnen, of niet te verifiëren.
- Afmetingen in pt zijn richtlijnen uit Apple's Human Interface Guidelines (HIG) of benaderingen. Het zijn geen gemeten pixelwaarden uit de apps zelf. Pixelmetingen vergen screenshots op een toestel; dat is buiten dit onderzoek gebleven.
- Versiestand eind 2026: iOS 27 is uit, iOS 27.3 is in bèta. Voor Agenda zijn iOS 18 (maandweergave), iOS 26 (Liquid Glass) en iOS 27/27.3 (detail- en invoerschermen, knoppen naar onderen) relevant.
- **Naamgeving "Calendar 366 II":** "Calendar 366 II" is de **Mac**-menubalk-app ([App Store](https://apps.apple.com/app/calendar-366-ii/id1265895169)). De iPhone-app heet **"Calendar 366 · Events & Tasks"** (versie 3+/4.x, ontwikkelaar Vincent Miethe; [App Store](https://apps.apple.com/us/app/id6502818600)). Dit onderzoek beschrijft de iPhone-app.

### Relevante HIG-basis (voor het nabouwen)

Bronnen: [HIG Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), [HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography), [HIG Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [HIG Color](https://developer.apple.com/design/human-interface-guidelines/color). De HIG-pagina's laden via JavaScript en waren niet volledig uit te lezen. De waarden hieronder zijn de bekende HIG-standaarden; controleer ze op de live pagina.

- Tikvlak minimaal **44 × 44 pt**.
- Systeemlettertype **SF Pro**. Dynamic Type-stijlen op standaardgrootte "Large": Large Title 34, Title 1 28, Title 2 22, Title 3 20, Headline 17 semibold, Body 17, Callout 16, Subheadline 15, Footnote 13, Caption 1 12, Caption 2 11 pt. Ga niet onder 11 pt.
- Gebruik systeemkleuren (systemRed, systemBlue enz.) met automatische licht/donker-varianten. Laat kleur nooit de enige drager van informatie zijn: combineer haar met tekst, een icoon of een vorm.
- Contrast: Apple noemt geen vaste ratio. De WCAG AA-norm is 4,5:1 voor tekst en 3:1 voor grote tekst.
- iOS 26 "Liquid Glass": werkbalken zijn zwevende, afgeronde balken die verwante knoppen groeperen ([MacStories iOS 26-review](https://www.macstories.net/stories/ios-and-ipados-26-the-macstories-review/3)).

---

## 1. Apple Agenda (Calendar), iOS 18 → iOS 27.3

### Schermopbouw maandweergave (iPhone, portret)

Van boven naar beneden, iOS 18 t/m 27.2:

1. **Navigatiebalk.** Linksboven een terugknop met het jaartal (tik = jaarweergave). Rechtsboven knoppen voor weergave (maandmodus), zoeken en toevoegen (+) [bron: [9to5Mac 27.3](https://9to5mac.com/2026/11/16/ios-27-3-gives-apples-calendar-app-new-design-updates/)]. De maandnaam staat sinds iOS 18 groot en vet linksboven [bron: [MacRumors](https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/)].
2. **Weekdagkop.** Een rij met de letters M D W D V Z Z [waarneming].
3. **Maandraster.** 7 kolommen, 5 à 6 rijen, doorlopend verticaal scrollend door maanden [waarneming]. De dichtheid kent drie modi plus een lijstmodus, te kiezen via de weergaveknop [bron: [MacRumors](https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/); [Apple-handleiding](https://support.apple.com/guide/iphone/change-how-you-view-events-iphfd1054569/ios)]:
   - **Compact:** per dag één indicator (een stip of balkje) in de kleur van de agenda. Apple: "Show a single bar indicator for the events on each day".
   - **Gestapeld (Stacked):** per afspraak een dun gekleurd balkje, gestapeld. Apple: "Show a bar indicator for each event".
   - **Details:** titels van alle afspraken in het raster. Apple: "Show event titles".
   - **Lijst:** de maand compact bovenin, met daaronder de afspraken van de geselecteerde dag.
4. **Knijpen (pinch) in de maand** schakelt traploos: stippen → balkjes → titels → titels met tijden → meer ruimte per dag [bron: [9to5Mac feb. 2025](https://9to5mac.com/2025/02/10/this-hidden-ios-18-trick-makes-apples-calendar-app-more-useful-than-ever/)]. Forumgebruikers melden dat je zo ook een raster van 4, 3 of 2 weken krijgt [bron: [MacRumors-forum](https://forums.macrumors.com/threads/ios-18-calendar-app-design-changes-and-reminders-integration.2429510/page-2); onzeker, gebruikersmelding].
5. **Werkbalk onderaan**, tot en met 27.2: "Vandaag" links, "Agenda's" midden, "Inbox" rechts [waarneming]. Vanaf **iOS 27.3 bèta 2**:
   - zoeken en + verhuizen naar onderen, voor bediening met één hand;
   - de maand staat gecentreerd bovenaan met het jaar ernaast;
   - de knop "Vandaag" toont de echte datum, bijvoorbeeld "ma 16" [bron: [9to5Mac](https://9to5mac.com/2026/11/16/ios-27-3-gives-apples-calendar-app-new-design-updates/), [Gadget Hacks](https://apple.gadgethacks.com/news/ios-273-calendar-app-changes-where-search-add-event-moved/), [Engadget](https://engadget.com/2328106/apple-calendar-ios-27-3-new-features)]. Dit is bèta en kan nog wijzigen.

**Tik op een dag.** In Compact, Gestapeld en Details opent een tik de dagweergave van die dag [waarneming]. In Lijst blijft de maand staan en verschijnen de afspraken onder het raster [bron: [Apple-handleiding](https://support.apple.com/guide/iphone/change-how-you-view-events-iphfd1054569/ios)].

**Klachten over de maand** (gebruikersmeldingen, geen representatieve steekproef; bron: Apple Community):
- titels lijken leeg of verdwenen [bron: [thread](https://discussions-cn-prz.apple.com/thread/255954460)];
- een tweede regel ontbreekt [bron: [thread](https://discussions-kr-prz.apple.com/thread/255764415)];
- sommige titels zijn te klein om te lezen [bron: [thread](https://discussions-cn-prz.apple.com/thread/256020213)];
- de iOS 18-agenda voelt "overweldigend" [bron: [thread](https://discussions-kr-prz.apple.com/thread/255768518)].

### Weekweergave

- **Op een gewone iPhone in portret bestaat geen echte weekweergave.** Apple: "In Month or Day view, rotate iPhone sideways" geeft de week (liggend) [bron: [Apple-handleiding](https://support.apple.com/guide/iphone/change-how-you-view-events-iphfd1054569/ios)].
- In portret is er **Meerdaags (Multi Day)**: kies in de dagweergave de weergaveknop → Multi Day [bron: idem]. Volgens MacRumors toont Multi Day naast de afspraken van vandaag ook de komende afspraken van de volgende dag [bron: [MacRumors](https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/)]. Het aantal zichtbare dagen (vermoedelijk 2) is niet in documentatie gevonden [onzeker].
- **Liggend:** een tijdraster met ongeveer 5 à 7 dagkolommen (aantal afhankelijk van schermbreedte) en de hele-dagafspraken bovenaan [waarneming].
- De Apple-handleiding noemt voor een "iPhone Duo" in landschap ook Planner/Week/Jaar in een keuzemenu [bron: Apple-handleiding, tekstdeel na offset]. Dit lijkt een nieuw (vouw)model; het is niet verder geverifieerd [onzeker].

### Dagweergave

Van boven naar beneden [waarneming, tenzij anders vermeld]:
1. Navigatiebalk met de maandnaam als terugknop.
2. **Weekstrook**: 7 dagletters met datumcijfers. De geselecteerde dag staat in een gevulde cirkel, vandaag in rood. Veeg horizontaal voor de vorige of volgende week.
3. Datumregel, bijvoorbeeld "zaterdag 13 december 2026".
4. **Hele-dagstrook**: hele-dagafspraken als gekleurde balken bovenaan, boven het raster.
5. **Tijdraster**: uurlabels links (Caption-grootte, grijs), horizontale lijnen per uur. Afspraken zijn blokken met een lichte tint van de agendakleur, een verticale kleurbalk links en de titel in de agendakleur. Overlappende afspraken staan naast elkaar.
6. **"Nu"-lijn**: een rode horizontale lijn met de huidige tijd links in rood.
7. Werkbalk onderaan (zie maand).

Varianten via de weergaveknop: enkele dag, Meerdaags en **Lijst** (komende afspraken als lijst) [bron: [Apple-handleiding](https://support.apple.com/guide/iphone/change-how-you-view-events-iphfd1054569/ios); [MacRumors](https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/)].

### Navigatie

- Jaar → maand → dag via tikken (zoomanimatie); terug via de terugknop linksboven [waarneming].
- "Vandaag" in de werkbalk; vanaf 27.3 met de echte datum [bron: [9to5Mac](https://9to5mac.com/2026/11/16/ios-27-3-gives-apples-calendar-app-new-design-updates/)].
- **Zoeken** zat tot 27.2 rechtsboven en gaat vanaf 27.3 naar onderen [bron: idem]. iOS 26 bevatte bij sommige gebruikers een zoekbug [bron: [MacRumors](https://www.macrumors.com/2025/09/24/ios-26-breaks-calendar-search-for-some-users/)].
- Agenda kent **geen tabbalk** maar een werkbalk; dat past bij een app met één hoofdtaak.

### Afspraak maken en beheren

- **+** opent de kaart "Nieuw" met de tabbladen **Activiteit** en **Herinnering** (sinds iOS 18) [bron: [MacRumors](https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/)].
- Stappen: tik +, typ een titel, stel begin en eind in, tik Gereed. Apple: "in Day view tap the Add button… set the start and end times, and tap Done" [bron: [Apple-handleiding aanmaken](https://support.apple.com/guide/iphone/create-and-edit-events-in-calendar-iph3d110f84/ios)].
- **Tikken voor een getimede afspraak: circa 5 à 7** (+, titelveld, starttijd, tijdwiel, eventueel eindtijd, Gereed), plus typen [inschatting]. Een tik op een leeg tijdvak in de dagweergave maakt geen afspraak; lang drukken op een leeg vak maakt er wel een, gangbaar gedrag [waarneming; de handleiding noemt lang drukken alleen voor plakken].
- **Natuurlijke taal:** met Apple Intelligence kun je de afspraak in het titelveld beschrijven, bijvoorbeeld "Soccer game on Saturday from 11 a.m. - 1 p.m." [bron: Apple-handleiding aanmaken]. Apple Intelligence werkt sinds iOS 26.1 in het Nederlands [bron: [9to5Mac](https://9to5mac.com/2025/11/11/ios-26-1-brings-apple-intelligence-to-these-eight-new-languages/)]. Of het titelveld van Agenda Nederlandse zinnen goed omzet, is niet geverifieerd [onzeker]. Siri werkt ook.
- **Verslepen:** "touch and hold the event, then drag it to a new time"; de duur wijzigen via de grijppunten (dag- en weekweergave) [bron: Apple-handleiding aanmaken].
- **Details en bewerken:** tik op de afspraak voor de details, daarna Wijzig. In **iOS 27** zijn het detailscherm en het aanmaak/bewerkscherm herontworpen: meer informatie per scherm, iconen als visuele aanwijzing en kopjes die velden groeperen [bron: [9to5Mac iOS 27](https://9to5mac.com/2026/09/03/apples-calendar-app-in-ios-27-has-brand-new-design-for-key-features/)].
- Herhaling, meldingen en genodigden zijn standaardvelden; uitnodigen heeft een eigen handleidingpagina ("Send invitations").

### Beoordeling Apple Agenda
- **Sterk:** systeemconsistent (SF Pro, Dynamic Type, systeemkleuren); weinig elementen per scherm; maanddichtheid instelbaar via knijpen; gratis; geen abonnement; snelle lokale weergave.
- **Zwak:** geen weekweergave in portret; maandtitels worden bij drukte snel afgekapt (Details-modus); per afspraak een formulier met veel tikken; geen kleur- of persoonsfilter met één tik (wel aan/uit per agenda via "Agenda's").

---

## 2. Fantastical (Flexibits), versie 4.2.x

Bronnen: [Flexibits help: Calendar Views](https://www.flexibits.com/fantastical-ios/help/calendar-views), [Flexibits help: Settings](https://flexibits.com/fantastical-ios/help/settings), [App Store](https://apps.apple.com/us/app/fantastical-calendar/id718043190) (4.2.5, 30 nov., 4,2★ uit circa 25K beoordelingen, Editors' Choice), [MacStories-review](https://www.macstories.net/reviews/fantastical-for-iphone-review/) (2012, de basisopbouw is nog dezelfde).

### Schermopbouw (standaard: DayTicker + lijst)
1. **DayTicker** bovenaan: een horizontale strook dagtegels. "Each event is presented with a colored pill, showing approximately when in the day each event occurs": pilletjes van links (ochtend) naar rechts (avond) [bron: Flexibits help]. MacStories beschreef vijf tegels: twee dagen terug, vandaag en twee vooruit [bron: MacStories, 2012; het aantal is mogelijk veranderd, onzeker].
2. **Lijst** eronder: afspraken gegroepeerd per dag, met dagkoppen, doorlopend scrollend. De ticker en de lijst lopen synchroon: "Swipe to a different date in the DayTicker and your schedule will also change" [bron: Flexibits help]. Lege dagen worden standaard verborgen; een instelling kan ze tonen [bron: Flexibits help Settings].
3. **Omlaag trekken op de DayTicker** opent een maandkalender. Gekleurde stippen tonen hoeveel afspraken een dag heeft; een tik op een dag springt ernaartoe [bron: Flexibits help]. Nog eens omlaag trekken opent de gekozen volledige weergave [bron: idem].
4. **Omhoog vegen** op de DayTicker opent de takenweergave [bron: idem].
5. **Menu-icoon linksonder** kiest de volledige weergave: Dag, Week, Maand, Kwartaal of Jaar [bron: idem].

### Weergaven
- **Week:** een volledige week in portret, met verslepen en duurgrepen. Liggend draaien geeft altijd de week [bron: Flexibits help].
- **Dag:** een tijdraster met verslepen en duurgrepen [bron: idem].
- **Maand:** een volledige maand met verslepen. De opmaak van titels versus stippen in de volledige maand staat niet in de help [onzeker]. Instelbaar zijn het aantal weken, de startweek en weeknummers [bron: Flexibits help Settings].
- **Kwartaal:** drie maanden op één scherm [bron: Flexibits help].
- **Jaar:** een **heatmap**: "Days with a darker color will have more events" [bron: idem].

### Snelheid
- **Natuurlijke-taalinvoer** is het kernvoordeel. Herhalingspatronen zoals "third Thursday of every month", meldingen zoals "remind me tomorrow at 3PM" en suggesties voor genodigden, locaties en agenda's worden herkend. Sinds 4.1.3 helpt Apple Intelligence (iOS 26) bij complexe zinnen [bron: App Store]. MacStories: herkende woorden lichten op en "vliegen" live naar de velden [bron: MacStories].
- **Nederlands wordt niet ondersteund** door de parser. De ondersteunde talen zijn Engels, Frans, Duits, Italiaans, Spaans, Portugees en Japans [bron: [ToolGuide](https://toolguide.io/en/tool/fantastical/) en de App Store-taallijst; geen officiële bevestiging van Flexibits, onzeker].
- Tikken: + (1), zin typen, Toevoegen (1). Dat zijn **circa 2 tikken plus typen** [inschatting].

### Overig
- **Agendasets**: meerdere agenda's in één tik aan/uit, eventueel automatisch per locatie (Premium) [bron: App Store].
- Abonnement: Premium $6,99 per maand of $56,99 per jaar; Families $10,49 per maand of $89,99 per jaar [bron: App Store].

### Beter dan Apple (aantoonbaar)
- Natuurlijke-taalinvoer met live voorbeeld [bron: MacStories; [Setapp-vergelijking](https://setapp.com/app-reviews/fantastical-vs-apple-calendar)].
- Een echte weekweergave in portret [bron: Flexibits help].
- De DayTicker geeft overzicht over dagen én een doorlopende lijst in één scherm [bron: MacStories].
- Agendasets voor filteren met één tik [bron: App Store].
- Een jaar-heatmap [bron: Flexibits help].

### Slechter dan Apple
- Een abonnement voor de kern­extra's [bron: App Store; reviewklachten].
- Geen Nederlandse parser [onzeker, zie boven].
- Meer gebaren om te leren (omlaag trekken, omhoog vegen, menu linksonder). Dat is minder vindbaar.
- De DayTicker-pilletjes zijn klein en zonder tekst, dus kleur is de enige informatiedrager.
- Historisch toonde de maandkalender alleen de afspraken van de gekozen dag [bron: MacStories 2012].

---

## 3. Calendars by Readdle ("Calendars: Planner & Organizer"), versie 5.41.x

Bronnen: [readdle.com/calendars](https://readdle.com/calendars), [App Store](https://apps.apple.com/us/app/calendars-planner-organizer/id608834326) (4,7★ uit circa 123K beoordelingen), [iMore-review](https://www.imore.com/calendars-readdle-iphone-and-ipad-review) (oud; de opbouw kan gewijzigd zijn, onzeker).

### Weergaven
- **Dag, week en maand** [bron: App Store]. Readdle noemt een volledige maand op de iPhone: "zoom in to see a single day" [bron: readdle.com].
- **Week (portret):** "each scheduled event is represented by a colored square with the time and title". Sleep je een afspraak voorbij de schermrand, dan gaat ze naar de volgende week, zoals apps tussen beginschermpagina's [bron: iMore]. Recensenten noemen de week "a standout" [bron: iMore].
- **Maand:** in plaats van blokken worden afspraken per dag in de agendakleur onder elkaar vermeld [bron: iMore]. Swipen door de maand was "glitchy" [bron: iMore, oud].
- Afspraken en taken staan in één weekoverzicht [bron: readdle.com].
- Exacte afmetingen en de huidige werkbalkopbouw zijn niet in recente bronnen gevonden [onzeker]. De werkbalk heeft een vergelijkbare opbouw als Apple, met een +-knop [waarneming, onzeker].

### Snelheid en beheer
- Natuurlijke-taalinvoer voor afspraken en taken [bron: App Store; readdle.com].
- **Verslepen** in dag, week en maand na lang drukken [bron: Readdle-beschrijving via zoekresultaat; App Store "reschedule plans with a simple drag and drop"].
- "Magic Input": afspraken uit screenshots en foto's (vroege toegang) [bron: readdle.com].
- Agenda's delen, genodigden, videolinks en widgets [bron: readdle.com].

### Beter dan Apple
- Een weekweergave in portret, met titels [bron: iMore].
- Verslepen in de **maand**weergave [bron: Readdle].
- Taken en afspraken in één overzicht [bron: readdle.com].

### Slechter dan Apple
- Er wordt flink geduwd richting abonnement, met extra's zoals een habit-tracker en een productiviteitscursus. Dat zijn **onrustige extra's** buiten de kern van een agenda [bron: readdle.com].
- Prijsfragmentatie (PRO $3,99 per maand of $19,99 per jaar, losse aankopen) [bron: App Store].
- Reviewmeldingen over herinneringen op de verkeerde datum [bron: App Store-reviews; anekdotisch].

---

## 4. Timepage (Moleskine Studio / Bonobo), versie 5.2.x

Bronnen: [App Store](https://apps.apple.com/us/app/timepage/id989178902) (4,6★ uit circa 16K beoordelingen), [MacStories-review](https://www.macstories.net/reviews/timepage-a-beautiful-and-clever-calendar-app/) (oudere versie), [Paste 2015](https://pastemagazine.com/articles/2015/07/moleskine-timepage-ios-app-review-digital-paper.html), [Macworld](https://www.macworld.com/article/228375/moleskine-timepage-review-a-true-day-planner-for-the-digital-age.html), [TechRadar](https://www.techradar.com/reviews/timepage-calendar-app).

### Schermopbouw
1. **Tijdlijn (hoofdscherm):** een verticale, **doorlopende lijst van dagen**. Elke dag is een rij met links de datum en daarnaast de afspraken. Vandaag is links gemarkeerd, gevolgd door de volgende dagen; je scrollt eindeloos terug en vooruit [bron: MacStories]. Paste: "één doorlopend scherm, geen traditioneel raster" [bron: Paste]. Ben je ver weggescrold, dan verschijnt bovenin of onderin een pijl terug naar vandaag [bron: MacStories].
2. **Maand:** een traditioneel raster met de afspraken eronder. **Month Heatmap:** dagen kleuren donkerder naarmate ze drukker zijn. Veeg tussen agenda's om per agenda te zien [bron: MacStories; App Store "a heatmap showing at a glance when you're busy or free"]. Knijpen vergroot de dagen [bron: App Store].
3. **Week:** een uurraster of een rasterlay-out, met slepen om tijden in te stellen [bron: App Store].
4. **Dag:** uur- of kaartlay-out, hele-dagafspraken in een raster. Weer en temperatuur per uur zijn beschikbaar door lang te drukken of een vinger over de grafiek te schuiven [bron: App Store; MacStories].
5. **Jaar:** tik op het jaar [bron: App Store].

### Snelheid
- **Omlaag vegen en beginnen te typen** maakt een afspraak, met natuurlijke taal ("Lunch at 1pm to 3pm") en suggesties voor personen en plaatsen [bron: App Store]. Dat is **circa 1 gebaar en 1 tik plus typen** [inschatting]. Nederlandse taalherkenning is niet bevestigd [onzeker].
- Standaardduur 1 uur, aanpasbaar via een tik op de tijd [bron: MacStories].

### Beter dan Apple
- De **doorlopende lijst** toont ook de komende dagen zonder van weergave te wisselen [bron: MacStories; Paste].
- Een **maand-heatmap**: druk en vrij in één oogopslag [bron: App Store; MacStories].
- Weer en reistijd per afspraak [bron: App Store].
- Een zeer rustige, typografische vormgeving: "no direct competitors in interface design" [bron: TechRadar].

### Slechter dan Apple
- Een abonnement; na afloop alleen lezen [bron: App Store].
- Herhalingen verwijderen kan alleen voor "deze" of "alle", niet voor "toekomstige" [bron: App Store-review].
- Geen "zoek een vrij moment en verplaats ernaartoe" [bron: App Store-review 2022].
- Meldingen werden onbetrouwbaar genoemd [bron: Macworld, oud].
- Veel verborgen gebaren; de functieset kan overweldigen [bron: MacStories].

---

## 5. Calendar 366 · Events & Tasks (iPhone; "Calendar 366 II" = Mac)

Bronnen: [App Store (nieuw, 4.3.2)](https://apps.apple.com/us/app/id6502818600) (3,6★ uit 56 beoordelingen; de lage score komt grotendeels door de betaalde overstap naar v3), [oude listing](https://apps.apple.com/gb/app/calendar-366/id1265892516), [Product Hunt](https://www.producthunt.com/p/calendar-366-plus/calendar-366).

### Weergaven
- "13 different views with options", waaronder **Jaar, Maand, Agenda, Maand | Lijst, Week, Week | Lijst en Dag** [bron: App Store].
- **Week met 3 tot 14 dagen**, plus 2-daags, en een verticale maand of mini-maand [bron: App Store, releasenotes].
- Een **heatmapkleur** is instelbaar (6 opties) [bron: App Store, releasenotes]. Uit de bronnen blijkt niet in welke weergave(n) de heatmap verschijnt (vermoedelijk jaar en mini-maand) [onzeker].
- De gesplitste **Maand | Lijst** wordt in reviews geprezen: "the list view in month, week, OR day mode" en de maand- en weekweergave zijn "an improvement on apples calendar app" [bron: App Store-reviews oude listing].
- Exacte schermopbouw en afmetingen zijn niet in tekstbronnen beschreven; bekijk de App Store-screenshots [onzeker].

### Snelheid en beheer
- Natuurlijke taal ("Coffee with Morgan Friday 3 pm"), met **#Categorie** in de titel [bron: App Store]. Een reviewer noemt een leercurve [bron: zoekresultaat App Store-review].
- 20 widgets, 6 voor het toegangsscherm, Apple Watch [bron: App Store].
- Familie-aankoop mogelijk (eenmalig of als abonnement) [bron: App Store].

### Beter dan Apple
- Weekweergave in portret met een **instelbaar aantal dagen** [bron: App Store].
- Een gesplitst **raster + lijst** voor maand én week [bron: App Store-reviews].
- Natuurlijke taal met categorie-tags [bron: App Store].

### Slechter dan Apple
- Veel opties en weergaven, dus meer keuzestress en minder rust.
- Weinig onafhankelijke recensies; de meeste kenmerken komen uit de eigen App Store-tekst van de ontwikkelaar.
- Een betaalde herstart (v3 als nieuwe app) leidde tot ontevredenheid [bron: App Store-reviews].

---

## Vergelijkingstabel (5 apps × 8 criteria)

Score 1–5 (5 = best voor dit criterium), op basis van de bronnen hierboven en een eigen inschatting. Kernwoorden achter de score.

| Criterium | Apple Agenda | Fantastical | Calendars (Readdle) | Timepage | Calendar 366 |
|---|---|---|---|---|---|
| 1. Maand | 4: 3 dichtheden + knijpen, lijstmodus | 3: stippen in uittrekmaand; volledige maand apart | 3: titels per dag | 4: heatmap + lijst eronder | 4: maand, maand+lijst, heatmapkleur |
| 2. Week | 2: alleen liggend, of Meerdaags | 5: portretweek + DayTicker | 4: portretweek met titels, slepen over weekgrens | 3: uur- of rasterweek | 5: 2–14 dagen, week+lijst |
| 3. Dag | 4: raster, hele-dag bovenaan, rode nu-lijn | 4: raster + lijst | 3: standaard | 4: uur- of kaartlay-out, weer | 3: standaard (onzeker) |
| 4. Leesbaarheid | 4: Dynamic Type, systeemkleuren; titels afgekapt in maand | 3: kleine pilletjes zonder tekst | 3: drukke maand | 4: typografisch, maar kleurthema's | 3: veel thema's (onzeker) |
| 5. Navigatie | 4: jaar→maand→dag, Vandaag (27.3: met datum) | 3: krachtig, maar gebaren verborgen | 3: standaard | 3: doorlopend scrollen, pijl naar vandaag, gebaren | 3: veel weergaven, veel keuze |
| 6. Snelheid maken | 3: circa 5–7 tikken; AI-titel (NL onzeker) | 5: zin + 2 tikken (geen NL) | 4: natuurlijke taal | 4: omlaag vegen + typen | 4: natuurlijke taal + #tags |
| 7. Afspraakbeheer | 4: slepen in dag/week, iOS 27 nieuw detailscherm | 5: slepen in dag/week/maand, sets | 4: slepen ook in maand | 3: herhalingen verwijderen beperkt | 4: (onzeker) |
| 8. Visuele rust | 5: weinig elementen, systeemstijl | 3: dicht | 2: veel extra's | 5: zeer rustig | 2: veel opties |

---

## Beste aantoonbare verbeteringen op Apple Agenda (max. 8)

| # | Verbetering | Bron | Rust of drukte? |
|---|---|---|---|
| 1 | **Weekweergave in portret** (7 dagen, of instelbaar 3–7), naast Apple's dag- en maandweergave | [Flexibits help](https://www.flexibits.com/fantastical-ios/help/calendar-views); [Calendar 366](https://apps.apple.com/us/app/id6502818600); [iMore/Readdle](https://www.imore.com/calendars-readdle-iphone-and-ipad-review) | **Rust**, mits er per afspraak alleen een kleurblok met een korte titel staat. Drukte bij 7 smalle kolommen met lange titels. |
| 2 | **Raster + lijst in één scherm**: maand of week bovenin, de afspraken van de gekozen dag of komende dagen eronder (Apple's Lijst-modus als standaard, uitgebreid naar de week) | [Calendar 366-reviews](https://apps.apple.com/gb/app/calendar-366/id1265892516); [MacRumors (Apple Lijst)](https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/) | **Rust**: titels hoeven niet in kleine cellen. |
| 3 | **Heatmap-dichtheid** in de maand (één tint per dag, donkerder = drukker) als alternatief voor stippen of balkjes | [Timepage App Store](https://apps.apple.com/us/app/timepage/id989178902); [MacStories](https://www.macstories.net/reviews/timepage-a-beautiful-and-clever-calendar-app/); [Fantastical jaar](https://www.flexibits.com/fantastical-ios/help/calendar-views) | **Rust**, maar het botst met kleur per persoon: een heatmap toont *hoe druk*, niet *wie*. Alleen als optionele modus. |
| 4 | **Natuurlijke-taalinvoer met live voorbeeld** (herkende delen lichten op en vullen de velden) | [MacStories Fantastical](https://www.macstories.net/reviews/fantastical-for-iphone-review/); [App Store Fantastical](https://apps.apple.com/us/app/fantastical-calendar/id718043190) | **Rust**: één veld in plaats van een formulier. Voorwaarde: een Nederlandse parser (geen van de onderzochte apps ondersteunt Nederlands aantoonbaar). |
| 5 | **Filtersets met één tik** (bijvoorbeeld "alleen kinderen", "alleen ik") | [Fantastical App Store, Calendar Sets](https://apps.apple.com/us/app/fantastical-calendar/id718043190) | **Rust**: minder op het scherm wanneer dat gewenst is. |
| 6 | **Doorlopende dagenlijst** ("komende dagen", lege dagen optioneel verborgen) als startscherm | [Timepage/MacStories](https://www.macstories.net/reviews/timepage-a-beautiful-and-clever-calendar-app/); [Fantastical Settings](https://flexibits.com/fantastical-ios/help/settings) | **Rust** bij weinig afspraken; bij veel afspraken moet je lang scrollen. |
| 7 | **"Vandaag"-knop met de echte datum** en **+ / zoeken onderaan** binnen duimbereik | [9to5Mac iOS 27.3](https://9to5mac.com/2026/11/16/ios-27-3-gives-apples-calendar-app-new-design-updates/) (Apple zelf) | **Rust**: geen extra elementen, wel beter bereikbaar. |
| 8 | **Verslepen over de weekgrens** en in de maandweergave | [iMore/Readdle](https://www.imore.com/calendars-readdle-iphone-and-ipad-review); [Flexibits help](https://www.flexibits.com/fantastical-ios/help/calendar-views) | Neutraal: verborgen gebaar, geen visuele last. Lage prioriteit op een kleine telefoon (risico op per ongeluk verslepen). |

Bewust **niet** opgenomen, omdat ze drukte toevoegen zonder aantoonbaar voordeel voor een gezin: weer per uur, habit- of moodtrackers, AI-assistent, 13 weergaven en kwartaalweergave.

---

## Beoordeling: alternatieve indeling versus Apple Agenda voor "wie doet wat wanneer"

**Doel:** een gezin wil in één oogopslag zien **wie** (persoon), **wat** (titel) en **wanneer** (dag/tijd).

- **Timepage-achtige doorlopende lijst.** Sterk op *wat* en *wanneer* voor de komende dagen, en zeer rustig. Zwak op *wie* als dat alleen met kleur gebeurt, en geen weekoverzicht in één scherm. *Voordeel boven Apple:* matig. Het is in feite Apple's Lijst-modus met betere typografie en doorlopend scrollen.
- **Fantastical DayTicker.** Combineert een dagenstrook (wanneer, ruwweg hoe druk) met een lijst eronder (wat). De pilletjes zijn alleen kleur zonder tekst, dus voor *wie* volledig afhankelijk van kleur, wat tegen de HIG ingaat (kleur niet als enige drager). *Voordeel:* klein; vooral een gimmick voor dichtheid.
- **366 / Timepage heatmap-maand.** Toont *hoe druk*, maar verliest juist *wie* en *wat*. *Voordeel:* geen; hooguit een optionele modus.
- **Portretweek met raster + lijst** (Readdle/366/Fantastical). Dit is het enige alternatief met een **duidelijk** voordeel: Apple biedt in portret geen week. Een gezin plant per week. Zeven kolommen met een korte titel en een persoonsmarkering (kleur plus initiaal of avatar, dus niet alleen kleur) beantwoordt wie, wat en wanneer in één scherm.

**Conclusie.** Houd Apple Agenda's opbouw aan:
- maand met Compact, Gestapeld, Details en Lijst plus knijpen;
- dag met een tijdraster, hele-dagstrook en rode nu-lijn;
- werkbalk onderaan met Vandaag (inclusief datum), + en zoeken.

Voeg **alleen een portretweek** toe (verbetering 1, eventueel gecombineerd met 2), plus een persoonsmarkering die niet alleen op kleur leunt. Volledige alternatieve indelingen (Timepage-lijst, DayTicker, heatmap) bieden geen duidelijk voordeel boven Apple voor deze gezinsvraag en kosten herkenbaarheid. Natuurlijke-taalinvoer is waardevol, maar alleen als er een betrouwbare Nederlandse parser is; dat is bij geen van de onderzochte apps aangetoond.

## Open punten (verificatie op toestel aanbevolen)
1. De exacte maten van het Apple-maandraster en de dagweergave (rijhoogte, lettergrootte titels in Details-modus).
2. Het aantal dagen in Apple's Meerdaags-weergave.
3. Of het Apple Intelligence-titelveld in Agenda Nederlandse zinnen herkent.
4. De huidige opbouw van de Readdle-maand en -week (de bronnen zijn oud).
5. Waar Calendar 366 de heatmap toont; het aantal tegels in de DayTicker van Fantastical 4.x.
6. De definitieve iOS 27.3-werkbalk (nu bèta).
