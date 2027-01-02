import { describe, expect, it } from 'vitest';
import { categorie, isProduct } from '../src/lib/categorie';
import { splitsBoodschappen } from '../src/lib/boodschappen';
import lijsten from './gegevens/boodschappenlijsten.json';

// 750 verzonnen namen zoals mensen ze typen: gewone producten, merken, hoeveelheden, typefouten en dingen die geen
// boodschap zijn. De lijsten zijn los van de woordenlijst gemaakt. Bij de eerste meting had de oude lijst 66% (lijst 1)
// en 48% (lijst 2) goed, de nieuwe 96% en 86%; daarna zijn gemiste woorden toegevoegd. Deze grens bewaakt dus tegen
// achteruitgang en is geen voorspelling voor nieuwe producten.
const GEEN = 'geen';
const namen = lijsten as { naam: string; ok: string[]; soort: string }[];

describe('realistische boodschappenlijsten', () => {
  const boodschappen = namen.filter(x => x.soort !== GEEN), geen = namen.filter(x => x.soort === GEEN);
  it('minstens 97% van de boodschappen staat in een juiste categorie', () => {
    const fout = boodschappen.filter(x => !x.ok.includes(categorie(x.naam)));
    expect(fout.length / boodschappen.length, fout.map(x => `${x.naam}: ${categorie(x.naam)}`).join('\n')).toBeLessThanOrEqual(0.03);
  });
  it('hoogstens 2% komt onterecht in Overig', () => {
    const overig = boodschappen.filter(x => !x.ok.includes('overig') && categorie(x.naam) === 'overig');
    expect(overig.length / boodschappen.length, overig.map(x => x.naam).join('\n')).toBeLessThanOrEqual(0.02);
  });
  it('wat geen boodschap is, krijgt bijna nooit een productcategorie', () => {
    const fout = geen.filter(x => !x.ok.includes(categorie(x.naam)));
    expect(fout.length, fout.map(x => x.naam).join('\n')).toBeLessThanOrEqual(3);
  });
});

describe('verschillende omschrijvingen van hetzelfde product', () => {
  it.each([
    ['groente-fruit', ["paprika's", 'paprika', '3 rode paprika', 'paprikas bio']],
    ['zuivel-eieren', ['melk', '2 pakken halfvolle melk', '1,5 liter melk', 'houdbare melk 1L']],
    ['groente-fruit', ['broccoli', 'brocolli', 'brocoli 500gr']],
    ['ontbijt-beleg', ['hagelslag', 'hagelslach', 'hagelslag puur 400 gram']],
    ['huishouden', ['wc-papier', 'wc papier', 'wcpapier 8 rollen', 'toiletpapier']],
  ])('%s: %j', (sleutel, lijst) => {
    for (const n of lijst) expect(categorie(n), n).toBe(sleutel);
  });
  it('de slimme + maakt van een afspraak of taak geen boodschap', () => {
    for (const n of ['Kapper', 'hummus maken', 'verjaardagskaart']) expect(isProduct(n), n).toBe(false);
    expect(isProduct('2 pakken hummus')).toBe(true);
  });
  it('een typefout verandert niets aan diepvries', () => {
    for (const n of ['diepvries broccoli', 'diepvries brocolli', 'bevroren brocolli']) expect(categorie(n), n).toBe('diepvries');
  });
  it('bakken na een product is een taak, met een aantal ervoor een hoeveelheid', () => {
    for (const n of ['appeltaart bakken', 'brownies bakken', 'pannenkoeken bakken']) expect(isProduct(n), n).toBe(false);
    for (const n of ['brownies 2 bakken', '2 bakken hummus']) expect(isProduct(n), n).toBe(true);
  });
  it('driehonderd onbekende namen kosten geen merkbare tijd', () => {
    const t = performance.now();
    for (let i = 0; i < 300; i++) categorie(`onbekendwoord${i} anderswoord`);
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

describe('een hoeveelheid met een komma', () => {
  it('blijft één boodschap', () => {
    expect(splitsBoodschappen('1,5 liter melk')).toEqual(['1,5 liter melk']);
    expect(splitsBoodschappen('melk, 2,5 kg aardappels en kaas')).toEqual(['Melk', '2,5 kg aardappels', 'Kaas']);
    expect(splitsBoodschappen('melk,2 broden')).toEqual(['Melk', '2 broden']);
    expect(splitsBoodschappen('vitamine B12,2 broden')).toEqual(['Vitamine B12', '2 broden']);
  });
});
