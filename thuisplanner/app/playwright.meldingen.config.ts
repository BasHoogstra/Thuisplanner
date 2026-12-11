import { generateKeyPairSync } from 'node:crypto';
import { defineConfig } from '@playwright/test';

// Pushmeldingen fase 1, spoor 1c: end-to-end tegen de gebouwde demo met VITE_MELDINGEN=aan, zonder Supabase-stack
// (contract §7: de RPC's zijn in de demo nagebootst in het geheugen). De toestemming en het abonnement van de browser
// bootst e2e-meldingen/hulp.ts na: een testbrowser heeft geen echte pushdienst.
//   npm run e2e:meldingen
// De publieke VAPID-sleutel is een testsleutel die hier ter plekke wordt gemaakt; de privésleutel wordt weggegooid.
const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
const b64 = (s: string) => Buffer.from(s, 'base64url');
const testsleutel = Buffer.concat([Buffer.from([4]), b64(jwk.x), b64(jwk.y)]).toString('base64url');

export default defineConfig({
  testDir: './e2e-meldingen',
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:5184/', locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', contextOptions: { reducedMotion: 'reduce' } },
  webServer: {
    command: 'npx vite build --outDir dist-meldingen && npx vite preview --outDir dist-meldingen --port 5184',
    url: 'http://127.0.0.1:5184/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { VITE_MELDINGEN: 'aan', VITE_VAPID_PUBLIC_KEY: testsleutel },
  },
  projects: [
    { name: 'mobiel-390', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
});
