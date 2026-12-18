// Een adres uit een melding (contract pushmeldingen §7): welke afspraak of taak het is, en of het al te beoordelen is.
import { vindAfspraak, voorkomenId } from '../herhaling';
import { isTaak } from '../vandaag';
import { isBezetVanAnder } from '../rechten';
import type { Datum, Item } from '../types';

export type ItemDoel = { soort: 'afspraak'; id: string; datum: Datum | null } | { soort: 'taak'; id: string };

/**
 * null: nog wachten. Het item staat er nog niet en de gegevens zijn nog nooit van de server opgehaald (de eerste ronde
 * loopt, of het toestel was meteen offline): dan het doel bewaren, zodat een netwerkfout de link niet wegneemt en er
 * geen onterecht "er niet (meer)" komt (review PR #98).
 * Anders: gevonden (het id om te openen, of null bij weg of een privé-afspraak van een ander) en de dag om te tonen.
 */
export function beslisDoel(doel: ItemDoel, items: Item[], ik: string, opgehaald: boolean): { gevonden: string | null; datum: Datum | null } | null {
  if (doel.soort === 'afspraak') {
    const los = items.find(i => i.id === doel.id);
    const a = los?.soort === 'afspraak' && (!los.herhaling || !doel.datum) ? los
      : doel.datum ? vindAfspraak(items, voorkomenId(doel.id, doel.datum)) : undefined;
    if (!a && !opgehaald) return null;
    return { gevonden: a && !isBezetVanAnder(a, ik) ? a.id : null, datum: doel.datum ?? (a?.soort === 'afspraak' ? a.datum : null) };
  }
  // Een herhalende taak: de keer die nu open staat.
  const t = items.find(i => i.id === doel.id && i.soort === 'taak') ?? items.filter(isTaak).find(i => i.voorkomenVan === doel.id && !i.klaar);
  if (!t && !opgehaald) return null;
  return { gevonden: t ? t.id : null, datum: null };
}
