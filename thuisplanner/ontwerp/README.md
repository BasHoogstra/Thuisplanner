# Thuisplanner: gedeelde ontwerpbasis

Eén bron voor de uitstraling van de app (`thuisplanner/app`) en de website (`thuisplanner/website`).

**Twee versies, tijdelijk naast elkaar:**

- **`v1/`: Design System v1 (Modern & Warm)**, vastgesteld op 26 oktober 2026. De website gebruikt deze versie. De app
  stapt over na de lopende integratie en vóór de externe bèta. Zie `v1/README.md` en
  `docs/thuisplanner-design-system-v1.md`.
- **De bestanden hieronder: de oude basis**, die de app nu nog laadt. Niet meer aanpassen; na de overstap van de app
  vervallen ze.

| Bestand | Wat | Gebruikt door |
| --- | --- | --- |
| `tokens.css` | Kleuren (licht en donker), typografie, schaduw, afronding | De app (`app/src/styles/app.css`, via `@import`) |
| `pictogram.svg` | Het pictogram: een huis met een vinkje ("geregeld") | Het tabbladpictogram van de app |
| `logo.svg` | Pictogram met woordmerk, voor plekken waar alleen een afbeelding kan | (later) |

## Vervangen

- **Logo of pictogram:** vervang het bestand met dezelfde naam in `v1/`. De website neemt het bij de volgende bouw over;
  de tests controleren dat het een geldige SVG is.
- **Kleuren:** pas `v1/tokens.css` aan. De websitetests (`website/tests/ontwerp.test.mjs`) controleren het contrast van
  alle tekstkleuren in licht en donker en de onderscheidbaarheid van de gezinskleuren.
- Geen kleurwaarden buiten de tokens. Uitzondering: de SVG-bestanden. Een SVG-bestand kan geen CSS-variabelen van de
  pagina lezen.
