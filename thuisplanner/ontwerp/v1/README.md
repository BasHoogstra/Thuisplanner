# Thuisplanner Design System v1 (Modern & Warm)

Vastgesteld door de eigenaar op 26 oktober 2026. Eén visuele identiteit voor de app en de website. De volledige
uitleg, met de regels per component en het invoerplan voor de app, staat in `docs/thuisplanner-design-system-v1.md`.

| Bestand | Wat | Gebruikt door |
| --- | --- | --- |
| `tokens.css` | Kleuren (licht en donker), typografie, ruimte, afronding, hoogtes, schaduw, en de `@font-face` voor Manrope | De website (nu, gekopieerd door `website/bouw.mjs`); de app later |
| `lettertypen/manrope-latin.woff2` | Manrope, variabel (500–800), alleen Latijnse tekens, 24 KB | Koppen, op `/lettertypen/` |
| `lettertypen/OFL.txt` | De licentie van Manrope (SIL Open Font License 1.1) | Hoort altijd bij het lettertype |
| `pictogram.svg` | Huis met vinkje, diepgroen met een koraal vinkje (voorlopig logo) | Tabbladpictogram en merk op de website |
| `logo.svg`, `logo-donker.svg` | Pictogram met woordmerk, voor lichte en donkere achtergronden | Plekken waar alleen een afbeelding kan |

## Regels in het kort

- **Geen kleurwaarden buiten `tokens.css`.** De SVG-bestanden zijn de enige uitzondering: een SVG kan geen
  CSS-variabelen van de pagina lezen.
- **Koraal** is alleen een subtiel accent: een vlak, stip of vorm. In licht is het nooit tekst (contrast 1,7:1) en
  het is nooit een knop of foutkleur.
- **Tekst** haalt in licht en donker minstens 4,5:1. **Gezinskleuren** liggen in elk paar minstens ΔE 20 uit elkaar,
  ook bij gesimuleerde kleurenblindheid, en halen 3:1 op de achtergrond. De websitetests (`website/tests/ontwerp.test.mjs`)
  bewaken beide.
- **Namen** zijn dezelfde als in `../tokens.css` (wat de app nu laadt). De app kan dus overstappen door dit bestand te
  laden, zonder componenten aan te passen. Nieuw in v1: `--accent-sterk`, `--koraal*`, `--laag`, `--schaduw-1`, de
  schalen voor tekst, ruimte, afronding en hoogte.

## De app (nog niet)

De app laadt nog `../tokens.css` en `../pictogram.svg`. Die zijn niet gewijzigd. Wanneer de app overstapt, beslist de
eigenaar: na de lopende integratie en vóór de externe bèta (besluit van 26 oktober 2026). Daarin wordt ook het
contrastprobleem van `--inkt-3` opgelost (nu 3,0:1, in v1 4,7:1). Zie het invoerplan in
`docs/thuisplanner-design-system-v1.md`.
