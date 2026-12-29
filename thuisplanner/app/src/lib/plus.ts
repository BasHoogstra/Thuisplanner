// De centrale +: de persoonlijke snelacties en wat iemand eerder koos (Plus Designlab, variant B; 29 december 2026).
// Beide staan per gezinslid op dit toestel, nooit op de server, en verdwijnen bij afmelden. De demo onthoudt ze tot de
// pagina sluit. Leren gebeurt alleen van een uitdrukkelijke keuze, nooit van een privé-afspraak, en is te wissen.
import type { LidId } from './types';
import { sleutelVan, type Soort } from './zin';

export type SnelactieId = 'boodschappen' | 'agenda' | 'taken' | 'spullen' | 'documenten' | 'verjaardagen' | 'vakantie';
export const SNELACTIES: { id: SnelactieId; naam: string; standaard: boolean }[] = [
  { id: 'boodschappen', naam: 'Boodschappen', standaard: true },
  { id: 'agenda', naam: 'Agenda', standaard: true },
  { id: 'taken', naam: 'Taken', standaard: true },
  { id: 'spullen', naam: 'Spullen', standaard: true },
  { id: 'documenten', naam: 'Documenten', standaard: true },
  { id: 'verjaardagen', naam: 'Verjaardagen', standaard: true },
  { id: 'vakantie', naam: 'Vakantie', standaard: false },
];

/** Wat iemand eerder koos: de soort bij een omschrijving, en wie er met een bijna-naam bedoeld werd (null: niemand). */
export interface Geheugen { soort: Record<string, Soort>; naam: Record<string, LidId | null> }

const ACTIES = 'thuisplanner-snelacties:', GELEERD = 'thuisplanner-geleerd:', MAX = 200;
const SOORTEN: unknown[] = ['afspraak', 'taak', 'boodschap'];
const demo = new Map<string, string>();

function lees(sleutel: string, toestel: boolean): unknown {
  try { return JSON.parse((toestel ? globalThis.localStorage?.getItem(sleutel) : demo.get(sleutel)) ?? 'null'); } catch { return null; }
}
function schrijf(sleutel: string, waarde: unknown, toestel: boolean): void {
  const s = JSON.stringify(waarde);
  if (!toestel) { demo.set(sleutel, s); return; }
  try { globalThis.localStorage?.setItem(sleutel, s); } catch { /* geen opslag: geldt tot het sluiten */ }
}

export function leesSnelacties(lid: LidId, toestel: boolean): SnelactieId[] {
  const x = lees(ACTIES + lid, toestel);
  return SNELACTIES.filter(a => (Array.isArray(x) ? x.includes(a.id) : a.standaard)).map(a => a.id);
}
export const bewaarSnelacties = (lid: LidId, lijst: SnelactieId[], toestel: boolean): void => schrijf(ACTIES + lid, lijst, toestel);

const paren = (x: unknown, goed: (w: unknown) => boolean) =>
  Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([, w]) => goed(w)));
export function leesGeheugen(lid: LidId, toestel: boolean): Geheugen {
  const x = lees(GELEERD + lid, toestel) as Partial<Geheugen> | null;
  return { soort: paren(x?.soort, w => SOORTEN.includes(w)) as Geheugen['soort'], naam: paren(x?.naam, w => w === null || typeof w === 'string') as Geheugen['naam'] };
}

/** De nieuwste keuze achteraan; de oudste valt af. */
function met<T>(o: Record<string, T>, sleutel: string, waarde: T): Record<string, T> {
  const { [sleutel]: _oud, ...rest } = o;
  return Object.fromEntries([...Object.entries(rest), [sleutel, waarde] as const].slice(-MAX));
}
export function leerSoort(lid: LidId, omschrijving: string, soort: Soort, toestel: boolean): void {
  const g = leesGeheugen(lid, toestel);
  if (omschrijving) schrijf(GELEERD + lid, { ...g, soort: met(g.soort, omschrijving, soort) }, toestel);
}
export function leerNaam(lid: LidId, woord: string, wie: LidId | null, toestel: boolean): Geheugen {
  const g = leesGeheugen(lid, toestel), nieuw = { ...g, naam: met(g.naam, sleutelVan(woord), wie) };
  schrijf(GELEERD + lid, nieuw, toestel);
  return nieuw;
}
export const wisGeheugen = (lid: LidId, toestel: boolean): void => schrijf(GELEERD + lid, null, toestel);

/** Bij afmelden: niets hiervan blijft achter op het toestel. */
export function vergeetPlus(): void {
  demo.clear();
  try {
    const ls = globalThis.localStorage;
    Object.keys(ls).filter(k => k.startsWith(ACTIES) || k.startsWith(GELEERD)).forEach(k => ls.removeItem(k));
  } catch { /* niets te wissen */ }
}
