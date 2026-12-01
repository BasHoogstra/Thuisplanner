# Inventarisatie oude openstaande PR's — 1 december 2026

Repo `BasHoogstra/Thuisplanner`. Peilpunten: `origin/thuisplanner-staging` = `ae5fd04` (merge PR #78, 1 dec),
`origin/main` = `667b5fd` (merge PR #65, 27 nov). `main` is de Huisplan-lijn (GitHub Pages bouwt vanaf `main`);
`thuisplanner-staging` is afgesplitst vóór PR #24 en heeft daarom geen `_config.yml`.

Oud = de 14 PR's van 6 oktober t/m 2 november: #16, #17, #18, #19, #20, #21, #22, #23, #25, #26, #27, #46, #49, #50.
(#73 en #80 staan niet meer open en vallen buiten de telling.)

## Methode

Per PR: PR-kop opgehaald (`pull/N/head`), dan
1. `git merge-base --is-ancestor <kop> origin/thuisplanner-staging` (en idem voor `main`): zit de PR-kop letterlijk in de tak?
2. `git cherry`: zijn de commits als gelijkwaardige patch opgenomen (ook na rebase/cherry-pick)?
3. per gewijzigd bestand: bestaat het in staging/main, en is de inhoud gelijk?
4. open reviewdraden (GraphQL `reviewThreads`, onopgelost): bij alle 14 nul.
5. productdocumenten op staging: `docs/productkompas-beslissingen.md` (besluit 11), `docs/roadmap.md` (r. 75, 81, 155, 324),
   `docs/thuisplanner-agenda-koppelingen-onderzoek.md` (K9, D1), geheugen "vers beginnen" (22 nov: geen import).

## Uitkomst in één tabel

| PR | Titel (kort) | In staging? | Achterhaald? | Ontbreekt er iets? | Bèta-relevant? | Conclusie |
| --- | --- | --- | --- | --- | --- | --- |
| #19 | KomtGoed KG-1 + KG-5B, databasefundament (→ `main`) | **Ja**, kop `b6ee7c2` is voorouder | Ja | Nee | Nee (zit al in de bèta-basis) | **Sluiten** |
| #20 | KomtGoed KG-2 t/m KG-4, klikbaar prototype (→ `main`) | **Ja**, `589c6c6` | Ja | Nee | Nee | **Sluiten** |
| #21 | KG-5C inhoudsschema (gestapeld op #19) | **Ja**, `bc76647` | Ja | Nee | Nee | **Sluiten** |
| #22 | KG-5D synchronisatie (gestapeld op #21) | **Ja**, `7cdc2f3` | Ja | Nee | Nee | **Sluiten** |
| #23 | React-integratie (gestapeld op #22) | **Ja**, `fb06e57` | Ja | Nee | Nee | **Sluiten** |
| #25 | Windows-/telefoonproef en deel A (gestapeld) | **Ja**, `f57ba51` | Ja | Nee | Nee | **Sluiten** |
| #26 | K1, K2, K3 en testreparaties (gestapeld) | **Ja**, `1531068` | Ja | Nee | Nee | **Sluiten** |
| #27 | Staging, onboarding, deel 2, D6, website, Lettermint, naam ("alleen voor CI") | **Ja**, `75d167f` | Ja | Nee | Nee | **Sluiten** |
| #49 | Lokale React-e2e naar knop "Formulier" (→ staging) | **Ja, als gelijkwaardige patch** (`git cherry` "−" voor beide commits; o.a. `dfd194c`/`c4774a1` en `4e35ae1`/`617737b`; de e2e-bestanden zijn daarna verder bijgewerkt, o.a. `6de503d`) | Ja | Nee | Nee | **Sluiten** |
| #16 | NW-04 (E3) cache en opslagfouten, Huisplan `test/index.html` (→ `main`) | Nee (ook niet in `main`) | Nee: bewust geparkeerd | Ja, maar alleen voor het gepauzeerde Firebase-spoor | Nee | **Open laten** — besluit 11 + roadmap r. 75/81: "blijven open, niet gemerged en niet gesloten"; lot hangt aan het importbesluit (r. 155) |
| #17 | NW-07 (E4) beslislogboek, Huisplan (→ `main`) | Nee | idem | idem | Nee | **Open laten** (zelfde besluit) |
| #18 | NW-09 (E5) classificatiegereedschap (→ `main`) | Nee | idem | idem (nuttig vóór een eventuele import) | Nee | **Open laten** (zelfde besluit) |
| #46 | Pages: `thuisplanner/` en Thuisplanner-docs uitsluiten op de Huisplan-site (→ `main`) | Nee (staging heeft geen `_config.yml`; `main` heeft alleen `komtgoed`) | Nee: nog geldig vangnet | Ja: zonder deze regel publiceert GitHub Pages bij een merge van Thuisplanner naar `main` ±277 bestanden (incl. staging-/DNS-docs) | Nee, zolang er niets naar `main` gaat | **Apart behouden** (open laten tot er een besluit is over `main`) |
| #50 | A1: gedeeld herhalingscontract (TS + SQL-testbestand, RFC 5545-subset), concept | Nee (alleen de basis `review/a1-basis` = `488f347` zit in staging) | Nee | Ja: pure module + 43 vectoren, niet geïntegreerd; geen migratie | Nee voor de bèta; wél input voor agenda **fase A** (start 16 dec, lokaal) | **Apart behouden** — open laten als concept; de fase A-sessie neemt het over (rebasen op staging) of sluit het dan met verwijzing |

## Onderbouwing per groep

### Groep 1 — al volledig opgenomen: #19, #20, #21, #22, #23, #25, #26, #27
- Dit is één gestapelde keten (#19 ← #21 ← #22 ← #23 ← #25 ← #26 ← #27, plus #20 los op `main`) uit de periode
  KomtGoed → Thuisplanner. De kop van elke PR, en ook de huidige kop van elke bronbranch op `origin`, is een voorouder
  van `thuisplanner-staging`: de code staat er letterlijk in, en is daarna verder ontwikkeld.
- Geen open reviewdraden. Het enige commentaar (op #27) is de automatische Cloudflare-melding.
- #19 en #20 hebben `main` als doel. Mergen zou de hele Thuisplanner-lijn op de Huisplan-`main` (GitHub Pages) zetten;
  dat is niet de bedoeling (besluit 11: technisch gescheiden) en zonder #46 zelfs schadelijk. Ook daarom: sluiten.
- Let op: sluiten van #19 sluit niet automatisch de PR's erboven; elke PR apart sluiten. Branches niet verwijderen
  zonder apart akkoord (ze zijn veilig te verwijderen omdat alles in staging zit, maar dat is een eigen stap).

### Groep 2 — als gelijkwaardige patch opgenomen: #49
- Beide commits staan als kopie op staging (andere hash, zelfde patch) en de bestanden zijn sindsdien verder gewijzigd.
  Mergen zou niets toevoegen of zelfs conflicteren.

### Groep 3 — bewust open (besluit 11): #16, #17, #18
- `docs/productkompas-beslissingen.md` besluit 11 en `docs/roadmap.md` r. 75 en 81: "PR #16, #17 en #18 blijven open.
  Ze worden niet gemerged en niet gesloten." Roadmap r. 155: wat ermee gebeurt, is onderdeel van het openstaande
  importbesluit (1.12–1.15).
- Sinds 22 november begint het gezin vers in Thuisplanner; er is geen importbesluit. Sluiten zou dus een **nieuw
  besluit** zijn dat botst met besluit 11. Daarom niet in het sluitvoorstel; wel signaleren dat het bij het
  importbesluit terug moet komen.

### Groep 4 — apart te behouden: #46, #50
- **#46** is een klein vangnet op `main` (alleen `_config.yml`). Nog steeds correct en nodig vóórdat er ooit
  Thuisplanner-code naar `main` gaat. Er is geen plan om dat te doen, maar sluiten haalt de bescherming uit beeld.
- **#50** is de eerste bouwsteen voor het herhalingscontract van agenda fase A (`docs/thuisplanner-agenda-koppelingen-onderzoek.md`:
  "op maat van het herhalingscontract (fase A)"; roadmap r. 324: fase A start 16 december, alleen lokaal). Niet voor de
  bèta, wel waardevol. Tegenstrijdigheid om te melden: de PR-tekst noemt het fase A-ontwerp v3 "definitief goedgekeurd
  op 30 oktober 2026", het koppelingsonderzoek (K9, D1) zegt dat v3 "nog wacht op goedkeuring". Dat moet de fase
  A-sessie rechtzetten.

## Wat nergens verloren gaat
- Bij sluiten van groep 1 en 2 gaat geen code verloren: alles staat in `thuisplanner-staging`, en de branches blijven bestaan.
- Niets uit groep 1/2 is relevant voor de gezinsbèta (N6 vanaf 5 december): het zit al in de bèta-basis.

## Codex-controle
Codex wordt gevraagd deze inventarisatie onafhankelijk te controleren (zie de PR waarin dit bestand staat).
