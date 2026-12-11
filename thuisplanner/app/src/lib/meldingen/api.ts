// Pushmeldingen fase 1, spoor 1c: de RPC's van de app (docs/thuisplanner-pushmeldingen-contract.md §3 en §8).
//
// Twee uitvoeringen met precies dezelfde vorm:
// - serverApi: de echte RPC's van de database (spoor 1a), via de Supabase-client van de sessie;
// - geheugenApi: een nabootsing in het geheugen van dit tabblad, met dezelfde regels die de app kan merken (vaste
//   labels, toegelaten pushdiensten, 10 toestellen, één proefmelding per minuut, geen endpoint terug). Voor de demo en
//   de tests, zodat de e2e zonder lokale stack draait.
//
// De app krijgt nooit een endpoint of sleutel terug (gate 9, tegenproef 2): "dit toestel" herkent ze aan de hash.
import type { SupabaseClient } from '@supabase/supabase-js';

/** Een soort melding uit meldingen_beschikbaar(): s1 afspraken … s5 vakanties (ontwerp §4.1). */
export type Soort = 's1' | 's2' | 's3' | 's4' | 's5';
export const SOORTEN: readonly Soort[] = ['s1', 's2', 's3', 's4', 's5'];

export type Label = 'iPhone' | 'iPad' | 'Android' | 'Computer';
export const LABELS: readonly Label[] = ['iPhone', 'iPad', 'Android', 'Computer'];

export interface Beschikbaar {
  /** false: de noodstop staat aan (meldingen_config.actief). */
  actief: boolean;
  /** Leeg als dit account (nog) niet meedoet: dan toont de app niets van meldingen. */
  soorten: Soort[];
}

export interface Toestel {
  id: string;
  label: Label;
  enabled: boolean;
  /** Laatst door de pushdienst aangenomen (ISO), of null als dat nog niet gebeurde. */
  lastOkAt: string | null;
  isDitToestel: boolean;
}

export interface Abonnement {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Een fout uit de database: alleen de code telt (lib/foutcodes.ts), nooit de technische tekst. */
export interface ApiFout { code: string }
export type Uitkomst<T> = { ok: true; data: T } | { ok: false; fout: ApiFout };

export interface MeldingenApi {
  beschikbaar(): Promise<Uitkomst<Beschikbaar>>;
  registreer(a: Abonnement, label: Label, tijdzone: string): Promise<Uitkomst<{ id: string; endpointHash: string }>>;
  /** false: de server kent dit toestel niet (meer) voor dit account; opnieuw registreren. */
  touch(endpointHash: string, tijdzone: string): Promise<Uitkomst<boolean>>;
  zetAan(id: string, aan: boolean): Promise<Uitkomst<void>>;
  verwijder(id: string): Promise<Uitkomst<void>>;
  toestellen(endpointHash: string | null): Promise<Uitkomst<Toestel[]>>;
  proefmelding(endpointHash: string): Promise<Uitkomst<void>>;
}

const NETWERK: ApiFout = { code: 'NETWERK' };

function fout(e: unknown): ApiFout {
  const code = e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : '';
  // Een RAISE met een eigen code (TPM01) komt als P0001 binnen; de eigen code staat dan in de melding (zoals foutcodes.ts).
  const bericht = e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : '';
  const eigen = /\bTPM0\d\b/.exec(bericht)?.[0];
  return { code: eigen ?? (code || 'NETWERK') };
}

async function roep<T>(werk: () => PromiseLike<{ data: unknown; error: unknown }>, vorm: (d: unknown) => T): Promise<Uitkomst<T>> {
  try {
    const r = await werk();
    if (r.error) return { ok: false, fout: fout(r.error) };
    return { ok: true, data: vorm(r.data) };
  } catch {
    return { ok: false, fout: NETWERK };
  }
}

const rijen = (d: unknown): Record<string, unknown>[] => (Array.isArray(d) ? d : d && typeof d === 'object' ? [d] : []) as Record<string, unknown>[];
const isSoort = (s: unknown): s is Soort => typeof s === 'string' && (SOORTEN as readonly string[]).includes(s);
const isLabel = (s: unknown): s is Label => typeof s === 'string' && (LABELS as readonly string[]).includes(s);

/** De echte RPC's (contract §3). Alleen de kolommen die het contract noemt; de rest wordt genegeerd. */
export function serverApi(client: SupabaseClient): MeldingenApi {
  return {
    beschikbaar: () => roep(() => client.rpc('meldingen_beschikbaar'), d => {
      const r = rijen(d)[0];
      return { actief: r?.actief === true, soorten: Array.isArray(r?.soorten) ? (r.soorten as unknown[]).filter(isSoort) : [] };
    }),
    registreer: (a, label, tijdzone) => roep(() => client.rpc('register_push_device', {
      p_endpoint: a.endpoint, p_p256dh: a.p256dh, p_auth: a.auth, p_label: label, p_timezone: tijdzone,
    }), d => {
      const r = rijen(d)[0] ?? {};
      return { id: String(r.id ?? ''), endpointHash: String(r.endpoint_hash ?? '') };
    }),
    touch: (endpointHash, tijdzone) => roep(() => client.rpc('touch_push_device', { p_endpoint_hash: endpointHash, p_timezone: tijdzone }),
      d => d === true),
    zetAan: (id, aan) => roep(() => client.rpc('set_push_device_enabled', { p_id: id, p_enabled: aan }), () => undefined),
    verwijder: id => roep(() => client.rpc('unregister_push_device', { p_id: id }), () => undefined),
    toestellen: endpointHash => roep(() => client.rpc('my_push_devices', { p_endpoint_hash: endpointHash }), d => rijen(d)
      .filter(r => typeof r.id === 'string')
      .map(r => ({
        id: r.id as string,
        label: isLabel(r.label) ? r.label : 'Computer',
        enabled: r.enabled !== false,
        lastOkAt: typeof r.last_ok_at === 'string' ? r.last_ok_at : null,
        isDitToestel: r.is_dit_toestel === true,
      }))),
    proefmelding: endpointHash => roep(() => client.rpc('stuur_proefmelding', { p_endpoint_hash: endpointHash }), () => undefined),
  };
}

// -------------------------------------------------------------------------------------------------
// Geheugen: de nabootsing (demo en tests)
// -------------------------------------------------------------------------------------------------

// De controles van register_push_device (migratie 20261203120000_meldingen.sql), letterlijk overgenomen: de nabootsing
// is nooit ruimer dan de database (integratie 1d). Toegelaten pushdiensten: contract §6, ontwerp §7.3.
const ENDPOINT = /^https:\/\/(([a-z0-9-]+\.)+push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)(\/[!-~]*)?$/;
const P256DH = /^[A-Za-z0-9_-]{80,100}={0,2}$/;
const AUTH = /^[A-Za-z0-9_-]{16,40}={0,2}$/;

export function isToegelatenEndpoint(endpoint: string): boolean {
  return endpoint.length <= 1000 && ENDPOINT.test(endpoint) && !/[@\\]/.test(endpoint);
}

/** De sleutels van het abonnement in het formaat van de database (base64url). */
export const isGeldigeSleutels = (a: Pick<Abonnement, 'p256dh' | 'auth'>): boolean =>
  typeof a.p256dh === 'string' && P256DH.test(a.p256dh) && typeof a.auth === 'string' && AUTH.test(a.auth);

/** Een bestaande IANA-tijdzone van hoogstens 64 tekens (de database kijkt in pg_timezone_names). */
export function isTijdzone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}

/** Lowercase hex SHA-256 van de UTF-8-bytes van het endpoint (contract §3). */
export async function endpointHash(endpoint: string): Promise<string> {
  const bytes = new TextEncoder().encode(endpoint);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export interface GeheugenOpties {
  beschikbaar?: Beschikbaar;
  /** De klok (voor de proefmelding van één per minuut). */
  nu?: () => number;
  /** Elke aanroep, zonder endpoint of sleutels: voor tests die willen zien wat de app vroeg. */
  log?: (rpc: string) => void;
}

interface GeheugenToestel extends Omit<Toestel, 'isDitToestel'> { hash: string; tijdzone: string; aangemaakt: number; proefOp: number | null }

export interface GeheugenApi extends MeldingenApi {
  /** Alleen voor tests: wat de "server" nu heeft (zonder endpoint of sleutels). */
  inhoud(): { id: string; label: Label; enabled: boolean; hash: string; tijdzone: string }[];
  zetBeschikbaar(b: Beschikbaar): void;
}

/**
 * Een nabootsing van de RPC's in het geheugen. Eén account: de demo heeft er maar één, en de app ziet van andere
 * accounts toch nooit iets.
 */
export function geheugenApi(opties: GeheugenOpties = {}): GeheugenApi {
  const nu = opties.nu ?? (() => Date.now());
  let beschikbaar: Beschikbaar = opties.beschikbaar ?? { actief: true, soorten: [...SOORTEN] };
  const toestellen: GeheugenToestel[] = [];
  let volgnummer = 0;
  const log = (rpc: string) => opties.log?.(rpc);
  const ok = <T,>(data: T): Uitkomst<T> => ({ ok: true, data });
  const nee = (code: string): Uitkomst<never> => ({ ok: false, fout: { code } });
  return {
    async beschikbaar() { log('meldingen_beschikbaar'); return ok({ ...beschikbaar, soorten: [...beschikbaar.soorten] }); },
    async registreer(a, label, tijdzone) {
      log('register_push_device');
      if (!isToegelatenEndpoint(a.endpoint) || !isGeldigeSleutels(a) || !isLabel(label) || !isTijdzone(tijdzone)) return nee('22023');
      const hash = await endpointHash(a.endpoint);
      let t = toestellen.find(x => x.hash === hash);
      if (t) Object.assign(t, { label, tijdzone, enabled: true });
      else {
        t = { id: `toestel-${++volgnummer}`, hash, label, tijdzone, enabled: true, lastOkAt: null, aangemaakt: nu() + volgnummer, proefOp: null };
        toestellen.push(t);
        // Hoogstens 10 per account: het oudste valt weg (ontwerp §3.2).
        while (toestellen.length > 10) {
          const oudste = toestellen.reduce((a2, b) => (b.aangemaakt < a2.aangemaakt ? b : a2));
          toestellen.splice(toestellen.indexOf(oudste), 1);
        }
      }
      return ok({ id: t.id, endpointHash: hash });
    },
    async touch(hash, tijdzone) {
      log('touch_push_device');
      const t = toestellen.find(x => x.hash === hash);
      if (!t) return ok(false);
      t.tijdzone = tijdzone;
      return ok(true);
    },
    async zetAan(id, aan) {
      log('set_push_device_enabled');
      const t = toestellen.find(x => x.id === id);
      if (!t) return nee('42501');
      t.enabled = aan;
      return ok(undefined);
    },
    async verwijder(id) {
      log('unregister_push_device');
      const i = toestellen.findIndex(x => x.id === id);
      if (i >= 0) toestellen.splice(i, 1);
      return ok(undefined);
    },
    async toestellen(hash) {
      log('my_push_devices');
      return ok(toestellen.map(t => ({ id: t.id, label: t.label, enabled: t.enabled, lastOkAt: t.lastOkAt, isDitToestel: !!hash && t.hash === hash })));
    },
    async proefmelding(hash) {
      log('stuur_proefmelding');
      const t = toestellen.find(x => x.hash === hash);
      if (!t) return nee('42501');
      if (t.proefOp !== null && nu() - t.proefOp < 60_000) return nee('TPM01');
      t.proefOp = nu();
      // De nabootsing "bereikt" het toestel meteen (in het echt zet de functie last_ok_at na een 201).
      t.lastOkAt = new Date(nu()).toISOString();
      return ok(undefined);
    },
    inhoud: () => toestellen.map(({ id, label, enabled, hash, tijdzone }) => ({ id, label, enabled, hash, tijdzone })),
    zetBeschikbaar(b) { beschikbaar = b; },
  };
}
