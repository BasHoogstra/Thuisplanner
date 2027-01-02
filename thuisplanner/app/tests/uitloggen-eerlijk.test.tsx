// Beveiligingsreview van 31 december 2026: uitloggen zegt eerlijk of het gelukt is, laat niets op het toestel achter, en
// een code van een adreswijziging logt nergens in. Plus: een privé gemaakte reeks met losse keren die nog gedeeld zijn.
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Account } from '../src/components/Account';
import { Ctx, type AppContext } from '../src/lib/context';
import { losseKerenNogGedeeld } from '../src/lib/herhaling';
import { bewaarToestel, leesToestel } from '../src/lib/lokaal/code';
import { Sessie, type LokaleConfig } from '../src/lib/lokaal/sessie';
import type { Item } from '../src/lib/types';

const CONFIG: LokaleConfig = { omgeving: 'staging', url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: 'anon', accounts: [] };
const AUTH = 'thuisplanner-auth';
const GELEERD = 'thuisplanner-geleerd:u1';
const FOUT = { message: 'Failed to fetch', status: 0 };

function opzet(o: { intrekken?: 'fout' | 'gooit'; signOut?: 'fout' | 'gooit'; toegang?: string } = {}) {
  const roep: string[] = [];
  const client = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@x.nl' } } }, error: null }),
      signOut: async ({ scope }: { scope: string }) => {
        roep.push(`signOut ${scope}`);
        if (o.signOut === 'gooit') throw new Error('weg');
        if (o.signOut === 'fout') return { error: FOUT };   // zoals auth-js bij een verlopen token zonder netwerk: niets gewist
        localStorage.removeItem(AUTH);
        return { error: null };
      },
      verifyOtp: async () => { roep.push('verifyOtp'); return { data: { user: { id: 'u1', email: 'a@x.nl' } }, error: null }; },
    },
    rpc: async (naam: string) => {
      roep.push(naam);
      if (naam === 'mijn_toegang') return { data: o.toegang ?? 'ok', error: null };
      if (naam === 'mijn_toestellen_intrekken' && o.intrekken === 'gooit') throw new Error('weg');
      if (naam === 'mijn_toestellen_intrekken' && o.intrekken === 'fout') return { data: null, error: FOUT };
      return { data: naam === 'my_memberships' ? [] : null, error: null };
    },
    from: () => { const q: Record<string, unknown> = {}; const k = () => q; return Object.assign(q, { select: k, eq: k, in: k, maybeSingle: async () => ({ data: null, error: null }) }); },
  } as unknown as SupabaseClient;
  const sync = (() => ({ toestand: { status: 'verbonden', leden: [] }, start: async () => {}, stop: async () => {} })) as never;
  localStorage.setItem(AUTH, '{"access_token":"proef"}');
  localStorage.setItem(GELEERD, '{}');
  bewaarToestel('a@x.nl', 'd'.repeat(64));
  return { s: new Sessie(CONFIG, { maakClient: () => client, maakSync: sync }), roep };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('uitloggen op alle toestellen', () => {
  it.each(['fout', 'gooit'] as const)('intrekken mislukt (%s): nog ingelogd, niets gewist, en een melding', async intrekken => {
    const { s, roep } = opzet({ intrekken });
    await s.herstel();
    const r = await s.uitloggenOveral({ wissen: true });
    expect(r).toMatchObject({ ok: false, fout: expect.stringContaining('niet gelukt') });
    expect(s.momentopname().account).toMatchObject({ id: 'u1' });
    expect(roep.some(x => x.startsWith('signOut'))).toBe(false);
    expect(localStorage.getItem(AUTH)).not.toBeNull();
    expect(leesToestel('a@x.nl')).not.toBeNull();
  });

  it.each(['fout', 'gooit'] as const)('afmelden mislukt (%s): dit toestel is echt uitgelogd en het scherm noemt de andere', async signOut => {
    const { s } = opzet({ signOut });
    await s.herstel();
    expect(await s.uitloggenOveral()).toMatchObject({ ok: false });
    expect(s.momentopname()).toMatchObject({ fase: 'uitgelogd', fout: expect.stringContaining('andere toestellen misschien nog niet') });
    expect(localStorage.getItem(AUTH)).toBeNull();
  });

  it('gelukt: geen melding', async () => {
    const { s } = opzet();
    await s.herstel();
    expect(await s.uitloggenOveral()).toMatchObject({ ok: true });
    expect(s.momentopname()).toMatchObject({ fase: 'uitgelogd', fout: null });
    expect(localStorage.getItem(GELEERD)).toBeNull();
  });

  it('het scherm Account toont de fout', async () => {
    const uitloggenOveral = vi.fn(async () => ({ ok: false, fout: 'Niet gelukt.' }));
    const waarde = { lokaal: { account: 'a@x.nl', onbevestigdOpToestel: () => 0, nakijken: () => {}, uitloggen: () => {},
      accountBeheer: { uitloggenOveral, wijziging: null, captchaSitekey: null } } } as unknown as AppContext;
    render(<Ctx.Provider value={waarde}><Account /></Ctx.Provider>);
    fireEvent.click(screen.getByRole('button', { name: 'Uitloggen op alle toestellen' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ja, overal uitloggen' })); });
    expect(uitloggenOveral).toHaveBeenCalledWith({ wissen: false });
    expect(screen.getByRole('alert')).toHaveTextContent('Niet gelukt.');
  });
});

it('gewoon uitloggen zonder netwerk: na herladen niet weer ingelogd', async () => {
  const { s } = opzet({ signOut: 'fout' });
  await s.herstel();
  await s.uitloggen();
  expect(s.momentopname().fase).toBe('uitgelogd');
  expect(localStorage.getItem(AUTH)).toBeNull();
});

it('op afstand uitgelogd: ook de geleerde omschrijvingen gaan van dit toestel', async () => {
  const { s } = opzet({ toegang: 'sessie-ingetrokken' });
  await s.herstel();
  expect(s.momentopname().fase).toBe('uitgelogd');
  expect(localStorage.getItem(GELEERD)).toBeNull();
});

it('een code van een adreswijziging logt niet in en bevestigt niets', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token_hash: 'h'.repeat(56), type: 'email_change', toestel: 'e'.repeat(64) }), { status: 200 })));
  const { s, roep } = opzet();
  expect(await s.controleerCode('b@x.nl', '123456')).toMatchObject({ ok: false, fout: expect.stringContaining('adreswijziging') });
  expect(roep).not.toContain('verifyOtp');
  expect(leesToestel('b@x.nl')).toBeNull();
});

it('een privéreeks: alleen losse keren die nog gedeeld zijn, geven een melding', () => {
  const los = (id: string, zichtbaarheid: string, reeksId = 'r1') => ({ id, soort: 'afspraak', reeksId, zichtbaarheid }) as unknown as Item;
  expect(losseKerenNogGedeeld([los('a', 'prive'), los('b', 'huishouden', 'r2')], 'r1')).toBeNull();
  expect(losseKerenNogGedeeld([los('a', 'huishouden')], 'r1')).toMatch(/^Eén los aangepaste keer/);
  expect(losseKerenNogGedeeld([los('a', 'huishouden'), los('b', 'huishouden')], 'r1')).toMatch(/^2 los aangepaste keren/);
});
