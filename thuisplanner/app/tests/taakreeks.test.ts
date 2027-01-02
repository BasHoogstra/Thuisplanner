// Herhalende taken (besluit 15): keren, afvinken per keer, "alleen deze" en gemiste keren. Fictieve gegevens.
import { describe, expect, it } from 'vitest';
import { plusDagen } from '../src/lib/datum';
import type { Herhaalregel } from '../src/lib/herhaalregel';
import { kerenTussen, type KeerAfwijking } from '../src/lib/taakreeks';

const keren = (anker: string, regel: Herhaalregel, van: string, tot: string, vandaag: string, afwijkingen: KeerAfwijking[] = []) =>
  kerenTussen({ anker, regel, afwijkingen }, van, tot, vandaag).map(k => `${k.datum} ${k.staat}`);

const WEEK: Herhaalregel = { freq: 'weekly' };
const VR = '2026-12-04'; // een vrijdag

describe('keren per dag', () => {
  it('maandag en donderdag', () => {
    expect(keren('2026-12-07', { freq: 'weekly', byday: ['MO', 'TH'] }, '2026-12-07', '2026-12-18', '2026-12-07')).toEqual([
      '2026-12-07 open', '2026-12-10 open', '2026-12-14 open', '2026-12-17 open']);
  });
  it('om de twee weken, tot en met de einddatum', () => {
    expect(keren(VR, { freq: 'weekly', interval: 2, until: '2027-01-01' }, VR, '2027-02-28', VR)).toEqual([
      '2026-12-04 open', '2026-12-18 open', '2027-01-01 open']);
  });
});

describe('afvinken per keer', () => {
  it('één keer afvinken laat de volgende keer open', () => {
    expect(keren(VR, WEEK, VR, '2026-12-11', VR, [{ datum: VR, staat: 'gedaan' }])).toEqual(['2026-12-04 gedaan', '2026-12-11 open']);
  });
  it('weer openzetten maakt de keer open', () => {
    expect(keren(VR, WEEK, VR, VR, VR, [{ datum: VR, staat: 'open' }])).toEqual(['2026-12-04 open']);
  });
  it('een afgevinkte keer van lang geleden blijft staan', () => {
    expect(keren(VR, WEEK, VR, VR, '2027-03-01', [{ datum: VR, staat: 'gedaan' }])).toEqual(['2026-12-04 gedaan']);
  });
  it('een vinkje op een dag die niet bij de regel hoort, telt niet mee', () => {
    expect(keren(VR, WEEK, VR, '2026-12-10', VR, [{ datum: '2026-12-08', staat: 'gedaan' }])).toEqual(['2026-12-04 open']);
  });
});

describe('alleen deze', () => {
  it.each(['overgeslagen', 'losgemaakt'] as const)('een %s keer staat niet meer in de reeks', staat => {
    expect(keren(VR, WEEK, VR, '2026-12-18', VR, [{ datum: '2026-12-11', staat }])).toEqual(['2026-12-04 open', '2026-12-18 open']);
  });
});

describe('gemiste keren', () => {
  it('wekelijks: zichtbaar tot de volgende keer', () => {
    expect(keren(VR, WEEK, VR, '2026-12-11', '2026-12-10')).toEqual(['2026-12-04 gemist', '2026-12-11 open']);
    expect(keren(VR, WEEK, VR, '2026-12-11', '2026-12-11')).toEqual(['2026-12-11 open']);
  });
  it('maandelijks: hoogstens zeven dagen', () => {
    expect(keren(VR, { freq: 'monthly' }, VR, VR, '2026-12-11')).toEqual(['2026-12-04 gemist']);
    expect(keren(VR, { freq: 'monthly' }, VR, VR, '2026-12-12')).toEqual([]);
  });
  it('dagelijks: de keer van vandaag vervangt die van gisteren', () => {
    expect(keren(VR, { freq: 'daily' }, VR, '2026-12-05', '2026-12-05')).toEqual(['2026-12-05 open']);
  });
  it('een overgeslagen keer vervangt een gemiste niet', () => {
    expect(keren(VR, { freq: 'daily' }, VR, '2026-12-05', '2026-12-05', [{ datum: '2026-12-05', staat: 'overgeslagen' }]))
      .toEqual(['2026-12-04 gemist']);
  });
  it('de volgende keer vervangt ook als die al is afgevinkt', () => {
    expect(keren(VR, { freq: 'daily' }, VR, '2026-12-05', '2026-12-05', [{ datum: '2026-12-05', staat: 'gedaan' }]))
      .toEqual(['2026-12-05 gedaan']);
  });
});

describe('zomertijd en maandeinde', () => {
  it.each(['2027-03-28', '2027-10-31'])('elke dag rond de klokwissel van %s: geen dag dubbel of overgeslagen', wissel => {
    const van = plusDagen(wissel, -2), tot = plusDagen(wissel, 2);
    expect(keren(van, { freq: 'daily' }, van, tot, van)).toEqual([-2, -1, 0, 1, 2].map(n => `${plusDagen(wissel, n)} open`));
    expect(keren(wissel, WEEK, wissel, plusDagen(wissel, 7), wissel)).toEqual([`${wissel} open`, `${plusDagen(wissel, 7)} open`]);
  });
  it('maandelijks op de 31e slaat korte maanden over; gemist na zeven dagen weg', () => {
    expect(keren('2027-01-31', { freq: 'monthly' }, '2027-01-31', '2027-05-31', '2027-01-31')).toEqual(['2027-01-31 open', '2027-03-31 open', '2027-05-31 open']);
    expect(keren('2027-01-31', { freq: 'monthly' }, '2027-01-31', '2027-02-28', '2027-02-08')).toEqual([]);
  });
  it('jaarlijks op 29 februari staat alleen in een schrikkeljaar', () => {
    expect(keren('2028-02-29', { freq: 'yearly' }, '2028-02-29', '2032-12-31', '2028-02-29')).toEqual(['2028-02-29 open', '2032-02-29 open']);
  });
});
