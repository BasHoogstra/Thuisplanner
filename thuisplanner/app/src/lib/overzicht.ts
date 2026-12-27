// Wat de indelingen van het Overzicht extra uitrekenen (UX-upgrade 2027, fase 2), bovenop lib/vandaag.ts. Pure functies.
// Alles komt uit dezelfde items; er wordt niets apart opgeslagen.
import { maandagVan, plusDagen } from './datum';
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

export interface WeekDag { datum: Datum; afspraken: Afspraak[] }

/** De zeven dagen van een week; verschuiving 0 is deze week. */
export function weekVan(items: Item[], vandaag: Datum, verschuiving = 0): WeekDag[] {
  const maandag = plusDagen(maandagVan(vandaag), 7 * verschuiving);
  return Array.from({ length: 7 }, (_, n) => plusDagen(maandag, n)).map(datum => ({ datum, afspraken: afsprakenOp(items, datum) }));
}

/**
 * De open taken die níet op een van de getoonde dagen staan, per groep. "Deze week" in taakGroep is de komende zeven dagen,
 * dus op zaterdag hoort de taak van maandag hier wel bij. Staat vandaag in beeld, dan staat daar ook wat te laat is.
 */
export function takenBuiten(items: Item[], vandaag: Datum, getoond: readonly Datum[], opties: Omit<GroepOpties, 'dagen'> = {}): Record<TaakGroep, number> {
  const inBeeld = (t: Taak) => t.datum !== null && (getoond.includes(t.datum) || (t.datum < vandaag && getoond.includes(vandaag)));
  return takenOverzicht(items.filter(i => !isTaak(i) || !inBeeld(i)), vandaag, 0, opties).rest;
}
