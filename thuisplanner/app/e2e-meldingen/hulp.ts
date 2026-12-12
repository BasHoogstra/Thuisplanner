// Hulp voor de e2e van de meldingen: een nagebootste toestemming en een nagebootst abonnement in de browser.
// Een testbrowser heeft geen echte pushdienst; de service worker zelf is wel de echte (public/sw.js, productiebuild).
import type { Page } from '@playwright/test';

export interface BrowserNabootsing {
  /** Wat Notification.permission bij het openen is. */
  toestemming?: NotificationPermission;
  /** Het antwoord op de systeemvraag. */
  antwoord?: NotificationPermission;
  /** Deze browser kent geen push (geen PushManager en geen Notification). */
  zonderPush?: boolean;
}

/**
 * Zet de nabootsing vóór het laden van de app. Wat de app vroeg, staat in window.__meldingProef
 * ({ gevraagd, abonnementen, opgezegd }), zodat de test kan zien dat er pas na een tik iets gevraagd is.
 */
export async function nabootsen(page: Page, n: BrowserNabootsing = {}) {
  await page.addInitScript(({ toestemming = 'default', antwoord = 'granted', zonderPush = false }) => {
    const proef = { gevraagd: 0, abonnementen: 0, opgezegd: 0 };
    (window as unknown as { __meldingProef: typeof proef }).__meldingProef = proef;
    if (zonderPush) {
      delete (window as unknown as { PushManager?: unknown }).PushManager;
      delete (window as unknown as { Notification?: unknown }).Notification;
      return;
    }
    let stand: NotificationPermission = toestemming;
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => stand });
    Notification.requestPermission = async () => { proef.gevraagd++; stand = antwoord; return stand; };
    let abonnement: PushSubscription | null = null;
    const maak = () => {
      const endpoint = `https://web.push.apple.com/e2e-${Math.random().toString(36).slice(2)}`;
      // In het formaat van de database (register_push_device): p256dh 80–100 en auth 16–40 base64url-tekens.
      const keys = { p256dh: `BE2E${'x'.repeat(83)}`, auth: 'e2e-auth-proef-1234567' };
      return {
        endpoint, expirationTime: null, options: {},
        toJSON: () => ({ endpoint, expirationTime: null, keys }),
        getKey: () => null,
        unsubscribe: async () => { proef.opgezegd++; abonnement = null; return true; },
      } as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async function () { return abonnement; };
    PushManager.prototype.subscribe = async function () {
      if (stand !== 'granted') throw new DOMException('geen toestemming', 'NotAllowedError');
      proef.abonnementen++;
      abonnement ??= maak();
      return abonnement;
    };
  }, n);
}

export const proefStand = (page: Page) =>
  page.evaluate(() => (window as unknown as { __meldingProef: { gevraagd: number; abonnementen: number; opgezegd: number } }).__meldingProef);

/** Naar Meer → Persoonlijke instellingen → Meldingen. */
export async function naarMeldingen(page: Page) {
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Meer' }).click();
  await page.getByRole('button', { name: /Persoonlijke instellingen/ }).click();
  await page.getByRole('button', { name: /^Meldingen:/ }).click();
}
