// Opstarten zonder inlogflits (verzoek Bas, 29 november): zolang herstel() de bewaarde sessie nog controleert (fase
// 'start', soms met een tokenvernieuwing via het netwerk), toont de app het opstartscherm en nooit het inlogscherm.
// Het inlogscherm verschijnt alleen als opnieuw inloggen echt nodig is.
import { act, render, screen } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { vi } from 'vitest';
import { Sessie, type LokaleConfig } from '../src/lib/lokaal/sessie';

const CONFIG: LokaleConfig = { omgeving: 'staging', url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: 'anon', accounts: [] };
const nepSync = (() => ({ toestand: { status: 'verbonden', leden: [] }, start: async () => {}, stop: async () => {} })) as never;

let huidige: Sessie;
vi.mock('../src/lib/lokaal/sessie', async origineel => ({
  ...(await origineel<typeof import('../src/lib/lokaal/sessie')>()),
  appConfig: () => CONFIG,
  sessieVoor: () => huidige,
}));
const { App } = await import('../src/App');

type Antwoord = { data: { session: unknown }; error: unknown };
/** Een client waarvan getSession pas antwoordt als de test dat zegt (zoals een tokenvernieuwing via het netwerk). */
function trageClient(o: { toegang?: string } = {}) {
  // getSession loopt via de auth-rij van de sessie; een antwoord dat eerder komt, wacht tot de aanroep er is.
  let gegeven: Antwoord | null = null;
  let wachtend: ((a: Antwoord) => void) | null = null;
  const antwoord = (a: Antwoord) => { if (wachtend) wachtend(a); else gegeven = a; };
  const client = {
    auth: {
      getSession: () => new Promise<Antwoord>(r => { if (gegeven) r(gegeven); else wachtend = r; }),
      signOut: async () => ({ error: null }),
    },
    rpc: async (naam: string) => {
      if (naam === 'mijn_toegang') return { data: o.toegang ?? 'ok', error: null };
      if (naam === 'mag_huishouden_maken') return { data: true, error: null };
      return { data: [], error: null };   // my_memberships leeg: het welkomstscherm (geen huishouden)
    },
    from: () => {
      const q: Record<string, unknown> = {};
      const keten = () => q;
      Object.assign(q, { select: keten, eq: keten, in: keten, order: keten, then: (r: (x: unknown) => unknown) => r({ data: [], error: null }),
        maybeSingle: async () => ({ data: null, error: null }) });
      return q;
    },
  } as unknown as SupabaseClient;
  return { client, antwoord };
}

/** Elk scherm (main met aria-label) dat ooit in beeld kwam, in volgorde. */
function volgSchermen(container: HTMLElement) {
  const gezien: string[] = [];
  const noteer = () => {
    const naam = container.querySelector('main')?.getAttribute('aria-label') ?? '';
    if (naam && gezien[gezien.length - 1] !== naam) gezien.push(naam);
  };
  noteer();
  const waarnemer = new MutationObserver(noteer);
  waarnemer.observe(container, { childList: true, subtree: true, attributes: true });
  return { gezien, stop: () => waarnemer.disconnect() };
}

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

describe('opstarten', () => {
  it('tijdens het controleren van de sessie: het opstartscherm met het pictogram, nooit het inlogscherm', () => {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E';
    document.head.append(link);
    try {
      const n = trageClient();
      huidige = new Sessie(CONFIG, { maakClient: () => n.client, maakSync: nepSync });
      const { container } = render(<App />);
      expect(screen.getByRole('main', { name: 'Laden' })).toHaveAttribute('aria-busy', 'true');
      expect(screen.queryByRole('main', { name: 'Inloggen' })).toBeNull();
      expect(screen.queryByLabelText(/e-mailadres/i)).toBeNull();
      expect(container.querySelector('img.opstart-pictogram')).toHaveAttribute('src', link.getAttribute('href'));
      // De tekst staat er voor schermlezers; zichtbaar wordt hij pas na een korte pauze (CSS).
      expect(screen.getByRole('status')).toHaveTextContent('Even geduld…');
      expect(screen.getByRole('status')).toHaveClass('opstart-tekst');
    } finally { link.remove(); }
  });

  it('een geldige bewaarde sessie: van het opstartscherm direct door, zonder ooit het inlogscherm', async () => {
    const n = trageClient();
    huidige = new Sessie(CONFIG, { maakClient: () => n.client, maakSync: nepSync });
    const { container } = render(<App />);
    const schermen = volgSchermen(container);
    await act(async () => { n.antwoord({ data: { session: { user: { id: 'u1', email: 'bas@example.com' } } }, error: null }); });
    expect(await screen.findByRole('main', { name: 'Welkom' })).toBeInTheDocument();
    schermen.stop();
    expect(schermen.gezien).toEqual(['Laden', 'Welkom']);
  });

  it('geen bewaarde sessie: na de controle het inlogscherm', async () => {
    const n = trageClient();
    huidige = new Sessie(CONFIG, { maakClient: () => n.client, maakSync: nepSync });
    render(<App />);
    expect(screen.queryByRole('main', { name: 'Inloggen' })).toBeNull();
    await act(async () => { n.antwoord({ data: { session: null }, error: null }); });
    expect(await screen.findByRole('main', { name: 'Inloggen' })).toBeInTheDocument();
  });

  it('een ingetrokken sessie (toegangspoort): wel het inlogscherm', async () => {
    const n = trageClient({ toegang: 'sessie-ingetrokken' });
    huidige = new Sessie(CONFIG, { maakClient: () => n.client, maakSync: nepSync });
    render(<App />);
    await act(async () => { n.antwoord({ data: { session: { user: { id: 'u1', email: 'bas@example.com' } } }, error: null }); });
    expect(await screen.findByRole('main', { name: 'Inloggen' })).toBeInTheDocument();
  });
});
