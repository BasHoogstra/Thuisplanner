// Gezinsfilter voor de agenda: het hele gezin, één lid, of een paar leden samen (zoals "Kinderen").
// Een privé-afspraak van een ander blijft altijd "bezet": het filter bepaalt alleen óf hij te zien is,
// nooit hoeveel details. Zie rechten.ts.
import { taakMensen } from './mensen';
import type { Afspraak, Lid, LidId, Taak } from './types';

/** null = het hele gezin; anders één lid of een paar leden samen. */
export type GezinsFilter = LidId | readonly LidId[] | null;

/** De gekozen leden (leeg = het hele gezin). */
export function gekozenLeden(f: GezinsFilter): readonly LidId[] {
  return f === null ? [] : typeof f === 'string' ? [f] : f;
}

/** Hetzelfde filter, los van de vorm en de volgorde. */
export function zelfdeFilter(a: GezinsFilter, b: GezinsFilter): boolean {
  return [...gekozenLeden(a)].sort().join() === [...gekozenLeden(b)].sort().join();
}

export interface FilterKeuze {
  id: string;
  naam: string;
  filter: GezinsFilter;
  /** De kleur van het lid; een groep heeft er geen. */
  kleur?: string;
}

/**
 * De keuzes voor "Wiens agenda": iedereen, de kinderen samen (bij twee of meer kinderen naast een volwassene) en elk lid.
 * Een huishouden van één persoon heeft niets te kiezen.
 */
export function filterKeuzes(leden: Lid[]): FilterKeuze[] {
  if (leden.length < 2) return [];
  const kinderen = leden.filter(l => l.soort === 'kind');
  return [
    { id: 'iedereen', naam: 'Iedereen', filter: null },
    ...(kinderen.length > 1 && kinderen.length < leden.length ? [{ id: 'kinderen', naam: 'Kinderen', filter: kinderen.map(l => l.id) }] : []),
    ...leden.map(l => ({ id: l.id, naam: l.naam, filter: l.id, kleur: l.kleur })),
  ];
}

/** Past iets bij het filter? Zonder personen hoort het bij het hele gezin, dus bij elke keuze. */
function past(wie: LidId[], f: GezinsFilter): boolean {
  if (f === null || wie.length === 0) return true;
  const leden = gekozenLeden(f);
  return wie.some(id => leden.includes(id));
}

/** Afspraken voor iedereen (geen leden gekozen) horen ook bij elk lid. */
export function afspraakPast(a: Afspraak, f: GezinsFilter): boolean {
  return past(a.wie, f);
}

/**
 * De taken die de gekozen leden oppakken, plus de taken zonder persoon (die horen bij het hele gezin, O7), net als bij
 * afspraken. Besluit 20: "Ik" toont jouw taken plus wat voor het hele gezin is.
 */
export function taakPast(t: Taak, f: GezinsFilter): boolean {
  return past(taakMensen(t), f);
}
