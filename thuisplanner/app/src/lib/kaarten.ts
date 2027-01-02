// Eigen kaarten (Mijn Vandaag en Mijn taken): welke je ziet, in welke volgorde, hoe breed en in- of uitgeklapt. Alleen de eigen
// weergave. Pure regels; welke kaarten er zijn en wat de standaard is, staat in lib/mijn-vandaag.ts en lib/mijn-taken.ts.
export interface Kaart<Id extends string = string> {
  id: Id;
  /** Op het scherm. Verbergen is niet verwijderen. */
  aan: boolean;
  /** Compacte halve kaart; anders de volle breedte. */
  half: boolean;
  /** Ingeklapt: alleen de kop. */
  dicht: boolean;
}

/** Wat er bewaard is → precies alle kaarten, elk één keer. Onbekend valt weg; wat ontbreekt, staat achteraan en uit. */
export function leesKaarten<Id extends string>(ruw: unknown, standaard: readonly Kaart<Id>[]): readonly Kaart<Id>[] {
  if (!Array.isArray(ruw)) return standaard;
  const uit: Kaart<Id>[] = [];
  for (const k of ruw as Partial<Kaart<Id>>[]) {
    if (!k || !standaard.some(x => x.id === k.id) || uit.some(x => x.id === k.id)) continue;
    uit.push({ id: k.id!, aan: k.aan === true, half: k.half === true, dicht: k.dicht === true });
  }
  if (!uit.length) return standaard;
  return [...uit, ...standaard.filter(s => !uit.some(k => k.id === s.id)).map(s => ({ ...s, aan: false }))];
}

/** Eén kaart wijzigen. */
export const metKaart = <Id extends string>(l: readonly Kaart<Id>[], id: Id, deel: Partial<Omit<Kaart<Id>, 'id'>>): Kaart<Id>[] =>
  l.map(k => (k.id === id ? { ...k, ...deel } : k));

/** Een kaart naar een andere plek; buiten de lijst: naar het begin of het einde. */
export function verplaats<Id extends string>(l: readonly Kaart<Id>[], id: Id, naar: number): Kaart<Id>[] {
  const kaart = l.find(k => k.id === id), rest = l.filter(k => k.id !== id);
  if (!kaart) return [...l];
  const plek = Math.max(0, Math.min(rest.length, naar));
  return [...rest.slice(0, plek), kaart, ...rest.slice(plek)];
}
