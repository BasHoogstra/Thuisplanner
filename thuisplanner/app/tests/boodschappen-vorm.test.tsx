// De weergaven van Boodschappen (Boodschappen Designlab, 30 december 2026): dezelfde lijst, een andere opbouw, per gebruiker.
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { isMijnBoodschappenStandaard, leesMijnBoodschappen, MIJN_BOODSCHAPPEN_STANDAARD, schuifCategorie } from '../src/lib/boodschappen-vorm';
import { CATEGORIEEN, perCategorie } from '../src/lib/categorie';
import { isStandaardUiterlijk, leesUiterlijk, UITERLIJK_STANDAARD, useUiterlijk } from '../src/lib/uiterlijk';

const ALLE = CATEGORIEEN.map(c => c.sleutel);

describe('rekenregels', () => {
  it('altijd alle categorieën, elk één keer; onbekend en dubbel vallen weg, ontbrekend komt achteraan', () => {
    const m = leesMijnBoodschappen({ volgorde: ['dranken', 'iets', 'brood', 'dranken', null], vorm: 'tegels', gehaald: true, snel: 'nee' });
    expect(m.volgorde.slice(0, 3)).toEqual(['dranken', 'brood', 'groente-fruit']);
    expect([...m.volgorde].sort()).toEqual([...ALLE].sort());
    expect(m).toMatchObject({ vorm: 'tegels', gehaald: true, snel: true });
    for (const x of [null, 'x', {}, { volgorde: 'brood', vorm: 'rond' }]) expect(isMijnBoodschappenStandaard(leesMijnBoodschappen(x))).toBe(true);
  });
  it('schuiven gaat één plek en stopt aan de rand', () => {
    expect(schuifCategorie(ALLE, 'brood', -1).slice(0, 2)).toEqual(['brood', 'groente-fruit']);
    expect(schuifCategorie(ALLE, ALLE[0], -1)).toEqual(ALLE);
    expect(schuifCategorie(ALLE, 'overig', 1)).toEqual(ALLE);
  });
  it('groeperen volgt de eigen volgorde; zonder die blijft het de vaste', () => {
    const l = [{ naam: 'Melk' }, { naam: 'Bananen' }];
    expect(perCategorie(l).map(g => g.categorie.sleutel)).toEqual(['groente-fruit', 'zuivel-eieren']);
    expect(perCategorie(l, ['zuivel-eieren', 'groente-fruit']).map(g => g.items[0].naam)).toEqual(['Melk', 'Bananen']);
  });
});

describe('de keuze', () => {
  beforeEach(() => localStorage.clear());
  it('wie niets kiest of een oude keuze heeft, houdt wat er was', () => {
    for (const x of [null, { stijl: 'samen', taken: 'focus' }, { boodschappen: 'iets' }]) expect(leesUiterlijk(x)).toMatchObject({ boodschappen: 'zelf', mijnBoodschappen: MIJN_BOODSCHAPPEN_STANDAARD });
    expect(isStandaardUiterlijk({ ...UITERLIJK_STANDAARD, boodschappen: 'route' })).toBe(false);
    expect(isStandaardUiterlijk({ ...UITERLIJK_STANDAARD, mijnBoodschappen: { ...MIJN_BOODSCHAPPEN_STANDAARD, laterEerst: true } })).toBe(false);
    expect(isStandaardUiterlijk(leesUiterlijk(JSON.parse(JSON.stringify(UITERLIJK_STANDAARD))))).toBe(true);
  });
  it('per account op dit toestel, naast de andere keuzes', () => {
    const bas = renderHook(() => useUiterlijk('bas', true)), sanne = renderHook(() => useUiterlijk('sanne', true));
    act(() => { bas.result.current!.zet({ taken: 'focus' }); bas.result.current!.zet({ boodschappen: 'mijn', mijnBoodschappen: { ...MIJN_BOODSCHAPPEN_STANDAARD, vorm: 'compact' } }); });
    act(() => { sanne.result.current!.zet({ boodschappen: 'route' }); });
    expect(renderHook(() => useUiterlijk('bas', true)).result.current!.uiterlijk).toMatchObject({ taken: 'focus', boodschappen: 'mijn', mijnBoodschappen: { vorm: 'compact' } });
    expect(renderHook(() => useUiterlijk('sanne', true)).result.current!.uiterlijk).toMatchObject({ boodschappen: 'route', mijnBoodschappen: { vorm: 'kaarten' } });
  });
});

describe('op het scherm', () => {
  beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/boodschappen'); vi.stubGlobal('scrollTo', vi.fn()); });
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });
  const kies = async (u: ReturnType<typeof userEvent.setup>, naam: string) => {
    await u.click(screen.getByRole('button', { name: /^Weergave: / }));
    await u.click(within(screen.getByRole('dialog', { name: 'Weergave' })).getByRole('button', { name: new RegExp(`^${naam}`) }));
  };
  const lijst = (naam: string) => within(screen.getByRole('list', { name: naam }));

  it('zonder keuze het bestaande scherm; een vinkje geldt in elke weergave', async () => {
    const u = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Weergave: Per categorie' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Nu te kopen/ })).toBeInTheDocument();
    await kies(u, 'Winkelroute');
    expect(screen.getByText('5 nog te halen')).toBeInTheDocument();
    await u.click(screen.getByRole('checkbox', { name: 'Melk' }));
    expect(screen.getByText('4 nog te halen')).toBeInTheDocument();
    await kies(u, 'Nu & later');
    expect(lijst('Gehaald').getByRole('checkbox', { name: 'Melk' })).toBeChecked();
    await kies(u, 'Van A tot Z');
    expect(lijst('Van A tot Z').queryByText('Melk')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /In het mandje/ })).toBeInTheDocument();
  });

  it('voor later toevoegen kan in elke weergave, ook zonder tabbladen', async () => {
    const u = userEvent.setup();
    render(<App />);
    await kies(u, 'Winkelroute');
    await u.click(screen.getByRole('button', { name: /^Voor later/ }));
    await u.type(screen.getByRole('textbox', { name: 'Boodschappen voor later toevoegen' }), 'Zeep{Enter}');
    expect(await lijst('Voor later').findByText('Zeep')).toBeInTheDocument();
    await kies(u, 'Nu & later');
    await u.click(screen.getByRole('button', { name: 'Voor later toevoegen' }));
    await u.type(screen.getByRole('textbox', { name: 'Boodschappen voor later toevoegen' }), 'Kaarsen{Enter}');
    expect(await lijst('Voor later').findByText('Kaarsen')).toBeInTheDocument();
    await u.click(lijst('Voor later').getByRole('button', { name: 'Kaarsen nu kopen' }));
    expect(lijst('Nu nodig').getByText('Kaarsen')).toBeInTheDocument();
  });

  it('Overzicht: een tegel toont zijn producten en verdwijnt na het laatste vinkje', async () => {
    const u = userEvent.setup();
    render(<App />);
    await kies(u, 'Overzicht');
    const tegel = () => screen.queryByRole('button', { name: /^Groente & fruit/ });
    await u.click(tegel()!);
    await u.click(lijst('Groente & fruit').getByRole('checkbox', { name: 'Tomaten' }));
    await u.click(lijst('Groente & fruit').getByRole('checkbox', { name: 'Bananen' }));
    expect(tegel()).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /^Bekijk alle/ }));
    expect(screen.getByRole('checkbox', { name: 'Melk' })).toBeInTheDocument();
  });

  it('Mijn boodschappen: aanpassen geldt meteen, verborgen blijft bereikbaar, herstellen kan', async () => {
    const u = userEvent.setup();
    render(<App />);
    await kies(u, 'Mijn boodschappen');
    await u.click(screen.getByRole('button', { name: 'Aanpassen' }));
    const v = within(screen.getByRole('dialog', { name: 'Mijn boodschappen aanpassen' }));
    await u.click(v.getByRole('checkbox', { name: 'Voor later' }));
    await u.click(v.getByRole('checkbox', { name: 'Winkelvoortgang' }));
    await u.click(v.getByRole('checkbox', { name: 'Snel toevoegen' }));
    await u.click(v.getByRole('button', { name: 'Verplaats Zuivel & eieren omhoog' }));
    await u.click(v.getByRole('button', { name: 'Verplaats Zuivel & eieren omhoog' }));
    await u.click(v.getByRole('button', { name: 'Klaar' }));
    expect(within(screen.getByRole('region', { name: 'Nu nodig' })).getAllByRole('region')[0]).toHaveAccessibleName('Zuivel & eieren');
    expect(screen.queryByText(/nog te halen/)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Voor later' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /producten voor later$/ }));
    expect(screen.getByRole('list', { name: 'Voor later' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Aanpassen' }));
    await u.click(screen.getByRole('button', { name: 'Voor later eerst' }));
    await u.click(screen.getByRole('button', { name: 'Herstel standaard' }));
    expect(screen.getByRole('button', { name: 'Nu nodig eerst' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Herstel standaard' })).toBeDisabled();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });
});
