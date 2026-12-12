// Review PR #98 (P1): elke uitlogroute meldt eerst dit toestel af, want het opruimen zit in Sessie zelf (ook het
// uitnodigings- en welkomstscherm roepen sessie.uitloggen() rechtstreeks aan).
import type { SupabaseClient } from '@supabase/supabase-js';
import { Sessie, type LokaleConfig } from '../src/lib/lokaal/sessie';

const volgorde: string[] = [];
vi.mock('../src/lib/meldingen/afmelden', async orig => ({
  ...(await orig<typeof import('../src/lib/meldingen/afmelden')>()),
  afmeldenToestel: vi.fn(async ({ account, alleToestellen }: { account: string; alleToestellen?: boolean }) => { volgorde.push(`afmelden ${account}${alleToestellen ? ' alle' : ''}`); }),
}));

const BASIS: LokaleConfig = { omgeving: 'staging', url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: 'anon', accounts: [] };
const nepSync = (() => ({ toestand: { status: 'verbonden', leden: [] }, start: async () => {}, stop: async () => {} })) as never;

function nepClient() {
  return {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      signOut: async (args: { scope: string }) => { volgorde.push(`signOut ${args.scope}`); return { error: null }; },
    },
    rpc: async (naam: string) => { volgorde.push(naam); return { data: null, error: null }; },
  } as unknown as SupabaseClient;
}

function ingelogd(config: LokaleConfig) {
  const s = new Sessie(config, { maakClient: nepClient, maakSync: nepSync });
  (s as unknown as { zet: (d: object) => void }).zet({ account: { id: 'u-eva', email: 'eva@example.com' } });
  return s;
}

beforeEach(() => { volgorde.length = 0; });

describe('uitloggen meldt eerst dit toestel af (ontwerp §6.6)', () => {
  it('uitloggen: eerst afmelden, dan signOut', async () => {
    await ingelogd({ ...BASIS, meldingen: true }).uitloggen();
    expect(volgorde).toEqual(['afmelden u-eva', 'signOut local']);
  });

  it('overal uitloggen: eerst afmelden, dan de toestellen intrekken en signOut', async () => {
    await ingelogd({ ...BASIS, meldingen: true }).uitloggenOveral();
    expect(volgorde).toEqual(['afmelden u-eva alle', 'mijn_toestellen_intrekken', 'signOut global']);
  });

  it('zonder VITE_MELDINGEN: niets van meldingen, en uitloggen gaat meteen (synchroon) naar "uitgelogd"', async () => {
    const s = ingelogd(BASIS);
    const bezig = s.uitloggen();
    expect(s.momentopname().fase).toBe('uitgelogd');
    await bezig;
    expect(volgorde).toEqual(['signOut local']);
  });
});

describe('review PR #98 (P2): een browser die localStorage weigert', () => {
  it('standaardOpslag valt terug op het geheugen in plaats van te crashen', async () => {
    const echt = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new DOMException('geweigerd', 'SecurityError'); } });
    try {
      vi.resetModules();
      const { standaardOpslag, leesMerkje } = await vi.importActual<typeof import('../src/lib/meldingen/afmelden')>('../src/lib/meldingen/afmelden');
      const o = standaardOpslag();
      o.setItem('thuisplanner-meldingen:u', JSON.stringify({ id: 'x', hash: 'y' }));
      expect(leesMerkje(o, 'u')).toEqual({ id: 'x', hash: 'y' });
      expect(standaardOpslag()).toBe(o);
    } finally {
      if (echt) Object.defineProperty(globalThis, 'localStorage', echt);
    }
  });
});
