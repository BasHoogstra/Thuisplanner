// P7c: wanneer vakantietaken zichtbaar worden (docs/thuisplanner-vakantietaken-zichtbaarheid.md §6.1 en §6.2).
// De rekenregel (laag 1: taakSoort), de weergave (laag 2: TAAKWEERGAVE_STANDAARD en toonInLijst), de selectors van Agenda en
// Overzicht, de demo-store (B3) en de omzetting tussen server en app. De verwachte waarden staan hier met de hand
// uitgeschreven, niet berekend met de code die getest wordt.
import { describe, expect, it } from 'vitest';
import { naarMoment, naarTaak, naarTaakVelden, naarVakantie, VAN_MOMENT } from '../src/lib/lokaal/omzetten';
import { beginStaat, reducer } from '../src/lib/store';
import {
  actueelVanaf, inAgendaRegel, legeVoorbereidingTekst, minMaand, MOMENTEN, momentVanTaak, TAAKWEERGAVE_STANDAARD, taakSoort,
  toonInLijst, type TaakSoort, type TaakWeergave,
} from '../src/lib/vakantie';
import { taakGroep, takenOverzicht, takenZonderDatum } from '../src/lib/vandaag';
import { momentRegel, standaardMelding } from '../src/screens/Vakanties';
import type { TaakRij, VakantieRij } from '../../sync/thuisplanner-sync.js';
import type { Item, Taak, TaakMoment, Vakantie } from '../src/lib/types';

const VANDAAG = '2026-11-25';
const dag = (n: number) => { const d = new Date(Date.UTC(2026, 10, 25 + n)); return d.toISOString().slice(0, 10); };
const vak = (vertrek: string | null, extra: Partial<Vakantie> = {}): Vakantie => ({ id: 'v-1', naam: 'Frankrijk', vertrek, terug: null, ...extra });
const taak = (extra: Partial<Taak> = {}): Taak => ({ id: 't-1', soort: 'taak', titel: 'Oppas regelen', datum: null, voor: null, klaar: false, vakantieId: 'v-1', ...extra });

describe('laag 1: de rekenregel (taakSoort)', () => {
  // Per keuze: bij welke afstand tot het vertrek (in dagen) is de taak actueel? Met de hand: "1 maand" vanaf 25 november
  // is een vertrek tot en met 25 december (30 dagen), "2 weken" tot en met 14 dagen, enzovoort.
  const AFSTANDEN = [40, 30, 15, 14, 13, 8, 7, 2, 1, 0];
  const VERWACHT: Record<TaakMoment, Record<number, 'A' | 'T'>> = {
    direct: { 40: 'A', 30: 'A', 15: 'A', 14: 'A', 13: 'A', 8: 'A', 7: 'A', 2: 'A', 1: 'A', 0: 'A' },
    maand: { 40: 'T', 30: 'A', 15: 'A', 14: 'A', 13: 'A', 8: 'A', 7: 'A', 2: 'A', 1: 'A', 0: 'A' },
    'twee-weken': { 40: 'T', 30: 'T', 15: 'T', 14: 'A', 13: 'A', 8: 'A', 7: 'A', 2: 'A', 1: 'A', 0: 'A' },
    week: { 40: 'T', 30: 'T', 15: 'T', 14: 'T', 13: 'T', 8: 'T', 7: 'A', 2: 'A', 1: 'A', 0: 'A' },
    dag: { 40: 'T', 30: 'T', 15: 'T', 14: 'T', 13: 'T', 8: 'T', 7: 'T', 2: 'T', 1: 'A', 0: 'A' },
    vertrek: { 40: 'T', 30: 'T', 15: 'T', 14: 'T', 13: 'T', 8: 'T', 7: 'T', 2: 'T', 1: 'T', 0: 'A' },
    'alleen-vakantie': { 40: 'T', 30: 'T', 15: 'T', 14: 'T', 13: 'T', 8: 'T', 7: 'T', 2: 'T', 1: 'T', 0: 'T' },
  };
  const naam = (x: 'A' | 'T'): TaakSoort => (x === 'A' ? 'vakantie-actueel' : 'vakantie-toekomst');

  for (const m of MOMENTEN) {
    it(`${m}: elke afstand tot het vertrek, tijdens en na de vakantie`, () => {
      for (const n of AFSTANDEN) {
        // Als standaard van de vakantie én als afwijking per taak: dezelfde uitkomst.
        expect(taakSoort(taak(), [vak(dag(n), { takenInAgenda: m })], VANDAAG), `standaard ${m}, ${n} dagen`).toBe(naam(VERWACHT[m][n]));
        expect(taakSoort(taak({ inAgenda: m }), [vak(dag(n), { takenInAgenda: 'alleen-vakantie' })], VANDAAG), `afwijking ${m}, ${n} dagen`).toBe(naam(VERWACHT[m][n]));
      }
      // Tijdens de vakantie (vertrek 3 dagen geleden, terug over 5 dagen): het moment is bereikt, behalve bij "alleen hier".
      expect(taakSoort(taak(), [vak(dag(-3), { terug: dag(5), takenInAgenda: m })], VANDAAG)).toBe(m === 'alleen-vakantie' ? 'vakantie-toekomst' : 'vakantie-actueel');
      // Na de vakantie (terug gisteren): afgelopen, welke keuze ook (B8).
      expect(taakSoort(taak(), [vak(dag(-10), { terug: dag(-1), takenInAgenda: m })], VANDAAG)).toBe('vakantie-afgelopen');
    });
  }

  it('een eigen datum (besluit 30 nov): wacht in de lijsten op het moment van de vakantie, met vangnet; na de vakantie of te laat gewoon', () => {
    // Na de komende 7 dagen en het moment nog niet bereikt: wacht.
    expect(taakSoort(taak({ datum: dag(60), inAgenda: 'alleen-vakantie' }), [vak(dag(90), { takenInAgenda: 'alleen-vakantie' })], VANDAAG)).toBe('vakantie-datum-later');
    expect(taakSoort(taak({ datum: dag(60) }), [vak(dag(90), { takenInAgenda: 'twee-weken' })], VANDAAG)).toBe('vakantie-datum-later');
    // Het moment bereikt (of "direct"): gewoon met datum.
    expect(taakSoort(taak({ datum: dag(9) }), [vak(dag(10), { takenInAgenda: 'twee-weken' })], VANDAAG)).toBe('met-datum');
    expect(taakSoort(taak({ datum: dag(60) }), [vak(dag(90), { takenInAgenda: 'direct' })], VANDAAG)).toBe('met-datum');
    expect(taakSoort(taak({ datum: dag(60), inAgenda: 'direct' }), [vak(dag(90), { takenInAgenda: 'alleen-vakantie' })], VANDAAG)).toBe('met-datum');
    // Vangnet: te laat, vandaag en de komende 7 dagen altijd, ook bij "alleen bij de vakantie".
    for (const n of [-3, 0, 1, 7]) expect(taakSoort(taak({ datum: dag(n), inAgenda: 'alleen-vakantie' }), [vak(dag(90), { takenInAgenda: 'alleen-vakantie' })], VANDAAG), `${n} dagen`).toBe('met-datum');
    expect(taakSoort(taak({ datum: dag(8), inAgenda: 'alleen-vakantie' }), [vak(dag(90), { takenInAgenda: 'alleen-vakantie' })], VANDAAG)).toBe('vakantie-datum-later');
    // Een afgelopen vakantie (B8) of een verwijderde vakantie verandert een taak met datum niet; een plan-taak ook niet.
    expect(taakSoort(taak({ datum: dag(-5) }), [vak(dag(-10), { terug: dag(-1) })], VANDAAG)).toBe('met-datum');
    expect(taakSoort(taak({ datum: dag(60), vakantieId: 'v-weg' }), [vak(dag(90), { takenInAgenda: 'alleen-vakantie' })], VANDAAG)).toBe('met-datum');
    expect(taakSoort(taak({ datum: dag(60), vakantieId: null, planId: 'p' }), [], VANDAAG)).toBe('met-datum');
  });

  it('regressie acceptatietest 30 nov: herfstvakantie 15–22 okt 2027 op "2 weken", acht voorbereidingen op 11 okt 2027', () => {
    // De gegevens zoals ze op staging staan (alleen datums en codes).
    const herfst: Vakantie = { id: 'v-herfst', naam: 'Herfstvakantie', vertrek: '2027-10-15', terug: '2027-10-22', takenInAgenda: 'twee-weken' };
    const taken: Taak[] = Array.from({ length: 8 }, (_, i) => taak({ id: `t-${i}`, titel: `Voorbereiding ${i}`, datum: '2027-10-11', vakantieId: 'v-herfst', inAgenda: null }));
    const gewoon = taak({ id: 't-gewoon', titel: 'Gewone taak later', datum: '2027-10-11', vakantieId: null });
    const items: Item[] = [...taken, gewoon];
    const lijst = (vandaag: string) => takenOverzicht(items, vandaag, 50, { vakanties: [herfst] }).zichtbaar.map(z => z.taak.id);
    // 30 november 2026: niet op het Overzicht (en dus ook niet in de telregel); een gewone taak met datum wel.
    expect(lijst('2026-11-30')).toEqual(['t-gewoon']);
    expect(takenOverzicht(items, '2026-11-30', 5, { vakanties: [herfst] }).rest.later).toBe(0);
    // Vanaf het moment (1 oktober 2027, twee weken vóór vertrek): erbij.
    expect(lijst('2027-09-30')).toEqual(['t-gewoon']);
    expect(lijst('2027-10-01')).toHaveLength(9);
    // Op "Direct" meteen; op "Alleen bij de vakantie" pas in de week ervoor (vangnet: vanaf 4 oktober).
    expect(takenOverzicht(items, '2026-11-30', 50, { vakanties: [{ ...herfst, takenInAgenda: 'direct' }] }).zichtbaar).toHaveLength(9);
    const alleen = { ...herfst, takenInAgenda: 'alleen-vakantie' as const };
    expect(takenOverzicht(items, '2027-10-03', 50, { vakanties: [alleen] }).zichtbaar).toHaveLength(1);
    expect(takenOverzicht(items, '2027-10-04', 50, { vakanties: [alleen] }).zichtbaar).toHaveLength(9);
  });

  it('afwijking null volgt de vakantie; een afwijking wint van de vakantie', () => {
    const v = vak(dag(40), { takenInAgenda: 'twee-weken' });
    expect(taakSoort(taak({ inAgenda: null }), [v], VANDAAG)).toBe('vakantie-toekomst');
    expect(taakSoort(taak({ inAgenda: 'direct' }), [v], VANDAAG)).toBe('vakantie-actueel');
    expect(momentVanTaak({ inAgenda: null }, v)).toBe('twee-weken');
    expect(momentVanTaak({ inAgenda: 'week' }, v)).toBe('week');
  });

  it('een vakantie zonder (bekende) keuze telt als "direct": precies het gedrag van vóór de migratie', () => {
    expect(taakSoort(taak(), [vak(dag(200))], VANDAAG)).toBe('vakantie-actueel');
  });

  it('zonder vertrekdatum: "direct" toont, relatief en "alleen bij de vakantie" wachten (B4)', () => {
    expect(taakSoort(taak(), [vak(null, { takenInAgenda: 'direct' })], VANDAAG)).toBe('vakantie-actueel');
    for (const m of ['maand', 'twee-weken', 'week', 'dag', 'vertrek', 'alleen-vakantie'] as const) {
      expect(taakSoort(taak(), [vak(null, { takenInAgenda: m })], VANDAAG)).toBe('vakantie-toekomst');
    }
  });

  it('een verwijderde of onbekende vakantie: de taak is een gewone taak zonder datum (nooit wegstoppen)', () => {
    expect(taakSoort(taak({ inAgenda: 'alleen-vakantie' }), [], VANDAAG)).toBe('zonder-datum');
    expect(taakSoort(taak({ vakantieId: 'v-weg' }), [vak(dag(90), { takenInAgenda: 'alleen-vakantie' })], VANDAAG)).toBe('zonder-datum');
    expect(taakSoort(taak({ vakantieId: null }), [], VANDAAG)).toBe('zonder-datum');
    expect(taakSoort(taak({ vakantieId: null, planId: 'p' }), [], VANDAAG)).toBe('plan-zonder-datum');
  });

  it('"1 maand" telt in kalendermaanden', () => {
    expect(minMaand('2027-03-31')).toBe('2027-02-28');
    expect(minMaand('2028-03-31')).toBe('2028-02-29');
    expect(minMaand('2027-05-31')).toBe('2027-04-30');
    expect(minMaand('2027-01-15')).toBe('2026-12-15');
    expect(minMaand('2027-07-12')).toBe('2027-06-12');
    expect(actueelVanaf('maand', { vertrek: '2027-03-31' })).toBe('2027-02-28');
  });

  it('een verschoven vertrek verschuift het moment, zonder iets aan de taak te wijzigen', () => {
    const t = Object.freeze(taak());
    const ver = vak(dag(90), { takenInAgenda: 'twee-weken' });
    expect(taakSoort(t, [ver], VANDAAG)).toBe('vakantie-toekomst');
    expect(taakSoort(t, [{ ...ver, vertrek: dag(10) }], VANDAAG)).toBe('vakantie-actueel');
    expect(actueelVanaf('twee-weken', { vertrek: '2027-07-12' })).toBe('2027-06-28');
    expect(actueelVanaf('vertrek', { vertrek: '2027-07-12' })).toBe('2027-07-12');
    expect(actueelVanaf('direct', { vertrek: null })).toBe('altijd');
    expect(actueelVanaf('alleen-vakantie', { vertrek: '2027-07-12' })).toBeNull();
  });

  it('afgelopen (B8): de dag na de terugdatum wel, op de terugdatum zelf nog niet; zonder terugdatum is vertrek + 13 de laatste dag', () => {
    expect(taakSoort(taak(), [vak(dag(-10), { terug: dag(0), takenInAgenda: 'direct' })], VANDAAG)).toBe('vakantie-actueel');
    expect(taakSoort(taak(), [vak(dag(-10), { terug: dag(-1), takenInAgenda: 'direct' })], VANDAAG)).toBe('vakantie-afgelopen');
    expect(taakSoort(taak(), [vak(dag(-13), { takenInAgenda: 'direct' })], VANDAAG)).toBe('vakantie-actueel');
    expect(taakSoort(taak(), [vak(dag(-14), { takenInAgenda: 'direct' })], VANDAAG)).toBe('vakantie-afgelopen');
    // Ook afgevinkte taken vallen eronder.
    expect(taakSoort(taak({ klaar: true }), [vak(dag(-14), { takenInAgenda: 'direct' })], VANDAAG)).toBe('vakantie-afgelopen');
  });

  it('dezelfde uitkomst voor elk lid: er is geen account of voorkeur als invoer', () => {
    expect(taakSoort.length).toBe(3);
    const v = vak(dag(20), { takenInAgenda: 'twee-weken' });
    const voorEva = taakSoort(taak({ voor: 'm-eva' }), [v], VANDAAG), voorThomas = taakSoort(taak({ voor: 'm-thomas' }), [v], VANDAAG);
    expect(voorEva).toBe(voorThomas);
  });
});

describe('laag 2: de weergave', () => {
  const SOORTEN: TaakSoort[] = ['met-datum', 'zonder-datum', 'plan-zonder-datum', 'vakantie-actueel', 'vakantie-toekomst', 'vakantie-afgelopen', 'vakantie-datum-later'];
  const SLEUTELS = ['zonder-datum', 'plan-zonder-datum', 'vakantie-actueel', 'vakantie-toekomst', 'vakantie-afgelopen', 'vakantie-datum-later'] as const;
  /** Alle 64 mogelijke weergaven. */
  const alle: TaakWeergave[] = Array.from({ length: 64 }, (_, i) => Object.fromEntries(SLEUTELS.map((k, b) => [k, !!(i & (1 << b))])) as TaakWeergave);

  it('de standaard van P7c, per scherm', () => {
    expect(TAAKWEERGAVE_STANDAARD.agenda).toEqual({ 'zonder-datum': true, 'plan-zonder-datum': true, 'vakantie-actueel': true, 'vakantie-toekomst': false, 'vakantie-afgelopen': false, 'vakantie-datum-later': false });
    expect(TAAKWEERGAVE_STANDAARD.overzicht).toEqual({ 'zonder-datum': true, 'plan-zonder-datum': false, 'vakantie-actueel': true, 'vakantie-toekomst': false, 'vakantie-afgelopen': false, 'vakantie-datum-later': false });
  });

  it('"met-datum" is met geen enkele weergave te verbergen; de andere soorten volgen precies de weergave', () => {
    for (const w of alle) {
      expect(toonInLijst('met-datum', w)).toBe(true);
      for (const s of SLEUTELS) expect(toonInLijst(s, w)).toBe(w[s]);
    }
  });

  it('een andere weergave verandert alleen het tonen, nooit de soort', () => {
    const t = taak(), v = [vak(dag(40), { takenInAgenda: 'twee-weken' })];
    const soort = taakSoort(t, v, VANDAAG);
    const ruim = { ...TAAKWEERGAVE_STANDAARD.agenda, 'vakantie-toekomst': true };
    expect(takenZonderDatum([t], v, VANDAAG, TAAKWEERGAVE_STANDAARD.agenda)).toEqual([]);
    expect(takenZonderDatum([t], v, VANDAAG, ruim)).toEqual([t]);
    expect(taakSoort(t, v, VANDAAG)).toBe(soort);
    expect(SOORTEN).toContain(soort);
  });
});

describe('de selectors van Agenda en Overzicht', () => {
  const ver = vak(dag(90), { takenInAgenda: 'twee-weken' });
  const verborgen = taak({ id: 't-verborgen', titel: 'Fietsen reserveren' });
  const gewoon = (id: string, datum: string | null, extra: Partial<Taak> = {}): Taak => taak({ id, titel: id, datum, vakantieId: null, ...extra });

  it('takenZonderDatum: een verborgen voorbereiding niet; een gewone taak en een plan-taak wel (Agenda)', () => {
    const items: Item[] = [verborgen, gewoon('los', null), gewoon('plan', null, { planId: 'p' })];
    expect(takenZonderDatum(items, [ver], VANDAAG).map(t => t.id)).toEqual(['los', 'plan']);
    // Zonder vakanties (de oude aanroep) verandert er niets.
    expect(takenZonderDatum(items).map(t => t.id)).toEqual(['t-verborgen', 'los', 'plan']);
  });

  it('taakGroep: verborgen → null; plan-taak zonder datum → null (besluit 19); een taak met een datum altijd in een groep', () => {
    expect(taakGroep(verborgen, VANDAAG, { vakanties: [ver] })).toBeNull();
    expect(taakGroep(verborgen, VANDAAG, { vakanties: [{ ...ver, vertrek: dag(10) }] })).toBe('zonder-datum');
    expect(taakGroep(gewoon('plan', null, { planId: 'p' }), VANDAAG, { vakanties: [ver] })).toBeNull();
    expect(taakGroep(taak({ datum: dag(-2) }), VANDAAG, { vakanties: [vak(dag(-20), { terug: dag(-10) })] })).toBe('te-laat');
  });

  it('takenOverzicht: een verborgen vakantietaak neemt geen plek in de 5 in en staat niet in de telregel', () => {
    const items: Item[] = [
      ...['a', 'b', 'c', 'd'].map(id => gewoon(id, null)),
      verborgen,
      taak({ id: 't-afgelopen', vakantieId: 'v-oud' }),
      gewoon('later', dag(30)),
    ];
    const oud = vak(dag(-20), { id: 'v-oud', terug: dag(-10), takenInAgenda: 'direct' });
    const o = takenOverzicht(items, VANDAAG, 5, { vakanties: [ver, oud] });
    expect(o.zichtbaar.map(z => z.taak.id)).toEqual(['a', 'b', 'c', 'd', 'later']);
    expect(Object.values(o.rest).reduce((x, y) => x + y, 0)).toBe(0);
    // Met de vakantie dichtbij staat de voorbereiding er wel, en schuift "later" naar de telregel.
    const dichtbij = takenOverzicht(items, VANDAAG, 5, { vakanties: [{ ...ver, vertrek: dag(10) }, oud] });
    expect(dichtbij.zichtbaar.map(z => z.taak.id)).toEqual(['a', 'b', 'c', 'd', 't-verborgen']);
    expect(dichtbij.rest.later).toBe(1);
  });
});

describe('B3: alles tegelijk aanpassen (demo-store)', () => {
  it('de standaard wijzigen verandert de soort van alle volgende taken, en laat taken met een eigen afwijking ongemoeid', () => {
    let s = beginStaat(VANDAAG);
    const texel = s.vakanties.find(v => v.id === 'v-texel')!;
    const extra: Taak = { id: 't-eigen', soort: 'taak', titel: 'Eigen keuze', datum: null, voor: null, klaar: false, vakantieId: 'v-texel', inAgenda: 'alleen-vakantie' };
    s = reducer(s, { type: 'toevoegen', items: [extra] });
    const soort = (id: string) => taakSoort(s.items.find((i): i is Taak => i.id === id)!, s.vakanties, VANDAAG);
    expect(soort('t-fietsen')).toBe('vakantie-toekomst');
    s = reducer(s, { type: 'vakantieBijwerken', vakantie: { ...texel, takenInAgenda: 'direct' }, melding: '1 voorbereiding staat nu in de Agenda' });
    expect(soort('t-fietsen')).toBe('vakantie-actueel');
    expect(soort('t-eigen')).toBe('vakantie-toekomst');
    expect(s.melding?.ongedaan).toBe(true);
    // Eén stap terug.
    s = reducer(s, { type: 'ongedaan' });
    expect(soort('t-fietsen')).toBe('vakantie-toekomst');
  });

  it('"Ook op de standaard zetten" maakt alleen de afwijkingen van deze taken leeg', () => {
    let s = beginStaat(VANDAAG);
    s = reducer(s, { type: 'toevoegen', items: [
      { id: 't-x', soort: 'taak', titel: 'X', datum: null, voor: null, klaar: false, vakantieId: 'v-texel', inAgenda: 'direct' },
      { id: 't-y', soort: 'taak', titel: 'Y', datum: null, voor: null, klaar: false, vakantieId: 'v-frankrijk', inAgenda: 'week' },
    ] });
    s = reducer(s, { type: 'opStandaard', ids: ['t-x'], melding: '1 voorbereiding volgt weer de vakantie' });
    const t = (id: string) => s.items.find((i): i is Taak => i.id === id)!;
    expect(t('t-x').inAgenda).toBeNull();
    expect(t('t-y').inAgenda).toBe('week');
    expect(t('t-x').titel).toBe('X');
  });

  it('een formulier zonder het veld laat een afwijking staan (behoudKoppeling); de demo begint een nieuwe vakantie op 2 weken', () => {
    let s = beginStaat(VANDAAG);
    s = reducer(s, { type: 'toevoegen', items: [{ id: 't-z', soort: 'taak', titel: 'Z', datum: null, voor: null, klaar: false, vakantieId: 'v-texel', inAgenda: 'dag' }] });
    s = reducer(s, { type: 'bijwerken', item: { id: 't-z', soort: 'taak', titel: 'Z2', datum: null, voor: null, klaar: false } });
    const z = s.items.find((i): i is Taak => i.id === 't-z')!;
    expect(z.inAgenda).toBe('dag');
    expect(z.vakantieId).toBe('v-texel');
    expect(s.vakanties.every(v => v.takenInAgenda === 'twee-weken')).toBe(true);
  });
});

describe('sync en lokaal: de omzetting (§6.2)', () => {
  const rij = (extra: Partial<TaakRij> = {}): TaakRij => ({ id: 't', title: 'T', due_date: null, assignee_member_id: null, done_on: null, version: 3, trip_id: 'v-1', ...extra });
  const vrij = (extra: Partial<VakantieRij> = {}): VakantieRij => ({ id: 'v-1', name: 'F', start_date: '2027-07-12', end_date: null, destination: null, notes: null, version: 2, ...extra });

  it('elke code één op één, heen en terug', () => {
    for (const m of MOMENTEN) {
      expect(naarMoment(VAN_MOMENT[m])).toBe(m);
      expect(naarVakantie(vrij({ task_visibility: VAN_MOMENT[m] })).takenInAgenda).toBe(m);
      const t = naarTaak(rij({ trip_visibility: VAN_MOMENT[m] }));
      expect(t.inAgenda).toBe(m);
      expect(naarTaakVelden(t).trip_visibility).toBe(VAN_MOMENT[m]);
    }
    expect(VAN_MOMENT).toEqual({ direct: 'immediately', maand: 'month', 'twee-weken': 'two_weeks', week: 'week', dag: 'day', vertrek: 'departure', 'alleen-vakantie': 'trip_only' });
  });

  it('een rij van vóór de migratie (zonder het veld) geeft "direct"; een taak zonder het veld houdt het veld weg (niet gewijzigd)', () => {
    const v = naarVakantie(vrij());
    expect(v.takenInAgenda).toBeUndefined();
    expect(taakSoort(taak(), [v], VANDAAG)).toBe('vakantie-actueel');
    const t = naarTaak(rij());
    expect('inAgenda' in t).toBe(false);
    expect('trip_visibility' in naarTaakVelden(t)).toBe(false);
  });

  it('null blijft null (volg de vakantie), en een onbekende code verbergt niets', () => {
    const t = naarTaak(rij({ trip_visibility: null }));
    expect(t.inAgenda).toBeNull();
    expect(naarTaakVelden(t).trip_visibility).toBeNull();
    expect(naarMoment('morgen')).toBeNull();
    expect(naarVakantie(vrij({ task_visibility: 'morgen' as never })).takenInAgenda).toBeUndefined();
  });
});

describe('teksten (§3)', () => {
  it('de regel bij een taak in de vakantie', () => {
    const v = vak('2027-07-12', { takenInAgenda: 'twee-weken' });
    expect(inAgendaRegel(taak(), v, VANDAAG)).toBe('in Agenda vanaf 28 jun 2027');
    expect(inAgendaRegel(taak(), v, '2027-01-02')).toBe('in Agenda vanaf 28 jun');
    expect(inAgendaRegel(taak({ inAgenda: 'week' }), v, '2027-01-02')).toBe('in Agenda vanaf 5 jul (1 week)');
    expect(inAgendaRegel(taak({ inAgenda: 'vertrek' }), v, '2027-01-02')).toBe('in Agenda op 12 jul (op de vertrekdag)');
    expect(inAgendaRegel(taak({ inAgenda: 'alleen-vakantie' }), v, '2027-01-02')).toBe('alleen hier');
    expect(inAgendaRegel(taak(), vak(null, { takenInAgenda: 'twee-weken' }), VANDAAG)).toBe('in Agenda zodra er een vertrekdatum is');
    // Geen regel: een eigen datum, het moment is bereikt, of "direct".
    expect(inAgendaRegel(taak({ datum: '2027-03-15' }), v, '2027-01-02')).toBeNull();
    expect(inAgendaRegel(taak(), v, '2027-07-01')).toBeNull();
    expect(inAgendaRegel(taak(), { ...v, takenInAgenda: 'direct' }, '2027-01-02')).toBeNull();
  });

  it('de regel in het blok Voorbereidingen, de melding na een nieuwe standaard en de lege tekst', () => {
    expect(momentRegel(vak('2027-07-12', { takenInAgenda: 'twee-weken' }))).toBe('Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek');
    expect(momentRegel(vak(null, { takenInAgenda: 'twee-weken' }))).toBe('Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek (zodra er een vertrekdatum is)');
    expect(momentRegel(vak(null))).toBe('Vakantietaken in Agenda en Overzicht · direct');
    expect(momentRegel(vak(null, { takenInAgenda: 'alleen-vakantie' }))).toBe('Vakantietaken in Agenda en Overzicht · alleen bij de vakantie');
    const v = vak('2027-07-12');
    expect(standaardMelding(v, 'twee-weken', 3, '2027-01-02')).toBe('3 voorbereidingen verschijnen vanaf 28 jun in de Agenda');
    expect(standaardMelding(v, 'vertrek', 1, '2027-01-02')).toBe('1 voorbereiding verschijnt op 12 jul in de Agenda');
    expect(standaardMelding(v, 'direct', 2, '2027-01-02')).toBe('2 voorbereidingen staan nu in de Agenda');
    expect(standaardMelding(v, 'alleen-vakantie', 1, '2027-01-02')).toBe('1 voorbereiding staat alleen nog bij de vakantie');
    expect(standaardMelding(vak(null), 'week', 2, VANDAAG)).toBe('2 voorbereidingen verschijnen in de Agenda zodra er een vertrekdatum is');
    expect(standaardMelding(v, 'week', 0, VANDAAG)).toBe('Vakantietaken in Agenda en Overzicht · 1 week vóór vertrek');
    expect(legeVoorbereidingTekst('twee-weken')).toBe('Wat moet er vóór vertrek gebeuren? Het verschijnt twee weken vóór vertrek ook in de Agenda.');
    expect(legeVoorbereidingTekst('direct')).toBe('Wat moet er vóór vertrek gebeuren? Het verschijnt ook in de Agenda.');
  });
});
