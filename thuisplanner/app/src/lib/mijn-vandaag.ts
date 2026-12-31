// Mijn Vandaag (Vandaag Designlab, variant D; 29 december 2026): welke kaarten iemand ziet, in welke volgorde, hoe breed en
// in- of uitgeklapt. Alleen de eigen weergave; de kaarten lezen dezelfde items als elke andere indeling. Pure regels.
import { leesKaarten, type Kaart } from './kaarten';
export { metKaart, verplaats } from './kaarten';

export type KaartId = 'eerst' | 'gezin' | 'boodschappen' | 'aandacht' | 'plan' | 'bijzonder' | 'later' | 'klaar' | 'verder';
export type MijnKaart = Kaart<KaartId>;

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

/** Wat er bewaard is → precies alle kaarten, elk één keer. */
export const leesMijn = (ruw: unknown): readonly MijnKaart[] => leesKaarten(ruw, MIJN_STANDAARD);

export const isMijnStandaard = (l: readonly MijnKaart[]): boolean => JSON.stringify(l) === JSON.stringify(MIJN_STANDAARD);
