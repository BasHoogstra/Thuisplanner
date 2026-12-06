// Pushmeldingen fase 1, spoor 1c: dit toestel afmelden bij uitloggen (ontwerp §6.6), zonder React.
//
// Eén plek voor elke uitlogroute: Sessie.uitloggen() en uitloggenOveral() roepen dit aan vóór het afmelden van het
// account, dus ook vanaf het uitnodigingsscherm of het welkomstscherm (review PR #98). Eerst unregister_push_device
// (hoogstens AFMELDEN_MS), dan altijd het abonnement op dit toestel opzeggen, ook als de server niet (op tijd)
// antwoordde. Alleen een abonnement waarvan de server zeker weet dat het niet van dit account is (en zonder merkje),
// blijft staan: bijvoorbeeld dat van de pushproef.
//
// "Dit account zette meldingen aan op dit toestel" staat als merkje per account op dit toestel (id en hash, geen
// endpoint of sleutel).
import { endpointHash, type MeldingenApi } from './api';
import type { PushToestel } from './toestel';

export interface Merkje { id: string; hash: string }
export type Opslag = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const VOORVOEGSEL = 'thuisplanner-meldingen:';

export function leesMerkje(opslag: Opslag | undefined, account: string): Merkje | null {
  try {
    const t = opslag?.getItem(VOORVOEGSEL + account);
    const m = t ? JSON.parse(t) as Partial<Merkje> : null;
    return m && typeof m.id === 'string' && typeof m.hash === 'string' ? { id: m.id, hash: m.hash } : null;
  } catch { return null; }
}

export function bewaarMerkje(opslag: Opslag | undefined, account: string, m: Merkje | null) {
  try {
    if (m) opslag?.setItem(VOORVOEGSEL + account, JSON.stringify(m));
    else opslag?.removeItem(VOORVOEGSEL + account);
  } catch { /* geen opslag: de volgende start vraagt het de server */ }
}

/** Een geheugenopslag (de demo: herladen begint opnieuw, zoals de rest van de demo). */
export function geheugenOpslag(): Opslag {
  const m = new Map<string, string>();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } };
}

let standaard: Opslag | undefined;
/**
 * localStorage, of een geheugenopslag als de browser die weigert (de getter kan een SecurityError werpen; review
 * PR #98). Steeds hetzelfde object, zodat de hook niet bij elke render opnieuw begint.
 */
export function standaardOpslag(): Opslag {
  if (standaard) return standaard;
  try {
    const ls = globalThis.localStorage;
    standaard = ls ?? geheugenOpslag();
  } catch {
    standaard = geheugenOpslag();
  }
  return standaard;
}

/** Hoogstens `ms` wachten; uitloggen mag nooit blijven hangen op een trage verbinding. */
export function binnen<T>(werk: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(undefined), ms);
    werk.then(w => { clearTimeout(t); resolve(w); }, () => { clearTimeout(t); resolve(undefined); });
  });
}

export const AFMELDEN_MS = 4000;
/** Het abonnement op dit toestel lezen of opzeggen (lokaal, normaal meteen klaar). */
export const ZEG_OP_MS = 1000;

export interface AfmeldOpties {
  api: MeldingenApi;
  toestel: PushToestel;
  account: string;
  opslag?: Opslag;
  /** Overal uitloggen: daarna ook alle andere pushtoestellen van dit account bij de server weg (review PR #98). */
  alleToestellen?: boolean;
}

/** Dit toestel weg bij de server en het abonnement opgezegd; daarna geen merkje meer. Gooit nooit. */
export async function afmeldenToestel({ api, toestel, account, opslag = standaardOpslag(), alleToestellen = false }: AfmeldOpties): Promise<void> {
  try {
    const m = leesMerkje(opslag, account);
    const sub = await binnen(toestel.abonnement(), ZEG_OP_MS);
    let antwoord = false;
    let vanDitAccount = !!m;
    await binnen((async () => {
      let id = m?.id ?? null;
      if (sub) {
        const r = await api.toestellen(await endpointHash(sub.endpoint));
        const dit = r.ok ? r.data.find(t => t.isDitToestel) : undefined;
        if (dit) { id = dit.id; vanDitAccount = true; }
        antwoord = r.ok;
      }
      if (id) await api.verwijder(id);
    })(), AFMELDEN_MS);
    if (sub && (vanDitAccount || !antwoord)) await binnen(toestel.zegOp(), ZEG_OP_MS);
    if (alleToestellen) {
      await binnen((async () => {
        const r = await api.toestellen(null);
        if (r.ok) await Promise.all(r.data.map(t => api.verwijder(t.id)));
      })(), AFMELDEN_MS);
    }
  } catch { /* uitloggen gaat altijd door */ }
  bewaarMerkje(opslag, account, null);
}
