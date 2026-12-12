// Review PR #98 (P2): een adres uit een melding wacht op de eerste geslaagde ophaalronde, in plaats van bij een leeg
// begin of een netwerkfout meteen "er niet (meer)" te zeggen en de link weg te gooien.
import { demoItems, huishouden } from '../src/data/demo';
import { beslisDoel } from '../src/lib/meldingen/doel';

const VANDAAG = '2026-10-10';
const items = demoItems(VANDAAG, 'gewoon');
const ik = huishouden.ik;

describe('beslisDoel (contract §7)', () => {
  it('nog niet opgehaald en het item staat er niet: wachten (null), het doel blijft bewaard', () => {
    expect(beslisDoel({ soort: 'afspraak', id: 'a-voetbal', datum: VANDAAG }, [], ik, false)).toBeNull();
    expect(beslisDoel({ soort: 'taak', id: 't-plant' }, [], ik, false)).toBeNull();
    expect(beslisDoel({ soort: 'taak', id: 'bestaat-niet' }, items, ik, false)).toBeNull();
  });

  it('staat het item er al (bewaarde gegevens), dan meteen openen, ook vóór de eerste ophaalronde', () => {
    expect(beslisDoel({ soort: 'afspraak', id: 'a-voetbal', datum: VANDAAG }, items, ik, false)).toEqual({ gevonden: 'a-voetbal', datum: VANDAAG });
    expect(beslisDoel({ soort: 'taak', id: 't-plant' }, items, ik, false)).toEqual({ gevonden: 't-plant', datum: null });
  });

  it('opgehaald en weg: gevonden null (de rustige regel)', () => {
    expect(beslisDoel({ soort: 'taak', id: 'bestaat-niet' }, items, ik, true)).toEqual({ gevonden: null, datum: null });
    expect(beslisDoel({ soort: 'afspraak', id: 'bestaat-niet', datum: VANDAAG }, items, ik, true)).toEqual({ gevonden: null, datum: VANDAAG });
  });

  it('een privé-afspraak van een ander: gevonden null, ook vóór de eerste ophaalronde (niet wachten, niets verraden)', () => {
    const bezet = items.find(i => i.id === 'a-bezet')!;
    expect(beslisDoel({ soort: 'afspraak', id: 'a-bezet', datum: null }, items, ik, false)).toEqual({ gevonden: null, datum: bezet.soort === 'afspraak' ? bezet.datum : null });
  });
});
