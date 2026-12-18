// Het tijdraster van de dag (Agenda 2.0, variant A): waar een afspraak staat op de uren van de dag. Pure functies, los getest
// (tests/tijdraster.test.ts). Eén minuut is één pixel, dus een uur is 60 pixels hoog.
import type { Afspraak, Tijd } from './types';

/** Een blok is minstens zo hoog als een tikvlak (44 px met 1 px ruimte); korter zou niet te raken zijn. */
export const MINSTENS = 45;
const DAG = 24 * 60;

export function minuten(t: Tijd): number {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
}

export interface Blok {
  a: Afspraak;
  /** In minuten vanaf middernacht, zoals het blok getekend wordt. */
  van: number;
  tot: number;
  /** Afspraken die elkaar raken staan naast elkaar: de hoeveelste, van hoeveel. */
  kolom: number;
  kolommen: number;
}

/** Begin en eind van een afspraak met een tijd. Loopt hij door na middernacht, dan tot het eind van de dag. */
function bereik(a: Afspraak): { van: number; tot: number } {
  const start = minuten(a.start!);
  const eind = a.eindDatum && a.eindDatum > a.datum ? DAG : a.eind ? minuten(a.eind) : start;
  const van = Math.min(start, DAG - MINSTENS);
  return { van, tot: Math.max(van + MINSTENS, eind <= start ? start : eind) };
}

/**
 * De afspraken met een tijd als blokken. Wat elkaar raakt, deelt de breedte; een groep die elkaar (ook via een derde) raakt
 * heeft overal evenveel kolommen, zodat geen blok over een ander valt.
 */
export function blokken(afspraken: Afspraak[]): Blok[] {
  const op = afspraken.filter(a => a.start).map(a => ({ a, ...bereik(a) })).sort((x, y) => x.van - y.van || y.tot - x.tot);
  const uit: Blok[] = [];
  let groep: Blok[] = [], einden: number[] = [];
  const sluit = () => { for (const b of groep) b.kolommen = einden.length; uit.push(...groep); groep = []; einden = []; };
  for (const x of op) {
    if (groep.length && einden.every(e => e <= x.van)) sluit();
    let kolom = einden.findIndex(e => e <= x.van);
    if (kolom < 0) kolom = einden.length;
    einden[kolom] = x.tot;
    groep.push({ ...x, kolom, kolommen: 1 });
  }
  sluit();
  return uit;
}

/** De uren die het raster toont: 07:00 tot 22:00, en ruimer als er eerder of later iets is. `nu` telt mee op vandaag. */
export function rasterUren(dagen: Blok[][], nu?: Tijd): { van: number; tot: number } {
  const alle = dagen.flat(), n = nu === undefined ? [] : [minuten(nu)];
  return {
    van: Math.floor(Math.min(7 * 60, ...n, ...alle.map(b => b.van)) / 60),
    tot: Math.ceil(Math.max(22 * 60, ...n.map(m => m + 1), ...alle.map(b => b.tot)) / 60),
  };
}
