// Agenda 2.0 (variant B): het gezinsfilter kan ook een paar leden samen zijn ("Kinderen"). Alleen fictieve gegevens.
import { afspraakPast, filterKeuzes, taakPast, zelfdeFilter } from '../src/lib/filter';
import type { Afspraak, Lid, Taak } from '../src/lib/types';

const lid = (id: string, soort: Lid['soort']): Lid => ({ id, naam: id.toUpperCase(), soort, kleur: 'var(--lid-1)', heeftAccount: soort === 'volwassene' });
const GEZIN = [lid('eva', 'volwassene'), lid('thomas', 'volwassene'), lid('lotte', 'kind'), lid('daan', 'kind')];
const afspraak = (wie: string[]) => ({ id: 'a', soort: 'afspraak', titel: 'x', datum: '2026-10-10', wie }) as unknown as Afspraak;
const taak = (voor: string | null) => ({ id: 't', soort: 'taak', titel: 'x', datum: null, voor, klaar: false }) as unknown as Taak;

describe('keuzes', () => {
  it('iedereen, de kinderen samen en elk lid', () => {
    expect(filterKeuzes(GEZIN).map(k => k.naam)).toEqual(['Iedereen', 'Kinderen', 'EVA', 'THOMAS', 'LOTTE', 'DAAN']);
    expect(filterKeuzes(GEZIN)[1].filter).toEqual(['lotte', 'daan']);
  });
  it('geen "Kinderen" bij één kind of zonder volwassene; niets te kiezen als je alleen bent', () => {
    expect(filterKeuzes(GEZIN.slice(0, 3)).map(k => k.id)).toEqual(['iedereen', 'eva', 'thomas', 'lotte']);
    expect(filterKeuzes(GEZIN.slice(2)).map(k => k.id)).toEqual(['iedereen', 'lotte', 'daan']);
    expect(filterKeuzes(GEZIN.slice(0, 1))).toEqual([]);
  });
});

it('een groep toont wat van minstens één van hen is, en wat voor iedereen is', () => {
  const kinderen = ['lotte', 'daan'];
  expect(afspraakPast(afspraak(['daan']), kinderen)).toBe(true);
  expect(afspraakPast(afspraak(['eva', 'lotte']), kinderen)).toBe(true);
  expect(afspraakPast(afspraak(['eva']), kinderen)).toBe(false);
  expect(afspraakPast(afspraak([]), kinderen)).toBe(true);
  expect(taakPast(taak('lotte'), kinderen)).toBe(true);
  expect(taakPast(taak('thomas'), kinderen)).toBe(false);
  expect(taakPast(taak(null), kinderen)).toBe(true);   // O7
});

it('zelfdeFilter kijkt niet naar vorm of volgorde', () => {
  expect(zelfdeFilter(null, null)).toBe(true);
  expect(zelfdeFilter('eva', ['eva'])).toBe(true);
  expect(zelfdeFilter(['daan', 'lotte'], ['lotte', 'daan'])).toBe(true);
  expect(zelfdeFilter(null, 'eva')).toBe(false);
  expect(zelfdeFilter(['daan', 'lotte'], 'lotte')).toBe(false);
});
