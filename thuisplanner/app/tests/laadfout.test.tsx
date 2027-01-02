// TP-01 (incident 30 november 2026): mislukte de eerste ophaalronde, dan toonde de app lege lijsten ("niets gepland"),
// alsof er echt niets was. Nu: "Kan nu niet laden" met "Opnieuw proberen", tot er één keer gegevens zijn opgehaald. Wat
// eerder is opgehaald, blijft bij een latere storing gewoon staan. Met de echte App, Sessie en sync-module; alleen de
// Supabase-client is nagebootst (geen netwerk, fictieve gegevens).
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { vi } from 'vitest';
import { Sessie, type LokaleConfig } from '../src/lib/lokaal/sessie';

const CONFIG: LokaleConfig = { omgeving: 'staging', url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: 'anon', accounts: [] };
let huidige: Sessie;
vi.mock('../src/lib/lokaal/sessie', async origineel => ({
  ...(await origineel<typeof import('../src/lib/lokaal/sessie')>()),
  appConfig: () => CONFIG,
  sessieVoor: () => huidige,
}));
const { App } = await import('../src/App');

const H = '00000000-0000-4000-8000-0000000000b1';
const M = '00000000-0000-4000-8000-0000000000b2';
type Storing = 'geen' | 'netwerk' | 'http400' | 'traag';
/** Tabellen die de sync-module in elke ronde ophaalt; de storing raakt alleen die ronde, niet het inloggen. */
const RONDE = ['shopping_items', 'tasks', 'event_overview', 'household_members', 'event_exceptions', 'trips'];
const MELK = { id: '00000000-0000-4000-8000-0000000000b3', household_id: H, name: 'Melk', checked_at: null, deferred: false, version: 1,
  created_at: '2026-12-15T08:00:00Z', updated_at: '2026-12-15T08:00:00Z' };

function nepClient(begin: Storing) {
  const net = { storing: begin };
  const keten = (tabel: string) => {
    let vervolg = false;
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'in', 'or', 'order', 'limit', 'update', 'insert']) q[m] = () => q;
    q.gt = () => { vervolg = true; return q; };
    q.maybeSingle = async () => ({ data: null, error: null, status: 200 });
    q.then = (ok: (r: unknown) => unknown, fout: (e: unknown) => unknown) => {
      if (RONDE.includes(tabel)) {
        if (net.storing === 'traag') return new Promise(() => {});
        if (net.storing === 'netwerk') return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }).then(ok, fout);
        // Het incident: één tabel weigert, de rest antwoordt gewoon.
        if (net.storing === 'http400' && tabel === 'tasks') {
          return Promise.resolve({ data: null, error: { message: 'Bad Request', code: '' }, status: 400 }).then(ok, fout);
        }
      }
      const data = vervolg ? [] : tabel === 'households' ? [{ id: H, name: 'Testgezin' }] : tabel === 'shopping_items' ? [MELK]
        : tabel === 'household_members' ? [{ id: M, household_id: H, display_name: 'Bas', role: 'owner', status: 'active' }] : [];
      return Promise.resolve({ data, error: null, status: 200 }).then(ok, fout);
    };
    return q;
  };
  const kanaal = { state: 'joined', on: () => kanaal, subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; }, unsubscribe: async () => 'ok' };
  const client = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'bas@example.com' }, access_token: 't' } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
    rpc: async (naam: string) => ({ error: null, status: 200, data: naam === 'mijn_toegang' ? 'ok' : naam === 'mag_huishouden_maken' ? true
      : naam === 'my_memberships' ? [{ household_id: H, member_id: M, role: 'owner' }] : naam === 'household_channel' ? `household:${H}:1` : [] }),
    from: keten,
    channel: () => kanaal,
    removeChannel: async () => 'ok',
    getChannels: () => [],
    realtime: { setAuth: async () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
  } as unknown as SupabaseClient;
  return { client, net };
}

const SCHERMEN = [['#/vandaag', 'Overzicht'], ['#/agenda', 'Agenda'], ['#/taak/00000000-0000-4000-8000-0000000000b8', 'Taken, via een link'], ['#/boodschappen', 'Boodschappen'], ['#/vakanties', 'Vakanties']] as const;
const LEEG = /niets gepland|niets meer nodig|alles is in huis|nog geen|geen taken|niets op de planning/i;

function open(hash: string, storing: Storing) {
  window.history.replaceState(null, '', hash);
  const n = nepClient(storing);
  huidige = new Sessie(CONFIG, { maakClient: () => n.client });
  const r = render(<App />);
  return { ...n, ...r };
}
const ga = (hash: string) => act(async () => { window.history.replaceState(null, '', hash); window.dispatchEvent(new HashChangeEvent('hashchange')); });

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
afterEach(async () => { await huidige.syncObject?.stop(); window.history.replaceState(null, '', '#/vandaag'); });

describe('de eerste ophaalronde mislukt', () => {
  for (const storing of ['netwerk', 'http400'] as const) {
    it.each(SCHERMEN)(`${storing}: %s (%s) toont "Kan nu niet laden", geen lege lijst`, async hash => {
      const { container } = open(hash, storing);
      expect(await screen.findByRole('heading', { name: 'Kan nu niet laden' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeEnabled();
      expect(container.querySelector('main')!.textContent).not.toMatch(LEEG);
    });

    it(`${storing}: Opnieuw proberen haalt de gegevens alsnog op`, async () => {
      const { net } = open('#/boodschappen', storing);
      const knop = await screen.findByRole('button', { name: 'Opnieuw proberen' });
      net.storing = 'geen';
      fireEvent.click(knop);
      expect(await screen.findByRole('checkbox', { name: 'Melk' })).toBeInTheDocument();
      expect(screen.queryByText('Kan nu niet laden')).toBeNull();
    });

    it(`${storing} na een geslaagde ronde: de eerder opgehaalde gegevens blijven staan`, async () => {
      const { net } = open('#/boodschappen', 'geen');
      await screen.findByRole('checkbox', { name: 'Melk' });
      net.storing = storing;
      await act(async () => { await huidige.syncObject!.vernieuw(); });
      await waitFor(() => expect(huidige.syncObject!.toestand.status).toBe('offline'));
      expect(screen.getByRole('checkbox', { name: 'Melk' })).toBeInTheDocument();
      expect(screen.queryByText('Kan nu niet laden')).toBeNull();
    });
  }

  it('opnieuw proberen mislukt weer: de melding blijft staan en de knop blijft bruikbaar', async () => {
    open('#/vandaag', 'netwerk');
    fireEvent.click(await screen.findByRole('button', { name: 'Opnieuw proberen' }));
    await act(async () => { await huidige.syncObject!.vernieuw(); });
    expect(screen.getByRole('heading', { name: 'Kan nu niet laden' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeEnabled();
  });

  it('Meer blijft bereikbaar (account, uitloggen)', async () => {
    open('#/vandaag', 'netwerk');
    await screen.findByRole('heading', { name: 'Kan nu niet laden' });
    await ga('#/meer');
    expect(screen.queryByText('Kan nu niet laden')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Meer' })).toBeInTheDocument();
    // De tegel Taken belooft niets zolang er nog nooit iets is opgehaald.
    expect(screen.getByRole('button', { name: 'Taken: Wat er te doen is' })).toBeInTheDocument();
    expect(screen.queryByText('Alles gedaan')).toBeNull();
  });
});

it('de eerste ronde loopt nog: "Even geduld…", geen lege lijst en nog geen foutmelding', async () => {
  const { container } = open('#/boodschappen', 'traag');
  await waitFor(() => expect(container.querySelector('main')).toHaveAttribute('aria-label', 'Boodschappen'));
  expect(screen.getByText('Even geduld…')).toBeInTheDocument();
  expect(container.querySelector('main')!.textContent).not.toMatch(LEEG);
  expect(screen.queryByText('Kan nu niet laden')).toBeNull();
});
