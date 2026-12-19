// Agenda 2.0, B: tijdens het typen lichten de herkende woorden op in de zin. Een laag bovenop lib/zin.ts: de herkenning
// legt zelf vast welk woord bij welk onderdeel hoort (onderdeelPerWoord), en alleen wat de kaart echt gebruikt. Zo licht
// "vanmiddag" bij een boodschap niet op (een dag kan daar nog niet), de namen bij een taak voor twee ook niet, en een
// onderdeel dat je terugzette evenmin. Hier wordt de zin dus niet nog eens gelezen.
import type { Onderdeel, Voorstel } from './zin';

export interface Stuk { tekst: string; onderdeel?: Onderdeel }

/**
 * De zin in stukken, met bij elk herkend stuk het onderdeel. Witruimte blijft precies zoals getypt, zodat de stukken
 * achter elkaar weer de zin zijn (het scherm legt ze letter voor letter onder het invoerveld). De woorden tellen zoals de
 * herkenning ze telt: gesplitst op witruimte.
 */
export function markeer(tekst: string, v: Pick<Voorstel, 'onderdeelPerWoord'>): Stuk[] {
  const stukken: Stuk[] = [];
  const voeg = (s: string, onderdeel?: Onderdeel) => {
    if (!s) return;
    const vorige = stukken[stukken.length - 1];
    if (vorige && vorige.onderdeel === onderdeel) vorige.tekst += s;
    else stukken.push(onderdeel ? { tekst: s, onderdeel } : { tekst: s });
  };
  let pos = 0, vorig: Onderdeel | undefined;
  [...tekst.matchAll(/\S+/g)].forEach((m, i) => {
    const o = v.onderdeelPerWoord[i] ?? undefined;
    // De spatie tussen twee woorden van hetzelfde onderdeel hoort erbij: "om 15:00" is één stuk.
    voeg(tekst.slice(pos, m.index), o && o === vorig ? o : undefined);
    voeg(m[0], o);
    pos = m.index + m[0].length;
    vorig = o;
  });
  voeg(tekst.slice(pos));
  return stukken;
}
