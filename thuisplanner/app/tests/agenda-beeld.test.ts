// Agenda 2.0, stap 1: de agendalogica die elke weergave deelt (lib/agenda.ts), los van het scherm.
import { dagStippen, stapWeek, dagBeeld, periode, stapDatum, takenBeeld, weekDagen } from '../src/lib/agenda';
import type { Afspraak, Evenement, Item, Taak, Vakantie } from '../src/lib/types';

const VANDAAG = '2026-10-10';   // zaterdag, week 41
const klok = { vandaag: VANDAAG, nu: '11:20' };
const afspraak = (id: string, datum: string, extra: Partial<Afspraak> = {}) =>
  ({ id, soort: 'afspraak', titel: id, datum, wie: [], zichtbaarheid: 'huishouden', van: 'eva', ...extra }) as unknown as Afspraak;
const taak = (id: string, datum: string | null, extra: Partial<Taak> = {}) =>
  ({ id, soort: 'taak', titel: id, datum, klaar: false, ...extra }) as unknown as Taak;
const staat = (items: Item[], vakanties: Vakantie[] = []) => ({ items, vakanties });

describe('periode: de titel boven de agenda', () => {
  it('dag: vandaag, morgen en gisteren als woord, met de datum eronder; anders alleen de datum', () => {
    expect(periode('dag', VANDAAG, VANDAAG)).toEqual({ titel: 'Vandaag', sub: 'Zaterdag 10 oktober', isNu: true, eenheid: 'dag' });
    expect(periode('dag', '2026-10-11', VANDAAG)).toMatchObject({ titel: 'Morgen', isNu: false });
    expect(periode('dag', '2026-10-09', VANDAAG).titel).toBe('Gisteren');
    expect(periode('dag', '2026-10-14', VANDAAG)).toMatchObject({ titel: 'Woensdag 14 oktober', sub: '' });
  });
  it('week: ook over de wintertijd (25 oktober) telt een week als een week', () => {
    expect(periode('week', '2026-10-05', VANDAAG)).toEqual({ titel: 'Deze week', sub: '5 – 11 oktober · week 41', isNu: true, eenheid: 'week' });
    expect(periode('week', '2026-10-12', VANDAAG).titel).toBe('Volgende week');
    expect(periode('week', '2026-10-04', VANDAAG).titel).toBe('Vorige week');
    expect(periode('week', '2026-10-26', '2026-10-24').titel).toBe('Volgende week');
    expect(periode('week', '2026-11-02', VANDAAG).titel).toBe('Week 45');
  });
  it('maand, ook over de jaargrens', () => {
    expect(periode('maand', '2027-01-15', VANDAAG)).toEqual({ titel: 'Januari 2027', sub: '', isNu: false, eenheid: 'maand' });
    expect(periode('maand', '2026-10-31', VANDAAG).isNu).toBe(true);
  });
});

describe('stapDatum en weekDagen', () => {
  it('een dag, een week of een maand verder en terug', () => {
    expect(stapDatum('dag', '2026-12-31', 1)).toBe('2027-01-01');
    expect(stapDatum('week', VANDAAG, -1)).toBe('2026-10-03');
    expect(stapDatum('maand', '2026-10-31', 1)).toBe('2026-11-01');
  });
  it('maandag tot en met zondag, ook op zondag', () => {
    expect(weekDagen('2026-10-11')).toEqual(weekDagen('2026-10-05'));
    expect(weekDagen(VANDAAG)[0]).toBe('2026-10-05');
    expect(weekDagen(VANDAAG)[6]).toBe('2026-10-11');
  });
});

describe('dagBeeld', () => {
  it('open en afgeronde taken apart, en wat voorbij is volgt de klok', () => {
    const b = dagBeeld(staat([
      afspraak('vroeg', VANDAAG, { start: '09:00', eind: '10:00' }), afspraak('laat', VANDAAG, { start: '15:00' }),
      taak('open', VANDAAG), taak('klaar', VANDAAG, { klaar: true }), taak('morgen', '2026-10-11'),
    ]), VANDAAG, null, klok);
    expect(b.afspraken.map(a => [a.id, b.voorbij(a)])).toEqual([['vroeg', true], ['laat', false]]);
    expect([b.open.map(t => t.id), b.klaar.map(t => t.id)]).toEqual([['open'], ['klaar']]);
    expect(b).toMatchObject({ isVandaag: true, verleden: false, leeg: false });
  });
  it('op een eerdere dag is alles voorbij, op een latere niets', () => {
    const items = [afspraak('a', '2026-10-09', { start: '23:00' }), afspraak('b', '2026-10-11', { start: '08:00' })];
    const g = dagBeeld(staat(items), '2026-10-09', null, klok), m = dagBeeld(staat(items), '2026-10-11', null, klok);
    expect([g.voorbij(g.afspraken[0]), m.voorbij(m.afspraken[0])]).toEqual([true, false]);
  });
  it('een dag met alleen een vakantie is niet leeg', () => {
    const v = { id: 'v', naam: 'Texel', vertrek: VANDAAG, terug: '2026-10-12' } as unknown as Vakantie;
    expect(dagBeeld(staat([], [v]), '2026-10-11', null, klok).leeg).toBe(false);
    expect(dagBeeld(staat([], [v]), '2026-10-13', null, klok).leeg).toBe(true);
  });
  it('een dag met alleen een evenement is niet leeg; een dag later wel, en gearchiveerd telt niet', () => {
    const e = { id: 'e', naam: 'Verjaardag Daan', datum: VANDAAG, omschrijving: '', gearchiveerdOp: null } as unknown as Evenement;
    const b = (datum: string, ev: Evenement) => dagBeeld({ ...staat([]), evenementen: [ev] }, datum, null, klok);
    expect(b(VANDAAG, e)).toMatchObject({ leeg: false, evenementen: [{ id: 'e' }] });
    expect(b('2026-10-11', e).leeg).toBe(true);
    expect(b(VANDAAG, { ...e, gearchiveerdOp: VANDAAG }).leeg).toBe(true);
  });
  it('het gezinsfilter: het lid, en wat voor iedereen is', () => {
    const items = [afspraak('daan', VANDAAG, { wie: ['daan'] }), afspraak('eva', VANDAAG, { wie: ['eva'] }), afspraak('allen', VANDAAG)];
    expect(dagBeeld(staat(items), VANDAAG, 'daan', klok).afspraken.map(a => a.id).sort()).toEqual(['allen', 'daan']);
  });
});

describe('takenBeeld', () => {
  it('te laat, vandaag, later, en afgerond van de afgelopen week', () => {
    const b = takenBeeld(staat([
      taak('later', '2026-10-12'), taak('laat', '2026-10-08'), taak('nu', VANDAAG),
      taak('net', '2026-10-01', { klaar: true, klaarOp: '2026-10-09' }), taak('oud', '2026-10-01', { klaar: true, klaarOp: '2026-10-02' }),
    ]), null, VANDAAG);
    expect([b.teLaat, b.vandaag, b.later, b.klaar].map(l => l.map(t => t.id))).toEqual([['laat'], ['nu'], ['later'], ['net']]);
    expect(b.leeg).toBe(false);
  });
  it('leeg: ook een open taak zonder datum telt', () => {
    expect(takenBeeld(staat([taak('k', VANDAAG, { klaar: true })]), null, VANDAAG).leeg).toBe(true);
    expect(takenBeeld(staat([taak('z', null)]), null, VANDAAG).leeg).toBe(false);
  });
});

describe('weeklijst (Agenda 2.0, variant B)', () => {
  it('bladeren begint op maandag, en bij vandaag in de week van vandaag', () => {
    expect(stapWeek('2026-10-10', 1, '2026-10-10')).toBe('2026-10-12');
    expect(stapWeek('2026-10-14', -1, '2026-10-10')).toBe('2026-10-10');
    expect(stapWeek('2026-10-10', -1, '2026-10-10')).toBe('2026-09-28');
    expect(stapWeek('2026-12-31', 1, '2026-10-10')).toBe('2027-01-04');
  });
  it('één stip per persoon, het gezin apart, hoogstens vier', () => {
    const met = (...wie: string[][]) => dagStippen(wie.map(w => ({ wie: w })) as never);
    expect(met()).toEqual({ wie: [], meer: false });
    expect(met(['a'], ['a', 'b'], [])).toEqual({ wie: ['a', 'b', null], meer: false });
    expect(met(['a', 'b', 'c', 'd', 'e'])).toEqual({ wie: ['a', 'b', 'c', 'd'], meer: true });
  });
});
