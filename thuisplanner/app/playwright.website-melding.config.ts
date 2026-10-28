import { defineConfig } from '@playwright/test';

// De lanceringsmelding van de website (thuisplanner/website) in een echte browser, met de melding AAN. Alles lokaal:
// website/testhulp/melding-proefserver.mjs draait de echte achterkant op SQLite, met nagebootste Turnstile en
// Lettermint. Geen netwerk, geen echte mail, alleen verzonnen adressen.
//   npx.cmd playwright test -c playwright.website-melding.config.ts
export default defineConfig({
  testDir: './e2e-website-melding',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:5186/', locale: 'nl-NL', contextOptions: { reducedMotion: 'reduce' } },
  webServer: {
    command: 'node ../website/testhulp/melding-proefserver.mjs 5186',
    url: 'http://127.0.0.1:5186/',
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'mobiel-390', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: 'breed-1280', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
