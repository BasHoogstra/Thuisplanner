// Mijn Vandaag (Vandaag Designlab, variant D; 29 december 2026): welke kaarten iemand ziet, in welke volgorde, hoe breed en
// in- of uitgeklapt. Alleen de eigen weergave; de kaarten lezen dezelfde items als elke andere indeling. Pure regels.
export type KaartId = 'eerst' | 'gezin' | 'boodschappen' | 'aandacht' | 'plan' | 'bijzonder' | 'later' | 'klaar' | 'verder';
export interface MijnKaart {
  id: KaartId;
  /** Op het scherm. Verbergen is niet verwijderen. */
  aan: boolean;
  /** Compacte halve kaart; anders de volle breedte. */
  half: boolean;
  /** Ingeklapt: alleen de kop. */
  dicht: boolean;
}

/** Dezelfde lijst staat in de database (private.overzicht_geldig, migratie 20261218120000). */
export const KAARTEN: { id: KaartId; naam: string }[] = [
  { id: 'eerst', naam: 'Eerstvolgende afspraak' },
  { id: 'gezin', naam: 'Gezinsleden' },
  { id: 'boodschappen', naam: 'Boodschappen' },
  { id: 'aandacht', naam: 'Vraagt nu aandacht' },
  { id: 'plan', naam: 'Dagplanning' },
  { id: 'bijzonder', naam: 'Bijzondere dagen' },
  { id: 'later', naam: 'Later op de dag' },
  { id: 'klaar', naam: 'Afgeronde taken' },
  { id: 'verder', naam: 'Vakantie en suggestie' },
];
export const kaartNaam = (id: KaartId): string => KAARTEN.find(k => k.id === id)!.naam;

export const MIJN_STANDAARD: readonly MijnKaart[] = KAARTEN.map(({ id }, i) => (
  { id, aan: i < 5, half: id === 'gezin' || id === 'boodschappen', dicht: false }));

/** Wat er bewaard is → precies alle kaarten, elk één keer. Onbekend valt weg; wat ontbreekt, staat achteraan en uit. */
export function leesMijn(ruw: unknown): readonly MijnKaart[] {
  if (!Array.isArray(ruw)) return MIJN_STANDAARD;
  const uit: MijnKaart[] = [];
  for (const k of ruw as Partial<MijnKaart>[]) {
    if (!k || !KAARTEN.some(x => x.id === k.id) || uit.some(x => x.id === k.id)) continue;
    uit.push({ id: k.id!, aan: k.aan === true, half: k.half === true, dicht: k.dicht === true });
  }
  if (!uit.length) return MIJN_STANDAARD;
  return [...uit, ...MIJN_STANDAARD.filter(s => !uit.some(k => k.id === s.id)).map(s => ({ ...s, aan: false }))];
}

export const isMijnStandaard = (l: readonly MijnKaart[]): boolean => JSON.stringify(l) === JSON.stringify(MIJN_STANDAARD);

/** Eén kaart wijzigen. */
export const metKaart = (l: readonly MijnKaart[], id: KaartId, deel: Partial<Omit<MijnKaart, 'id'>>): MijnKaart[] =>
  l.map(k => (k.id === id ? { ...k, ...deel } : k));

/** Een kaart naar een andere plek; buiten de lijst: naar het begin of het einde. */
export function verplaats(l: readonly MijnKaart[], id: KaartId, naar: number): MijnKaart[] {
  const kaart = l.find(k => k.id === id), rest = l.filter(k => k.id !== id);
  if (!kaart) return [...l];
  const plek = Math.max(0, Math.min(rest.length, naar));
  return [...rest.slice(0, plek), kaart, ...rest.slice(plek)];
}
