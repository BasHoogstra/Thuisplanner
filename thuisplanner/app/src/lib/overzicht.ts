// Wat de indelingen van het Overzicht extra uitrekenen (UX-upgrade 2027, fase 2), bovenop lib/vandaag.ts. Pure functies.
// Alles komt uit dezelfde items; er wordt niets apart opgeslagen.
import { maandagVan, plusDagen, verschilInDagen } from './datum';
import { taakMensen } from './mensen';
import { isBezetVanAnder } from './rechten';
import type { Afspraak, Datum, Item, Lid, LidId, Taak, Tijd } from './types';
import { afsprakenOp, isTaak, isVoorbij, takenOverzicht, takenVandaag, type GroepOpties, type TaakGroep } from './vandaag';

export interface LidVandaag {
  /** null: voor het hele gezin, of een taak van niemand in het bijzonder. */
  lid: Lid | null;
  afspraken: Afspraak[];
  taken: Taak[];
}

/** Per gezinslid wat er vandaag nog komt (met de taken die te laat zijn), en als laatste wat voor iedereen is. */
export function vandaagPerLid(items: Item[], vandaag: Datum, nu: Tijd, leden: Lid[], zonder: ReadonlySet<string> = new Set()): LidVandaag[] {
  const afspraken = afsprakenOp(items, vandaag).filter(a => !isVoorbij(a, nu) && !zonder.has(a.id));
  const taken = takenVandaag(items, vandaag);
  const bekend = new Set(leden.map(l => l.id));
  const van = (ids: LidId[]) => ids.filter(id => bekend.has(id));   // een oud-lid: dan bij "Samen", nooit weg
  return [
    ...leden.map(lid => ({ lid, afspraken: afspraken.filter(a => a.wie.includes(lid.id)), taken: taken.filter(t => taakMensen(t).includes(lid.id)) })),
    { lid: null, afspraken: afspraken.filter(a => !van(a.wie).length), taken: taken.filter(t => !van(taakMensen(t)).length) },
  ];
}

const BIJZONDER = /\b(jarig|verjaardag|trouwdag|jubileum|feestdag)\b/i;

/**
 * De bijzondere dagen van vandaag: afspraken voor de hele dag die elk jaar terugkomen, of die zo heten ("Oma jarig").
 * Nooit de privé-afspraak van een ander.
 */
export function bijzondereDagen(items: Item[], vandaag: Datum, ik: LidId): Afspraak[] {
  return afsprakenOp(items, vandaag).filter(a => a.start === undefined && !isBezetVanAnder(a, ik)
    && (a.herhaling?.freq === 'jaarlijks' || BIJZONDER.test(a.titel ?? '')));
}

export interface Aankomend { afspraak: Afspraak; datum: Datum; dagen: number }

/** De eerste bijzondere dag na vandaag, hoogstens twee weken vooruit (net als de vakantiekaart). */
export function aankomendeDag(items: Item[], vandaag: Datum, ik: LidId, vooruit = 14): Aankomend | undefined {
  for (let n = 1; n <= vooruit; n++) {
    const datum = plusDagen(vandaag, n);
    const afspraak = bijzondereDagen(items, datum, ik)[0];
    if (afspraak) return { afspraak, datum, dagen: verschilInDagen(vandaag, datum) };
  }
}

/** "over 40 min", "over 1 u 40", "over 3 uur"; leeg als het al begonnen is. */
export function overTijd(nu: Tijd, start: Tijd): string {
  const min = (t: Tijd) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const n = min(start) - min(nu), u = Math.floor(n / 60), m = n % 60;
  if (n <= 0) return '';
  return `over ${u === 0 ? `${m} min` : m === 0 ? `${u} uur` : `${u} u ${String(m).padStart(2, '0')}`}`;
}

export interface WeekDag { datum: Datum; afspraken: Afspraak[] }

/** De zeven dagen van een week; verschuiving 0 is deze week. */
export function weekVan(items: Item[], vandaag: Datum, verschuiving = 0): WeekDag[] {
  const maandag = plusDagen(maandagVan(vandaag), 7 * verschuiving);
  return Array.from({ length: 7 }, (_, n) => plusDagen(maandag, n)).map(datum => ({ datum, afspraken: afsprakenOp(items, datum) }));
}

/**
 * De open taken die níet op een van de getoonde dagen staan, per groep. "Deze week" in taakGroep is de komende zeven dagen,
 * dus op zaterdag hoort de taak van maandag hier wel bij. Wat te laat is, staat alleen bij vandaag, niet op de eigen dag.
 */
export function takenBuiten(items: Item[], vandaag: Datum, getoond: readonly Datum[], opties: Omit<GroepOpties, 'dagen'> = {}): Record<TaakGroep, number> {
  const inBeeld = (t: Taak) => t.datum !== null && getoond.includes(t.datum < vandaag ? vandaag : t.datum);
  return takenOverzicht(items.filter(i => !isTaak(i) || !inBeeld(i)), vandaag, 0, opties).rest;
}

/**
 * Staat er iets wat een indeling kan laten zien? Een afspraak van deze week of later (ook een hele dag, ook een reeks), een taak
 * die open is of vandaag klaar kwam, of een open boodschap. Zo nee, dan nodigt het Overzicht uit om te beginnen.
 */
export const ietsGepland = (items: Item[], vandaag: Datum): boolean => items.some(i => i.soort === 'afspraak'
  ? !!i.herhaling || (i.eindDatum ?? i.datum) >= plusDagen(vandaag, -7)
  : i.soort === 'taak' ? !i.klaar || i.klaarOp === vandaag
  : i.soort === 'boodschap' && !i.afgevinkt);   // van een herhalende taak tellen haar keren (metKeren), niet de reeks zelf
