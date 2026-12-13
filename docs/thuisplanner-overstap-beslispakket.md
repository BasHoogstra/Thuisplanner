# Verhuizing van staging naar de bèta-omgeving: beslispakket (13 december 2026)

> **Bijgewerkt 13 december (Masterplan 2027):** Bas en Sanne gebruiken Thuisplanner al dagelijks; Huisplan wordt niet
> meer gebruikt. De eigen gezinstest is daarmee gestart en is **geen openstaande mijlpaal** meer. Wat hieronder
> volgt, is de **verhuizing** van hun gegevens van staging naar de bèta-omgeving (`app.mijnthuisplanner.nl`), en daarna
> de externe gezinsbèta (§9).

Opgesteld door de bèta-integrator op verzoek van de regie (13 december 08:09). Dit document is **geen akkoord** voor
merge, uitrol, migratie, geheimen of kosten. Elk akkoord hieronder geeft Bas apart, in de chat van de bèta-integrator.

Bronnen: `docs/roadmap.md` (V1–V11), `docs/thuisplanner-beta-omgeving-draaiboek.md` (#91; de stand van 4 december
staat in Draft PR #100), het regiebord (stand 13 december) en de controles hieronder.

## 1. Kern in vijf regels

1. **#97 staat online, op één punt na.** De migratie en de app zijn uitgerold. Drie serverfuncties draaien op
   staging nog de code van 29 november (§2).
2. **Eén ding blokkeert alles: het bètaproject bestaat nog niet.** Pro moet aan op Thuisplanner Beta en het project
   `thuisplanner-beta` moet aangemaakt worden. Ook de gratis stappen G3 en G4 (Pages en het domein app) zijn nog niet
   aantoonbaar gedaan.
3. **14 december is niet meer haalbaar.** Na Pro en het project is ongeveer 4 werkdagen nodig (§5).
4. **Voorstel: verhuizing op maandag 21 december**, met go/no-go op vrijdag 18 december. Voorwaarde: Pro en het
   project staan er uiterlijk **dinsdag 15 december**. Komt dat later, dan wordt het **maandag 4 januari**.
5. Bas beslist over vijf punten: K1–K5 in §6. Daarnaast volgen zes akkoordbundels, op het moment dat ze aan de beurt
   zijn.

## 2. Controle van de uitrol van #97 (13 december, alleen lezend)

| Onderdeel | Uitkomst |
| --- | --- |
| Merge | #97 gemerged op 12 december 13:07. `thuisplanner-staging` staat op 74a9391. #98 en #101 zijn ook gemerged. |
| Migratie 20261202120000 | **Online.** Supabase toont 29 migraties op staging; de laatste is `besloten_beta_codex`. Dit komt overeen met de repository. |
| App (Cloudflare Pages) | **Uitgerold.** De Pages-check op 74a9391 gaf success (12 december 12:08 UTC). |
| Serverfuncties | **Niet bijgewerkt.** Alle zes draaien de uitrol van 29 november (stuur-code v10). Sinds die uitrol zijn `stuur-code/index.ts`, `_gedeeld/aanbieder.ts` en `_gedeeld/antwoordtijd.ts` gewijzigd. Daarmee zijn drie functies verouderd: **stuur-code**, **stuur-uitnodiging** en **mail-bezorging**. |

**Werkt staging nog?** Ja. De migratie voegt alleen toe: nieuwe tabellen en functies, en twee functies met een
strengere regel en dezelfde aanroep. De oude stuur-code roept de nieuwe functies niet aan.

**Wat ontbreekt?** Twee van de drie Codex-reparaties werken op staging pas na een nieuwe uitrol van de functies:

- de uitlegmail die mislukt wordt opnieuw aangeboden;
- de stille route geeft dezelfde 503 bij een storing van de mailaanbieder.

De telgrens voor uitnodigingen (R4) werkt al, want die zit in de database.

**Gevolg voor de bèta.** Geen. De bèta krijgt bij bundel II alle functies vers uit de repository. Voor staging is
een nieuwe functie-uitrol nodig om de testomgeving gelijk te trekken. Dat is akkoord **S1** (§7).

## 3. Wat is noodzakelijk voor de verhuizing, en wat kan wachten

### 3a. Noodzakelijk: blokkeert de verhuizing

| # | Wat | Stand 13 december | Wie |
| --- | --- | --- | --- |
| V2 | Bèta-omgeving: Pro, project, Pages `app.mijnthuisplanner.nl`, Turnstile, geheimen, Auth | **Open.** Er is geen project. G3 en G4 zijn niet gevonden: `app.mijnthuisplanner.nl` en `thuisplanner-app.pages.dev` geven NXDOMAIN (opnieuw gecontroleerd op 13 december). G1, G2 en G5 kan de bèta-integrator niet inzien. | Bas, daarna bèta-integrator |
| V3 | Bèta-build met kenmerkbewaking; `functies.ps1 -Omgeving beta` | Klaar in de repository. Zit vast tot `omgevingen.json` het bètakenmerk krijgt (bundel I). | bèta-integrator |
| V4 | Registratie alleen op uitnodiging (P2) | **Klaar.** Op staging en in de repository (#64, #69, #97). | — |
| V5 | Resterend risico schriftelijk geaccepteerd (O6) | **Open.** De nacontrole van P3 is in orde (30 november). De acceptatie van Bas ontbreekt nog. | Bas |
| V7 | Access-poort online op de bèta (scheidingsscript, H1–H19, verwijderproef) | Klaar in de repository. Wordt uitgevoerd in bundel V. | bèta-integrator |
| V9 | Back-ups en hersteloefening op de bèta, mét bestanden | Wordt uitgevoerd in bundel V. Een Pro-back-up bestaat pas na de eerste nacht. | bèta-integrator en Bas |
| V11 | Eén keer inloggen: de 8-dagenproef op staging, plus de korte reeks op de bèta | **De uitslag van de 8-dagenproef op staging is niet aantoonbaar.** Op het bord staat P1 (iPhone-sessie) nog open. De korte reeks volgt in bundel VI. | Bas meldt de uitslag |
| V1 | Acceptatietest op twee telefoons; export en herstel mét bestanden | Test E en de voorkeurentest zijn geslaagd (30 november). Export en herstel volgen in bundel V. N1 en N3 staan nog open. | Bas en Sanne |

### 3b. Zelf kiezen: blokkerend volgens de roadmap, maar niet nodig voor alleen jullie eigen gezin (K2)

| # | Wat | Advies |
| --- | --- | --- |
| V8 | Privacyverklaring, verwerkersovereenkomsten, feedbackkanaal | Vóór het **tweede** gezin (januari), niet vóór de verhuizing. Hangt niet aan de KvK (zie E-4a/E-4b, §9b). |
| V10 | Onboardingtest met een nieuwe gebruiker | Vóór het tweede gezin. Bas en Sanne kennen de app al. |
| V6 | Verwijderen op verzoek, AVG-inzage | Het gereedschap is klaar (P4). De herstelkeuze A is genomen. Niets meer te doen vóór de verhuizing. |

### 3c. Kan wachten: na de verhuizing, elk met een eigen gate en akkoord

- **Pushmeldingen fase 1:** #99 (migratie 20261203120000), #96 en het al gemergde #98. Volgens planning A intern
  vanaf 17 december, gezinnen op 11 januari.
- **Evenementen V1** (#103, migratie 20261211120000, schakelaar uit). Keuze A, B of C staat nog open; zie K3.
- **Notities** (NT1–NT9), **Belangrijke dagen** (O1–O9), agenda fase A (vanaf 16 december), paklijstcategorieën,
  Plannen (echte versie), personalisatievoorstellen.
- Regiebord #102, robuustere tests, de Codex-commandoregel, de Access-servicetoken voor de rooktest.
- KvK, D-U-N-S en het Google-project. Die raken de lancering in juni, niet de verhuizing.

## 4. Resterende acceptatietests (één lijst)

| Test | Waar | Wanneer | Door |
| --- | --- | --- | --- |
| 8-dagenproef "Eén keer inloggen" op staging: uitslag melden | staging, iPhone en desktop | nu | Bas |
| N1: adres zonder uitnodiging krijgt geen account | staging, daarna de bèta | vóór go/no-go | Bas |
| N3: pushproef | staging | is geen voorwaarde; mag na de verhuizing | Bas |
| H1–H19 en de verwijderproef (Access-poort, V7) | bèta | bundel V | bèta-integrator |
| Export en hersteloefening mét bestanden (V1, V9) | bèta | bundel V, na de eerste nachtelijke back-up | bèta-integrator en Bas |
| Proefmail vanaf de bèta: SPF, DKIM en DMARC moeten pass geven | bèta | bundel II | bèta-integrator |
| Korte reeks "Eén keer inloggen", testpunt 1–5 en 8–13 (V11) | `app.mijnthuisplanner.nl` | bundel VI, na de verhuizing | Bas en Sanne |
| Rooktest op twee telefoons na de verhuizing: alle gegevens aanwezig, inloggen, toevoegen, delen | bèta | bundel VI | Bas en Sanne |
| Tweede 8-dagenproef op de bèta | bèta | loopt vanaf de verhuizing; moet groen zijn vóór het tweede gezin | Bas en Sanne |

## 5. Realistische datum voor de verhuizing

Reken vanaf **dag D**: de dag waarop Pro en het project er zijn en Bas het kenmerk heeft gemeld.

| Stap | Duur | Bij D = di 15 december |
| --- | --- | --- |
| Bundel I–IV: kenmerk, migraties, functies, geheimen, eerste uitrol app | 1 tot 1,5 werkdag | 16–17 december |
| Bundel V: Access-poort en herstel (na de eerste nachtelijke back-up) | 1 tot 2 dagen | 17–18 december |
| Go/no-go | — | **vr 18 december** |
| Bundel VI: verhuizing en korte reeks | 1 dag | **ma 21 december** |

- **Voorstel: maandag 21 december.** Dat kan alleen als D uiterlijk dinsdag 15 december is en G3/G4 vóór bundel IV
  gedaan zijn.
- Is D woensdag 16 december of later, dan **maandag 4 januari**. Een verhuizing vlak voor of in de kerstdagen raden
  we af: er is dan weinig ruimte om te herstellen.
- De andere gezinnen blijven op **11 januari**. Dat kan als de tweede 8-dagenproef groen is. Bij een verhuizing op
  21 december is die proef af op 29 december; bij 4 januari op 12 januari. In dat laatste geval schuiven de gezinnen
  één week op.
- **Rust op staging tot de verhuizing (K3).** Elke migratie die vóór bundel II in `thuisplanner-staging` komt, gaat ook
  mee naar de bèta. Zo'n migratie kan de generale repetitie dus ongeldig maken.

## 6. Keuzes voor Bas (via het bord)

| # | Vraag | Opties | Advies |
| --- | --- | --- | --- |
| K1 | Datum van de verhuizing | A "Verhuizing naar de bèta maandag 21 december, go/no-go vrijdag 18 december; lukt Pro niet vóór woensdag, dan 4 januari" · B "Verhuizing naar de bèta maandag 4 januari" | **A** |
| K2 | V8 en V10 vóór de verhuizing | A "V8 en V10 zijn voorwaarden vóór het tweede gezin, niet vóór onze verhuizing" · B "V8 en V10 blijven voorwaarden vóór onze verhuizing" | **A** |
| K3 | Migraties op staging tot de verhuizing | A "Geen nieuwe migratie naar staging tot na de verhuizing; #99 en #103 daarna, op staging en de bèta samen" · B "#99 en/of #103 mogen eerder; de bèta-inrichting neemt ze mee" | **A**. Dit kost Evenementen wel de verjaardag van Lynn op 20 december. Wil Bas die halen, dan is B voor alleen #103 de uitzondering, mét een generale repetitie. |
| K4 | Gegevens bij de verhuizing | A "Verhuizen: onze staginggegevens gaan mee naar de bèta (bundel VI)" · B "Vers beginnen op de bèta" | **A**, zoals het draaiboek voorschrijft. Het besluit "vers beginnen" ging over Huisplan, niet over staging. |
| K5 | Nieuwe uitrol van de functies op staging | A "S1: stuur-code, stuur-uitnodiging en mail-bezorging opnieuw uitrollen op staging" · B "Staging laten zoals het is; de bèta krijgt de nieuwe code toch" | **A**, zodat staging en de bèta gelijk lopen. Dit vraagt een token van Bas. |

> **Besloten op 13 december 2026 (09:56), door Bas op het regiebord: antwoord 1, alle adviezen K1–K5 (A).** De verhuizing is op maandag 21 december, met go/no-go op vrijdag 18 december; lukt Pro niet vóór woensdag 16 december, dan wordt het 4 januari. V8 en V10 gelden vóór het tweede gezin. Geen nieuwe migratie naar staging tot na de verhuizing. De staginggegevens gaan mee. S1 is gekozen. Dit besluit is **geen akkoord** voor S1, de bundels, de verhuizing of merges: die volgen elk apart in de chat van de bèta-integrator.
**Gebundelde antwoorden op het bord** (letterlijk, door de regie gezet op 13 december; Bas kan ook per K afwijken):

1. (advies) "K1 A: verhuizing naar de bèta maandag 21 december, go/no-go vrijdag 18 december; lukt Pro niet vóór woensdag, dan 4 januari. K2 A: V8 en V10 zijn voorwaarden vóór het tweede gezin, niet vóór onze verhuizing. K3 A: geen nieuwe migratie naar staging tot na de verhuizing; #99 en #103 daarna, op staging en de bèta samen. K4 A: onze staginggegevens gaan mee naar de bèta (bundel VI). K5 A: S1, stuur-code, stuur-uitnodiging en mail-bezorging opnieuw uitrollen op staging."
2. "K1 A, K2 A, K4 A en K5 A volgens advies. K3 B: #103 (Evenementen) mag eerder naar staging, zodat Lynn's verjaardag op 20 december gehaald wordt; de bèta-inrichting neemt hem mee."
3. "K1 B: verhuizing naar de bèta maandag 4 januari. K2 A, K3 A, K4 A en K5 A volgens advies."

Een antwoord op het bord is geen akkoord voor S1, de bundels, de verhuizing of merges.

## 7. Akkoorden en acties (op volgorde)

**Acties die Bas zelf doet (dashboards, kosten, geheimen):**

1. **Pro activeren** in de organisatie Thuisplanner Beta en het project `thuisplanner-beta` aanmaken: Frankfurt,
   Micro, spend cap aan. Kosten ongeveer $25 per maand; het overgezette tegoed is $24,19. Daarna organisatie,
   kenmerk, regio en "spend cap aan" melden in de chat van de bèta-integrator. Geen wachtwoord of sleutel meesturen.
2. **G3 en G4:** het Pages-project `thuisplanner-app` met productiebranch `thuisplanner-beta`, en het domein `app`
   (draaiboek §3a). Zijn G1, G2 en G5 al gedaan, dan alleen even bevestigen.
3. **O6:** het resterende risico schriftelijk accepteren (V5).
4. De **uitslag van de 8-dagenproef** op staging melden.
5. Opruimen, niet blokkerend: de twee tokens van stap C intrekken, als dat nog niet gebeurd is.

**Akkoorden in de chat van de bèta-integrator (elk apart):**

| # | Akkoord | Inhoud | Online |
| --- | --- | --- | --- |
| S1 | "Akkoord S1 staging-functies" | stuur-code, stuur-uitnodiging en mail-bezorging uitrollen op staging (met de bevestiging `deploy staging …`). Bas typt het token zelf. | functies op staging |
| I | "Akkoord bundel I bèta" | B1 en B2: het kenmerk in `omgevingen.json`, de verbinding, en de migraties met dry-run | database van de bèta |
| II | "Akkoord bundel II bèta" | B3, B5 en B7: de functies, Auth en de mailproef | functies en Auth van de bèta |
| III | door Bas zelf | B4 en B6: de 13 geheimen en de Vault (draaiboek §5) | geheimen |
| IV | "Akkoord bundel IV bèta" | de branch `thuisplanner-beta` vooruit zetten en de eerste uitrol van de app | app.mijnthuisplanner.nl |
| V | "Akkoord bundel V bèta" | B9, V7 en V9: export, Access-poort en hersteloefening | testgegevens op de bèta |
| VI | eigen akkoord, met datum | de verhuizing van Bas en Sanne, daarna de korte reeks V11 | **gegevens** |
| — | merges | Draft PR #100 (stand 4 december) en deze PR. Alleen documentatie. | geen |

## 8. Blokkades

| # | Blokkade | Lost op | Uiterlijk (voor 21 december) |
| --- | --- | --- | --- |
| B-1 | Geen Pro en geen bètaproject | Bas, actie 1 | di 15 december |
| B-2 | G3/G4: Pages-project en domein niet aantoonbaar | Bas, actie 2 | wo 16 december |
| B-3 | O6 niet schriftelijk | Bas, actie 3 | vr 18 december (go/no-go) |
| B-4 | Uitslag van de 8-dagenproef onbekend | Bas, actie 4 | vr 18 december |
| B-5 | Staging-functies lopen achter op de repository | S1 (geen blokkade voor de bèta) | — |
| B-6 | De bèta-integrator kan Thuisplanner Beta niet inzien. De Supabase-koppeling ziet alleen de organisatie Thuisplanner. | Na Pro controleert de bèta-integrator via de CLI met een token van Bas, of Bas leest zelf af | — |

## 9. Daarna: de externe gezinsbèta (3 tot 5 gezinnen)

Aanvulling van 13 december, uit werkpakket 4 van "Productontwikkeling 2.0": "Bereid deelname van drie tot vijf
testgezinnen voor. – Controleer beveiliging, gegevensscheiding". Het bericht is afgekapt; de regie vraagt Bas om de
rest. Dit is een voorbereiding, geen akkoord.

### 9a. Controle beveiliging en gegevensscheiding op staging (13 december, alleen lezend)

| Controle | Uitkomst |
| --- | --- |
| RLS op alle tabellen die de API openzet | **In orde.** Alle 20 tabellen in `public` hebben RLS aan. |
| Supabase-beveiligingsadviseur | Geen fout, wel drie meldingen. Elke melding is verklaard: |
| — `private.k1_verzending`, `uitnodigingsmail_tellingen`, `uitnodigingsmail_vroege_meldingen`: RLS aan, geen beleid | Zo bedoeld: alleen `service_role` mag erbij. Het schema `private` staat niet open via de API. |
| — `public.schema_versie()` is voor `anon` en `authenticated` uitvoerbaar | Zo bedoeld (de uitrolblokkade, besluit van 1 december). De functie geeft alleen de stand van de migraties terug, geen gegevens. **Op de bèta en in productie meenemen in O6:** de stand van het schema is daar openbaar. |
| — "Leaked password protection" uit | Niet van toepassing: Thuisplanner logt in met een code, niet met een wachtwoord. Wachtwoordsessies staan uit. |
| Gegevensscheiding tussen huishoudens | Het scheidingsscript (`thuisplanner/supabase/staging/scheiding.mjs`, V7) was lokaal groen: 316 van 316 controles, met de tegenproeven (25 november). Online draait het op de bèta in bundel V. Staging heeft maar één huishouden, dus scheiding is daar online niet te bewijzen. |
| Dekking van het script | **Leemte E-1.** Het script dekt 19 van de 20 tabellen. `account_preferences` (persoonlijke instellingen, 24 november) ontbreekt. Die tabel zit wel in de RLS-tests in de CI (`rls_tests.sql`, 16 verwijzingen). |

### 9b. Wat er vóór het tweede gezin bij komt (bovenop V1–V11 van de verhuizing; E-10 en E-11 zijn vrijgavevoorwaarden)

| # | Wat | Wie | Wanneer |
| --- | --- | --- | --- |
| E-1 | Het scheidingsscript uitbreiden met `account_preferences`, met tegenproef. Hetzelfde later voor de meldingentabellen van #99. | bèta-integrator (Draft PR) | vóór bundel V |
| E-2 | Het scheidingsscript online op de bèta, met twee testhuishoudens. Dat gebeurt in bundel V; daarna opnieuw na elke nieuwe migratie vóór er een gezin bij komt. | bèta-integrator, met akkoord | bundel V, en per migratie |
| E-3 | Tweede 8-dagenproef op de bèta groen (besluit van 26 november) | Bas en Sanne | vanaf de verhuizing, 8 dagen |
| E-4a | V8: privacyverklaring gepubliceerd, met **Bas als natuurlijk persoon** als verwerkingsverantwoordelijke (naam en contact, geen KvK; bevestigd door het TP-13-advies, Draft PR #106), plus "Feedback of hulp" in Meer. **Afhankelijkheid:** de websitebouw (`bouw.mjs`) en het concept van de privacyverklaring eisen nu een KvK-nummer. De optie "natuurlijk persoon" bouwt de TP-13-sessie, na Bas' akkoord in haar eigen chat. De bèta-integrator maakt geen eigen concept, om dubbel werk te voorkomen | TP-13-sessie (bouw), Bas (naam, contact, akkoord) | vóór 11 januari |
| E-4b | Verwerkersovereenkomsten: die van Cloudflare en Lettermint gelden volgens TP-13 (#106) zonder handtekening; die van **Supabase tekent Bas op eigen naam**, voor de organisatie Thuisplanner Beta. Staat los van de KvK en blijft een voorwaarde; de AVG geldt volledig | Bas | vóór 11 januari |
| E-5 | V10: onboardingtest met één nieuwe gebruiker van buiten het gezin | Bas | vóór 11 januari |
| E-6 | O6 met de bèta-specifieke punten: `schema_versie()` openbaar, de technische hostnamen afgeschermd, en Access uit op `app` | Bas | vóór 11 januari |
| E-7 | Per gezin: een adres op de testerslijst (`testers.sql`), uitleg voor testers, de partner via een uitnodiging, `huishouden_open` uit | bèta-integrator en Bas | per gezin |
| E-8 | De mailgrens van Supabase Auth ruim genoeg voor 5 gezinnen (Sanne liep op 22 november vast op een 429) | Bas (instelling, eigen akkoord) | bundel II |
| E-9 | Verwijderen op verzoek en AVG-inzage aantoonbaar op de bèta (V6: de proef op de bèta) | bèta-integrator | bundel V |
| E-10 | **Feedback- en incidentprocedure** (vrijgavevoorwaarde, Masterplan 2027 TP-10/TP-11): "Feedback of hulp" in Meer en een vast adres; wie reageert en hoe snel; wat een incident is (storing, datalek, gegevens kwijt); de eerste stappen, inclusief de meldplicht bij de AP binnen 72 uur bij een datalek; hoe gezinnen worden geïnformeerd. Vastgelegd in één kort document, vóór het eerste externe gezin | bèta-integrator (concept), Bas (vaststellen) | vóór 11 januari |
| E-11 | **Gecontroleerde back-up en herstelproef** (vrijgavevoorwaarde): de hersteloefening van bundel V (V9, mét bestanden) met een vastgelegde uitslag (wat is teruggezet, hoe lang het duurde, wat ontbrak); laag 3 buiten Supabase (de versleutelde USB-kopie); en een afspraak hoe vaak de proef wordt herhaald | bèta-integrator en Bas | bundel V; herhaling vóór 11 januari |

**Toets: is de KvK nodig voor de besloten, gratis bèta?** (bèta-integrator, 13 december; **bevestigd door het TP-13-advies**, Draft PR #106, `docs/thuisplanner-kvk-rechtsvorm-advies.md`, dat voorgaat bij verschil)

- *AVG:* de privacyverklaring moet de identiteit en contactgegevens van de verwerkingsverantwoordelijke noemen (art. 13 lid 1 sub a). Dat mag een natuurlijk persoon zijn; de AVG vraagt geen KvK-nummer. De huishoudelijke uitzondering geldt niet, want het gaat om gegevens van andere gezinnen. De AVG-plichten (verklaring, verwerkersovereenkomsten, register, datalekprocedure E-10) gelden dus hoe dan ook, met of zonder KvK.
- *Handelsregister en informatieplicht (art. 3:15d BW):* die gelden voor een onderneming. Of een gratis, besloten bèta met het oog op een latere commerciële lancering al een onderneming is, is de open juridische vraag voor TP-13. Is het antwoord ja, dan komen de KvK-gegevens erbij; de rest van E-4a verandert niet.
- *Technisch:* geen reden gevonden. De bèta-inrichting (Supabase, Cloudflare, Lettermint) en de app vragen geen KvK-nummer. Of Supabase en Lettermint hun verwerkersovereenkomst ook aan een particuliere rekeninghouder geven, controleert Bas in het dashboard (E-4b); dat is een vraag over de leverancier, niet over de KvK.
- *Gevolg:* de KvK is **geen blokkade** voor de verhuizing of voor de gezinnen op 11 januari. De enige eigen blokkade is technisch en wordt opgelost in E-4a (`bouw.mjs` vraagt nu een KvK-nummer). KvK, D-U-N-S en het Google-project blijven bij de commerciële voorbereiding (TP-13).

**Datum.** Gezinnen op **11 januari** blijft haalbaar bij een verhuizing op 21 december. Bij een verhuizing op 4 januari
wordt het 18 januari: dan moet de tweede 8-dagenproef nog lopen.

### 9c. Open PR's: wat is noodzakelijk

| PR | Wat | Noodzakelijk? | Stand 13 december |
| --- | --- | --- | --- |
| #104 | Dit beslispakket (docs) | ja | Draft, CI groen, mergebaar. Merge door Bas. |
| #100 | Draaiboek met de stand van 4 december en de akkoordbundels (docs) | ja: het draaiboek voor bundel I–VI | Draft, CI groen, mergebaar. Merge door Bas. |
| (nieuw) | E-1: het scheidingsscript uitbreiden | ja, vóór bundel V | nog te maken |
| #99, #96 | Pushmeldingen 1a en 1b | nee, voor de verhuizing; ja, voor de gezinnen op 11 januari (planning A) | #99 klaar voor review; volgt K3 |
| #103 | Evenementen V1 | nee | Draft; volgt K3 |
| #102 | Regiebord | nee | Draft |
| #50, #46, #16–#18 | A1-contract, het Pages-vangnet op main, het Huisplan-spoor | nee | blijven open (besluit van 1 december) |
