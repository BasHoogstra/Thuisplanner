// Herhalende taken (besluit 15): welke keren van een reeks zijn er, en hoe staat elke keer ervoor?
// Puur: geen opslag, geen sync en geen schermen. De regel zelf (welke datums) komt uit herhaalregel.ts; hier staat alleen
// wat taken eigen is: afvinken per keer, "alleen deze" en gemiste keren.
import { plusDagen, verschilInDagen } from './datum';
import { datumsTussen, type Herhaalregel } from './herhaalregel';
import type { Datum } from './types';

/** Zo lang blijft een gemiste keer hoogstens staan (keuze van Bas, 16 december); de volgende keer vervangt hem eerder. */
export const GEMIST_DAGEN = 7;

/**
 * Wat er van één keer is vastgelegd. Geen regel betekent: open.
 * - overgeslagen: "alleen deze" verwijderd;
 * - losgemaakt: "alleen deze" gewijzigd; die keer is nu een gewone taak en hoort hier niet meer bij.
 */
export interface KeerAfwijking {
  datum: Datum;
  staat: 'open' | 'gedaan' | 'overgeslagen' | 'losgemaakt';
}

export interface TaakReeks {
  /** De eerste keer. */
  anker: Datum;
  regel: Herhaalregel;
  afwijkingen: readonly KeerAfwijking[];
}

export interface TaakKeer {
  datum: Datum;
  staat: 'open' | 'gedaan' | 'gemist';
}

/**
 * De keren van een reeks in [van, tot], oplopend. Een open keer van vóór vandaag is gemist. Hij blijft staan tot de
 * volgende keer die niet is overgeslagen, en hoogstens GEMIST_DAGEN dagen; daarna valt hij weg. Afgevinkte keren blijven.
 * Een afwijking op een dag die niet (meer) bij de regel hoort, telt niet mee.
 */
export function kerenTussen(reeks: TaakReeks, van: Datum, tot: Datum, vandaag: Datum): TaakKeer[] {
  const staatVan = new Map(reeks.afwijkingen.map(a => [a.datum, a.staat]));
  const vervangen = (datum: Datum) =>
    datumsTussen(reeks.anker, reeks.regel, plusDagen(datum, 1), vandaag).some(d => staatVan.get(d) !== 'overgeslagen');

  const uit: TaakKeer[] = [];
  for (const datum of datumsTussen(reeks.anker, reeks.regel, van, tot)) {
    const staat = staatVan.get(datum) ?? 'open';
    if (staat === 'overgeslagen' || staat === 'losgemaakt') continue;
    if (staat === 'gedaan' || datum >= vandaag) uit.push({ datum, staat });
    else if (verschilInDagen(datum, vandaag) <= GEMIST_DAGEN && !vervangen(datum)) uit.push({ datum, staat: 'gemist' });
  }
  return uit;
}
