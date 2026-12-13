# Thuisplanner vanuit andere iPhone-apps: architectuuradvies (TP-06, onderzoeksdeel TP-05)

- **Status:** ✅ advies overgenomen door de producteigenaar op 13 december 2026 (B-x1 t/m B-x8, met PoC-I1 in de eerste
  TestFlight-build in januari 2027; zie §13). **Er is niets gebouwd, geïnstalleerd of aangevraagd.** Er zijn geen accounts aangemaakt en geen kosten
  gemaakt. De architectuur is niet gewijzigd.
- **Centrale vraag:** hoe wordt Thuisplanner net zo makkelijk vanuit andere iPhone-apps te gebruiken als Apple Agenda,
  zonder dat je eerst Thuisplanner opent?
- **Gelezen:** `PRODUCT_PRINCIPLES.md`, `docs/productkompas-beslissingen.md` (besluiten 1, 5, 13, 16, 17, 18 en 20),
  `docs/roadmap.md` ("Agendakoppelingen en hybride app", "Planning publieke lancering", fase 3),
  `docs/thuisplanner-agenda-koppelingen-onderzoek.md`, `docs/thuisplanner-snelinvoer.md`,
  `docs/thuisplanner-ai-kwaliteitsproef.md` en de code van `thuisplanner/app` (`lib/zin.ts`, `lib/intentie.ts`,
  `public/manifest.webmanifest`, `pwa/`).
- **Eerder onderzoek, hier niet overgedaan:** de notities in de notitiemap van de regie (`agenda-integratie-advies.md`,
  `agenda-tweerichting-advies.md`, `iphone-app-eventkit-voorstel.md`, `app-architectuur-en-agendakoppelingen.md`). De
  in de opdracht genoemde bestanden `docs/thuisplanner-agenda-integratie-advies.md` en
  `docs/thuisplanner-agenda-tweerichting-advies.md` staan niet in de repository; hun inhoud staat in die notities. Waar
  dit advies EventKit, achtergrondsync, App Review, de bouw zonder Mac en de kosten van de schil noemt, bouwt het daarop
  voort.

---

## 0. Advies in het kort

1. **Thuisplanner kan de agenda-functie van Apple Mail niet vervangen.** "Zet in agenda" in Mail, Berichten en Safari
   gaat altijd naar Apple Agenda. iOS heeft geen instelbare standaard-agenda-app. Die route wordt toch een
   Thuisplanner-route, en wel via de **tweerichtingssync die al besloten is** (S5): wat in Apple Agenda landt, komt
   vanzelf in Thuisplanner. Daarvoor is geen extra werk nodig, alleen de koppeling die al op de roadmap staat.
2. **Zonder native code kan een PWA op iOS niet in het deelmenu staan.** Safari ondersteunt de Web Share Target-API niet
   (ook niet in iOS 26). Widgets, Siri, Opdrachten-acties en het deelmenu vragen allemaal een app uit de App Store of
   TestFlight.
3. **Advies: geen nieuwe architectuur, maar dunne native ingangen in de hybride app die al besloten is (Capacitor,
   roadmapspoor S2), rond één slimme inbox op de server.** De React-app en Supabase blijven de kern. Erbij komen alleen
   kleine Swift-onderdelen die iOS daarvoor eist:
   - een **deelextensie** "Thuisplanner" in het deelmenu: voor WhatsApp, Safari, Foto's, schermafbeeldingen, bijlagen,
     `.ics`-bestanden en geselecteerde tekst uit Mail, Outlook en Gmail;
   - **App Intents**: "Zet in Thuisplanner" via Siri, Opdrachten, de Actieknop en het Bedieningspaneel;
   - later een **widget** (Overzicht en snel toevoegen).
4. **Eén route werkt al zonder app: mail doorsturen naar een eigen inboxadres** (bijvoorbeeld
   `inbox.mijnthuisplanner.nl`). Dat werkt vanuit Apple Mail, Outlook en Gmail, ook op de laptop, en ook nu de app nog
   een PWA is. Een schoolbrief of de bevestiging van een sportclub stuur je door. De voorstellen staan daarna klaar in
   Thuisplanner.
5. **De slimme inbox (TP-05) is de gedeelde kern achter alle ingangen.** Een bron (een tekst, link, foto, pdf, `.ics`
   of mail) levert nul, één of meer voorstellen op: een afspraak, taak, boodschap, notitie, vakantie, evenement of
   document. **De gebruiker controleert altijd zelf voordat iets wordt opgeslagen.** De herkenning gaat in lagen. Eerst
   vaste regels (de bestaande `zin.ts`, een `.ics`-lezer, datumherkenning) en tekstherkenning op het toestel. AI pas na
   de gates van besluit 13 en 17.
6. **Proof of concept (PoC-I1, ±5–7 werkdagen plus een week gebruik):** een deelextensie in dezelfde TestFlight-build
   als S2, zonder backend en zonder migratie. Die meet per app wat iOS echt doorgeeft en hoe goed Nederlandse datums en
   tekst op het toestel worden herkend.
7. **Kosten:** geen nieuwe vaste kosten. Het Apple Developer Program (€99 per jaar) staat al in S0, en de cloud-build
   valt binnen de 25 uur per maand van Xcode Cloud. Cloudflare Email Routing is gratis. Een AI-dienst komt pas na een
   eigen akkoord met een kostenplafond (besluit 13).
8. **Planning:** dit mag het kritieke pad van de agendakoppelingen (lancering begin juni 2027) niet vertragen. De PoC
   past in S2 (januari 2027). De inbox zelf is een eigen spoor dat de producteigenaar inplant (zie §11).

---

## 1. Botsingen en spanningen met eerdere besluiten (eerst gemeld)

| # | Onderwerp | Waar | Gevolg voor dit advies |
| --- | --- | --- | --- |
| I1 | **AI pas na kwaliteitsproef, AVG-beoordeling, opt-in en kostenplafond** | besluit 13 (gate gesplitst door 18), besluit 17 | De inbox start **zonder externe AI**: vaste regels en herkenning op het toestel. Een schoolbrief die drie afspraken en twee taken bevat, wordt pas goed herkend met de AI-laag. Tot die gate gehaald is, wordt dat "één voorstel plus de bron om zelf aan te vullen" |
| I2 | **Documenten en Storage** | besluit 17, gate "Spullen en documenten" | Een gedeelde pdf als *document* bewaren valt onder die gate. Een bron tijdelijk bewaren voor herkenning is een nieuwe opslagvorm. Ook die vraagt een eigen akkoord en gate 9 voor het domein "inbox" |
| I3 | **"Notitie" en "evenement" als soort** | `lib/types.ts`; PR #103 (evenementen, nog niet gemerged) | Een losse notitie bestaat nog niet als soort. Evenementen staan achter `VITE_EVENEMENTEN`. De inbox stelt alleen soorten voor die bestaan. Een notitie wordt tot een besluit daarover een notitie bij een afspraak of taak, of "Nog uitzoeken" (fase 3.4) |
| I4 | **Fase 3 van de roadmap** (3.2 lijst acties met relaties, 3.3 voorstelvenster, 3.4 Nog uitzoeken) | roadmap fase 3 | De inbox is in feite 3.3 + 3.4 met een nieuwe bron. Advies: de inbox gebruikt hetzelfde voorstelcontract als de +, en geen tweede invoersysteem. De navigatiegate (3.1) geldt niet, want er komt geen hoofdmodule bij. De inbox staat achter de + en op het Overzicht alleen als er iets klaarstaat |
| I5 | **Kritiek pad naar de lancering** (scenario 2, 5 sessies) | roadmap "Planning publieke lancering" | Een extra spoor kost reviewcapaciteit (B-l6). Advies: PoC in S2, de inbox pas inplannen na een besluit van de producteigenaar (B-x6) |
| I6 | **Ontwikkelen op Windows, zonder Mac** | eerdere notitie N8 | Elke Swift-wijziging = cloud-build + TestFlight + een handeling van Bas. Het advies houdt de Swift-onderdelen daarom klein en verplaatst zo veel mogelijk logica naar TypeScript (server of webview) |
| I7 | **Principe 6 en besluit 20** (meldingen) | Productkompas, besluit 20 | "Er staan voorstellen klaar" is een nieuwe meldingssoort. Standaard **uit**. Alleen een rustige regel op het Overzicht, nooit titels op het vergrendelscherm |
| I8 | **Geen opgeslagen tokens** (werkafspraak) en "Privacy volgt de situatie" | geheugen van de eigenaar, Productkompas | De deelextensie gebruikt dezelfde inlog als de app (gedeelde Keychain). Er komt geen persoonlijke API-sleutel in een Opdracht. De Opdracht-met-sleutel-route wordt daarom afgeraden (§7, optie A2) |
| I9 | **DNS-wijziging voor het inboxadres** | `docs/thuisplanner-dns-overstap.md` (MX van de apex naar TransIP) | Een subdomein met eigen MX laat de bestaande mail ongemoeid. Het is wel een DNS-wijziging en vraagt een eigen akkoord |

Er zijn geen botsingen met `PRODUCT_PRINCIPLES.md` zelf. Het advies volgt principe 1 (het schoolbriefvoorbeeld), 3,
5 en 6 en de regel "Integreren vóór nabouwen".

---

## 2. Wat "net zo makkelijk als Apple Agenda" betekent

Apple Agenda is makkelijk omdat het **ingebouwd** is. Je kiest het niet, het staat er al:

- datums in Mail, Berichten en Safari zijn onderstreept ("datadetectors"), met **Zet in agenda**;
- `.ics`-bijlagen en uitnodigingen openen direct in Agenda;
- in iOS 26 herkent Visuele intelligentie een afspraak op een schermafbeelding en biedt **Voeg toe aan agenda** aan;
- Siri: "Zet morgen om drie uur tandarts in mijn agenda".

Een app van derden krijgt **geen van deze ingebouwde plekken**. Wat Apple wel aanbiedt:

| Plek | Wat een app daar kan | Vereist |
| --- | --- | --- |
| Het **deelmenu** (Deel → Thuisplanner) | Tekst, links, afbeeldingen, pdf's, `.ics` en andere bestanden ontvangen, en een eigen klein venster tonen | Deelextensie (Swift), in een app uit TestFlight of de App Store |
| **Siri, Opdrachten, Actieknop, Bedieningspaneel, Spotlight** | Een actie "Zet in Thuisplanner" met een tekstvraag, zonder de app te openen | App Intents (Swift) |
| **Widgets** (beginscherm, vergrendelscherm, StandBy) | Informatie tonen en knoppen die een actie starten | WidgetKit-extensie (Swift) |
| **Meldingen** | Een melding met knoppen ("Bekijk", "Later") | Web-push (PWA, al in de bèta) of APNs (hybride app) |
| **Apple Agenda zelf** | Via de agendasync komt alles uit Apple Agenda in Thuisplanner | Al besloten (S1–S5) |
| **Mail doorsturen** | Een eigen adres dat mail ontvangt en verwerkt | Alleen de server, geen app |

Het doel wordt dus: **vanuit elke app hoogstens twee tikken (Deel → Thuisplanner) of één keer doorsturen, en
Thuisplanner doet de rest.**

---

## 3. Per bron: wat iOS toelaat

Legenda: ✅ werkt goed · ⚠️ werkt met beperkingen · ❌ kan niet. "PWA" is de huidige app; "Hybride" is de
Capacitor-app met een deelextensie.

| Bron | Wat de gebruiker doet | PWA nu | Hybride + deelextensie | Opmerkingen |
| --- | --- | --- | --- | --- |
| **Apple Mail: datum in de mail** | Tik op de onderstreepte datum → Zet in agenda | ⚠️ via Apple Agenda, zodra de sync live is | ⚠️ idem | Gaat altijd naar Apple Agenda; niet te vervangen |
| **Apple Mail: hele mail** | Doorsturen naar het inboxadres | ✅ (met de inbox) | ✅ | Apple Mail geeft een **hele mail niet door aan het deelmenu**. "Afdrukken → Deel" (als pdf) bestaat, maar is in iOS 26 onbetrouwbaar (de deelknop ontbreekt soms) |
| **Apple Mail: stuk tekst** | Tekst selecteren → Deel → Thuisplanner | ❌ | ✅ | Werkt in alle apps met tekstselectie |
| **Apple Mail: bijlage** (pdf, `.ics`, foto) | Bijlage openen → Deel → Thuisplanner | ❌ | ✅ | Een `.ics` opent standaard in Agenda; via Deel komt hij bij ons |
| **Outlook (iOS)** | Doorsturen; of bijlage/tekst → Deel | ✅ doorsturen | ✅ | Outlook geeft een mail zelf niet aan het deelmenu. "Toevoegen aan agenda" gaat naar de Outlook-agenda, en via de Graph-koppeling alsnog naar Thuisplanner |
| **Gmail (iOS)** | Doorsturen; of bijlage/tekst → Deel | ✅ doorsturen | ✅ | Idem; Google Agenda via de Google-koppeling |
| **WhatsApp** | Bericht ingedrukt houden → Doorsturen → deelknop → Thuisplanner; foto's en documenten via Deel | ❌ | ✅ | WhatsApp geeft tekst, foto's en documenten door; een hele chat alleen als export (zip), niet zinvol |
| **Safari** | Deel → Thuisplanner | ❌ | ✅ | Link en titel; met een kleine JavaScript-voorbewerking ook de geselecteerde tekst of de paginatekst (een evenementpagina, een schoolsite) |
| **Foto's** | Foto → Deel → Thuisplanner | ⚠️ alleen via de app zelf (bestand kiezen) | ✅ | Een foto van een brief of poster; tekstherkenning op het toestel |
| **Schermafbeelding** | Na het maken: miniatuur → Deel → Thuisplanner | ❌ | ✅ | De meest algemene route: alles wat op het scherm staat, ook uit apps zonder deelfunctie (schoolapps, sportapps) |
| **Uitnodiging (`.ics`) of agenda-uitnodiging in Mail** | Bijlage → Deel; of de uitnodiging accepteren in Apple Agenda | ⚠️ via de sync | ✅ | `.ics` is de meest betrouwbare bron: exacte datums, tijdzones, herhaling en een UID (zo geen dubbelingen) |
| **Bestanden** | Deel → Thuisplanner | ⚠️ via de app | ✅ | Pdf's met een tekstlaag zijn zonder AI te lezen (besluit 17) |
| **Siri / Opdrachten** | "Zet in Thuisplanner: zwemles Loïs donderdag vier uur" | ❌ | ✅ | De zin gaat door dezelfde herkenning als de + |
| **Visuele intelligentie** (iOS 26) | Schermafbeelding → Visuele intelligentie | ❌ | ⚠️ | Apps kunnen er alleen **zoekresultaten** aan leveren (`IntentValueQuery`), geen import. "Voeg toe aan agenda" gaat naar Apple Agenda. Alleen op toestellen met Apple Intelligence. Niet op bouwen |

**Conclusie per bron:** met een deelextensie plus doorsturen per mail is **elke genoemde bron gedekt**. Een hele mail
gaat via doorsturen, de rest via het deelmenu. Zonder native app werkt nu alleen doorsturen per mail.

---

## 4. De systeemroutes in detail

### 4.1 Deelextensie (Share Extension)

- **Wat het is:** een klein, apart programma in de app-bundel. iOS start het als iemand "Thuisplanner" kiest in het
  deelmenu, en toont het als een venster over de andere app. **De gebruiker verlaat WhatsApp of Safari niet.**
- **Beperkingen** (bepalend voor het ontwerp):
  - **Geheugen** ±120 MB. Een volledige webview met de React-app past krap en is af te raden; een klein SwiftUI-venster
    past ruim.
  - **De app openen vanuit de extensie wordt door Apple niet ondersteund.** De bekende omweg (via de "responder chain")
    is sinds iOS 18 onbetrouwbaar, en Apple-engineers raden hem af. **Het ontwerp mag er niet van afhangen.** De
    extensie doet zelf het werk, of zet het in een wachtrij die de app later oppakt.
  - Gedeelde opslag met de app via een **App Group**, en een gedeelde inlog via een **Keychain-toegangsgroep**.
- **Capacitor:** er is geen officiële plug-in. `@capgo/capacitor-share-target` (v8, onderhouden) en Capawesome Share
  Target leveren de koppeling tussen de extensie en de webapp. In beide gevallen maak je de extensie zelf in Xcode. Voor
  ons is een **eigen, kleine Swift-extensie** (±400–800 regels) met een App Group de beste keuze: geen afhankelijkheid
  van één onderhouder, en precies wat nodig is.
- **Twee ontwerpen:**
  - **(a) Dun:** de extensie bewaart de bron en stuurt die naar de inbox. Daarna toont ze "In Thuisplanner gezet, je
    vindt de voorstellen in de app". Weinig Swift, robuust, en ook offline (wachtrij).
  - **(b) Met controle in het venster:** de extensie toont de voorstellen ("Afspraak · do 19 dec 16:00 · Zwemles") met
    een vinkje per voorstel en **Bewaar**. Dit is "zonder Thuisplanner te openen" in de echte zin. Er is meer Swift, en
    de herkenning moet binnen een paar seconden klaar zijn.
  - **Advies:** begin met (a) en voeg (b) toe voor de eenvoudige gevallen: één afspraak uit een `.ics`, of één duidelijke
    datum. Twijfel of meerdere voorstellen → "Bekijk later in Thuisplanner".

### 4.2 Siri, App Intents en Opdrachten

- Met **App Intents** (Swift) krijgt Thuisplanner een actie "Zet in Thuisplanner" met een tekstparameter, en
  eventueel "Wat staat er vandaag?". Zonder dat de gebruiker iets instelt, is de actie te gebruiken via:
  - Siri ("Zet in Thuisplanner"), in het Nederlands;
  - Spotlight;
  - de app Opdrachten (ook in eigen automatiseringen);
  - de **Actieknop** (iPhone 15 Pro en later);
  - het **Bedieningspaneel** en het vergrendelscherm (bedieningselementen sinds iOS 18).
- De actie kan de tekst vragen, de herkenning uitvoeren (zie §6) en het voorstel in het Siri-venster bevestigen, zonder
  de app te openen.
- Capacitor: `@capgo/capacitor-app-intents` bestaat, maar de zinnen voor Siri zijn vaste Swift-code. Advies: de
  intents zelf in Swift (klein), met dezelfde herkenning als de deelextensie.
- **Apple Intelligence** (Nederlands sinds iOS 26.1, alleen op iPhone 15 Pro en later) kan App Intents slimmer
  aanroepen. Het is een bonus, geen voorwaarde.

### 4.3 Directe herkenning van afspraken

| Techniek | Waar | Wat het kan | Beoordeling |
| --- | --- | --- | --- |
| `.ics` lezen (VEVENT, RRULE, UID) | server (TypeScript) | Exact: datum, tijd, tijdzone, herhaling, plek. De UID voorkomt dubbelingen | ✅ eerste prioriteit |
| `zin.ts` (bestaand) | webview én server (dezelfde TypeScript, ook in een Supabase Edge Function op Deno) | Nederlandse datums, tijden, wie, plek, herhaling, privé, boodschappen | ✅ hergebruik; werkt per zin, niet op een hele brief |
| `NSDataDetector` (Apple) | toestel | Datums en tijden in tekst; dezelfde techniek als de onderstreping in Mail | ⚠️ goed voor één datum; de kwaliteit voor Nederlands te meten in de PoC |
| Vision-tekstherkenning (OCR) | toestel | Tekst uit foto's en schermafbeeldingen, zonder netwerk | ⚠️ Nederlands staat niet expliciet in Apple's oude talenlijst. Latijns schrift werkt in de praktijk, maar dat moet de PoC meten |
| Foundation Models (Apple, op het toestel) | toestel, iOS 26, Apple Intelligence aan | Een klein taalmodel dat gratis en privé gestructureerde voorstellen kan maken | ⚠️ alleen nieuwere iPhones, en alleen als Apple Intelligence aanstaat. Geen basis, wel een privacyvriendelijke optie om in de AI-proef mee te nemen |
| Externe AI | server | Een hele schoolbrief → meerdere voorstellen met relaties | ⛔ pas na de gate van besluit 13/17 |

### 4.4 EventKit en Apple Agenda

- EventKit is al gekozen als Apple-adapter van de agendasync (roadmap S1/S5), met volledige agendatoegang. Dat dekt de
  route "Zet in agenda" uit Mail: die afspraak komt via Apple Agenda in Thuisplanner.
- **Kanttekening (uit de eerdere EventKit-notitie):** op de achtergrond garandeert iOS niets. Een afspraak die via
  "Zet in agenda" in Apple Agenda komt, staat in Thuisplanner **bij het openen van de app, en anders meestal binnen
  enkele uren**. Een directe deel- of doorstuurroute is sneller en zekerder. Daarom zijn beide nodig.
- Voor de inbox zelf is **geen extra agendarecht** nodig. Alleen schrijven ("zet ook in mijn Apple Agenda") hoort bij de
  sync, niet bij de inbox.

### 4.5 Widgets, vergrendelscherm en pushmeldingen

- **Widget** (WidgetKit, Swift): "Vandaag" (de eerstvolgende afspraak, open taken) en een knop **+** die de app op de
  + opent. Een widget kan geen tekst intypen. Voor typen of spreken is de App Intent bedoeld (Bedieningspaneel en
  Actieknop).
  - De gegevens voor de widget komen uit de App Group: de app schrijft een kleine momentopname. Er staan nooit details
    van privé-afspraken van anderen in ("Bezet", besluit 19/20).
- **Vergrendelscherm:** een widget op het vergrendelscherm toont standaard **geen titels**, net als de meldingen
  (besluit 20, aanvulling 3 december). Titels alleen na een eigen keuze.
- **Pushmeldingen:** web-push loopt al voor de PWA. APNs komt met de schil (±februari 2027, roadmap). Voor de inbox:
  - de soort "Er staan voorstellen klaar" is standaard **uit**;
  - een rustige regel op het Overzicht is genoeg (principe 6);
  - een melding met de knoppen **Bekijk** en **Later** kan als iemand die soort zelf aanzet.

---

## 5. Beperkingen van de huidige PWA

| Onderwerp | PWA op iOS | Gevolg |
| --- | --- | --- |
| In het deelmenu staan | ❌ Web Share Target wordt niet ondersteund (WebKit-bug 194593 staat sinds 2019 open; caniuse: niet in iOS t/m 26.5) | De grootste beperking voor deze vraag |
| Siri, Opdrachten-acties, Spotlight | ❌ | Alleen via een zelfgemaakte Opdracht met een web-aanroep (§7, A2) |
| Widgets, Bedieningspaneel, Actieknop | ❌ | – |
| Bestanden ontvangen ("Open in") | ❌ | Alleen kiezen vanuit de app (`<input type=file>`) |
| Links openen in de geïnstalleerde PWA | ❌ links openen in Safari, niet in de beginscherm-app | Een link uit een Opdracht of mail komt niet in de app terecht |
| Pushmeldingen | ✅ sinds iOS 16.4, als beginscherm-app, na toestemming | Al in gebruik (besluit 20) |
| Achtergrondwerk | ❌ | Herkenning moet op de server of tijdens gebruik |
| Klembord | ⚠️ lezen alleen na een tik van de gebruiker | Een knop "Plak uit klembord" in de + is mogelijk en goedkoop |
| Op Android | ✅ Web Share Target werkt in Chrome voor een geïnstalleerde PWA | Voor Android-gebruikers kan het deelmenu nu al, zonder app-winkel |

**Wat de PWA wel kan, zonder native app:** mail doorsturen naar de inbox, plakken in de + en een bestand kiezen in de
app. Dat is nuttig, maar het is niet "zonder eerst Thuisplanner te openen", behalve het doorsturen.

---

## 6. De slimme inbox (TP-05): één kern achter alle ingangen

### 6.1 Stroom

```
 Deelmenu (extensie) ─┐
 Siri / Opdrachten ───┤
 Mail doorsturen ─────┼──► Bron (privé, tijdelijk) ──► Herkenning in lagen ──► Voorstellen ──► Controle door de
 + in de app ─────────┤                                                                          gebruiker ──► Opslaan
 Plakken / bestand ───┘                                                                               │
                                                                                                      └► Bron weg
```

- **Bron:** één rij per binnengekomen stuk: soort (tekst, link, afbeelding, pdf, `.ics`, mail), herkomst (deelmenu,
  mail, Siri) en tijdstip. De rij is **persoonlijk** voor het account dat haar instuurde, en niemand anders ziet haar.
  Ze wordt automatisch verwijderd na verwerking, en anders na een korte vaste termijn (voorstel: 14 dagen).
- **Voorstellen:** een lijst met per voorstel de soort, de velden, de zekerheid en het bronfragment ("waar komt dit
  vandaan"). Voorstellen kunnen naar elkaar verwijzen: "taak *gymspullen meenemen* hoort bij afspraak *sportdag*". Dit is
  hetzelfde contract als fase 3.2 ("een lijst acties met relaties") en het outputcontract van de AI-kwaliteitsproef. Zo
  hoeft de + geen tweede formaat te kennen.
- **Eén bron, meerdere voorstellen:**

  | Bron | Voorstellen |
  | --- | --- |
  | Schoolbrief (foto) | Afspraak *Sportdag* vr 14 mrt · Taak *Gymspullen meenemen* (do 13 mrt) · Taak *Toestemmingsformulier inleveren* (voor 7 mrt) |
  | WhatsApp van de trainer | Afspraak *Wedstrijd Lynn* za 09:30, plek · Boodschap *Fruit voor de rust* |
  | `.ics` van de tandarts | Afspraak (met UID; bestaat hij al, dan "Bijwerken" in plaats van een dubbele) |
  | Boekingsmail van een vakantiehuis | Vakantie (van–tot, plek) · Document *Boekingsbevestiging* (gate 17) |
  | Safari: concertpagina | Evenement of afspraak (datum, plek, link) |
  | Kassabon (foto) | Document bij een spul (gate 17) |
  | Tekst "melk, eieren, brood" | Drie boodschappen (de bestaande `splitsBoodschappen`) |

### 6.2 Herkenning in lagen

| Laag | Inhoud | Waar | Gate |
| --- | --- | --- | --- |
| **L0 vaste regels** | `.ics` lezen; `zin.ts` op zinnen en regels; datums en tijden; boodschappenlijsten; de tekstlaag van een pdf | server (Edge Function, dezelfde TypeScript) en in de extensie (`NSDataDetector`) | gate 9 "inbox" |
| **L1 op het toestel** | Tekstherkenning (Vision) op foto's en schermafbeeldingen; daarna L0 | extensie | idem |
| **L2 AI** | Een hele brief of mail → meerdere voorstellen met relaties; alleen de tekst, nooit huishoudkennis, namen van leden of contacten (besluit 13/14) | server; of Foundation Models op het toestel als de proef dat goed genoeg vindt | ⛔ gate besluit 13 (proef, AVG, opt-in per huishouden, kostenplafond) |

Zonder L2 werkt de inbox ook: een bron zonder herkenning wordt **één** voorstel "Nog uitzoeken" (fase 3.4), met de bron
erbij, om zelf aan te vullen. Dat is eerlijk: geen schijnintelligentie (besluit 13).

### 6.3 Controle door de gebruiker

- **Niets wordt opgeslagen zonder bevestiging.** Dat is strenger dan beslissing 1 toelaat, en zo gevraagd. Later kan
  het per soort losser worden, bijvoorbeeld voor een `.ics` van een vaste afzender, maar alleen na een eigen besluit
  (principe 5).
- Per voorstel: **aan/uit**, de kaart in gewone taal (zoals de + nu), **Aanpassen** op verzoek, en **Bewaar** voor
  alles wat aanstaat.
- **Privé:** de standaard volgt de bestaande regels van de +. Een voorstel uit een persoonlijke bron wordt nooit
  zonder keuze gedeeld met het huishouden als het om een privé-afspraak gaat (snelinvoer §4.4).
- **Dubbelingen:** een UID uit een `.ics` of een overeenkomst met een bestaande afspraak (datum, tijd, titel) geeft
  "Bijwerken" of "Staat er al", geen tweede afspraak.
- **Fouten goedkoop:** wat bewaard is, is gewoon een item. Ongedaan maken werkt zoals bij de +. Correcties voeden later
  het leren van correcties (fase 3.6).

### 6.4 Waar de inbox in de app staat

Geen nieuwe hoofdmodule (besluit 14/17-lijn, navigatiegate). Voorstel:

- in de deelextensie zelf (§4.1 b);
- een regel op het Overzicht, **alleen als er iets klaarstaat** ("2 voorstellen uit je mail");
- in de + als "Te bekijken".

---

## 7. Architectuuropties

| Optie | Omschrijving |
| --- | --- |
| **A1 PWA + inboxadres** | Geen app; alleen mail doorsturen naar `…@inbox.mijnthuisplanner.nl` (Cloudflare Email Routing → Email Worker → Supabase). Plus plakken en een bestand kiezen in de + |
| **A2 PWA + Opdracht met sleutel** | Een Opdracht ("Toon in deelmenu") die tekst, links of foto's met een persoonlijke sleutel naar een Edge Function stuurt |
| **B Hybride (Capacitor) + native ingangen** — *advies* | De besloten schil (S2) met een deelextensie, App Intents en later een widget, rond de server-inbox. Inclusief A1 |
| **C Volledig native (Swift/SwiftUI)** | De app herschrijven in Swift; Android apart |
| **D React Native / Expo of Flutter** | Herschrijven in een ander cross-platform framework; extensies blijven ook daar Swift |

### 7.1 Vergelijking

Werkdagen = Claude met tests, inclusief de vertraging van cloud-builds en TestFlight (I6). De **inbox-kern** (§8, I-1)
is voor alle opties nodig en staat apart.

| Criterium | A1 | A2 | **B** | C | D |
| --- | --- | --- | --- | --- | --- |
| Deelmenu (WhatsApp, Safari, Foto's, schermafbeelding) | ❌ | ⚠️ via de Opdracht, met een eigen sleutel | ✅ | ✅ | ✅ |
| Hele mail (Apple Mail, Outlook, Gmail) | ✅ | ❌ | ✅ (via A1) | ✅ (via A1) | ✅ (via A1) |
| Siri, Actieknop, Bedieningspaneel | ❌ | ⚠️ zelf in te stellen | ✅ | ✅ | ⚠️ via een native module |
| Widget | ❌ | ❌ | ✅ | ✅ | ⚠️ widget toch in Swift |
| Controle zonder de app te openen | ❌ (in de app) | ❌ | ✅ (extensie b) | ✅ | ✅ |
| Hergebruik React-app en `zin.ts` | 100% | 100% | ±95% + kleine Swift-delen | ±0% van de UI | ±20–40% |
| Hergebruik Supabase-backend | 100% | 100% | 100% | 100% | 100% |
| Technische haalbaarheid | ✅ hoog | ✅ | ✅ hoog; bekende patronen | ✅ | ⚠️ |
| Ontwikkeltijd (alleen de ingang) | 4–6 wd | 3–5 wd | schil al in S2; extensie 6–9 wd, + controle in het venster 5–8, App Intents 3–5, widget 5–8 | 60–100+ wd (herschrijven) | 50–80+ wd |
| Vaste kosten | €0 | €0 | €99/jaar (al in S0) | €99/jaar + Mac nodig | €99/jaar |
| Onderhoud per jaar | ±1–2 wd | ±1–2 wd + support per toestel | schil 6–10 wd (al voorzien) + extensies ±2–4 wd | ×2–3 (twee codebases) | ×1,5–2 |
| Gebruiksgemak voor Sanne | ✅ doorsturen kent iedereen | ❌ Opdracht installeren en een sleutel plakken | ✅ "Deel → Thuisplanner" | ✅ | ✅ |
| Beveiliging | ⚠️ afzender te vervalsen; zie §9 | ⚠️ langlevende sleutel op het toestel | ✅ dezelfde inlog, gedeelde Keychain | ✅ | ✅ |
| Past bij eerdere besluiten | ✅ | ⚠️ I8 | ✅ (besluit 25 nov, S2) | ❌ (B-s3: geen volledig native) | ❌ (herschrijven, geen winst) |

### 7.2 Voor- en nadelen in het kort

- **A1 Inboxadres.**
  - **+** Werkt nu, op elk toestel en vanuit elke mail-app, en kost €0.
  - **−** Alleen mail, en een afzender is te vervalsen (§9). De controle gebeurt in de app.
- **A2 Opdracht met sleutel.**
  - **+** Het deelmenu zonder app-winkel.
  - **−** Lastig te installeren en uit te leggen. Een persoonlijke sleutel die lang geldig is, is een nieuw soort geheim
    (I8). De sleutel stuurt alles zonder controle in de Opdracht. **Afgeraden**, ook als tussenstap.
- **B Hybride + native ingangen.**
  - **+** Dekt alle bronnen. De extensie werkt zonder de app te openen. Het hergebruik is maximaal, en het past op de
    schil die er toch al komt voor EventKit en APNs.
  - **−** Swift-onderdelen zonder Mac (cloud-builds), App Review (richtlijn 4.2 wordt juist sterker met extensies), en
    extra onderhoud bij elke iOS-versie.
- **C Volledig native.**
  - **+** De meest "Apple-achtige" ervaring.
  - **−** Alles opnieuw bouwen, met Android apart. Het botst met B-s3 en levert geen extra instroom op.
- **D React Native, Expo of Flutter.**
  - **−** Herschrijven, terwijl de extensies toch Swift blijven. Geen winst ten opzichte van Capacitor.

---

## 8. Advies: één architectuur

**Hybride app (Capacitor, het bestaande besluit) met dunne native ingangen rond één slimme inbox op de server, plus
een inboxadres voor mail.**

```
 iPhone
 ┌──────────────────────────── Thuisplanner (Capacitor) ─────────────────────────────┐
 │  React-app (ongewijzigd, meegeleverd)   ◄── App Group ──►  Deelextensie (Swift)   │
 │  Keychain-inlog (gedeeld)                                  App Intents (Swift)    │
 │  APNs, EventKit-adapter (S2/S5)                            Widget (Swift, later)  │
 └──────────────────────────────────────┬────────────────────────────────────────────┘
                                        │ HTTPS, eigen inlog (RLS)
 Mail-apps ── doorsturen ──► Cloudflare Email Worker ──┐
                                                       ▼
 Supabase: inbox (bronnen, voorstellen; persoonlijk, RLS) ── Edge Function "herken" (L0: .ics, zin.ts; later L2)
          └─ na Bewaar: gewone items (afspraak, taak, boodschap, vakantie, evenement, document)
 Agendasync (S4/S5): Apple/Google/Outlook ⇄ Thuisplanner  (dekt "Zet in agenda" uit Mail)
```

**Waarom:**

1. Het is de enige optie die **alle genoemde bronnen** dekt, en de enige waarin de controle mogelijk is **zonder de app
   te openen**.
2. Het voegt **geen architectuur** toe. De schil, het Developer-account, de cloud-build en APNs zijn al besloten en
   begroot. Nieuw zijn alleen extensies binnen dezelfde bundel en één nieuw datadomein (de inbox).
3. De logica blijft in **TypeScript**: `zin.ts`, de `.ics`-lezer en later de AI-aanroep draaien in een Edge Function, en
   de controle-UI in de app is React. De Swift-onderdelen blijven klein en dom. Dat telt zwaar zonder Mac (I6).
4. Het inboxadres maakt de mail-route **onafhankelijk van de app**. Het werkt ook voor bètagezinnen zonder TestFlight.

### 8.1 Bouwstenen en schatting

| # | Bouwsteen | Inhoud | Werkdagen | Afhankelijk van |
| --- | --- | --- | --- | --- |
| I-0 | PoC-I1 | Zie §10 | 5–7 (+1 week gebruik) | S2-schil, Developer-account (S0) |
| I-1 | Inbox-kern | Migratie (bronnen, voorstellen; persoonlijk; bewaartermijn), RLS + gate 9 "inbox", Edge Function "herken" (L0: `.ics`, `zin.ts`, datums, boodschappen, pdf-tekstlaag), het voorstelcontract, het scherm "Te bekijken" in de app, verwijderen en export | 10–15 | PoC-uitslag; akkoord migratie |
| I-2 | Inboxadres | Subdomein + MX (Cloudflare Email Routing), Email Worker (MIME, bijlagen, `.ics`), een persoonlijk adres per account, controle van de afzender, grenzen | 4–6 | I-1; akkoord DNS |
| I-3 | Deelextensie (a) | Swift-extensie, App Group, gedeelde Keychain, wachtrij, upload, `.ics`/tekst/link/afbeelding/pdf, privacymanifest | 6–9 | I-1, S2 |
| I-4 | Controle in het venster (b) | SwiftUI-kaartjes voor eenvoudige gevallen, Bewaar, op het toestel L1 (Vision) | 5–8 | I-3 |
| I-5 | App Intents | "Zet in Thuisplanner" (Siri, Opdrachten, Actieknop, Bedieningspaneel), Nederlandse zinnen | 3–5 | I-1, S2 |
| I-6 | Widget | Overzicht-momentopname (zonder privé-details), knop + | 5–8 | S2; eigen besluit (principe 6) |
| I-7 | AI-laag (L2) | Meerdere voorstellen met relaties uit een brief of mail | 8–12 + de proef | ⛔ gate besluit 13/17 en een kostenakkoord |
| | **Kern van het advies (I-1 t/m I-5)** | | **±28–43** | |

Ter vergelijking: de eerdere notities schatten de schil zelf (S2/N1) op 5–7 werkdagen en de volledige hybride route
(H1) op 12–18. Die zijn hierin **niet** meegeteld.

### 8.2 Kosten

| Post | Kosten | Toelichting |
| --- | --- | --- |
| Apple Developer Program | €99 per jaar | Al in S0 voor de agendakoppeling. Geen extra kosten voor extensies |
| Cloud-build | €0 | Xcode Cloud: 25 uur per maand inbegrepen. Extensies maken een build iets langer |
| Cloudflare Email Routing + Worker | €0 | Gratis laag. Het domein staat al bij Cloudflare |
| Supabase | €0 extra | Binnen Pro. Bronnen zijn klein en kort bewaard. Foto's alleen als ze tijdelijk op de server nodig zijn (gate 17) |
| AI (later) | per gebruik, met plafond | Alleen na een eigen akkoord (besluit 13). Foundation Models op het toestel kost niets, maar werkt niet op alle iPhones |
| Onderhoud | ±2–4 wd per jaar extra | Bovenop de 6–10 wd van de schil: nieuwe iOS-versies, extensie-API's, review |

---

## 9. Privacy, beveiliging en rechten

### 9.1 Rechten die de gebruiker geeft

| Ingang | Toestemming van iOS | Toelichting |
| --- | --- | --- |
| Deelextensie | **Geen** | De gebruiker kiest zelf wat hij deelt. Geen toegang tot Foto's nodig: alleen de gedeelde foto komt binnen |
| App Intents / Siri | **Geen** voor App Shortcuts | Siri vraagt eenmalig of Thuisplanner Siri mag gebruiken als de actie gegevens teruggeeft |
| Widget | Geen | Toont alleen wat de app in de App Group zet |
| Pushmeldingen | Ja, per toestel, pas als iemand een soort aanzet | Besluit 16 en 20 |
| Agenda (EventKit) | Volledige toegang, **alleen voor de sync** | Niet voor de inbox |
| Inboxadres | Geen | Wel uitleg: "mail die je doorstuurt, wordt door Thuisplanner gelezen en daarna verwijderd" |

### 9.2 Beveiliging

- **Inloggen in de extensie:** dezelfde Supabase-sessie, via een gedeelde Keychain-toegangsgroep. **Risico:** Supabase
  draait een refresh-token maar één keer om. Als de app en de extensie tegelijk vernieuwen, kan de hele sessie worden
  ingetrokken (dan moet de gebruiker opnieuw inloggen; dat botst met V11 "één keer inloggen"). **Ontwerpregel:** alleen
  de app vernieuwt de sessie. De extensie gebruikt het geldige toegangstoken, en is dat verlopen, dan bewaart ze de
  bron in de wachtrij tot de app de sessie heeft vernieuwd. Er komt geen tweede inlog en geen eigen sleutel. Dit moet
  in de PoC en in de tests met een tegenproef worden aangetoond.
- **Inboxadres:** de afzender van een mail is te vervalsen. Daarom:
  - per account een **eigen, niet te raden adres** dat in te trekken en te vernieuwen is;
  - alleen accepteren met een geldige DKIM/SPF/DMARC-uitslag van Cloudflare **en** een afzender die het account zelf
    heeft opgegeven;
  - het resultaat is altijd alleen een **voorstel**: er wordt nooit iets opgeslagen of gedeeld zonder controle;
  - grenzen aan de grootte en het aantal per dag;
  - de inhoud van een mail behandelen als onbetrouwbare invoer: geen HTML tonen, geen links volgen, geen bijlagen
    uitvoeren;
  - de bronmail verwijderen na verwerking.
- **Server:** RLS op de inbox (alleen het eigen account), gate 9 met een tegenproef. Seintjes alleen `{t, id, v, op}`.
  Geen inhoud in logs, foutmeldingen of analytics (AGENTS.md).
- **Op het toestel:** de wachtrij in de App Group krijgt de bescherming van iOS (`completeUntilFirstUserAuthentication`)
  en wordt geleegd na een geslaagde upload.

### 9.3 Privacy (AVG)

- **Minimale gegevens:**
  - een bron is persoonlijk, kort bewaard en na verwerking weg;
  - geen volledige OCR-tekst als blijvende standaard (besluit 17);
  - geen IBAN, BSN of betaalgegevens in voorstellen.
- **Naar buiten** gaat niets zonder de AI-gate: dan alleen de tekst van de bron, nooit huishoudkennis, namen van leden
  of contacten (besluit 13/14). Op het toestel (Vision, Foundation Models) gaat niets naar buiten.
- **Documenten:** pas met de gate van besluit 17.
- **Vóór de bètagezinnen:**
  - een DPIA-aanvulling: een nieuwe verwerking (inbox), Cloudflare als verwerker van doorgestuurde mail, en een
    bewaartermijn;
  - de privacyverklaring;
  - de App Store-privacylabels ("Andere gebruikersinhoud", "Foto's of video's", "E-mails of sms'jes", gekoppeld aan
    de gebruiker, voor app-functionaliteit);
  - een privacymanifest per extensie;
  - de data-export en het verwijderen van een account nemen de inbox mee.
- **Kinderen:** een schoolbrief bevat vaak gegevens van kinderen. Dat is een reden te meer voor een korte bewaartermijn
  en geen externe AI zonder de gate.

---

## 10. Proof of concept (PoC-I1)

**Doel:** vóór er een migratie of server-werk komt, meten wat iOS per app echt aan Thuisplanner geeft, en hoe goed
herkenning op het toestel werkt voor Nederlandse bronnen.

- **Vorm:** een deelextensie en één App Intent in **dezelfde interne TestFlight-build als S2** (alleen Bas en Sanne).
  **Geen backend, geen migratie, geen staging.** De extensie leest en herkent op het toestel (`.ics`, `NSDataDetector`,
  Vision). Ze toont de voorstellen in een eenvoudig venster en zet bij **Bewaar** het voorstel in een wachtrij in de App
  Group. De app pakt die bij het openen op en opent de bestaande +-kaart, die al met bevestiging werkt. Zo wordt er
  niets anders opgeslagen dan via de gewone +.
- **Meten** (een vaste set van ±25 echte bronnen van Bas en Sanne, vooraf vastgelegd; geen inhoud in logs, alleen
  uitslagen):
  1. Welke apps tonen "Thuisplanner" in het deelmenu, en wat komt er binnen: Apple Mail (selectie, bijlage), Outlook,
     Gmail, WhatsApp (tekst, foto, document), Safari (link, selectie), Foto's, schermafbeelding, Bestanden, `.ics`.
  2. Herkenning: het aandeel bronnen met de juiste datum en tijd (L0/L1), per soort bron. Tekstherkenning in het
     Nederlands op foto's van brieven.
  3. Tijd van "Deel" tot het voorstel (doel: <2 seconden voor tekst en `.ics`, <4 seconden voor een foto), en het
     geheugengebruik van de extensie.
  4. De gedeelde inlog: geen uitlog na een week, ook als de app en de extensie door elkaar worden gebruikt.
  5. Siri: "Zet in Thuisplanner …" in het Nederlands, via de Actieknop en het Bedieningspaneel.
  6. Gebruik en gevoel: hoe vaak gebruiken Bas en Sanne het in een week, en wat verwachtten ze dat niet gebeurde?
- **Succes:**
  - punt 1 gedekt voor ten minste WhatsApp, Safari, Foto's, schermafbeeldingen en `.ics`;
  - ≥80% juiste datum en tijd bij tekst en `.ics`;
  - nul uitlogs;
  - Sanne wil het blijven gebruiken.
- **Inzet:** 5–7 werkdagen plus een week gebruik. **Kosten:** geen boven S0.
- **Voorwaarden:** het Developer-account en de S2-schil bestaan. Een akkoord van de producteigenaar voor de PoC en voor
  de build. Bas en Sanne leggen de testset zelf vast; Claude ziet de inhoud alleen als de producteigenaar dat wil.
- **Daarna:** de uitslag bepaalt of de controle in het venster (I-4) direct mee kan, en welke soorten het eerst komen.
  Ook als de PoC tegenvalt, blijft het inboxadres (I-2) een zelfstandige route.

Een **tweede, optionele proef (PoC-I2)** is het inboxadres op een testsubdomein, met alleen Bas' eigen adres als
toegestane afzender. Die vraagt een DNS-akkoord en de inbox-kern. Ze komt dus pas na het besluit over I-1.

---

## 11. Migratiepad

| Moment | Stap | Wat verandert voor het gezin |
| --- | --- | --- |
| **Nu – 14 december** | Niets bouwen. Besluit over dit advies | Niets |
| **Bèta (vanaf 14 december)** | Alleen meten: wat delen Bas en Sanne nu met de hand over? (een korte lijst bijhouden) | Niets |
| **Januari 2027 (S2)** | PoC-I1 mee in de eerste interne TestFlight-build van de schil | "Deel → Thuisplanner" bij Bas en Sanne, via de + |
| **Na de PoC** | Besluit B-x6: de inbox als eigen spoor. Advies: I-1 + I-3 + I-5 als het zesde spoor zonder het kritieke pad te raken, anders direct na S5 (april 2027) | – |
| **Inbox v1** | I-1 (gate 9 "inbox"), I-3, I-5; I-2 met DNS-akkoord | Deelmenu, Siri en doorsturen; controle in de app |
| **Inbox v1.1** | I-4 (controle in het venster), eventueel I-6 (widget) | Echt "zonder de app te openen" |
| **Na de gate van besluit 13/17** | I-7 AI-laag, opt-in per huishouden | Een schoolbrief wordt meerdere voorstellen |
| **Publieke lancering (juni 2027)** | Deelmenu en doorsturen in de App Store-versie; de privacylabels en DPIA zijn klaar | Voor alle gezinnen |

Elke stap houdt een afzonderlijk akkoord: migratie, DNS, account, build, uitrol en kostenpost.

---

## 12. Productkompas-toets (roadmap, werkwijze)

1. **Principes:**
   - 1 (meer gemak dan gedoe: de schoolbrief);
   - 3 (één keer vertellen: niet overtypen);
   - 5 (automatisering verdiend: altijd een voorstel, nooit stil);
   - 6 (aandacht: geen nieuwe meldingen standaard);
   - "Integreren vóór nabouwen" (Apple Agenda, Mail en WhatsApp blijven waar ze goed in zijn);
   - "Privacy volgt de situatie".
2. **Neemt het werk weg?** Ja. Overtypen en onthouden ("dat moet ik nog in de planner zetten") vallen weg.
3. **Organiseren, onthouden of uitvoeren?** Ja, het is de instroom van het huishouden.
4. **Kan het eenvoudiger?** Ja, en dat is het advies. Geen nieuwe hoofdmodule, geen nieuw invoerformaat (het contract
   van de +), geen herschrijving, en de logica in TypeScript.
5. **Aandacht, controle en privacy:** controle vóór opslaan, persoonlijke en kortlevende bronnen, geen AI zonder gate,
   en meldingen standaard uit.
6. **Bewijs:** hypothese. De PoC en een week gebruik door Bas en Sanne zijn de toets (principe 8).
7. **Ultieme toets:** ja. Het huishouden hoeft minder te onthouden en over te typen.

**Gates:**
- gate 9 voor het nieuwe domein "inbox", vóór de eerste migratie;
- de gate van besluit 13 vóór L2;
- de gate van besluit 17 vóór documenten en de opslag van bestanden;
- de gate van besluit 16/20 voor elke nieuwe meldingssoort.

Geen van deze gates geldt voor de PoC (geen migratie, geen opslag, geen AI, geen melding).

---

## 13. Beslispunten voor de producteigenaar

| # | Vraag | Advies |
| --- | --- | --- |
| **B-x1** | Is dit de architectuur: hybride (besloten schil) met dunne native ingangen rond één server-inbox, plus een inboxadres? | **Ja** |
| **B-x2** | Accepteren dat Thuisplanner de agenda-functie van Apple Mail niet vervangt, en dat "Zet in agenda" via de agendasync loopt? | **Ja**; iOS laat niets anders toe |
| **B-x3** | PoC-I1 meenemen in de eerste interne TestFlight-build van S2 (januari 2027)? | **Ja**; geen extra kosten, geen migratie |
| **B-x4** | De Opdracht met een persoonlijke sleutel (A2) als tussenstap? | **Nee** |
| **B-x5** | De controle altijd door de gebruiker, ook voor `.ics` van vaste afzenders? | **Ja voor v1**; losser maken alleen na een eigen besluit (principe 5) |
| **B-x6** | De inbox als zesde spoor naast de agenda, of na S5? | Na de PoC beslissen. Alleen parallel als de review-capaciteit (B-l6) het toelaat, anders vanaf april 2027 |
| **B-x7** | Notitie als eigen soort (I3)? | Eigen productbesluit. Tot dan: notitie bij een item of "Nog uitzoeken" |
| **B-x8** | Foundation Models (op het toestel) meenemen in de AI-kwaliteitsproef van besluit 13? | Ja, als kandidaat. Privacyvriendelijk, maar niet op alle iPhones |

### Besluit (13 december 2026)

Antwoord van de producteigenaar via het regiebord, letterlijk (2026-12-13T11:07:48Z):

> "iPhone-instroom: ik neem het advies B-x1 t/m B-x8 over, met PoC-I1 in de eerste TestFlight-build in januari."

Wat dit besluit wel en niet dekt:

- **Wel:** de productkeuzes en kleine keuzes van B-x1 t/m B-x8 zoals in de kolom "Advies" hierboven. Bij B-x6 is het
  besluit dus: na de PoC beslissen. Bij B-x7 is het besluit: een eigen productbesluit, tot dan geen nieuwe soort.
- **Niet:** het geldt niet als akkoord voor commit, push, merge, uitrol of database. Die vragen elk een eigen akkoord.
- **Apart akkoord nodig:** de DNS voor het inboxadres (`inbox.mijnthuisplanner.nl`) en de kosten van het Apple Developer
  Program.

---

## Bronnen (geraadpleegd op 13 december 2026, alleen gelezen)

- **Web Share Target op iOS:** [caniuse: share targets](https://caniuse.com/wf-app-share-targets) ·
  [WebKit-bug 194593](https://bugs.webkit.org/show_bug.cgi?id=194593) ·
  [MDN: share_target](https://developer.mozilla.org/en-US/docs/Web/Manifest/Reference/share_target)
- **Deelextensie en de app openen:**
  [Apple Developer Forums: completeRequest in plaats van openURL](https://developer.apple.com/forums/thread/773342) ·
  [iOS 18 ShareExtension openURL](https://developer.apple.com/forums/thread/764570) ·
  [Share Extension stopt stil op iOS 26](https://developer.apple.com/forums/thread/839811) ·
  [Ondersteunde API om de app te openen](https://developer.apple.com/forums/thread/824629)
- **Capacitor:** [@capgo/capacitor-share-target](https://cdn.jsdelivr.net/npm/@capgo/capacitor-share-target@8.0.44/README.md) ·
  [Capawesome Share Target](https://capawesome.io/docs/sdks/capacitor/share-target/) ·
  [Capgo: Siri, Shortcuts, widgets en intents](https://capgo.app/docs/plugins/siri-shortcuts-widgets-and-intents/)
- **App Intents en Visuele intelligentie:** [WWDC25: Explore new advances in App Intents](https://developer.apple.com/videos/play/wwdc2025/275) ·
  [App Intents-documentatie](https://developer.apple.com/documentation/appintents)
- **Standaard-apps op iOS:** [iPhone-gebruikershandleiding, iOS 26](https://support.apple.com/guide/iphone/iphc37be2016/26/ios) ·
  [9to5Mac: standaard-apps in iOS 26](https://9to5mac.com/2026/01/09/ios-26-lets-you-change-your-default-iphone-apps-heres-how/)
- **Mail en de deelknop:** [Apple Community: deelknop ontbreekt bij afdrukken (iOS 26)](https://discussions-kr-prz.apple.com/thread/256143642) ·
  [MacStories: iOS 8, email en extensies](https://www.macstories.net/stories/ios-8-email-and-extensions/) ·
  [MacRumors: deelmenu in Outlook iOS](https://forums.macrumors.com/threads/where-is-the-share-sheet-in-ios-outlook.2240219)
- **Apple Intelligence en tekstherkenning:** [MacRumors: Nederlands in iOS 26.1](https://www.macrumors.com/2025/09/22/ios-26-1-apple-intelligence-languages/) ·
  [Foundation Models en de systeemtaal](https://developer.apple.com/forums/thread/805378) ·
  [RecognizeTextRequest.supportedRecognitionLanguages](https://developer.apple.com/documentation/vision/recognizetextrequest/supportedrecognitionlanguages)
- **Supabase-sessies:** [Supabase: sessies en refresh-tokens](https://supabase.com/docs/guides/auth/sessions)
- **Opdrachten:** [Opdrachten: je eerste API-aanvraag](https://support.apple.com/guide/shortcuts/apd58d46713f/ios)
- **Eerder onderzoek:** de notities `iphone-app-eventkit-voorstel.md` en `app-architectuur-en-agendakoppelingen.md`
  (notitiemap van de regie), met daarin de bronnen over EventKit, achtergrondtaken, App Review (4.2, 5.1.1), Xcode Cloud
  en het Apple Developer Program.
- ⚠️ **Niet officieel bevestigd, te meten in de PoC:**
  - de Nederlandse kwaliteit van Vision-OCR en `NSDataDetector`;
  - het precieze geheugenplafond van een deelextensie;
  - wat Outlook en Gmail in iOS 26 aan het deelmenu geven;
  - het gedrag van de gedeelde Supabase-sessie tussen de app en de extensie.
