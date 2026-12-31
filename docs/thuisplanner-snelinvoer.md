# Thuisplanner: toevoegen in één zin, en een rustiger Toevoegen-venster

**Status:** voorstel van 14 oktober 2026. **Besloten op 14 oktober 2026** door de producteigenaar:
akkoord met de adviezen bij V1 t/m V6 (§5). Deel A wordt als eerste gebouwd; deel B volgt in eigen,
kleine stappen (§8).

**Stand 20 oktober 2026 (lokaal gebouwd; gecommit in 6f1d745; zie §9 en §10 voor latere stappen):** deel B, na de telefoonproef en het akkoord op K1–K12.
- **B1:** `begrijp()` in `thuisplanner/app/src/lib/zin.ts`, met `tests/zin.test.ts` (69 gevallen: de vijf voorbeelden van
  de producteigenaar, twijfel, meerdere boodschappen) en `scripts/tegenproeven-invoer.mjs`.
- **B2:** de + opent alleen het zinveld (`components/SnelInvoer.tsx`); wat herkend is, staat er als knop onder, een aanname
  met een stippelrand, twijfel als korte zin, privé altijd zichtbaar bij een afspraak; "Alles invullen" opent het formulier
  van deel A, met alles al ingevuld. Opslaan via de bestaande acties: geen wijziging aan de sync-module of de database.
- **C1:** boodschappen vanzelf in een categorie (`lib/categorie.ts`, 16 categorieën met Overig), op Boodschappen
  gegroepeerd onder "Nog nodig"; de volgorde komt uit `categorieVolgorde()` (later eventueel per winkel, K12).
- **Nog niet:** een boodschap met een dag (B4) en een correctie van de categorie die het huishouden onthoudt (C2); beide
  vragen een migratie met een eigen akkoord.
- **Afwijking van §4.2:** de afkortingen "ma" en "zo" worden bewust niet als dag gelezen (gewone woorden).

- **Hoort bij:** Thuisplanner-fase F7 ("Centrale invoer (tekst)") in `docs/roadmap.md`, sectie
  "Ontwikkelrichting Thuisplanner". Het rustiger venster (deel A) staat los van F7 en kan eerder.
- **Gelezen vóór dit voorstel:** `PRODUCT_PRINCIPLES.md`, `docs/productkompas-beslissingen.md`,
  `docs/roadmap.md`, `docs/identiteit-en-items.md` (4.4, 4.5 en 5.3), `thuisplanner/app/ONTWERP.md`,
  `docs/thuisplanner-app.md`, `docs/thuisplanner-inhoud.md`, en de bestaande snelinvoer van Huisplan
  (`parseQuickAdd()` in `index.html`).

## 1. Waarom

Iets toevoegen kost nu zeven vragen: soort, wat, wanneer, van/tot, waar, herhalen en voor wie. Voor
een afspraak als "zwemles Daan donderdag 16:00, elke week" zijn dat ongeveer tien tikken en een
klokkiezer. Toevoegen is de handeling die een gezin het vaakst doet. Elke tik die daar wegvalt,
scheelt dus elke dag werk.

Het voorstel heeft twee delen:

- **A. Een rustiger Toevoegen-venster.** Hetzelfde formulier, maar alleen de vragen die bijna altijd
  nodig zijn staan open; de rest staat achter "Meer opties". Tijden kies je met één tik.
- **B. Toevoegen in één zin.** Eén invoerveld. Terwijl je typt, verschijnt eronder wat Thuisplanner
  ervan maakt, als kleine knoppen die je met één tik kunt aanpassen. Het formulier uit A blijft
  bereikbaar via "Alles invullen".

## 2. Productkompas-toets

1. **Welke principes raakt dit?**
   - **1. Meer gemak dan gedoe:** het vervangt formuliervelden door één zin. Er komt geen nieuw
     gegeven bij.
   - **2. Rust boven volledigheid:** het venster toont minder vragen tegelijk.
   - **3. Eén keer vertellen is genoeg:** namen van leden en eerder gekochte boodschappen worden
     herkend, zonder dat iemand ze opnieuw hoeft in te voeren.
   - **5. Automatisering moet verdiend worden:** Thuisplanner bewaart niets voordat je op
     "Toevoegen" tikt. Je ziet altijd vooraf wat het wordt. Er wordt nog niets geleerd of
     zelfstandig gedaan.
   - **6. Aandacht besparen:** geen "slim herkend!", geen kop als "Zo begrijp ik het". Alleen de
     knoppen met wat het wordt.
   - **7. Het huishouden staat centraal:** alleen namen van echte leden worden personen. Een andere
     naam ("oma", "Sanne van school") blijft gewoon tekst in de titel.
   - **Fouten moeten goedkoop zijn:** corrigeren is één tik op een knop. Na het toevoegen blijft
     "Ongedaan maken" werken zoals nu.
   - **Privacy volgt de situatie:** het herkennen gebeurt op het toestel, zonder netwerk en zonder
     AI. Bij een afspraak staat altijd zichtbaar of hij gedeeld of privé wordt.
   - **10. Het huishouden is de klant:** de getypte tekst wordt nergens heen gestuurd of bewaard,
     behalve als het item zelf.
2. **Neemt het werk weg?** Ja, als de herkenning in de meeste gevallen klopt. Dat is nog een
   hypothese (zie vraag 6).
3. **Organiseren, onthouden of uitvoeren?** Ja: het vastleggen van afspraken, taken en
   boodschappen.
4. **Kan het eenvoudiger?**
   - Geen symbolen zoals `@naam`, `!` of `#categorie` (die gebruikt Huisplan nu wel). Alleen gewone
     woorden.
   - Eén item per zin, behalve bij boodschappen ("melk, brood en kaas").
   - Geen nieuw scherm of nieuwe navigatie: de bestaande `+` opent het.
5. **Aandacht, controle en privacy?**
   - Er wordt niets bewaard zonder tik op "Toevoegen".
   - Privé of gedeeld staat altijd in beeld bij een afspraak. Een fout daar heeft het grootste
     gevolg (een ander ziet een titel die privé had moeten zijn), dus daar is de bevestiging het
     zichtbaarst.
   - De privacy zelf blijft in de database afgedwongen (gate 9); dit voorstel verandert daar niets
     aan.
6. **Bewijs?** Nog niet. Te testen in de demo en daarna in het eigen huishouden (zie §7).
7. **Ultieme toets:** ja, als het klopt: het gezin hoeft minder te tikken en minder na te denken over
   *hoe* het iets invoert.

**Gates:**
- **Gate 9 (privacy):** niet geraakt. Er komen geen nieuwe tabellen, velden of serverfuncties bij;
  opslaan gaat via de bestaande functies (`toevoegen`, `voegBoodschappenToe`, en daarmee
  `save_event` en dergelijke).
- **Gate 2 (navigatie):** niet geraakt. De navigatie verandert niet; de `+` blijft waar hij is.
- **Beslissing 1 (automatisering):** gevolgd. Thuisplanner stelt voor, de gebruiker bevestigt met één
  tik. Leren van correcties komt pas later, apart getoetst.
- **Beslissing 5 (AI en foto's):** niet geraakt. Er is geen AI; de herkenning bestaat uit vaste,
  geteste taalregels.
- **Importgates (beslissing 6 en 8, besluiten 4, 5 en 7):** niet geraakt. Er is geen Huisplan-data
  bij betrokken.

**Melding: volgorde.** In de roadmap staat F7 na F6 (Vandaag). Dit voorstel haalt F7 naar voren, als
onderdeel van het prototype, net zoals bij KG-2 met Vandaag is gebeurd. Dat raakt geen gate, omdat er
geen nieuwe gegevens of backend bij komen. Het vraagt wel een akkoord van de producteigenaar.

## 3. Deel A: een rustiger Toevoegen-venster

Dit deel geldt ook voor bewerken, omdat dat hetzelfde venster is.

| Nu | Voorstel |
| --- | --- |
| Alle velden staan open | Open: soort, wat, wanneer, hoe laat, voor wie. Achter **Meer opties**: waar, herhalen, privé. |
| Tijd via de klokkiezer van het toestel (`--:--`) | Eén rij tijdknoppen: **Hele dag · 09:00 · 12:00 · 15:30 · 18:00 · Andere tijd**. "Andere tijd" opent de bestaande klokkiezer. |
| Van- en Tot-veld naast elkaar | Alleen het begin. **+ Eindtijd** verschijnt na het kiezen van een begin. |
| Privé-schakelaar onderaan | Onder Meer opties. Staat de afspraak al op privé, dan is Meer opties standaard open. |

Regels:
- **Wat ingevuld is, staat open.** Bij bewerken klapt Meer opties vanzelf open als waar, herhalen of
  privé een waarde heeft. Zo is er nooit een ingevulde waarde die je niet ziet.
- **Tijdknoppen:** vaste tijden in v1. Later kunnen dat de tijden zijn die het huishouden het vaakst
  gebruikt (principe 4), maar dat is een aparte stap.
- **Velden die het venster niet toont blijven bewaard,** zoals nu met `notities` en `eindDatum`.

**Gebouwd (14 oktober 2026)** in `thuisplanner/app/src/components/ItemVenster.tsx`, met de tests in
`tests/toevoegen-rustig.test.tsx`. Kleine uitwerking: "Voor wie" staat nu direct onder "Hoe laat", en de
knop Meer opties noemt wat erachter zit ("Waar · Herhalen · Privé"; alleen wat voor deze afspraak kan).
Bij één voorkomen van een reeks blijft Meer opties dicht: de herhaling staat al in de reekskop.

Wat níet verandert: het "Alleen deze / Hele reeks"-blok, de foutmeldingen, het herinvoeren van een
privé-afspraak zonder inhoud, het Bezet-venster, en de rechten.

## 4. Deel B: toevoegen in één zin

### 4.1 Hoe het eruitziet

```
┌──────────────────────────────────────────────┐
│ Toevoegen                                  ✕ │
│                                              │
│ ┌──────────────────────────────────────────┐ │
│ │ zwemles daan donderdag 16:00 elke week   │ │
│ └──────────────────────────────────────────┘ │
│                                              │
│  Zwemles                                     │
│  [Afspraak] [do 15 okt] [16:00] [● Daan]     │
│  [Elke week] [Gedeeld]                       │
│                                              │
│ [          Toevoegen          ]              │
│              Alles invullen                  │
└──────────────────────────────────────────────┘
```

- De `+` opent dit venster, met de cursor in het veld.
- Onder het veld staat de titel zoals hij bewaard wordt, met daaronder de knoppen. Een tik op een knop
  opent een kleine keuze (dezelfde knoppen als in het formulier). Wat je zo kiest, wint van wat er
  in de zin staat.
- Lege zin: alleen het veld en **Alles invullen**. Geen voorbeeldtekst die gaat knipperen of
  rouleren; wel één vaste voorbeeldzin als placeholder.
- **Alles invullen** opent het formulier uit deel A, met alles wat al herkend is ingevuld.
- Na **Toevoegen** gaat het zoals nu: het venster sluit, er komt een melding met "Ongedaan maken".
- Inspreken via de microfoon van het toetsenbord werkt vanzelf, omdat het een gewoon tekstveld is.
  Dat is geen eigen spraakfunctie (roadmap 3.7).

**Waar je vandaan komt, telt mee:**
- vanuit **Boodschappen** is de soort standaard boodschap;
- vanuit een dag in de **Agenda** is de datum standaard die dag;
- vanuit **Vandaag** is er geen standaard en bepaalt de zin het.

### 4.2 Wat herkend wordt (v1)

Alles wat niet herkend wordt, blijft in de titel staan. De titel krijgt een hoofdletter.

| Onderdeel | Voorbeelden | Wordt |
| --- | --- | --- |
| Dag | `vandaag`, `morgen`, `overmorgen` | die dag |
| | `donderdag`, `do`, `aanstaande donderdag` | eerstvolgende donderdag (vandaag telt niet mee) |
| | `volgende week dinsdag` | dinsdag in de volgende ISO-week |
| | `18 oktober`, `18 okt`, `18-10`, `18/10` | die datum; ligt hij in het verleden, dan volgend jaar |
| Tijd | `16:00`, `16.00`, `16u`, `om 16` | 16:00 |
| | `om 4` | 16:00 (zie besluit V2) |
| | `van 9 tot 10`, `9-10`, `9:30-11` | begin en eind |
| Persoon | `daan`, `voor Daan`, `Lotte en Daan` | leden, alleen bij een exacte naam van een lid (hoofdletters maken niet uit) |
| | `iedereen`, `allemaal`, `met z'n allen` | geen personen = het hele huishouden |
| Herhaling | `elke dag/week/maand/jaar`, `wekelijks`, `dagelijks` | die frequentie |
| | `elke donderdag`, `iedere donderdag` | wekelijks, vanaf de eerstvolgende donderdag |
| | `tot 20 december` (na een herhaling) | laatste keer |
| Plek | `in het Sportfondsenbad`, `bij Sportpark Noord` (aan het eind van de zin) | plek |
| Privé | `privé`, `prive` | privé (alleen als jij de afspraak maakt; zie §4.4) |
| Boodschappen | `melk, brood en kaas` | drie boodschappen, via de bestaande `splitsBoodschappen()` |

**De soort bepalen** (in deze volgorde; de eerste regel die past, wint):
1. Een keuze op de soortknop.
2. Het woord `boodschap`, `boodschappen` of `kopen` aan het begin, of `op de lijst` → boodschap.
3. Een tijd, plek of herhaling → afspraak.
4. Vanuit Boodschappen geopend → boodschap.
5. De hele zin is een boodschap die het huishouden eerder kocht (van de bestaande boodschappenlijst,
   ook afgevinkt) → boodschap.
6. Anders → taak.

**Voorzichtig met dubbelzinnige woorden:**
- Een maandnaam telt alleen naast een getal (`18 mei`). Zo blijft een lid dat "Mei" heet herkenbaar.
- Personen alleen op hele woorden: "Daantje" is geen Daan.
- `bij` en `in` worden alleen een plek aan het eind van de zin, en nooit als er daarna nog herkende
  woorden komen. Komt het verkeerd uit, dan staat het zichtbaar als plek-knop en is het met één tik
  terug in de titel te zetten.
- Een taak heeft hooguit één persoon (`voor` in het model). Noemt de zin meer leden bij een taak, dan
  worden de namen niet gekoppeld en blijven ze in de titel ("Lotte en Daan kamer opruimen").

### 4.3 Wat bewust niet in v1 zit

- **Leren van correcties** ("Lyn is Lynn", "pindakaas is een boodschap"). Dat is principe 4, maar het
  hoort bij een aparte stap met een eigen toets (in de Huisplan-roadmap 3.6).
- **Meerdere items met een verband in één zin** ("zwemles donderdag, tas inpakken woensdag").
  `docs/identiteit-en-items.md` 4.5 vraagt dat de herkenning een *lijst* acties oplevert. Het
  ontwerp in §6 volgt dat al, zodat dit later kan zonder ombouw. In v1 levert alleen een
  boodschappenzin meer dan één item op.
- **Iets bestaands wijzigen met een zin** ("zwemles gaat niet door"). Bewerken blijft het formulier.
- **AI, spraak en foto's.**
- **Herhalende taken.** Die bestonden nog niet in het model (zie besluit V3); zie §16.

### 4.4 Privé: de enige plek waar een fout duur is

Een gedeelde afspraak die privé had moeten zijn, laat titel en plek zien aan de rest van het
huishouden. Daarom:
- bij elke afspraak staat de knop **Gedeeld** of **Privé** altijd in beeld, niet alleen als het woord
  herkend is;
- `privé` en `prive` worden allebei herkend;
- staat het woord in de zin, dan verdwijnt het uit de titel;
- de database blijft de afdwinging doen (gate 9). Dit voorstel verandert alleen de invoer.

## 5. Besluiten

Vastgesteld op 14 oktober 2026: bij alle zes is het advies hieronder het besluit.

| # | Vraag | Besluit |
| --- | --- | --- |
| V1 | Een taak zonder dag in de zin: vandaag, of zonder datum ("Ooit")? | **Zonder datum**, met de knop **Geen datum** goed zichtbaar en **Vandaag** met één tik ernaast. Zo komt Vandaag niet vol te staan met dingen die er niet om vroegen (principe 2). Huisplan kiest nu wel vandaag; dit is dus een bewuste wijziging. |
| V2 | `om 4`: 04:00 of 16:00? | **1 t/m 6 uur wordt middag (13:00–18:00); 7 t/m 12 blijft zoals getypt.** De knop toont de tijd, dus een vergissing is meteen zichtbaar. Huisplan leest `om 4` nu als 04:00. |
| V3 | "stofzuigen elke vrijdag": taken herhalen nog niet. Wat dan? | **In v1 een herhalende afspraak voor de hele dag**, met één korte, eerlijke regel: "Herhalende taken kunnen nog niet; dit wordt een afspraak." Of herhalende taken er komen, is een apart besluit over het takenmodel. |
| V4 | Opent de `+` straks de zin of het formulier? | **De zin**, met **Alles invullen** eronder. Herzien als de proef (§7) laat zien dat mensen vaak toch het formulier openen. |
| V5 | Volgorde: deel A eerst, los van F7? | **Ja.** Deel A is klein, maakt het venster nu al rustiger, en deel B bouwt erop voort. |
| V6 | F7 naar voren halen in het prototype (zie de melding in §2)? | **Ja**, in de demo- en lokale modus, zoals bij KG-2. |

## 6. Technische schets

- **Een nieuwe pure module**, met dezelfde aanpak als `datum`, `herhaling` en `boodschappen`:

  ```ts
  begrijp(tekst: string, ctx: {
    vandaag: Datum; leden: Lid[]; ik: LidId;
    bekendeBoodschappen: string[];        // namen op de lijst, ook afgevinkt
    standaard?: { soort?: Soort; datum?: Datum };
  }): Voorstel[]
  ```

  `Voorstel` bevat de soort, titel, datum (of `null`), begin, eind, personen, plek, herhaling en
  privé. Daarnaast welke stukken tekst iets betekenden, zodat een knop terug kan naar de titel. De
  functie geeft een **lijst** terug (zie 4.3).
- **Waar:** `src/lib/zin.ts`, of `src/domein/zin.ts` als de herindeling uit het bouwplan (stap 4) al
  gedaan is.
- **Geen `new Date()` in de module:** alles rekent vanaf `ctx.vandaag` (een ISO-datum), zodat de
  uitkomst niet afhangt van tijdzone of tijdstip. Dat is hetzelfde patroon als `datum.ts`.
- **Opslaan** gaat via wat er al is: `app.toevoegen([...])` en `app.voegBoodschappenToe(...)`. Zo
  werkt het in de demo- en de lokale modus zonder wijziging aan de sync-module of de database.
- **Componenten:** `SnelInvoer.tsx` (veld en knoppen). `ItemVenster` krijgt een optioneel
  `voorstel` om het formulier vooraf in te vullen.
- **Tests:**
  - Vitest: een tabel met ten minste 60 zinnen en de verwachte uitkomst. Daarin ook de lastige
    gevallen: een lid dat Mei heet, `om 4`, 29 februari, de jaargrens, de zondag-maandaggrens van de
    ISO-week, twee namen bij een taak, `bij oma` midden in een zin, en een lege of alleen-spaties-zin.
  - Tegenproeven: elke regel uit 4.2 uitschakelen moet ten minste één test laten falen.
  - Playwright op 360 en 390 px: typen, knop aanpassen, toevoegen, ongedaan maken; privé-knop altijd
    in beeld bij een afspraak; geen netwerkverkeer tijdens het typen.

## 7. Hoe we weten of het werkt

Er zijn nog geen gebruikscijfers (meten met tellers volgt pas later). Daarom:

1. **Demo-proef:** 30 zinnen uit het echte gezinsleven opschrijven, op fictieve namen. Bij hoeveel klopt
   alles meteen, en hoeveel tikken kost corrigeren?
   - **Doel: ten minste 80% meteen goed, en nooit meer dan twee tikken correctie.**
2. **Eigen huishouden** (lokaal, met de telefoonopzet van 13 oktober): een week lang alles via de `+`
   toevoegen en een kort dagboek bijhouden. Wanneer greep je naar Alles invullen, en waarom?
3. Pas daarna: besluit V4 herzien, en bepalen of leren van correcties de volgende stap is.

## 8. Voorgestelde volgorde (elk een kleine PR)

1. **Deel A:** rustiger venster (Meer opties, tijdknoppen). Screenshots bijwerken.
2. **Herkenning:** `begrijp()` met de testtabel en tegenproeven, nog zonder scherm.
3. **Snelinvoer-scherm** in de demo, met de knoppen en Alles invullen.
4. **Lokale modus en telefoonproef** (§7, stap 2).

## 9. Aanvulling: vakanties en Later nodig (22 oktober 2026, lokaal)
De zin herkent nu ook "voor <volledige vakantienaam>" (alleen lopende en komende vakanties) als een eigen onderdeel
(`vakantie`), zichtbaar als knopje en terug te zetten in de titel, zoals elk onderdeel. Bij een boodschap staat er een
knopje Later nodig / Nu te kopen. Niets wordt onzichtbaar aangenomen: bij twijfel (twee vakanties met dezelfde naam)
wordt niets gekoppeld tot je kiest. Afspraken worden nog niet gekoppeld. Zie `docs/thuisplanner-vakanties.md` §19.

## 10. De + opnieuw ontworpen: invoerbalk, kaart in gewone taal, Aanpassen op verzoek (24 oktober 2026, lokaal)
Na de telefoonproef: het scherm voelde technisch en als een formulier, met kleine knopjes, te veel tegelijk, en een knop
Toevoegen die achter het iPhone-toetsenbord verdween. Besloten door de producteigenaar: richting A.

**Opbouw** (`components/SnelInvoer.tsx`):
- **Invoerbalk boven het toetsenbord.** De laag volgt het zichtbare deel van het scherm (`lib/scherm.ts`, `visualViewport`):
  op een iPhone krimpt de pagina niet als het toetsenbord opent, dus een venster onderaan verdween erachter. Het veld groeit
  mee tot drie regels (17 px); de verzendknop (48 px, rechts, onder de duim) zit in de balk. Enter/Gereed voegt ook toe.
- **Geen titel en geen label** ("Toevoegen", "Wat wil je regelen?" blijft alleen voor schermlezers). Bovenaan alleen
  **Formulier** (was "Alles invullen") en Sluiten.
- **Eén kaart** boven de balk, pas na het typen: een icoon, de titel en één regel betekenis in gewone taal
  (`lib/betekenis.ts`): "Morgen om 15:00 · met Lotte", "Voor Frankrijk · bij Later nodig", "Voorbereiding voor Frankrijk",
  "Zonder datum". Een aanname in woorden ("(geen dag genoemd)") in plaats van een stippelrand. Boodschappen als één regel
  ("Melk, Bananen en 2 meer"), zonder categorieën.
- **Privé of gedeeld** staat bij een afspraak altijd op de kaart en wisselt met één tik ("Gedeeld met het huishouden" /
  "Alleen voor jou (privé)"). Dit vervangt de knop uit §4.4; de bescherming blijft.
- **Hooguit één toelichting** op de kaart (bijvoorbeeld "Muggenspray staat bij Later nodig voor Frankrijk; hij gaat naar
  Nu te kopen."); de overige staan onder Aanpassen. Niets gaat verloren.
- **Bij twijfel één vraag** met grote knoppen: "Voor welke vakantie?" (Toevoegen staat uit tot je kiest, zoals voorheen),
  "Bedoel je Lynn?" ([Lynn] [Nee]), "Bedoel je 16:00?" ([16:00] [04:00]). Bij een naam of "om 4" blijft de zin gelden
  (V2 ongewijzigd); de vraag is alleen een snelle correctie.
- **Aanpassen** klapt de kaart uit tot regels van 48 px (Soort, Wanneer, Hoe laat, Wie, Waar, Herhalen, Vakantie, Lijst),
  alleen wat bij de soort hoort; een tik opent de bestaande keuzes. "Terug in de titel" heet nu **Niet herkennen**.
  Onderaan **Meer in het formulier**. Met Aanpassen open zakt het toetsenbord weg; een tik in het veld klapt weer in.
- **Na toevoegen** sluit de + zoals altijd, met de melding en Ongedaan maken. Opent iemand de + terwijl de melding nog
  staat, dan verdwijnt die meteen: hij blokkeert nooit een volgende invoer.

**Wat niet verandert:** de herkenning (`zin.ts`), de opslag, Vakanties, Later nodig, één onderliggend item, de sync en de
database. Het formulier (deel A) is ongewijzigd, behalve dat het via "Formulier" en "Meer in het formulier" opent.

**Afwijkingen van het voorstel:** de vraag bij "om 4" en bij een bijna-naam blokkeert Toevoegen niet (besluit 5: de
bestaande werking blijft); omlaag vegen om te sluiten zit er nog niet in (sluiten met ✕, buiten tikken of Escape).

**Tests:** `betekenis.test.ts` (nieuw), `snelinvoer.test.tsx` (herschreven, 19), `slimme-plus-vakanties.test.tsx` en
`app.test.tsx` bijgewerkt; e2e `snelinvoer.spec.ts` met een nagebootst iPhone-toetsenbord (het zichtbare deel krimpt, de
pagina niet) op 390 en 320 px, een lange zin, licht en donker. Een test met een echt iPhone-toetsenbord kan alleen op de
telefoon zelf.

## 11. Aanvulling: vragen herkennen en beantwoorden (28 oktober 2026, ontwerp)
De producteigenaar besloot dat dezelfde + ook vragen herkent en beantwoordt uit de bestaande huishoudgegevens. Er komt
geen aparte knop of apart veld. Het ontwerp:

- Eén intentieherkenning vóór `begrijp()`, met vier uitkomsten: vraag, actie, vraag en actie, of onduidelijk. Bij
  onduidelijk stelt de + één vervolgvraag.
- Antwoorden komen alleen uit gestructureerde gegevens en hebben een aanklikbare bron.
- De + verzint niets en wijzigt niets zonder bevestiging.
- `zin.ts` verandert niet.

Ontwerp, nulmeting en volgorde staan in `docs/thuisplanner-spullen-documenten.md` §13. Het aansluiten op
`SnelInvoer.tsx` gebeurt pas na een afzonderlijk akkoord.

## 12. Aanvulling: "boodschappen halen" en woorden bij de iconen (15 december 2026, lokaal)
Volgens U2 en K-9 van de UX-audit (`docs/thuisplanner-ux-audit-2026-12.md`; besluit van de producteigenaar, 14 december):

- Noemt de zin alleen de klus ("morgen boodschappen halen", "boodschappen doen"), dan wordt het een **taak** en blijven de
  woorden in de titel. Op de kaart staat **Toch als boodschap**. Met een tijd of herhaling blijft het een afspraak.
  Staat er wél wat er gekocht moet worden ("boodschappen halen: melk"), dan verandert er niets.
- Onder de iconen in de balk staan de woorden **Formulier** en **Foto**. Onder 390 px breed alleen de iconen, zodat het veld
  ruimte houdt.

## 13. Aanvulling: herhalingen die nog niet kunnen (17 december 2026, lokaal)
De + maakte stil iets anders van "om de week" en van meer weekdagen. Nu herkent hij ze en zegt hij het vóór het bewaren.
De herhaling zelf is niet gebouwd; die hoort bij TP-07 en TP-08.

- **Een ritme** ("om de week", "elke twee weken", "elke werkdag", "elke eerste maandag van de maand", "twee keer per week"):
  het item komt er één keer in. Op de kaart: `Herhalen kan zo nog niet ("om de week"): dit komt er één keer in.`
- **Meer weekdagen** ("elke dinsdag en donderdag", "ma, wo en vr", "maandag t/m vrijdag"): wekelijks op de eerstgenoemde dag,
  met de melding dat de andere dagen apart moeten.
- De woorden gaan uit de titel en blijven in het veld staan. Onder Aanpassen → Herhalen zet **Niet herkennen** ze terug.
- Ongewijzigd: "elke dinsdag", "elke week" en gewone zinnen met "en". Ook "dinsdag en donderdag" zonder "elke" is niet aangepast.
- Na de Codex-review (#147):
  - Een gewone datum in de zin gaat voor op de eerste weekdag: "elke week vanaf 10 november op dinsdag en donderdag" begint op 10 november. "tot <datum>" blijft de laatste keer, ook met een weekdag erbij ("tot zondag 20 december"). Een tijdsbereik als "9-10" is een tijd, geen begindatum.
  - "vanaf" valt weg uit de titel als het bij een herkende datum hoort.
  - "zo" en "ma" tellen alleen als dag als ze los staan: met een komma erachter, aan het eind, na "en", of vóór een tijd. In "op di, zo vroeg mogelijk" is "zo" dus geen zondag.
  - "om de week te vieren" is geen ritme, maar alleen als "te" er direct (of één woord verder) op volgt. Een "te" verderop in de zin ("… om oefeningen te doen") houdt "om de week" niet tegen.

## 14. Aanvulling: herkende woorden lichten op tijdens het typen (19 december 2026, lokaal)
Agenda 2.0, variant B (P1 punt 6 van het agenda-beslispakket van 13 december; geldt in A en B, de invoer is gelijk):

- Terwijl je typt, krijgen de woorden die de kaart gebruikt een zachte achtergrond in het veld zelf: "**morgen**
  **om 15:00** tandarts". De letters blijven gewoon; de titel licht niet op.
- Alleen wat de kaart echt gebruikt, licht op. Een dag bij een boodschap (die kan nog niet), twee namen bij een taak en
  een onderdeel dat je met **Niet herkennen** terugzette, lichten niet op. Kies je zelf een andere dag, tijd, persoon of
  vakantie, dan licht dat stuk van de zin ook niet meer op.
- Bij een vraag of een bijlage licht niets op.
- Het is alleen beeld: schermlezers horen de kaart, zoals voorheen.
- Wat de herkenning herkent, verandert niet. `lib/zin.ts` legt alleen vast bij welk onderdeel elk woord hoort
  (`onderdeelPerWoord`), en alleen als de kaart dat onderdeel ook gebruikt. `lib/markering.ts` legt de zin daarmee in
  stukken en leest hem niet opnieuw. Zo licht bij "morgen morgen bellen" het eerste "morgen" op (de dag) en niet het
  tweede (de titel), en licht "9-10" in "9-10 hockey" op als tijd.
- "Privé" licht alleen op bij een afspraak, en niet meer als je hem met één tik op gedeeld zet.
- Een ritme dat nog niet kan (§13: "om de week", "elke werkdag") licht niet op: het item komt er één keer in. Bij meer
  weekdagen ("elke dinsdag en donderdag") licht alleen op wat de kaart gebruikt: "elke dinsdag". Begint de reeks op een eigen
  datum ("vanaf 10 november"), dan licht die op en de weekdagen niet.

## 15. De + volgens het Plus Designlab, variant B (29 december 2026, lokaal)
Vervangt het uiterlijk van §10; de regels van §4 blijven gelden.

- **Venster:** compact en zwevend, hooguit 76% van het scherm, omlaag vegen sluit. Eerst het veld, daaronder **Mijn snelacties** en
  een paar voorbeelden. Zodra je typt, komt daar de kaart voor in de plaats.
- **Mijn snelacties:** zelf te kiezen, per gezinslid en op dit toestel. Boodschappen, Agenda, Taken en Verjaardagen gaan verder in hetzelfde
  veld. Spullen en Vakantie openen hun eigen venster.
- **Direct verwerken:** geen bevestigingsscherm. Eén vraag als er iets nodigs ontbreekt: een afspraak zonder dag, tenzij het tijdstip
  vandaag nog komt; en een boodschap met een dag (dat kan het datamodel nog niet).
- **Leren** (`lib/plus.ts`): alleen van een uitdrukkelijke keuze (een andere soort, of ja/nee bij een bijna-naam). Een naam pas na het opslaan. Nooit van iets wat
  privé is. Wat er nu in de zin staat, wint altijd. Alleen op dit toestel, te wissen met "Eerdere keuzes vergeten", en weg bij uitloggen.
- **Ongedaan maken** werkt nu ook online na toevoegen, zolang niemand het item intussen aanpaste.
- **Eén item:** elke toevoeging is één rij. Weergaven tonen dezelfde rij, dus afvinken werkt overal door.

## 16. Aanvulling: herhalende taken (31 december 2026, lokaal; achter `VITE_HERHAALTAKEN`)
Alleen met de schakelaar aan (besluit 15, PR #143). Zonder de schakelaar blijft alles zoals in §4 en §13.

- Een zin met een herhaling, zonder tijd of plek, wordt een **herhalende taak**: "elke vrijdag stofzuigen". Met een tijd of plek blijft
  het een afspraak, met de regels van §13.
- Ook meer dagen ("elke dinsdag en donderdag", "elke maandag t/m vrijdag", "elke werkdag") en om de twee weken ("om de week").
  De eerste keer is de eerste dag die past; "tot <datum>" is de laatste keer.
- Wat een reeks niet kan ("om de dag", "elk weekend", "elke eerste maandag"), komt er één keer in, met de melding van §13.
- De snelactie Taken maakt ook een reeks. Bij een vakantie hoort in v1 geen reeks.
