// Sessielogboek (P1 "sessiebehoud iPhone", docs/thuisplanner-p1-vervolg-voorstel.md §1): bij een onverwacht
// inlogscherm aantoonbaar weten waarom. Alleen op dit toestel (localStorage, de laatste 50 regels); er wordt niets
// verstuurd. Alleen met VITE_SESSIEDIAGNOSE=aan in de build.
//
// Een regel bevat NOOIT tokens, e-mailadressen, namen of inhoud: alleen vaste woorden, tijden, ja/nee en een korte
// foutcode van Supabase (alleen letters, cijfers en _). Zo kan het logboek veilig in de inbox van het regiebord.

export const LOGBOEK_SLEUTEL = 'thuisplanner-sessielogboek';
export const MAX_REGELS = 50;

export type Gebeurtenis =
  /** De app start: staat er een inlogsessie in de opslag, en wanneer verloopt het toegangstoken (ISO, of null)? */
  | { soort: 'start'; sessie: boolean; verloopt: string | null }
  /** De uitkomst van het herstellen bij het openen. */
  | { soort: 'herstel'; uitkomst: 'sessie' | 'geen' | 'netwerkfout' | 'geweigerd'; foutcode?: string | null }
  /** supabase-js heeft het toegangstoken vernieuwd. */
  | { soort: 'vernieuwd' }
  /** Afgemeld: door de gebruiker (hier of overal), door de toegangspoort (TPA01/TPA02), of door Supabase zelf. */
  | { soort: 'afgemeld'; reden: 'gebruiker' | 'gebruiker-overal' | 'TPA01' | 'TPA02' | 'supabase' }
  /** De app komt terug uit de achtergrond. */
  | { soort: 'zichtbaar' }
  /** Na een geslaagde inlog: blijvende opslag aangevraagd; gekregen ja/nee (null: niet ondersteund). */
  | { soort: 'blijvend'; gekregen: boolean | null };

export type Regel = Gebeurtenis & {
  tijd: string;
  versie: string;
  weergave: 'standalone' | 'browser';
  /** navigator.storage.persisted(): heeft de browser deze opslag als blijvend gemarkeerd (null: niet ondersteund)? */
  blijvend: boolean | null;
};

/** Een foutcode van Supabase, of 'onbekend': nooit vrije tekst (een melding kan een adres bevatten). */
export function veiligeCode(e: unknown): string | null {
  if (!e) return null;
  const f = e as { code?: unknown; status?: unknown; name?: unknown };
  const delen: string[] = [];
  if (typeof f.code === 'string' && /^[a-z0-9_]{1,40}$/i.test(f.code)) delen.push(f.code);
  if (typeof f.status === 'number' && Number.isInteger(f.status)) delen.push(String(f.status));
  if (!delen.length && typeof f.name === 'string' && /^[A-Za-z]{1,40}$/.test(f.name)) delen.push(f.name);
  return delen.length ? delen.join(' ') : 'onbekend';
}

/** Het verloopmoment van het toegangstoken uit de bewaarde sessie (alleen expires_at; de rest wordt niet gelezen). */
export function bewaardeSessie(ruw: string | null): { sessie: boolean; verloopt: string | null } {
  if (!ruw) return { sessie: false, verloopt: null };
  try {
    const exp = (JSON.parse(ruw) as { expires_at?: unknown } | null)?.expires_at;
    return { sessie: true, verloopt: typeof exp === 'number' && Number.isFinite(exp) ? new Date(exp * 1000).toISOString() : null };
  } catch {
    return { sessie: true, verloopt: null };
  }
}

export function weergave(w: { matchMedia?: (q: string) => { matches: boolean }; navigator?: unknown } = globalThis as never): 'standalone' | 'browser' {
  try {
    if ((w.navigator as { standalone?: boolean } | undefined)?.standalone === true) return 'standalone';
    return w.matchMedia?.('(display-mode: standalone)').matches ? 'standalone' : 'browser';
  } catch {
    return 'browser';
  }
}

async function isBlijvend(): Promise<boolean | null> {
  try {
    const s = globalThis.navigator?.storage;
    return typeof s?.persisted === 'function' ? await s.persisted() : null;
  } catch {
    return null;
  }
}

function opslag(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function leesLogboek(o: Storage | null = opslag()): Regel[] {
  try {
    const lijst = JSON.parse(o?.getItem(LOGBOEK_SLEUTEL) ?? '[]') as unknown;
    return Array.isArray(lijst) ? lijst as Regel[] : [];
  } catch {
    return [];
  }
}

export const VERSIE: string = import.meta.env.VITE_BUILD_VERSIE || 'onbekend';

/** Eén regel toevoegen (de oudste valt eraf boven de 50). Fouten (geen opslag, vol) worden stil genegeerd. */
export async function noteer(g: Gebeurtenis, o: Storage | null = opslag(), nu: () => Date = () => new Date()): Promise<void> {
  const regel: Regel = { ...g, tijd: nu().toISOString(), versie: VERSIE, weergave: weergave(), blijvend: await isBlijvend() };
  try {
    if (!o) return;
    const lijst = [...leesLogboek(o), regel].slice(-MAX_REGELS);
    o.setItem(LOGBOEK_SLEUTEL, JSON.stringify(lijst));
  } catch { /* geen opslag of vol: dan geen logboek */ }
}

/** Blijvende opslag aanvragen (na een geslaagde inlog) en de uitkomst noteren. */
export async function vraagBlijvendeOpslag(): Promise<void> {
  let gekregen: boolean | null = null;
  try {
    const s = globalThis.navigator?.storage;
    if (typeof s?.persist === 'function') gekregen = await s.persist();
  } catch { gekregen = null; }
  await noteer({ soort: 'blijvend', gekregen });
}

const JA = (b: boolean | null) => b === null ? 'onbekend' : b ? 'ja' : 'nee';

/** De leesbare tekst van één regel, zoals op het diagnosescherm en in "Kopieer". */
export function regelTekst(r: Regel): string {
  let wat: string;
  switch (r.soort) {
    case 'start': wat = r.sessie ? `start: sessie in de opslag (verloopt ${r.verloopt ?? 'onbekend'})` : 'start: geen sessie'; break;
    case 'herstel': wat = `herstel: ${r.uitkomst}${r.foutcode ? ` (${r.foutcode})` : ''}`; break;
    case 'vernieuwd': wat = 'vernieuwd'; break;
    case 'afgemeld': wat = `afgemeld: ${r.reden}`; break;
    case 'zichtbaar': wat = 'zichtbaar'; break;
    case 'blijvend': wat = `blijvende opslag aangevraagd: ${JA(r.gekregen)}`; break;
    default: wat = 'onbekend';
  }
  return `${r.tijd} · ${r.versie} · ${r.weergave} · ${wat} · blijvend: ${JA(r.blijvend)}`;
}

export function logboekTekst(o: Storage | null = opslag()): string {
  return leesLogboek(o).map(regelTekst).join('\n');
}
