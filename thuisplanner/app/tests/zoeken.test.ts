import { beforeEach, describe, expect, it } from 'vitest';
import type { SpullenGegevens } from '../src/lib/spullen/types';
import type { Afspraak, Huishouden, Item, Taak } from '../src/lib/types';
import { bewaarRecent, leesRecent, maakZoekindex, metRecent, suggesties, vergeetRecent, zoek, type ZoekBron } from '../src/lib/zoeken';

const V = '2026-10-10';
const huishouden = { naam: 'Test', ik: 'ik', leden: [
  { id: 'ik', naam: 'Eva', soort: 'volwassene', kleur: '', heeftAccount: true }, { id: 'ander', naam: 'Thomas', soort: 'volwassene', kleur: '', heeftAccount: true }] } as Huishouden;
const afspraak = (id: string, titel: string | undefined, datum: string, meer: Partial<Afspraak> = {}): Afspraak =>
  ({ id, soort: 'afspraak', titel, datum, wie: [], eigenaar: 'ik', zichtbaarheid: 'huishouden', ...meer });
const taak = (id: string, titel: string, datum: string | null, meer: Partial<Taak> = {}): Taak => ({ id, soort: 'taak', titel, datum, voor: null, klaar: false, ...meer });
const index = (items: Item[], meer: Partial<ZoekBron['gegevens']> = {}, spullen: SpullenGegevens | null = null, plannen = true) =>
  maakZoekindex({ gegevens: { items, vakanties: [], pakitems: [], plannen: [], ...meer }, spullen, huishouden, vandaag: V, plannen });
const titels = (l: { titel: string }[]) => l.map(u => u.titel);

describe('zoeken tijdens het typen', () => {
  it('vindt het begin van elk woord, zonder accenten of hoofdletters, maar nooit een stuk midden in een woord', () => {
    const i = index([afspraak('a', 'Tandarts Lynn', '2026-10-12'), taak('t', 'Afdak repareren', null), { id: 'b', soort: 'boodschap', naam: 'Crème fraîche', afgevinkt: false },
      { id: 'w', soort: 'boodschap', naam: 'Wc-papier', afgevinkt: false }]);
    for (const q of ['t', 'TAN', 'lynn tand']) expect(titels(zoek(i, q))).toEqual(['Tandarts Lynn']);
    expect(zoek(i, 'dak')).toEqual([]);
    expect(titels(zoek(i, 'creme'))).toEqual(['Crème fraîche']);
    for (const q of ['papier', 'wc papier', 'wc-pa']) expect(titels(zoek(i, q))).toEqual(['Wc-papier']);
    expect(zoek(i, '  ')).toEqual([]);
    expect(zoek(i, '?!')).toEqual([]);
  });

  it('zet de titel voor een andere treffer, en wat nog komt voor wat voorbij of klaar is', () => {
    const i = index([afspraak('oud', 'Tandarts', '2026-09-01'), afspraak('later', 'Tandarts', '2026-11-20'), afspraak('plek', 'Controle', '2026-10-11', { plek: 'Tandarts Jansen' }),
      afspraak('eerst', 'Tandarts', '2026-10-18'), taak('klaar', 'Tandpasta', null, { klaar: true }), taak('open', 'Tandpasta', null)]);
    expect(zoek(i, 'tand', 'agenda').map(u => u.id)).toEqual(['eerst', 'later', 'oud', 'plek']);
    expect(zoek(i, 'tand', 'taken').map(u => u.id)).toEqual(['open', 'klaar']);
  });
});

describe('elk huishoud-item één keer', () => {
  it('een reeks geeft alleen de eerstvolgende keer, ook met een los aangepaste keer', () => {
    const reeks = afspraak('z', 'Zwemles', '2026-09-05', { start: '09:15', herhaling: { freq: 'wekelijks', uitzonderingen: ['2026-10-10'] } });
    const los = afspraak('l', 'Zwemles', '2026-10-13', { reeksId: 'z', origineleDatum: '2026-10-10' });
    expect(zoek(index([reeks]), 'zwem')).toMatchObject([{ id: 'z@2026-10-17', datum: '2026-10-17', sub: '17 oktober · 09:15' }]);
    expect(zoek(index([reeks, los]), 'zwem').map(u => u.id)).toEqual(['l']);
    // Heet die ene keer anders, dan is het iets anders.
    expect(zoek(index([reeks, { ...los, titel: 'Zwemfeest' }]), 'zwem')).toHaveLength(2);
  });

  it('van een afgelopen reeks de laatste keer; jaarlijks over jaren heen; zonder enige keer niets', () => {
    const r = (freq: 'dagelijks' | 'jaarlijks' | 'wekelijks', datum: string, tot?: string, uitzonderingen?: string[]) => index([afspraak('r', 'Oma', datum, { herhaling: { freq, tot, uitzonderingen } })]);
    expect(zoek(r('wekelijks', '2020-01-01', '2020-02-01'), 'oma')[0].datum).toBe('2020-01-29');
    expect(zoek(r('jaarlijks', '1950-02-28'), 'oma')[0]).toMatchObject({ datum: '2027-02-28', sub: '28 februari 2027 · Hele dag' });
    expect(zoek(r('dagelijks', '2000-01-01'), 'oma')[0].datum).toBe(V);
    expect(zoek(r('wekelijks', '2026-10-01', '2026-10-01', ['2026-10-01']), 'oma')).toEqual([]);
  });

  it('een taak van een plan of vakantie, een dubbel product en iets op meer inpaklijsten: één uitkomst', () => {
    const i = index([taak('t', 'Paspoort ophalen', '2026-10-15', { vakantieId: 'v', planId: 'p' }),
      { id: 'm1', soort: 'boodschap', naam: 'melk', afgevinkt: true }, { id: 'm2', soort: 'boodschap', naam: 'Melk', afgevinkt: false }], {
      vakanties: [{ id: 'v', naam: 'Frankrijk', vertrek: '2026-10-19', terug: null }],
      pakitems: ['ik', 'ander'].map(lid => ({ id: `s-${lid}`, vakantieId: 'v', lid, naam: 'Sokken', ingepakt: false })),
      plannen: [{ id: 'p', titel: 'Reis regelen', einddatum: null, wie: [] }],
    });
    expect(zoek(i, 'paspoort')).toHaveLength(1);
    expect(zoek(i, 'melk')).toMatchObject([{ id: 'm2', sub: 'Nu te kopen' }]);
    expect(zoek(i, 'sok')).toMatchObject([{ soort: 'vakantie', id: 'v', sub: 'Op de inpaklijst: Sokken' }]);
    expect(zoek(i, 'reis')).toMatchObject([{ soort: 'plan', categorie: 'taken' }]);
  });
});

describe('spullen, documenten en privacy', () => {
  const spul = (id: string, naam: string, meer = {}) => ({ id, naam, zichtbaarheid: 'gedeeld' as const, eigenaar: 'ik', ...meer });
  const doc = (id: string, titel: string, meer = {}) => ({ id, titel, soort: 'garantiebewijs' as const, zichtbaarheid: 'gedeeld' as const, eigenaar: 'ik', upload: 'klaar' as const,
    type: 'application/pdf' as const, grootte: 1, bestand: { soort: 'niet-bewaard' as const }, ...meer });
  const g: SpullenGegevens = {
    spullen: [spul('k', 'Koffiemachine', { ruimte: 'Keuken', garantieTot: '2026-10-20' }), spul('m', 'Melkopschuimer'), spul('weg', 'Koffiemolen', { verwijderdOp: '2026-10-09T10:00:00Z' })],
    documenten: [doc('d', 'Bewijs'), doc('dweg', 'Koffiebon', { verwijderdOp: '2026-10-09T10:00:00Z' })],
    koppelingen: [{ documentId: 'd', spulId: 'k' }, { documentId: 'd', spulId: 'm' }],
  };
  it('een document bij twee spullen komt één keer; de prullenbak telt niet mee', () => {
    const r = zoek(index([], {}, g), 'koffie');
    expect(r.map(u => u.sleutel)).toEqual(['spul:k', 'document:d']);
    expect(r[0].sub).toBe('Keuken · Nog 10 dagen garantie');
    expect(r[1].sub).toBe('Garantiebewijs · PDF');
    expect(titels(zoek(index([], {}, g), 'garantie', 'spullen'))).toEqual(['Koffiemachine']);
  });
  it('een privé-afspraak van een ander komt nergens in voor, ook niet als er per ongeluk een titel bij zit', () => {
    const i = index([afspraak('x', undefined, V, { eigenaar: 'ander', zichtbaarheid: 'prive', wie: ['ander'] }), afspraak('y', 'Verrassing', V, { eigenaar: 'ander', zichtbaarheid: 'prive' })]);
    for (const q of ['bezet', 'thomas', 'verrassing']) expect(zoek(i, q)).toEqual([]);
    expect(suggesties(i)).toEqual([]);
  });
  it('zonder Plannen en Spullen (schakelaars uit) komt daar niets van terug', () => {
    expect(zoek(index([], { plannen: [{ id: 'p', titel: 'Tuin', einddatum: null, wie: [] }] }, null, false), 'tuin')).toEqual([]);
  });
  it('suggesties: per categorie het eerste dat nu telt, nooit iets dat voorbij of klaar is', () => {
    const i = index([afspraak('oud', 'Oud', '2026-10-01'), afspraak('n', 'Straks', '2026-10-11'), taak('af', 'Af', V, { klaar: true }), taak('o', 'Open', '2026-10-12')], {}, g);
    expect(suggesties(i).map(u => u.id)).toEqual(['k', 'n', 'o', 'd']);
    expect(suggesties(i, 'taken').map(u => u.id)).toEqual(['o']);
    expect(suggesties(index([]))).toEqual([]);
  });
});

describe('recent gezocht', () => {
  beforeEach(() => localStorage.clear());
  it('nieuwste eerst, geen dubbele, hoogstens vijf, en één letter telt niet', () => {
    let l: string[] = [];
    for (const t of ['een', 'twee', 'k', 'drie', 'Twee ', 'vier', 'vijf', 'zes']) l = metRecent(l, t);
    expect(l).toEqual(['zes', 'vijf', 'vier', 'Twee', 'drie']);
  });
  it('per lid op dit toestel, en bij uitloggen helemaal weg', () => {
    bewaarRecent('a', ['paspoort']); bewaarRecent('b', ['tandarts']); localStorage.setItem('iets-anders', '1');
    expect(leesRecent('a')).toEqual(['paspoort']);
    expect(leesRecent('c')).toEqual([]);
    vergeetRecent();
    expect([leesRecent('a'), leesRecent('b'), localStorage.length]).toEqual([[], [], 1]);
    localStorage.setItem('thuisplanner-gezocht:a', '{kapot');
    expect(leesRecent('a')).toEqual([]);
  });
});
