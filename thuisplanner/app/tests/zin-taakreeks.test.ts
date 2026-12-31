// De + en herhalende taken (besluit 15, VITE_HERHAALTAKEN): welke zin wordt welke reeks. Vaste dag: dinsdag 20 oktober 2026.
import { regelUitKeuze } from '../src/lib/taakreeks';
import type { Lid } from '../src/lib/types';
import { begrijp, type Context } from '../src/lib/zin';

const lid = (id: string, naam: string): Lid => ({ id, naam, soort: 'volwassene', kleur: 'red', heeftAccount: true });
const V = '2026-10-20';
const UIT: Context = { vandaag: V, leden: [lid('m-eva', 'Eva'), lid('m-daan', 'Daan')], bekendeBoodschappen: ['Hagelslag'] };
const AAN: Context = { ...UIT, herhaalTaken: true };
const reeks = (zin: string, opties = {}) => {
  const v = begrijp(zin, AAN, opties);
  const r = v.taakHerhaling ? regelUitKeuze(v.taakHerhaling, v.datum ?? V) : null;
  return { soort: v.soort, titel: v.titel, datum: r?.datum, freq: r?.regel.freq, interval: r?.regel.interval, byday: r?.regel.byday, tot: r?.regel.until, meldingen: v.meldingen.map(m => m.soort) };
};

describe('met de schakelaar', () => {
  // Vandaag is een dinsdag. Net als bij afspraken is "elke dinsdag" vanaf de eerstvolgende, niet vandaag.
  it.each([
    ['elke vrijdag stofzuigen', 'Stofzuigen', '2026-10-23', 'weekly', 1, undefined],
    ['elke dag planten water geven', 'Planten water geven', V, 'daily', 1, undefined],
    ['elke dinsdag en donderdag stofzuigen', 'Stofzuigen', '2026-10-22', 'weekly', 1, ['TU', 'TH']],
    ['elke maandag t/m vrijdag bed opmaken', 'Bed opmaken', '2026-10-21', 'weekly', 1, ['MO', 'TU', 'WE', 'TH', 'FR']],
    ['elke werkdag bed opmaken', 'Bed opmaken', V, 'weekly', 1, ['MO', 'TU', 'WE', 'TH', 'FR']],
    ['om de week container aan de weg', 'Container aan de weg', V, 'weekly', 2, undefined],
    ['elke twee weken op vrijdag schoonmaken', 'Schoonmaken', '2026-10-23', 'weekly', 2, undefined],
  ])('%s', (zin, titel, datum, freq, interval, byday) => {
    expect(reeks(zin)).toMatchObject({ soort: 'taak', titel, datum, freq, interval, byday, meldingen: [] });
  });
  it('"tot" is de laatste keer', () => expect(reeks('elke vrijdag tot 20 december stofzuigen')).toMatchObject({ titel: 'Stofzuigen', tot: '2026-12-20' }));
  it('via de snelactie Taken wordt het ook een reeks', () =>
    expect(reeks('stofzuigen elke vrijdag', { soort: 'taak', viaActie: true })).toMatchObject({ soort: 'taak', titel: 'Stofzuigen', freq: 'weekly' }));
  it.each(['om de dag hond uitlaten', 'elk weekend schoonmaken'])('%s kan nog niet: één keer, met een melding', zin =>
    expect(reeks(zin)).toMatchObject({ soort: 'taak', freq: undefined, meldingen: ['herhaling-kan-niet'] }));
  it('met een tijd blijft het een afspraak, met dezelfde meldingen als nu', () => {
    for (const zin of ['elke vrijdag om 16:00 zwemles', 'elke dinsdag en donderdag om 17:00 training', 'om de week voetbal om 19:00']) expect(begrijp(zin, AAN)).toEqual(begrijp(zin, UIT));
  });
});

it('zonder de schakelaar komt er nooit een reeks uit', () => {
  for (const zin of ['elke vrijdag stofzuigen', 'elke dinsdag en donderdag stofzuigen', 'om de week container aan de weg', 'elke werkdag bed opmaken', 'stofzuigen']) {
    expect(begrijp(zin, UIT).taakHerhaling).toBeUndefined();
    expect(begrijp(zin, { ...UIT, herhaalTaken: false })).toEqual(begrijp(zin, UIT));
  }
});
