// Agenda 2.0, variant A: waar een afspraak in het tijdraster staat.
import { blokken, minuten, rasterUren } from '../src/lib/tijdraster';
import type { Afspraak } from '../src/lib/types';

const a = (id: string, start?: string, eind?: string, extra: Partial<Afspraak> = {}): Afspraak =>
  ({ id, soort: 'afspraak', datum: '2026-10-10', start, eind, wie: [], eigenaar: 'eva', zichtbaarheid: 'huishouden', titel: id, ...extra });
const plek = (l: Afspraak[]) => Object.fromEntries(blokken(l).map(b => [b.a.id, `${b.kolom + 1}/${b.kolommen}`]));

describe('blokken', () => {
  it('begin en eind in minuten; zonder tijd geen blok', () => {
    expect(minuten('09:15')).toBe(555);
    expect(blokken([a('x', '09:15', '10:30'), a('heledag')])).toEqual([expect.objectContaining({ van: 555, tot: 630, kolom: 0, kolommen: 1 })]);
  });
  it('kort of zonder eindtijd: zo hoog als een tikvlak', () => {
    expect(blokken([a('x', '09:00', '09:10')])[0]).toMatchObject({ van: 540, tot: 585 });
    expect(blokken([a('x', '09:00')])[0]).toMatchObject({ van: 540, tot: 585 });
  });
  it('vlak voor middernacht past het blok nog in de dag; een meerdaagse afspraak loopt tot middernacht', () => {
    expect(blokken([a('x', '23:50', '23:55')])[0]).toMatchObject({ van: 1395, tot: 1440 });
    expect(blokken([a('x', '20:00', '08:00', { eindDatum: '2026-10-11' })])[0]).toMatchObject({ van: 1200, tot: 1440 });
  });
  it('aansluitend deelt niets, overlappend naast elkaar', () => {
    expect(plek([a('x', '09:00', '10:00'), a('y', '10:00', '11:00')])).toEqual({ x: '1/1', y: '1/1' });
    expect(plek([a('x', '09:00', '10:00'), a('y', '09:30', '11:00')])).toEqual({ x: '1/2', y: '2/2' });
  });
  it('een keten: elkaar via een derde raken geeft overal evenveel kolommen; daarna weer de hele breedte', () => {
    expect(plek([a('x', '09:00', '10:00'), a('y', '09:30', '11:00'), a('z', '10:15', '11:15'), a('los', '12:00', '13:00')]))
      .toEqual({ x: '1/2', y: '2/2', z: '1/2', los: '1/1' });
  });
  it('geen twee blokken over elkaar, ook niet bij een volle ochtend', () => {
    const uit = blokken(Array.from({ length: 12 }, (_, n) => a(`a${n}`, `${String(8 + (n % 4)).padStart(2, '0')}:${n % 2 ? '30' : '00'}`, `${String(9 + (n % 5)).padStart(2, '0')}:45`)));
    for (const p of uit) for (const q of uit) {
      if (p !== q && p.van < q.tot && q.van < p.tot) expect([p.kolom, p.kolommen]).not.toEqual([q.kolom, p.kolommen === q.kolommen ? p.kolommen : -1]);
    }
  });
});

describe('rasterUren', () => {
  it('standaard 07:00 tot 22:00', () => expect(rasterUren([[]])).toEqual({ van: 7, tot: 22 }));
  it('ruimer bij een vroege of late afspraak', () =>
    expect(rasterUren([blokken([a('x', '05:30', '06:30')]), blokken([a('y', '22:30', '23:15')])])).toEqual({ van: 5, tot: 24 }));
  it('de tijd van nu staat er altijd in', () => {
    expect(rasterUren([[]], '04:10').van).toBe(4);
    expect(rasterUren([[]], '22:00').tot).toBe(23);
  });
});
