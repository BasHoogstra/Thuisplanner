// De weergaven van Taken (Taken Designlab, 30 december 2026): Focus, Per onderwerp en Voortgang naast de bestaande lijst.
// Hier staat alleen welke taak waar komt. Alles is afgeleid van dezelfde taken met dezelfde regels als de lijst (takenBeeld en
// takenZonderDatum); er wordt niets apart bewaard.
import { takenBeeld } from './agenda';
import { plusDagen } from './datum';
import { taakPast, type GezinsFilter } from './filter';
import type { Staat } from './acties';
import type { Datum, Taak } from './types';
import { TAAKWEERGAVE_STANDAARD } from './vakantie';
import { takenZonderDatum } from './vandaag';

type Bron = Pick<Staat, 'items' | 'vakanties' | 'plannen'>;
export interface TakenOverzicht {
  teLaat: Taak[]; vandaag: Taak[]; later: Taak[]; zonderDatum: Taak[];
  /** Alles wat open is: te laat, vandaag, later en zonder datum. */ open: Taak[];
  /** Vandaag afgerond, en de rest van de afgelopen week. */ klaarVandaag: Taak[]; klaarEerder: Taak[];
}

export function takenOverzicht(staat: Bron, filter: GezinsFilter, vandaag: Datum): TakenOverzicht {
  const { teLaat, vandaag: nu, later, klaar } = takenBeeld(staat, filter, vandaag);
  const zonder = takenZonderDatum(staat.items, staat.vakanties, vandaag, TAAKWEERGAVE_STANDAARD.agenda).filter(t => taakPast(t, filter));
  const zonderDatum = zonder.filter(t => !t.klaar);
  // Zonder datum en zonder afvinkdag is niet te zeggen hoe oud het is: dan blijft de taak te vinden.
  const alleKlaar = [...klaar, ...zonder.filter(t => t.klaar && (t.klaarOp ?? vandaag) >= plusDagen(vandaag, -7))];
  return {
    teLaat, vandaag: nu, later, zonderDatum, open: [...teLaat, ...nu, ...later, ...zonderDatum],
    klaarVandaag: alleKlaar.filter(t => t.klaarOp === vandaag), klaarEerder: alleKlaar.filter(t => t.klaarOp !== vandaag),
  };
}

/**
 * Wat vandaag is afgerond en bij vandaag hoort. Een taak van een latere dag die al af is telt niet mee, en een taak zonder datum
 * ook niet.
 */
export const klaarVoorVandaag = (o: TakenOverzicht, vandaag: Datum): Taak[] => o.klaarVandaag.filter(t => t.datum && t.datum <= vandaag);

export type Onderwerp = 'vakanties' | 'plannen' | 'spullen' | 'overig';
export const ONDERWERPEN: { id: Onderwerp; naam: string }[] = [
  { id: 'overig', naam: 'Gewone taken' }, { id: 'vakanties', naam: 'Vakanties' }, { id: 'plannen', naam: 'Plannen' }, { id: 'spullen', naam: 'Spullen' },
];

/**
 * Waar een taak bij hoort. Alleen de koppelingen die er echt zijn (vakantie, plan, spul); verwijst een taak naar iets dat er
 * niet meer is, of naar niets, dan is het een gewone taak. Raden uit de titel doen we niet. naam: de vakantie of het plan zelf.
 */
export function onderwerpVan(t: Taak, staat: Pick<Bron, 'vakanties' | 'plannen'>): { id: Onderwerp; naam?: string } {
  const plan = t.planId ? staat.plannen?.find(p => p.id === t.planId) : undefined;
  if (plan) return { id: 'plannen', naam: plan.titel };
  const vakantie = t.vakantieId ? staat.vakanties.find(v => v.id === t.vakantieId) : undefined;
  if (vakantie) return { id: 'vakanties', naam: vakantie.naam };
  return { id: t.spulId ? 'spullen' : 'overig' };
}

/** Per onderwerp wat open is en wat vandaag is afgerond. Een onderwerp zonder taken staat er niet. */
export function perOnderwerp(o: TakenOverzicht, staat: Pick<Bron, 'vakanties' | 'plannen'>) {
  return ONDERWERPEN.map(w => {
    const hoort = (t: Taak) => onderwerpVan(t, staat).id === w.id;
    return { ...w, open: o.open.filter(hoort), klaar: o.klaarVandaag.filter(hoort) };
  }).filter(w => w.open.length + w.klaar.length > 0);
}
