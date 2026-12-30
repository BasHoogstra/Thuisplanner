// De weergaven van Taken (Taken Designlab, 30 december 2026): dezelfde taken, een andere opbouw, per gebruiker te kiezen.
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { onderwerpVan, perOnderwerp, takenOverzicht } from '../src/lib/taken-vorm';
import type { Plan, Taak, Vakantie } from '../src/lib/types';
import { isStandaardUiterlijk, leesUiterlijk, UITERLIJK_STANDAARD, useUiterlijk } from '../src/lib/uiterlijk';

const V = '2026-10-10';
const taak = (id: string, d: Partial<Taak> = {}): Taak => ({ id, soort: 'taak', titel: id, datum: V, voor: null, klaar: false, ...d });
const vakantie = { id: 'v', naam: 'Frankrijk', van: '2026-10-12', tot: '2026-10-20' } as unknown as Vakantie;
const plan = { id: 'p', titel: 'Zolder', einddatum: null, wie: [] } as Plan;
const bron = (items: Taak[]) => ({ items, vakanties: [vakantie], plannen: [plan] });

describe('rekenregels', () => {
  it('elke open taak staat er precies één keer; afgerond is de afgelopen week, apart voor vandaag', () => {
    const o = takenOverzicht(bron([
      taak('laat', { datum: '2026-10-08' }), taak('nu'), taak('later', { datum: '2026-10-12' }), taak('ooit', { datum: null }),
      taak('net', { klaar: true, klaarOp: V }), taak('eerder', { klaar: true, klaarOp: '2026-10-07' }), taak('oud', { klaar: true, klaarOp: '2026-09-01', datum: '2026-09-01' }),
      taak('ooit-klaar', { datum: null, klaar: true, klaarOp: V }), taak('ooit-oud', { datum: null, klaar: true, klaarOp: '2026-09-01' }),
    ]), null, V);
    expect(o.open.map(t => t.id)).toEqual(['laat', 'nu', 'later', 'ooit']);
    expect(o.klaarVandaag.map(t => t.id)).toEqual(['net', 'ooit-klaar']);
    expect(o.klaarEerder.map(t => t.id)).toEqual(['eerder']);
  });
  it('het gezinsfilter geldt: jouw taken en die van het hele gezin', () => {
    const o = takenOverzicht(bron([taak('eva', { voor: 'eva' }), taak('tom', { voor: 'tom', datum: null }), taak('gezin')]), 'eva', V);
    expect(o.open.map(t => t.id)).toEqual(['eva', 'gezin']);
  });
  it('het onderwerp komt alleen uit een echte koppeling, nooit uit de titel', () => {
    const b = bron([]);
    expect(onderwerpVan(taak('x', { vakantieId: 'v' }), b)).toEqual({ id: 'vakanties', naam: 'Frankrijk' });
    expect(onderwerpVan(taak('x', { planId: 'p', vakantieId: 'v' }), b)).toEqual({ id: 'plannen', naam: 'Zolder' });
    expect(onderwerpVan(taak('x', { spulId: 's' }), b)).toEqual({ id: 'spullen' });
    for (const t of [taak('Boodschappen doen voor de verjaardag'), taak('x', { vakantieId: 'weg' }), taak('x', { planId: 'weg' })]) expect(onderwerpVan(t, b)).toEqual({ id: 'overig' });
  });
  it('per onderwerp: geen lege onderwerpen, en geen taak dubbel', () => {
    const b = bron([taak('a'), taak('b', { vakantieId: 'v' }), taak('c', { spulId: 's', klaar: true, klaarOp: V })]);
    expect(perOnderwerp(takenOverzicht(b, null, V), b).map(w => [w.id, w.open.map(t => t.id), w.klaar.map(t => t.id)])).toEqual([['overig', ['a'], []], ['vakanties', ['b'], []], ['spullen', [], ['c']]]);
  });
});

describe('de keuze', () => {
  beforeEach(() => localStorage.clear());
  it('wie niets kiest of een oude keuze heeft, houdt de lijst; onbekend is de lijst', () => {
    expect(UITERLIJK_STANDAARD.taken).toBe('lijst');
    for (const x of [null, { stijl: 'samen' }, { taken: 'iets' }]) expect(leesUiterlijk(x).taken).toBe('lijst');
    expect(isStandaardUiterlijk({ ...UITERLIJK_STANDAARD, taken: 'focus' })).toBe(false);
  });
  it('per account op dit toestel; de indeling van het Overzicht blijft staan', () => {
    const bas = renderHook(() => useUiterlijk('bas', true)), sanne = renderHook(() => useUiterlijk('sanne', true));
    act(() => { bas.result.current!.zet({ indeling: 'compact' }); bas.result.current!.zet({ taken: 'voortgang' }); });
    act(() => { sanne.result.current!.zet({ taken: 'onderwerp' }); });
    expect(renderHook(() => useUiterlijk('bas', true)).result.current!.uiterlijk).toMatchObject({ taken: 'voortgang', indeling: 'compact' });
    expect(renderHook(() => useUiterlijk('sanne', true)).result.current!.uiterlijk).toMatchObject({ taken: 'onderwerp', indeling: 'stijl' });
  });
});

describe('op het scherm', () => {
  beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/agenda'); vi.stubGlobal('scrollTo', vi.fn()); });
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });
  const naarTaken = async (u: ReturnType<typeof userEvent.setup>) => {
    render(<App />);
    const tab = screen.queryByRole('tab', { name: 'Taken' });
    if (tab) return u.click(tab);
    await u.click(screen.getByRole('button', { name: /^Weergave: / }));
    await u.click(within(screen.getByRole('dialog', { name: 'Weergave' })).getByRole('button', { name: /^Taken/ }));
  };
  const kies = async (u: ReturnType<typeof userEvent.setup>, naam: string) => {
    await u.click(screen.getByRole('button', { name: /^Taken tonen als/ }));
    await u.click(within(screen.getByRole('dialog', { name: 'Taken tonen als' })).getByRole('button', { name: new RegExp(`^${naam}`) }));
  };

  it('zonder keuze de bestaande lijst; een vinkje in de ene weergave geldt in elke andere', async () => {
    const u = userEvent.setup();
    await naarTaken(u);
    expect(screen.getByRole('group', { name: 'Naar een groep taken' })).toBeInTheDocument();
    await kies(u, 'Focus');
    expect(screen.queryByRole('group', { name: 'Naar een groep taken' })).not.toBeInTheDocument();
    await u.click(within(screen.getByRole('list', { name: 'Vandaag' })).getByRole('checkbox', { name: 'Plantenbak water geven' }));
    expect(within(screen.getByRole('list', { name: 'Afgerond' })).getByRole('checkbox', { name: 'Plantenbak water geven' })).toBeChecked();
    await kies(u, 'Voortgang');
    expect(within(screen.getByRole('list', { name: 'Afgerond' })).getByText('Plantenbak water geven')).toBeInTheDocument();
    await kies(u, 'Lijst');
    expect(within(screen.getByRole('list', { name: 'Vandaag' })).queryByText('Plantenbak water geven')).not.toBeInTheDocument();
  });
  it('Voortgang: starten, terugzetten in het venster van de taak, afronden en heropenen', async () => {
    const u = userEvent.setup();
    await naarTaken(u);
    await kies(u, 'Voortgang');
    const baan = (naam: string) => screen.getByRole('region', { name: naam });
    await u.click(within(baan('Te doen')).getByRole('button', { name: 'Start taak: Plantenbak water geven' }));
    expect(within(baan('Te doen')).queryByText('Plantenbak water geven')).not.toBeInTheDocument();
    await u.click(within(baan('Bezig')).getByRole('button', { name: 'Plantenbak water geven openen' }));
    expect(within(screen.getByRole('dialog', { name: 'Taak' })).getByRole('button', { name: /^Status.*Bezig/ })).toBeInTheDocument();
    await u.keyboard('{Escape}');
    await u.click(within(baan('Bezig')).getByRole('button', { name: 'Afronden: Plantenbak water geven' }));
    await u.click(within(baan('Afgerond')).getByRole('button', { name: 'Heropenen: Plantenbak water geven' }));
    expect(within(baan('Te doen')).getByRole('checkbox', { name: 'Plantenbak water geven' })).not.toBeChecked();
  });
  it('Per onderwerp: taken bij hun vakantie en plan, en de kop gaat ernaartoe', async () => {
    const u = userEvent.setup();
    await naarTaken(u);
    await kies(u, 'Per onderwerp');
    const kop = within(screen.getByRole('region', { name: 'Plannen' })).getByRole('button', { name: /Naar plannen$/ });
    await u.click(kop);
    expect(window.location.hash).toBe('#/plannen');
  });
});
