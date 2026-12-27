// Agenda 2.0, B: de herkende woorden lichten op tijdens het typen (src/lib/markering.ts). Alleen wat de kaart echt
// gebruikt, licht op; wat in de titel blijft, niet. Vaste dag: dinsdag 20 oktober 2026.
import { markeer } from '../src/lib/markering';
import { begrijp, type Context, type Onderdeel, type Opties } from '../src/lib/zin';
import type { Lid } from '../src/lib/types';

const lid = (id: string, naam: string): Lid => ({ id, naam, soort: 'volwassene', kleur: 'red', heeftAccount: true });
const CTX: Context = { vandaag: '2026-10-20', leden: [lid('m-eva', 'Eva'), lid('m-lynn', 'Lynn'), lid('m-daan', 'Daan')],
  vakanties: [{ id: 'v1', naam: 'Frankrijk' }] };
const m = (tekst: string, opties: Opties = {}, ctx: Partial<Context> = {}) => {
  const c = { ...CTX, ...ctx };
  return markeer(tekst, begrijp(tekst, c, opties));
};
/** Alleen de opgelichte stukken, als "onderdeel: tekst". */
const op = (tekst: string, opties: Opties = {}, ctx: Partial<Context> = {}) =>
  m(tekst, opties, ctx).filter(s => s.onderdeel).map(s => `${s.onderdeel}: ${s.tekst}`);

describe('markering tijdens het typen', () => {
  it('de stukken vormen samen precies de getypte zin, ook met extra spaties', () => {
    for (const z of ['Morgen om 15:00 met Lynn naar de tandarts', '  morgen   zwemles  Daan ', 'melk, brood en eieren', '', '   ']) {
      expect(m(z).map(s => s.tekst).join('')).toBe(z);
    }
  });

  it('dag, tijd en persoon lichten elk op; "om" en "met" horen bij hun stuk; de titel niet', () => {
    expect(op('Morgen om 15:00 met Lynn naar de tandarts')).toEqual(['datum: Morgen', 'tijd: om 15:00', 'wie: met Lynn']);
  });

  it('een plek bij een afspraak, en herhaling', () => {
    expect(op('morgen 9:00 hockey bij het sportpark')).toEqual(['datum: morgen', 'tijd: 9:00', 'plek: bij het sportpark']);
    // "vrijdag" is hier herhaling én dag: het hoort bij "elke".
    expect(op('elke vrijdag 9:00 hockey')).toEqual(['herhaling: elke vrijdag', 'tijd: 9:00']);
  });

  it('een teruggezet onderdeel licht niet op: het staat weer in de titel', () => {
    const negeer = new Set<Onderdeel>(['datum']);
    expect(op('Morgen om 15:00 met Lynn naar de tandarts', { negeer })).toEqual(['tijd: om 15:00', 'wie: met Lynn']);
  });

  it('wat de kaart niet gebruikt, licht niet op: een dag bij een boodschap, twee namen bij een taak', () => {
    const boodschap = op('Luiers halen vanmiddag');
    expect(boodschap.join(' ')).not.toMatch(/vanmiddag/);
    expect(op('Eva en Lynn kamer opruimen')).toEqual([]);
    // Codex op #149: privé kan alleen bij een afspraak; bij een taak of boodschap licht het niet op.
    expect(op('privé morgen kapper')).toEqual(['datum: morgen']);
    expect(op('privé melk kopen').join(' ')).not.toMatch(/privé/);
  });

  it('een gewone zin zonder herkende woorden, en een half getypt "op": niets licht op', () => {
    expect(op('Taart bakken')).toEqual([]);
    expect(op('Taart bakken op')).toEqual([]);
    expect(op('')).toEqual([]);
  });

  it('privé en een vakantie', () => {
    expect(op('privé morgen 10:00 kapper').join(' ')).toMatch(/prive: privé/);
    expect(op('Paspoort regelen voor Frankrijk')).toEqual(['vakantie: voor Frankrijk']);
  });

  it('een tijdsbereik als "9-10" licht op, ook als het ook een datum had kunnen zijn (Codex op #149)', () => {
    expect(op('9-10 hockey')).toEqual(['tijd: 9-10']);
    expect(op('hockey 10-11')).toEqual(['tijd: 10-11']);
    expect(op('morgen 9-10 hockey')).toEqual(['datum: morgen', 'tijd: 9-10']);
  });

  it('herhalingen die nog niet kunnen (#147): alleen wat de kaart gebruikt, licht op', () => {
    expect(op('om de week 9:00 hockey')).toEqual(['tijd: 9:00']);
    expect(op('elke dinsdag en donderdag 9:00 hockey')).toEqual(['herhaling: elke dinsdag', 'tijd: 9:00']);
    expect(op('elke week op dinsdag en donderdag 9:00 hockey')).toEqual(['herhaling: elke week', 'datum: op dinsdag', 'tijd: 9:00']);
    const eigen = op('elke week vanaf 10 november op dinsdag en donderdag 9:00 hockey').join(' ');
    expect(eigen).toMatch(/datum: 10 november/);
    expect(eigen).not.toMatch(/dinsdag|donderdag/);
  });

  it('een woord dat twee keer voorkomt, licht op waar het herkend is', () => {
    expect(op('morgen 15:00 morgen-borrel voorbereiden')).toEqual(['datum: morgen', 'tijd: 15:00']);
    // Codex op #149: het eerste "morgen" is de dag, het tweede staat in de titel; de eerste tijd is de tijd.
    expect(begrijp('morgen morgen bellen', CTX).titel).toBe('Morgen bellen');
    expect(m('morgen morgen bellen').map(s => s.onderdeel ? `[${s.tekst}]` : s.tekst).join('')).toBe('[morgen] morgen bellen');
    expect(m('om 15:00 om 16:00 tandarts').map(s => s.onderdeel ? `[${s.tekst}]` : s.tekst).join('')).toBe('[om 15:00] om 16:00 tandarts');
  });

  it('tijdens het typen, letter voor letter: nooit een fout, en de stukken blijven de zin', () => {
    const zinnen = ['Morgen om 15:00 met Lynn naar de tandarts', 'elke vrijdag 9:00 hockey bij het sportpark', 'Luiers halen vanmiddag',
      'privé za 9:30-11:00 voetbal Daan', 'Paspoort regelen voor Frankrijk', '13 november 20:00 ouderavond', 'melk, brood en eieren'];
    for (const z of zinnen) for (let n = 0; n <= z.length; n++) {
      const deel = z.slice(0, n);
      expect(m(deel).map(s => s.tekst).join('')).toBe(deel);
    }
  });
});
