// Mijn taken (Taken Designlab, variant D; 30 december 2026): je eigen onderdelen, met dezelfde taken als elke andere weergave.
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { dagLabelKort } from '../src/lib/datum';
import { metKaart } from '../src/lib/kaarten';
import { aantalIn, isTakenStandaard, leesMijnTaken, TAKEN_STANDAARD, takenVanDeel, verborgenTaken, type DeelId } from '../src/lib/mijn-taken';
import { takenOverzicht } from '../src/lib/taken-vorm';
import type { Plan, Taak, Vakantie } from '../src/lib/types';
import { isStandaardUiterlijk, leesUiterlijk, UITERLIJK_STANDAARD, useUiterlijk } from '../src/lib/uiterlijk';

const V = '2026-10-10';
const taak = (id: string, d: Partial<Taak> = {}): Taak => ({ id, soort: 'taak', titel: id, datum: V, voor: null, klaar: false, ...d });
const bron = (items: Taak[]) => ({
  items, vakanties: [{ id: 'v', naam: 'Frankrijk', van: '2026-10-12', tot: '2026-10-20' } as unknown as Vakantie],
  plannen: [{ id: 'p', titel: 'Zolder', einddatum: null, wie: [] } as Plan],
});

describe('de onderdelen', () => {
  it('standaard: elf onderdelen, de eerste vijf aan, Te laat en Bezig half, als kaarten', () => {
    expect(TAKEN_STANDAARD.vorm).toBe('kaarten');
    expect(TAKEN_STANDAARD.delen).toHaveLength(11);
    expect(TAKEN_STANDAARD.delen.filter(d => d.aan).map(d => [d.id, d.half])).toEqual([['snel', false], ['vandaag', false], ['laat', true], ['bezig', true], ['straks', false]]);
  });
  it('lezen: onbekend valt weg, dubbel telt één keer, wat ontbreekt staat achteraan en uit', () => {
    const m = leesMijnTaken({ vorm: 'rond', delen: [{ id: 'plannen', aan: true, half: true }, { id: 'plannen' }, { id: 'later-verzonnen', aan: true }, null, 7, { id: 'snel', aan: true, half: true, dicht: true }] });
    expect(m.vorm).toBe('kaarten');
    expect(m.delen).toHaveLength(11);
    expect(m.delen.slice(0, 2)).toEqual([{ id: 'plannen', aan: true, half: true, dicht: false }, { id: 'snel', aan: true, half: false, dicht: false }]);
    expect(m.delen.slice(2).some(d => d.aan)).toBe(false);
    for (const x of [undefined, null, 'x', 3, [], {}, { delen: 'x' }, { delen: [{ id: 'weg' }] }]) expect(isTakenStandaard(leesMijnTaken(x))).toBe(true);
  });
  it('de korte dag heeft altijd de maand erbij', () => {
    expect(['2026-10-11', '2026-10-12', '2026-10-13', '2026-11-09', '2027-03-01'].map(d => dagLabelKort(d, V))).toEqual(['Morgen', 'Overmorgen', 'Di 13 okt', 'Ma 9 nov', 'Ma 1 mrt']);
  });
  it('elke taak staat waar ze hoort, en mag in twee onderdelen staan', () => {
    const b = bron([taak('laat', { datum: '2026-10-08', planId: 'p', bezig: true }), taak('nu', { vakantieId: 'v' }), taak('straks', { datum: '2026-10-12', spulId: 's' }), taak('ooit', { datum: null }),
      taak('net', { klaar: true, klaarOp: V }), taak('vooruit', { datum: '2026-10-12', klaar: true, klaarOp: V }), taak('eerder', { datum: '2026-10-07', klaar: true, klaarOp: '2026-10-07' })]);
    const o = takenOverzicht(b, null, V);
    const van = (id: DeelId) => takenVanDeel(id, o, b, V).map(t => t.id);
    expect({ snel: van('snel'), vandaag: van('vandaag'), laat: van('laat'), bezig: van('bezig'), straks: van('straks'), geen: van('geen') })
      .toEqual({ snel: [], vandaag: ['nu', 'net'], laat: ['laat'], bezig: ['laat'], straks: ['straks'], geen: ['ooit'] });
    expect([van('overig'), van('vakanties'), van('plannen'), van('spullen')]).toEqual([['ooit'], ['nu'], ['laat'], ['straks']]);
    expect(van('klaar').sort()).toEqual(['eerder', 'net', 'vooruit']);
    expect(aantalIn('vandaag', takenVanDeel('vandaag', o, b, V))).toBe(1);
    expect(aantalIn('klaar', takenVanDeel('klaar', o, b, V))).toBe(3);
  });
  it('verborgen: elke open taak die nergens staat één keer, ook te laat; ingeklapt is niet verborgen', () => {
    const b = bron([taak('laat', { datum: '2026-10-08', planId: 'p', bezig: true }), taak('nu'), taak('ooit', { datum: null, planId: 'p' }), taak('net', { klaar: true, klaarOp: V })]);
    const o = takenOverzicht(b, null, V);
    const weg = (delen = TAKEN_STANDAARD.delen) => verborgenTaken(delen, o, b, V).map(t => t.id);
    expect(weg()).toEqual(['ooit']);
    expect(weg(metKaart(TAKEN_STANDAARD.delen, 'laat', { aan: false }))).toEqual(['ooit']);   // staat nog bij Bezig
    expect(weg(metKaart(metKaart(TAKEN_STANDAARD.delen, 'laat', { aan: false }), 'bezig', { aan: false }))).toEqual(['laat', 'ooit']);
    expect(weg(metKaart(TAKEN_STANDAARD.delen, 'plannen', { aan: true, dicht: true }))).toEqual([]);
    expect(weg(TAKEN_STANDAARD.delen.map(d => ({ ...d, aan: false })))).toEqual(['laat', 'nu', 'ooit']);
  });
});

describe('bewaren', () => {
  beforeEach(() => localStorage.clear());
  it('per account op dit toestel; wie niets koos of een oude keuze heeft, houdt de lijst', () => {
    expect(leesUiterlijk({ taken: 'focus' })).toMatchObject({ taken: 'focus', mijnTaken: TAKEN_STANDAARD });
    expect(UITERLIJK_STANDAARD.taken).toBe('lijst');
    const bas = renderHook(() => useUiterlijk('bas', true));
    const delen = metKaart(TAKEN_STANDAARD.delen, 'plannen', { aan: true });
    act(() => { bas.result.current!.zet({ taken: 'mijn', mijnTaken: { vorm: 'compact', delen } }); });
    expect(isStandaardUiterlijk(bas.result.current!.uiterlijk)).toBe(false);
    expect(renderHook(() => useUiterlijk('bas', true)).result.current!.uiterlijk).toMatchObject({ taken: 'mijn', mijnTaken: { vorm: 'compact', delen } });
    expect(renderHook(() => useUiterlijk('sanne', true)).result.current!.uiterlijk).toMatchObject({ taken: 'lijst', mijnTaken: TAKEN_STANDAARD });
  });
});

describe('op het scherm', () => {
  beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/agenda'); vi.stubGlobal('scrollTo', vi.fn()); });
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });
  type U = ReturnType<typeof userEvent.setup>;
  const kies = async (u: U, naam: string) => {
    await u.click(screen.getByRole('button', { name: /^Taken tonen als/ }));
    await u.click(within(screen.getByRole('dialog', { name: 'Taken tonen als' })).getByRole('button', { name: new RegExp(`^${naam}`) }));
  };
  const start = async () => {
    const u = userEvent.setup();
    render(<App />);
    const tab = screen.queryByRole('tab', { name: 'Taken' });
    if (tab) await u.click(tab);
    else {
      await u.click(screen.getByRole('button', { name: /^Weergave: / }));
      await u.click(within(screen.getByRole('dialog', { name: 'Weergave' })).getByRole('button', { name: /^Taken/ }));
    }
    await kies(u, 'Mijn taken');
    return u;
  };
  const kaarten = () => [...document.querySelectorAll('.mijn-raster > section')].map(k => k.getAttribute('aria-label'));
  const deel = (naam: string) => within(screen.getByRole('region', { name: naam }));
  const pasAan = async (u: U) => { await u.click(screen.getByRole('button', { name: 'Aanpassen' })); return within(screen.getByRole('dialog', { name: 'Mijn taken aanpassen' })); };
  const alles = () => screen.getByRole('button', { name: /^Alle taken bekijken/ });

  it('tonen, verbergen, verplaatsen, breedte, vorm, inklappen en herstellen', async () => {
    const u = await start();
    const begin = ['Snel toevoegen', 'Vandaag', 'Te laat', 'Bezig', 'Binnenkort'];
    expect(kaarten()).toEqual(begin);
    await u.click(deel('Binnenkort').getByRole('button', { name: 'Klap in: Binnenkort' }));
    expect(deel('Binnenkort').queryByRole('list')).toBeNull();
    let v = await pasAan(u);
    expect(v.getByRole('button', { name: 'Ingeklapt Binnenkort' })).toHaveAttribute('aria-pressed', 'true');
    expect(v.queryByRole('group', { name: 'Breedte Snel toevoegen' })).toBeNull();
    expect(v.queryByRole('group', { name: 'Breedte Plannen' })).toBeNull();
    await u.click(v.getByRole('checkbox', { name: /^Plannen/ }));
    await u.click(v.getByRole('checkbox', { name: 'Bezig' }));
    await u.click(v.getByRole('button', { name: 'Verplaats Te laat omhoog' }));
    await u.click(within(v.getByRole('group', { name: 'Breedte Te laat' })).getByRole('button', { name: 'Breed' }));
    await u.click(within(v.getByRole('group', { name: 'Vorm' })).getByRole('button', { name: 'Compact' }));
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    expect(kaarten()).toEqual(['Snel toevoegen', 'Te laat', 'Vandaag', 'Binnenkort', 'Plannen']);
    expect(screen.getByRole('region', { name: 'Te laat' })).not.toHaveClass('half');
    expect(document.querySelector('.mijn-taken')).toHaveClass('compact');
    await kies(u, 'Focus'); await kies(u, 'Mijn taken');
    expect(kaarten()).toHaveLength(5);
    v = await pasAan(u);
    await u.click(v.getByRole('button', { name: 'Herstel standaard' }));
    expect(v.getByRole('button', { name: 'Herstel standaard' })).toBeDisabled();
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    expect(kaarten()).toEqual(begin);
    expect(document.querySelector('.mijn-taken')).not.toHaveClass('compact');
  });

  it('een taak in twee onderdelen is één taak: afvinken geldt overal', async () => {
    const u = await start();
    const v = await pasAan(u);
    await u.click(v.getByRole('checkbox', { name: /^Gewone taken/ }));
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    expect(screen.getAllByRole('checkbox', { name: 'Plantenbak water geven' })).toHaveLength(2);
    await u.click(deel('Gewone taken').getByRole('checkbox', { name: 'Plantenbak water geven' }));
    expect(deel('Gewone taken').queryByRole('checkbox', { name: 'Plantenbak water geven' })).toBeNull();
    expect(deel('Vandaag').getByRole('checkbox', { name: 'Plantenbak water geven' })).toBeChecked();
    expect(deel('Vandaag').getByText(/^2 van 4 afgerond/)).toBeInTheDocument();
  });

  it('Alle taken bekijken: het aantal klopt, ook te laat, en terug staat je indeling er nog', async () => {
    const u = await start();
    const n = Number(/(\d+) taken staan/.exec(alles().textContent!)![1]);
    const v = await pasAan(u);
    await u.click(v.getByRole('checkbox', { name: 'Te laat' }));
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    expect(alles()).toHaveTextContent(`${n + 1} taken staan in onderdelen die je hebt verborgen, waarvan 1 te laat`);
    await u.click(alles());
    const terug = screen.getByRole('button', { name: 'Terug naar Mijn taken' });
    expect(terug).toHaveFocus();
    expect(within(screen.getByRole('list', { name: 'Te laat' })).getByText('Toestemmingsformulier schoolreis')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Taken tonen als: Mijn taken' })).toBeInTheDocument();
    await u.click(terug);
    expect(kaarten()).toEqual(['Snel toevoegen', 'Vandaag', 'Bezig', 'Binnenkort']);
    // Ook via de weergavekeuze kom je terug bij je eigen indeling.
    await u.click(alles());
    await kies(u, 'Mijn taken');
    expect(kaarten()).toHaveLength(4);
  });

  it('een halve kaart toont drie taken; de rest is één tik weg. Alles uit: een rustige uitleg', async () => {
    const u = await start();
    let v = await pasAan(u);
    await u.click(within(v.getByRole('group', { name: 'Breedte Binnenkort' })).getByRole('button', { name: 'Half' }));
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    const straks = deel('Binnenkort');
    expect(straks.getAllByRole('checkbox')).toHaveLength(3);
    expect(straks.queryByRole('button', { name: /^Meer voor/ })).toBeNull();
    await u.click(straks.getByRole('button', { name: /^Nog 2 taken/ }));
    expect(straks.getAllByRole('checkbox')).toHaveLength(5);
    v = await pasAan(u);
    for (const c of v.getAllByRole('checkbox', { checked: true })) await u.click(c);
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    expect(screen.getByText('Kies onderdelen via Aanpassen.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Taak voor vandaag toevoegen' })).toBeNull();
    expect(alles()).toHaveTextContent(/waarvan 1 te laat/);
  });
});
