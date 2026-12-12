// Pushmeldingen fase 1, spoor 1b: Web Push (RFC 8030) met alleen WebCrypto, voor de Edge Function stuur-meldingen
// (docs/thuisplanner-pushmeldingen-ontwerp.md §3.8 en §7.3, contract §4–§6). Omgezet uit app/scripts/pushproef-stuur.mjs
// (node:crypto) naar crypto.subtle, zodat dezelfde code in Deno (Edge Functions) en in Node (tests) draait. Geen
// npm-pakket, geen Deno-API: alleen crypto.subtle, TextEncoder en fetch.
//
// - Versleuteling aes128gcm (RFC 8188/8291): één record van hoogstens 4096 bytes, afgesloten met 0x02.
// - VAPID (RFC 8292): een ES256-JWT voor de origin van de pushdienst, 12 uur geldig, per origin hergebruikt.
// - Alleen endpoints van de bekende pushdiensten (SSRF). Een nep-pushdienst kan alleen met een lokale testvlag.
// - Nooit een endpoint, sleutel of inhoud in een fout of logregel: fouten dragen alleen een korte code.

const tekst = new TextEncoder();

export const b64u = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** base64url naar bytes, streng (alleen het base64url-alfabet). */
export function vanB64u(waarde: string, code = 'B64U'): Uint8Array {
  if (typeof waarde !== 'string' || !/^[A-Za-z0-9_-]+$/.test(waarde.trim())) throw new PushFout(code);
  const s = waarde.trim().replace(/-/g, '+').replace(/_/g, '/');
  try { return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0)); }
  catch { throw new PushFout(code); }
}

/** Een fout met alleen een korte code (nooit een endpoint, sleutel of inhoud). */
export class PushFout extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

function samen(...delen: Uint8Array[]): Uint8Array {
  const uit = new Uint8Array(delen.reduce((n, d) => n + d.length, 0));
  let i = 0;
  for (const d of delen) { uit.set(d, i); i += d.length; }
  return uit;
}

// ---------------------------------------------------------------------------------------------------------------------
// Toegelaten endpoints (ontwerp §7.3, contract §6)

/** De hosts van de pushdiensten: Apple, Google (FCM), Mozilla en Microsoft (WNS). Elk ander endpoint wordt geweigerd. */
export const PUSHDIENSTEN = [/^[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com$/, /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com$/];
export const MAX_ENDPOINT = 1000;

const LOKAAL = /^http:\/\/(host\.docker\.internal|localhost|127\.0\.0\.1):\d{2,5}$/;
const LOKALE_STACK = /^(kong|supabase_kong_[a-z0-9_]+|localhost|127\.0\.0\.1|host\.docker\.internal)$/;

/**
 * De testvlag voor de nep-pushdienst (zoals mail_testaanbieder): het adres van PUSH_TESTDIENST_URL telt alleen als dat
 * adres lokaal is ÉN de functie zelf op een lokale stack draait (SUPABASE_URL is de gateway van de lokale stack). Online
 * (https://<kenmerk>.supabase.co) of bij een onbekend adres nooit: dan null.
 */
export function testdienstBasis(testUrl: string | undefined | null, supabaseUrl: string | undefined | null): string | null {
  if (!testUrl || !LOKAAL.test(testUrl)) return null;
  let host: string;
  try { host = new URL(supabaseUrl ?? '').hostname; } catch { return null; }
  return LOKALE_STACK.test(host) ? testUrl : null;
}

/** Mag de functie naar dit endpoint sturen? Alleen https naar een bekende pushdienst, of de lokale testdienst. */
export function endpointToegestaan(endpoint: string, testBasis: string | null = null): boolean {
  if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT) return false;
  let url: URL;
  try { url = new URL(endpoint); } catch { return false; }
  if (url.username || url.password) return false;
  if (testBasis && url.origin === new URL(testBasis).origin) return true;
  if (url.protocol !== 'https:' || url.port !== '') return false;
  return PUSHDIENSTEN.some(p => p.test(url.hostname));
}

// ---------------------------------------------------------------------------------------------------------------------
// VAPID (RFC 8292)

export interface Vapid { publiek: string; sleutel: CryptoKey; onderwerp: string }

/**
 * Het VAPID-sleutelpaar uit base64url (publiek 65 bytes, privaat 32 bytes) en het onderwerp (mailto: of https://).
 * Controleert dat de twee sleutels bij elkaar horen (een proefhandtekening). Fouten dragen alleen een code.
 */
export async function vapidSleutels(publiek: string, privaat: string, onderwerp: string): Promise<Vapid> {
  if (!/^(mailto:|https:\/\/)/.test(onderwerp ?? '')) throw new PushFout('VAPID_SUBJECT');
  const pub = vanB64u(publiek, 'VAPID_PUBLIC');
  const kort = vanB64u(privaat, 'VAPID_PRIVATE');
  // Sommige hulpmiddelen laten voorloopnullen weg; links aanvullen tot 32 bytes (zelfde sleutel).
  const d = kort.length > 0 && kort.length < 32 ? samen(new Uint8Array(32 - kort.length), kort) : kort;
  if (pub.length !== 65 || pub[0] !== 0x04) throw new PushFout('VAPID_PUBLIC');
  if (d.length !== 32) throw new PushFout('VAPID_PRIVATE');
  const jwk = { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)), ext: false };
  let sleutel: CryptoKey, controle: CryptoKey;
  try {
    sleutel = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    controle = await crypto.subtle.importKey('raw', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  } catch { throw new PushFout('VAPID_PAAR'); }
  const proef = tekst.encode('thuisplanner-vapid-proef');
  const h = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, sleutel, proef);
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, controle, h, proef))) throw new PushFout('VAPID_PAAR');
  return { publiek: b64u(pub), sleutel, onderwerp };
}

export const VAPID_GELDIG_S = 12 * 3600;
/** Een token wordt hergebruikt zolang het nog minstens zo lang geldig is (de pushdienst kan wat klokverschil hebben). */
export const VAPID_RESERVE_S = 3600;

/** De Authorization-kop: een ES256-JWT voor de origin van de pushdienst, 12 uur geldig. */
export async function vapidKop(endpoint: string, vapid: Vapid, nu = Date.now()): Promise<{ kop: string; exp: number }> {
  const exp = Math.floor(nu / 1000) + VAPID_GELDIG_S;
  const kop = b64u(tekst.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(tekst.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp, sub: vapid.onderwerp })));
  // WebCrypto geeft een ECDSA-handtekening al als r || s (IEEE P1363), zoals JWS ES256 vraagt.
  const h = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.sleutel, tekst.encode(`${kop}.${claims}`)));
  return { kop: `vapid t=${kop}.${claims}.${b64u(h)}, k=${vapid.publiek}`, exp };
}

/** Hergebruik van het VAPID-token per pushdienst-origin (12 uur geldig; vernieuwd als er minder dan 1 uur over is). */
export class VapidBuffer {
  #tokens = new Map<string, { kop: string; exp: number }>();
  aangemaakt = 0;
  readonly vapid: Vapid;
  constructor(vapid: Vapid) { this.vapid = vapid; }
  async kop(endpoint: string, nu = Date.now()): Promise<string> {
    const origin = new URL(endpoint).origin;
    const t = this.#tokens.get(origin);
    if (t && t.exp - Math.floor(nu / 1000) > VAPID_RESERVE_S) return t.kop;
    const nieuw = await vapidKop(endpoint, this.vapid, nu);
    this.#tokens.set(origin, nieuw);
    this.aangemaakt++;
    return nieuw.kop;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Versleuteling aes128gcm (RFC 8291)

export const RECORD = 4096;
/** Hoogstens zoveel bytes inhoud (contract §5: < 1 kB; ruime grens binnen één record en de 4 KB van de pushdiensten). */
export const MAX_INHOUD = 3000;

async function hkdf(ikm: Uint8Array, zout: Uint8Array, info: Uint8Array, lengte: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: zout, info }, k, lengte * 8));
}

/**
 * Versleutelt de inhoud voor dit toestel: zout (16) | rs (4) | idlen (1) | publieke sleutel afzender (65) | versleuteld.
 * `zout` en `afzender` (een ECDH-sleutelpaar van WebCrypto) alleen voor de tests; anders per bericht nieuw.
 */
export async function versleutel(inhoud: string, p256dhB64u: string, authB64u: string,
  opties: { zout?: Uint8Array; afzender?: CryptoKeyPair } = {}): Promise<Uint8Array> {
  const tekstBytes = tekst.encode(inhoud);
  if (tekstBytes.length > MAX_INHOUD) throw new PushFout('GROOT');
  const uaPubliek = vanB64u(p256dhB64u, 'P256DH');
  const auth = vanB64u(authB64u, 'AUTH');
  if (uaPubliek.length !== 65 || uaPubliek[0] !== 0x04) throw new PushFout('P256DH');
  if (auth.length !== 16) throw new PushFout('AUTH');
  let ua: CryptoKey;
  try { ua = await crypto.subtle.importKey('raw', uaPubliek, { name: 'ECDH', namedCurve: 'P-256' }, false, []); }
  catch { throw new PushFout('P256DH'); }
  const zout = opties.zout ?? crypto.getRandomValues(new Uint8Array(16));
  const afzender = opties.afzender ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) as CryptoKeyPair;
  const asPubliek = new Uint8Array(await crypto.subtle.exportKey('raw', afzender.publicKey));
  const gedeeld = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: ua }, afzender.privateKey, 256));
  const ikm = await hkdf(gedeeld, auth, samen(tekst.encode('WebPush: info\0'), uaPubliek, asPubliek), 32);
  const cek = await hkdf(ikm, zout, tekst.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, zout, tekst.encode('Content-Encoding: nonce\0'), 12);
  const sleutel = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const versleuteld = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, sleutel, samen(tekstBytes, new Uint8Array([0x02]))));
  const kop = new Uint8Array(21);
  kop.set(zout, 0);
  new DataView(kop.buffer).setUint32(16, RECORD);
  kop[20] = asPubliek.length;
  return samen(kop, asPubliek, versleuteld);
}

// ---------------------------------------------------------------------------------------------------------------------
// Het verzoek aan de pushdienst en de uitkomst (contract §4)

export const MAX_TTL_S = 15 * 60;
export const URGENTIES = ['very-low', 'low', 'normal', 'high'];

export interface Abonnement { endpoint: string; p256dh: string; auth: string }
export type PushUitkomst = 'verzonden' | 'verlopen' | 'geweigerd' | 'opnieuw' | 'onzeker';

/** TTL in seconden: afgerond naar beneden, hoogstens 15 minuten; ≤ 0 = niet meer versturen. */
export function ttlSeconden(ttlS: unknown): number {
  const n = typeof ttlS === 'number' && Number.isFinite(ttlS) ? Math.floor(ttlS) : 0;
  return Math.min(n, MAX_TTL_S);
}

/** Het complete verzoek (headers en versleutelde body). */
export async function pushVerzoek(a: Abonnement, inhoud: string, vapid: VapidBuffer,
  { ttlS, urgentie, nu = Date.now(), ...versleutelOpties }: { ttlS: number; urgentie: string; nu?: number; zout?: Uint8Array; afzender?: CryptoKeyPair }) {
  return {
    url: a.endpoint,
    headers: {
      TTL: String(ttlS),
      Urgency: URGENTIES.includes(urgentie) ? urgentie : 'normal',
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      Authorization: await vapid.kop(a.endpoint, nu),
    },
    body: await versleutel(inhoud, a.p256dh, a.auth, versleutelOpties),
  };
}

/** Het antwoord van de pushdienst naar een uitkomst (contract §4). De code is de status, nooit tekst van de dienst. */
export function uitkomstVanStatus(status: number): PushUitkomst {
  if (status >= 200 && status < 300) return 'verzonden';
  if (status === 404 || status === 410) return 'verlopen';
  if (status === 429 || status >= 500) return 'opnieuw';
  return 'geweigerd';                                   // 400, 401, 403, 413, een doorverwijzing en elke andere 4xx
}

export const PUSH_MS = 5_000;                           // tijdslimiet per verzoek aan de pushdienst (inclusief antwoord)

export interface PushRij extends Abonnement { id: string; payload: unknown; ttl_s: number; urgentie: string }

/**
 * De verzender voor de ronde: eerst de lijst met toegelaten endpoints (anders niets versturen: geweigerd, ENDPOINT),
 * dan versleutelen en versturen. Een ongeldige sleutel van het toestel of een te grote inhoud: geweigerd, met een code.
 */
export function maakVerstuur({ vapid, testBasis = null, haal = fetch, tijdslimietMs = PUSH_MS, nu = Date.now }:
  { vapid: VapidBuffer; testBasis?: string | null; haal?: typeof fetch; tijdslimietMs?: number; nu?: () => number }) {
  return async (r: PushRij, ttlS: number): Promise<{ uitkomst: PushUitkomst; code: string }> => {
    if (!endpointToegestaan(r.endpoint, testBasis)) return { uitkomst: 'geweigerd', code: 'ENDPOINT' };
    if (!r.payload || typeof r.payload !== 'object') return { uitkomst: 'geweigerd', code: 'INHOUD' };
    let verzoek;
    try { verzoek = await pushVerzoek(r, JSON.stringify(r.payload), vapid, { ttlS, urgentie: r.urgentie, nu: nu() }); }
    catch (e) { return { uitkomst: 'geweigerd', code: e instanceof PushFout ? e.code : 'SLEUTEL' }; }
    return stuurPush(verzoek, { tijdslimietMs, haal });
  };
}

/**
 * Eén verzending. Doorverwijzingen worden niet gevolgd (geen doorgeefluik naar een ander adres). De body van het
 * antwoord wordt niet gelezen. Geen antwoord binnen de tijdslimiet = onzeker (het verzoek kan zijn aangekomen); een
 * netwerkfout zonder antwoord = opnieuw (contract §4: netwerk), met code NET.
 */
export async function stuurPush(verzoek: { url: string; headers: Record<string, string>; body: Uint8Array },
  { tijdslimietMs = PUSH_MS, haal = fetch }: { tijdslimietMs?: number; haal?: typeof fetch } = {}): Promise<{ uitkomst: PushUitkomst; code: string }> {
  const signal = AbortSignal.timeout(tijdslimietMs);
  try {
    const r = await haal(verzoek.url, { method: 'POST', headers: verzoek.headers, body: verzoek.body, redirect: 'manual', signal });
    try { await r.body?.cancel(); } catch { /* niets te lezen */ }
    return { uitkomst: uitkomstVanStatus(r.status), code: String(r.status) };
  } catch (e) {
    const naam = (e as { name?: string })?.name;
    if (signal.aborted || naam === 'TimeoutError' || naam === 'AbortError') return { uitkomst: 'onzeker', code: 'TIJD' };
    return { uitkomst: 'opnieuw', code: 'NET' };
  }
}
