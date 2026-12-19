// Herhalingen die nog niet kunnen ("om de week", meer weekdagen): de + zegt dat vóór het bewaren en maakt er niet stil iets
// anders van. De herhaling zelf wordt hier niet gebouwd. Vaste dag: dinsdag 20 oktober 2026.
import { begrijp, type Context, type Voorstel } from '../src/lib/zin';
import type { Lid } from '../src/lib/types';

const lid = (id: string, naam: string): Lid => ({ id, naam, soort: 'volwassene', kleur: 'red', heeftAccount: true });
const CTX: Context = { vandaag: '2026-10-20', leden: [lid('m-eva', 'Eva'), lid('m-daan', 'Daan')], bekendeBoodschappen: ['Hagelslag'] };
const b = (tekst: string, opties = {}) => begrijp(tekst, CTX, opties);
const melding = (v: Voorstel) => v.meldingen.find(m => m.soort === 'herhaling-kan-niet')?.tekst;

describe('een ritme dat nog niet kan: één keer, met een melding en een schone titel', () => {
  it.each([
    ['om de week op dinsdag om 19:00 voetbal', 'om de week', 'Voetbal', '2026-10-27', '19:00'],
    ['Om de week voetbal om 19:00', 'Om de week', 'Voetbal', '2026-10-20', '19:00'],
    ['om de 2 weken op vrijdag om 9:00 overleg', 'om de 2 weken', 'Overleg', '2026-10-23', '09:00'],
    ['overleg elke twee weken om 10:00', 'elke twee weken', 'Overleg', '2026-10-20', '10:00'],
    ['elke andere week op maandag om 20:00 koor', 'elke andere week', 'Koor', '2026-10-26', '20:00'],
    ['tweewekelijks overleg op maandag om 9:00', 'tweewekelijks', 'Overleg', '2026-10-26', '09:00'],
    ['elke werkdag om 8:30 school', 'elke werkdag', 'School', '2026-10-20', '08:30'],
    ['elke eerste maandag van de maand om 20:00 vergadering', 'elke eerste maandag van de maand', 'Vergadering', '2026-10-26', '20:00'],
    ['twee keer per week sporten om 18:00', 'twee keer per week', 'Sporten', '2026-10-20', '18:00'],
    ['om de week op dinsdag en donderdag om 17:00 training', 'om de week', 'Training', '2026-10-27', '17:00'],
  ])('afspraak: %s', (zin, frase, titel, datum, start) => {
    const v = b(zin);
    expect(v).toMatchObject({ soort: 'afspraak', titel, datum, start });
    expect(v.herhaling).toBeUndefined();
    expect(melding(v)).toBe(`Herhalen kan zo nog niet ("${frase}"): dit komt er één keer in.`);
    expect(v.meldingen[0].soort).toBe('herhaling-kan-niet');   // de kaart toont alleen de eerste melding
  });
  it.each([
    ['om de week container aan de weg', 'Container aan de weg', null],
    ['om de dag hond uitlaten', 'Hond uitlaten', null],
    ['elke twee weken op vrijdag schoonmaken', 'Schoonmaken', '2026-10-23'],
    ['elk weekend schoonmaken', 'Schoonmaken', null],
  ])('taak: %s', (zin, titel, datum) => {
    const v = b(zin);
    expect(v).toMatchObject({ soort: 'taak', titel, datum });
    expect(melding(v)).toContain('dit komt er één keer in');
  });
  it('boodschap: "elke twee weken melk kopen"', () => {
    const v = b('elke twee weken melk kopen');
    expect(v).toMatchObject({ soort: 'boodschap', boodschappen: ['Melk'] });
    expect(melding(v)).toContain('"elke twee weken"');
  });
  it('"tot <datum>" is de einddatum van het ritme, niet de dag van de afspraak', () => {
    expect(b('om de week tot 20 december zwemmen om 10:00')).toMatchObject({ titel: 'Zwemmen', datum: '2026-10-20', start: '10:00' });
  });
});

describe('meer weekdagen: één dag per week, met een melding en een schone titel', () => {
  it.each([
    ['elke dinsdag en donderdag om 17:00 training', 'Training', '2026-10-27'],
    ['training elke dinsdag en donderdag om 17:00', 'Training', '2026-10-27'],
    ['elke dinsdag en elke donderdag om 17:00 training', 'Training', '2026-10-27'],
    ['elke maandag, woensdag en vrijdag om 17:00 training', 'Training', '2026-10-26'],
    ['elke ma, wo en vr om 17:00 training', 'Training', '2026-10-26'],
    ['elke di/do om 17:00 training', 'Training', '2026-10-27'],
    ['elke maandag t/m vrijdag om 17:00 training', 'Training', '2026-10-26'],
    ['elke maandag tot en met vrijdag om 17:00 training', 'Training', '2026-10-26'],
    ['elke week op dinsdag en donderdag om 17:00 training', 'Training', '2026-10-27'],
    ['wekelijks training op dinsdag en donderdag om 17:00', 'Training', '2026-10-27'],
  ])('afspraak: %s', (zin, titel, datum) => {
    const v = b(zin);
    expect(v).toMatchObject({ soort: 'afspraak', titel, datum, start: '17:00', herhaling: { freq: 'wekelijks', tot: null } });
    expect(melding(v)).toBe('Herhalen op meer dagen kan nog niet. Dit wordt één dag per week; voeg de andere dagen apart toe.');
    expect(v.meldingen[0].soort).toBe('herhaling-kan-niet');
  });
  it('bij een taak: één melding, die ook zegt dat het een afspraak voor de hele dag wordt', () => {
    const v = b('elke maandag, woensdag en vrijdag stofzuigen');
    expect(v).toMatchObject({ soort: 'afspraak', titel: 'Stofzuigen', datum: '2026-10-26' });
    expect(v.meldingen.map(m => m.soort)).toEqual(['herhaling-kan-niet']);
    expect(melding(v)).toBe('Herhalen op meer dagen kan nog niet. Dit wordt een afspraak voor de hele dag, één dag per week; voeg de andere dagen apart toe.');
  });
  it('zelf gekozen als taak: dan is er geen herhaling, en dat staat er', () => {
    const v = b('elke dinsdag en donderdag stofzuigen', { soort: 'taak' });
    expect(v).toMatchObject({ soort: 'taak', titel: 'Stofzuigen' });
    expect(v.herhaling).toBeUndefined();
    expect(melding(v)).toBe('Herhalen kan zo nog niet ("elke dinsdag en donderdag"): dit komt er één keer in.');
  });
  it('"tot <datum>" blijft de laatste keer', () => {
    expect(b('elke dinsdag en donderdag tot 20 december om 17:00 training')).toMatchObject({
      titel: 'Training', datum: '2026-10-27', herhaling: { freq: 'wekelijks', tot: '2026-12-20' } });
  });
});

describe('terug in de titel', () => {
  it('de getypte woorden komen terug en de melding is weg', () => {
    const v = b('om de week voetbal om 19:00');
    expect(v.herkend).toContain('herhaling');
    const terug = b('om de week voetbal om 19:00', { negeer: new Set(['herhaling']) });
    expect(terug.titel).toBe('Om de week voetbal');
    expect(melding(terug)).toBeUndefined();
  });
});

describe('tegenproeven: wat al goed ging, blijft gelijk en zonder melding', () => {
  it.each([
    ['elke dinsdag om 17:00 training', { soort: 'afspraak', titel: 'Training', datum: '2026-10-27', herhaling: { freq: 'wekelijks', tot: null } }],
    ['elke dag om 8:00 medicijnen', { soort: 'afspraak', titel: 'Medicijnen', herhaling: { freq: 'dagelijks', tot: null } }],
    ['elke week op dinsdag om 17:00 training', { titel: 'Training', datum: '2026-10-27', herhaling: { freq: 'wekelijks', tot: null } }],
    ['elke dinsdag zwemmen en hardlopen om 17:00', { titel: 'Zwemmen en hardlopen', herhaling: { freq: 'wekelijks', tot: null } }],
    ['elke dinsdag, zo vroeg mogelijk, om 9:00 bellen', { datum: '2026-10-27', herhaling: { freq: 'wekelijks', tot: null } }],
    ['elke dinsdag met Eva en Daan om 17:00 zwemles', { titel: 'Zwemles', wie: ['m-eva', 'm-daan'] }],
    ['kast en bureau opruimen', { soort: 'taak', titel: 'Kast en bureau opruimen' }],
    ['melk en brood halen', { soort: 'boodschap', boodschappen: ['Melk', 'Brood'] }],
    ['iets leuks doen om de week te vieren', { soort: 'taak', titel: 'Iets leuks doen om de week te vieren' }],
    ['om de tafel zitten om 10:00', { soort: 'afspraak', titel: 'Om de tafel zitten', start: '10:00' }],
    ['twee weken vakantie plannen', { soort: 'taak', titel: 'Twee weken vakantie plannen' }],
    ['eerste maandag school', { soort: 'taak', datum: '2026-10-26' }],
  ])('%s', (zin, verwacht) => {
    const v = b(zin);
    expect(v).toMatchObject(verwacht);
    expect(melding(v)).toBeUndefined();
  });
});

describe('Codex-review #147', () => {
  it.each([
    'training elke week vanaf 10 november op dinsdag en donderdag om 17:00',
    'om de week vanaf 10 november op dinsdag en donderdag om 17:00 training',
    'elke dinsdag en donderdag vanaf 10 november om 17:00 training',
  ])('een getypte begindatum gaat voor: %s', zin => {
    const v = b(zin);
    expect(v.datum).toBe('2026-11-10');
    expect(v.titel).toBe('Training');
    expect(melding(v)).toBeDefined();
  });
  it('"tot <datum>" is geen begindatum', () => {
    expect(b('elke dinsdag en donderdag tot 20 december training')).toMatchObject({ datum: '2026-10-27', titel: 'Training', herhaling: { tot: '2026-12-20' } });
  });
  it.each([
    'elke maandag en woensdag tot zondag 20 december om 17:00 training',
    'elke week op maandag en woensdag tot zondag 20 december om 17:00 training',
  ])('een einddatum met weekdag is geen begindatum: %s', zin => {
    expect(b(zin)).toMatchObject({ datum: '2026-10-26', titel: 'Training', herhaling: { freq: 'wekelijks', tot: '2026-12-20' } });
  });
  it.each([
    'elke maandag en woensdag om 9-10 training',
    'elke week op maandag en woensdag om 9-10 training',
  ])('een tijdsbereik is geen begindatum: %s', zin => {
    expect(b(zin)).toMatchObject({ datum: '2026-10-26', start: '09:00', eind: '10:00', titel: 'Training', herhaling: { freq: 'wekelijks' } });
  });
  it('een "te" verderop in de zin houdt "om de week" niet tegen', () => {
    const v = b('om de week op dinsdag om 19:00 naar de fysio om oefeningen te doen');
    expect(melding(v)).toMatch(/kan.*nog niet|nog niet/i);
    expect(v.herhaling).toBeFalsy();
    expect(v.titel).toBe("Naar de fysio om oefeningen te doen");
  });
  it('"om de week te vieren" blijft gewone tekst', () => {
    expect(melding(b('zaterdag taart halen om de week te vieren'))).toBeUndefined();
    expect(melding(b('zaterdag taart halen om de week samen te vieren'))).toBeUndefined();
  });
  it('"zo" na een afgekorte dag is hier gewoon een woord', () => {
    const v = b('elke week op di, zo vroeg mogelijk om 9:00 bellen');
    expect(v).toMatchObject({ titel: 'Zo vroeg mogelijk bellen', datum: '2026-10-27', herhaling: { freq: 'wekelijks' } });
    expect(melding(v)).toBeUndefined();
  });
  it.each([['elke ma, wo en zo hardlopen', '2026-10-26'], ['elke za en zo om 9:00 hardlopen', '2026-10-24']])('"zo" als dag blijft herkend: %s', (zin, datum) => {
    const v = b(zin);
    expect(v).toMatchObject({ titel: 'Hardlopen', datum });
    expect(melding(v)).toMatch(/meer dagen/);
  });
});
