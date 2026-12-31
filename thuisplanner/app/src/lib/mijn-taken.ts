// Mijn taken (Taken Designlab, variant D; goedgekeurd door Bas, 30 december 2026): welke onderdelen iemand ziet, in welke volgorde,
// hoe breed en in- of uitgeklapt, als kaarten of compact. Alleen de eigen weergave op dit toestel (lib/uiterlijk.ts); de taken
// zelf zijn dezelfde als in elke andere weergave. Pure regels.
import { leesKaarten, type Kaart } from './kaarten';
import { klaarVoorVandaag, onderwerpVan, type Onderwerp, type TakenOverzicht } from './taken-vorm';
import type { Staat } from './acties';
import type { Datum, Taak } from './types';

export type DeelId = 'snel' | 'vandaag' | 'laat' | 'bezig' | 'straks' | 'geen' | Onderwerp | 'klaar';
export type TakenDeel = Kaart<DeelId>;
export type DeelVorm = 'kaarten' | 'compact';
export interface MijnTaken { vorm: DeelVorm; delen: readonly TakenDeel[] }

const NAMEN: Record<DeelId, string> = {
  snel: 'Snel toevoegen', vandaag: 'Vandaag', laat: 'Te laat', bezig: 'Bezig', straks: 'Binnenkort', geen: 'Zonder datum',
  overig: 'Gewone taken', vakanties: 'Vakanties', plannen: 'Plannen', spullen: 'Spullen', klaar: 'Afgerond',
};
export const deelNaam = (id: DeelId): string => NAMEN[id];
export const DEELVORMEN: { id: DeelVorm; naam: string }[] = [{ id: 'kaarten', naam: 'Kaarten' }, { id: 'compact', naam: 'Compact' }];

const deel = (id: DeelId, aan: boolean, half = false, dicht = false): TakenDeel => ({ id, aan, half, dicht });
export const TAKEN_STANDAARD: MijnTaken = Object.freeze({
  vorm: 'kaarten',
  delen: [
    deel('snel', true), deel('vandaag', true), deel('laat', true, true), deel('bezig', true, true), deel('straks', true),
    deel('vakanties', false, true), deel('plannen', false, true), deel('overig', false), deel('spullen', false, true), deel('geen', false),
    deel('klaar', false, false, true),
  ],
});

/** Wat er bewaard is → een geldige indeling. Snel toevoegen is altijd breed en open. */
export function leesMijnTaken(ruw: unknown): MijnTaken {
  const o = ruw && typeof ruw === 'object' ? (ruw as Record<string, unknown>) : {};
  return {
    vorm: DEELVORMEN.find(v => v.id === o.vorm)?.id ?? TAKEN_STANDAARD.vorm,
    delen: leesKaarten(o.delen, TAKEN_STANDAARD.delen).map(d => (d.id === 'snel' ? { ...d, half: false, dicht: false } : d)),
  };
}
export const isTakenStandaard = (m: MijnTaken): boolean =>
  m.vorm === TAKEN_STANDAARD.vorm && JSON.stringify(m.delen) === JSON.stringify(TAKEN_STANDAARD.delen);

/** De taken van een onderdeel. Een taak kan in meer onderdelen staan (vandaag én bij een plan): het blijft één taak. */
export function takenVanDeel(id: DeelId, o: TakenOverzicht, staat: Pick<Staat, 'vakanties' | 'plannen'>, vandaag: Datum): Taak[] {
  switch (id) {
    case 'snel': return [];
    case 'vandaag': return [...o.vandaag, ...klaarVoorVandaag(o, vandaag)];
    case 'laat': return o.teLaat;
    case 'bezig': return o.open.filter(t => t.bezig);
    case 'straks': return o.later;
    case 'geen': return o.zonderDatum;
    case 'klaar': return [...o.klaarVandaag, ...o.klaarEerder];
    default: return o.open.filter(t => onderwerpVan(t, staat).id === id);
  }
}
/** Het getal bij een onderdeel: wat open is; bij Afgerond wat klaar is. */
export const aantalIn = (id: DeelId, lijst: Taak[]): number => (id === 'klaar' ? lijst.length : lijst.filter(t => !t.klaar).length);

/** Open taken die in geen enkel zichtbaar onderdeel staan. Een ingeklapt onderdeel telt als zichtbaar: naam en aantal staan er. */
export function verborgenTaken(delen: readonly TakenDeel[], o: TakenOverzicht, staat: Pick<Staat, 'vakanties' | 'plannen'>, vandaag: Datum): Taak[] {
  const gezien = new Set(delen.filter(d => d.aan).flatMap(d => takenVanDeel(d.id, o, staat, vandaag).map(t => t.id)));
  return o.open.filter(t => !gezien.has(t.id));
}
