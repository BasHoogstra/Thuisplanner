// Pushmeldingen fase 1, spoor 1c: wat dit toestel kan, en het abonnement bij de pushdienst (ontwerp §5.2, §5.3, §6.6).
//
// Eén dunne laag om de browser (Notification, service worker, PushManager), zodat de schermen en de tests niet aan
// globale objecten zitten. Hergebruikt pushStand() en publiekeVapidSleutel() van de pushproef (src/pwa/push.ts).
// Toestemming wordt alleen gevraagd binnen een tik van de gebruiker (vraagToestemming), nooit vanzelf (besluit 16).
import { pushStand, publiekeVapidSleutel, type Toestemming } from '../../pwa/push';
import type { Abonnement, Label } from './api';

export interface ToestelStand {
  toestemming: Toestemming;
  /** Kan deze browser push (service worker + PushManager + Notification)? */
  ondersteund: boolean;
  /** iPhone of iPad buiten het beginscherm: push kan pas na "Zet op beginscherm". */
  beginscherm: boolean;
  label: Label;
}

export interface PushToestel {
  stand(): ToestelStand;
  /** Notification.requestPermission(): roep dit aan als eerste stap binnen een tik (iOS eist dat). */
  vraagToestemming(): Promise<NotificationPermission>;
  /** Het bestaande abonnement van dit toestel, of null. */
  abonnement(): Promise<Abonnement | null>;
  /** Een nieuw abonnement (of het bestaande) met de publieke VAPID-sleutel; null als dat niet lukt. */
  abonneer(): Promise<Abonnement | null>;
  /** Het abonnement opzeggen (uitloggen, verwijderen, toestemming ingetrokken). */
  zegOp(): Promise<void>;
}

/** Het vaste label van dit toestel (contract §3): nooit een modelnaam of vrije tekst. */
export function labelVan(ua: string, maxTouchPoints = 0): Label {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return 'iPad';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  return 'Computer';
}

/** De tijdzone van dit toestel (IANA), voor de stille uren en de momenten van de planner. */
export function tijdzone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Amsterdam'; } catch { return 'Europe/Amsterdam'; }
}

function naarBase64url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function alsAbonnement(sub: PushSubscription | null): Abonnement | null {
  if (!sub?.endpoint) return null;
  const json = typeof sub.toJSON === 'function' ? sub.toJSON() : null;
  const p256dh = json?.keys?.p256dh ?? naarBase64url(sub.getKey?.('p256dh') ?? null);
  const auth = json?.keys?.auth ?? naarBase64url(sub.getKey?.('auth') ?? null);
  return p256dh && auth ? { endpoint: sub.endpoint, p256dh, auth } : null;
}

/** Zonder service worker (dev-server, tests) of zonder registratie: geen push op dit toestel. */
async function registratie(): Promise<ServiceWorkerRegistration | null> {
  try {
    const sw = navigator.serviceWorker;
    if (!sw) return null;
    return (await sw.getRegistration()) ?? null;
  } catch { return null; }
}

/**
 * De browser zelf. `vapid` is VITE_VAPID_PUBLIC_KEY; zonder geldige publieke sleutel kan dit toestel geen meldingen
 * aanzetten (de build hoort er dan een te hebben).
 */
export function browserToestel(vapid: string | undefined = import.meta.env.VITE_VAPID_PUBLIC_KEY): PushToestel {
  const sleutel = publiekeVapidSleutel(vapid);
  return {
    stand() {
      const s = pushStand();
      const ondersteund = s.pushOndersteund && s.toestemming !== 'niet-ondersteund' && !!sleutel;
      return {
        toestemming: s.toestemming,
        ondersteund,
        beginscherm: s.ios && !s.standalone && !ondersteund,
        label: labelVan(navigator.userAgent || '', navigator.maxTouchPoints ?? 0),
      };
    },
    async vraagToestemming() {
      try {
        if (typeof Notification === 'undefined') return 'denied';
        return await Notification.requestPermission();
      } catch { return 'denied'; }
    },
    async abonnement() {
      const reg = await registratie();
      try { return alsAbonnement((await reg?.pushManager?.getSubscription()) ?? null); } catch { return null; }
    },
    async abonneer() {
      if (!sleutel) return null;
      const reg = await registratie();
      if (!reg?.pushManager) return null;
      try {
        const bestaand = await reg.pushManager.getSubscription();
        if (bestaand) return alsAbonnement(bestaand);
        // Een kopie als ArrayBuffer: TypeScript en sommige browsers weigeren een Uint8Array met een gedeelde buffer.
        const kopie = sleutel.slice().buffer;
        return alsAbonnement(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kopie }));
      } catch { return null; }
    },
    async zegOp() {
      const reg = await registratie();
      try { await (await reg?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* al weg */ }
    },
  };
}
