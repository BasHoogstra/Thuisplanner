// De vier weergaven van het Vandaag Designlab (29 december 2026): Mijn Vandaag, en de weergave bij het account.
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { App } from '../src/App';
import { isMijnStandaard, KAARTEN, leesMijn, metKaart, MIJN_STANDAARD, verplaats } from '../src/lib/mijn-vandaag';
import { useOverzichtOpslag, WACHT_MS } from '../src/lib/overzicht-opslag';
import { INDELINGEN, leesUiterlijk, NOG_BEWAREN, UITERLIJK_STANDAARD, useUiterlijk, vergeetUiterlijk } from '../src/lib/uiterlijk';

afterEach(() => { vergeetUiterlijk(); vi.useRealTimers(); window.history.replaceState(null, '', '/'); });

describe('de kaarten', () => {
  it('lezen: elke kaart precies één keer; onbekend valt weg, wat ontbreekt staat achteraan en uit', () => {
    const l = leesMijn([{ id: 'plan', aan: true, half: true }, { id: 'plan', aan: false }, { id: 'geheim', aan: true }, null, 'x', { id: 'eerst', aan: 'ja' }]);
    expect(l).toHaveLength(KAARTEN.length);
    expect(l.slice(0, 2)).toEqual([{ id: 'plan', aan: true, half: true, dicht: false }, { id: 'eerst', aan: false, half: false, dicht: false }]);
    expect(l.slice(1).some(k => k.aan)).toBe(false);
    for (const leeg of [undefined, null, 'x', [], [{ id: 'geheim' }]]) expect(leesMijn(leeg)).toBe(MIJN_STANDAARD);
  });
  it('verplaatsen en wijzigen laten de rest staan, en buiten de lijst kan niet', () => {
    const ids = (l: readonly { id: string }[]) => l.map(k => k.id);
    expect(ids(verplaats(MIJN_STANDAARD, 'plan', 0)).slice(0, 2)).toEqual(['plan', 'eerst']);
    expect(ids(verplaats(MIJN_STANDAARD, 'eerst', 99)).at(-1)).toBe('eerst');
    expect(ids(verplaats(MIJN_STANDAARD, 'eerst', -3))).toEqual(ids(MIJN_STANDAARD));
    expect(isMijnStandaard(metKaart(MIJN_STANDAARD, 'klaar', { aan: true }))).toBe(false);
    expect(isMijnStandaard(MIJN_STANDAARD)).toBe(true);
  });
  it('de database kent precies dezelfde weergaven en kaarten', () => {
    const sql = readFileSync('../supabase/migrations/20261218120000_overzicht_weergave.sql', 'utf8');
    const lijst = (na: string) => [...sql.slice(sql.indexOf(na)).match(/in \(([^)]*)\)/)![1].matchAll(/"(\w+)"/g)].map(m => m[1]).sort();
    expect(lijst("'indeling' in")).toEqual(['stijl', ...INDELINGEN.map(i => i.id)].sort());
    expect(lijst("k -> 'id' in")).toEqual(KAARTEN.map(k => k.id).sort());
  });
});

describe('op het scherm', () => {
  const kies = async (naam: RegExp) => {
    await userEvent.click(screen.getByRole('button', { name: /^Weergave: / }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Weergave' })).getByRole('radio', { name: naam }));
    await userEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
  };
  const start = () => { window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/vandaag'); return render(<App />); };

  it('een vinkje op de ene weergave geldt op elke andere: hetzelfde item', async () => {
    start();
    await kies(/^Compact/);
    await userEvent.click(within(screen.getByRole('region', { name: 'Taken' })).getByRole('checkbox', { name: 'Plantenbak water geven' }));
    for (const [w, r] of [[/^Tijdlijn/, 'Flexibel vandaag'], [/^Gezinsfocus/, 'Vraagt nu aandacht'], [/^Mijn Vandaag/, 'Vraagt nu aandacht']] as const) {
      await kies(w);
      expect(within(screen.getByRole('region', { name: r })).queryByText('Plantenbak water geven')).not.toBeInTheDocument();
      expect(within(screen.getByRole('region', { name: r })).getByText('Cadeautje voor Noor kopen')).toBeInTheDocument();
    }
  });
  it('één gezinslid kiezen: alleen wat van diegene of van iedereen is; een privé-afspraak blijft Bezet', async () => {
    start();
    await kies(/^Tijdlijn/);
    const dag = screen.getByRole('region', { name: 'Dagplanning' });
    expect(within(dag).getByText('Bezet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lotte' }));
    expect(within(dag).getByText('Voetbal')).toBeInTheDocument();
    expect(within(dag).getByText('Pizza bakken met de buren')).toBeInTheDocument();
    expect(within(dag).queryByText('Bezet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Iedereen' }));
    expect(within(dag).getByText('Bezet')).toBeInTheDocument();
  });
  it('Mijn Vandaag: tonen, verbergen, verplaatsen, formaat, inklappen en herstellen', async () => {
    start();
    await kies(/^Mijn Vandaag/);
    const kaarten = () => [...document.querySelectorAll('.mijn-kaart')].map(k => k.getAttribute('aria-label'));
    const begin = ['Eerstvolgende afspraak', 'Gezinsleden', 'Boodschappen', 'Vraagt nu aandacht', 'Dagplanning'];
    expect(kaarten()).toEqual(begin);
    await userEvent.click(screen.getByRole('button', { name: 'Klap in: Dagplanning' }));
    expect(screen.getByRole('button', { name: 'Klap uit: Dagplanning' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('region', { name: 'Dagplanning' }).querySelector('li')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Aanpassen' }));
    const v = within(screen.getByRole('dialog', { name: 'Mijn Vandaag aanpassen' }));
    expect(v.getByRole('button', { name: 'Verplaats Eerstvolgende afspraak omhoog' })).toBeDisabled();
    await userEvent.click(v.getByRole('checkbox', { name: 'Boodschappen' }));
    await userEvent.click(v.getByRole('checkbox', { name: 'Afgeronde taken' }));
    await userEvent.click(v.getByRole('button', { name: 'Verplaats Gezinsleden omhoog' }));
    await userEvent.selectOptions(v.getByRole('combobox', { name: 'Formaat Gezinsleden' }), 'vol');
    await userEvent.click(v.getByRole('button', { name: 'Klaar' }));
    expect(kaarten()).toEqual(['Gezinsleden', 'Eerstvolgende afspraak', 'Vraagt nu aandacht', 'Dagplanning', 'Afgeronde taken']);
    expect(screen.getByRole('region', { name: 'Gezinsleden' })).not.toHaveClass('half');
    // De keuze blijft staan als je even een andere weergave kiest.
    await kies(/^Compact/); await kies(/^Mijn Vandaag/);
    expect(kaarten()).toHaveLength(5);
    await userEvent.click(screen.getByRole('button', { name: 'Aanpassen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Herstel standaard' }));
    expect(screen.getByRole('button', { name: 'Herstel standaard' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Klaar' }));
    expect(kaarten()).toEqual(begin);
  });
});

// De server nagebootst: alleen de twee aanroepen die de opslag doet.
function server(begin: unknown = null, kapot = false) {
  const s = { overzicht: begin, kapot };
  const rpc = vi.fn(async (_n: string, a: { p_layout: unknown }) => { if (s.kapot) return { error: { message: 'function does not exist' } }; s.overzicht = a.p_layout; return { error: null }; });
  const haal = vi.fn(async () => (s.kapot ? { data: null, error: { message: 'column does not exist' } } : { data: { overzicht: s.overzicht }, error: null }));
  return { s, rpc, haal, client: { rpc, from: () => ({ select: () => ({ maybeSingle: haal }) }) } as unknown as SupabaseClient };
}
const toestel = (client: SupabaseClient, account = 'acc', online = true) =>
  renderHook(({ online }) => useOverzichtOpslag(client, account, online, useUiterlijk(account, true)), { initialProps: { online } });
const anders = metKaart(MIJN_STANDAARD, 'plan', { aan: false });

describe('bij het account', () => {
  it('een keuze komt op een ander toestel aan; stijl en licht of donker niet', async () => {
    const n = server(), a = toestel(n.client);
    await waitFor(() => expect(a.result.current!.opAccount).toBe(true));
    expect(n.rpc).not.toHaveBeenCalled();                      // alleen openen bewaart niets
    act(() => { a.result.current!.zet({ indeling: 'mijn' }); a.result.current!.zet({ mijn: anders }); a.result.current!.zet({ stijl: 'samen', modus: 'donker' }); });
    expect(a.result.current!.uiterlijk.indeling).toBe('mijn');  // meteen
    await waitFor(() => expect(n.rpc).toHaveBeenCalledTimes(1), { timeout: WACHT_MS * 4 });
    expect(n.rpc).toHaveBeenCalledWith('set_overview_layout', { p_layout: { indeling: 'mijn', mijn: anders } });
    a.unmount(); globalThis.localStorage.clear();              // een ander toestel
    const b = toestel(n.client);
    await waitFor(() => expect(b.result.current!.uiterlijk.indeling).toBe('mijn'));
    expect(b.result.current!.uiterlijk).toEqual({ ...UITERLIJK_STANDAARD, indeling: 'mijn', mijn: anders });
    expect(n.rpc).toHaveBeenCalledTimes(1);                    // overnemen is geen wijziging
  });
  it('nog nooit gekozen: wat dit toestel al had, blijft', async () => {
    const eerst = renderHook(() => useUiterlijk('acc', true));
    act(() => eerst.result.current!.zet({ indeling: 'gezinshub' }));
    eerst.unmount();
    const n = server(), h = toestel(n.client);
    await waitFor(() => expect(h.result.current!.opAccount).toBe(true));
    expect(h.result.current!.uiterlijk.indeling).toBe('gezinshub');
  });
  it('zonder de migratie: alles werkt op dit toestel, en later gaat de keuze alsnog mee', async () => {
    const n = server(null, true), h = toestel(n.client);
    act(() => h.result.current!.zet({ indeling: 'compact' }));
    await waitFor(() => expect(n.rpc).toHaveBeenCalled(), { timeout: WACHT_MS * 4 });
    expect(h.result.current!.uiterlijk.indeling).toBe('compact');
    expect(h.result.current!.opAccount).toBe(false);
    expect(localStorage.getItem(NOG_BEWAREN + 'acc')).toBe('1');
    h.unmount();
    n.s.kapot = false; n.s.overzicht = { indeling: 'tijdlijn', mijn: MIJN_STANDAARD };
    const later = toestel(n.client);
    await waitFor(() => expect(n.s.overzicht).toMatchObject({ indeling: 'compact' }));
    expect(later.result.current!.uiterlijk.indeling).toBe('compact');   // de oude stand van de server wint niet
    await waitFor(() => expect(localStorage.getItem(NOG_BEWAREN + 'acc')).toBeNull());
  });
  it('een antwoord van vóór een wijziging zet haar niet terug', async () => {
    const n = server({ indeling: 'tijdlijn', mijn: MIJN_STANDAARD });
    let los!: () => void;
    n.haal.mockImplementationOnce(() => new Promise(r => { los = () => r({ data: { overzicht: n.s.overzicht }, error: null }); }));
    const h = toestel(n.client);
    act(() => h.result.current!.zet({ indeling: 'mijn' }));
    await act(async () => { los(); });
    expect(h.result.current!.uiterlijk.indeling).toBe('mijn');
  });
  it('zonder verbinding geen vraag; daarna wel. Uitloggen wist ook wat nog klaarstond', async () => {
    const n = server({ indeling: 'compact', mijn: MIJN_STANDAARD }), h = toestel(n.client, 'acc', false);
    expect(n.haal).not.toHaveBeenCalled();
    h.rerender({ online: true });
    await waitFor(() => expect(h.result.current!.uiterlijk.indeling).toBe('compact'));
    act(() => h.result.current!.zet({ indeling: 'mijn' }));
    expect(localStorage.getItem(NOG_BEWAREN + 'acc')).toBe('1');
    vergeetUiterlijk();
    expect(localStorage.getItem(NOG_BEWAREN + 'acc')).toBeNull();
  });
  it('een oude of vreemde stand wordt veilig gelezen', () => {
    expect(leesUiterlijk({ indeling: 'mijn', mijn: 'x' })).toMatchObject({ indeling: 'mijn', mijn: MIJN_STANDAARD });
    expect(leesUiterlijk({ indeling: 'onbekend' }).indeling).toBe('stijl');
  });
});
