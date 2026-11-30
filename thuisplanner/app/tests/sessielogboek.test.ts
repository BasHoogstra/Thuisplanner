// Sessielogboek (P1 sessiebehoud iPhone; docs/thuisplanner-p1-vervolg-voorstel.md §1): elke gebeurtenis, de ringbuffer,
// en dat er NOOIT een token, e-mailadres of vrije tekst in een regel komt.
import type { SupabaseClient } from '@supabase/supabase-js';
import { vi } from 'vitest';
import {
  bewaardeSessie, leesLogboek, LOGBOEK_SLEUTEL, logboekTekst, MAX_REGELS, noteer, regelTekst, veiligeCode,
  vraagBlijvendeOpslag, weergave,
} from '../src/lib/sessielogboek';
import { Sessie, type LokaleConfig } from '../src/lib/lokaal/sessie';

vi.mock('../src/lib/lokaal/code', async origineel => ({
  ...(await origineel<typeof import('../src/lib/lokaal/code')>()),
  controleerBijServer: async () => ({ ok: true, tokenHash: 'h'.repeat(56), type: 'signup', toestel: 'c0'.repeat(32) }),
}));

const ADRES = 'bas.geheim@example.com';
const TOEGANG = 'nep-toegangstoken-geheim.handtekening';
const VERNIEUW = 'vernieuwtoken-geheim-123';
const DIAGNOSE: LokaleConfig = { omgeving: 'staging', url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: 'anon', accounts: [], sessiediagnose: true };
const nepSync = (() => ({ toestand: { status: 'verbonden', leden: [] }, start: async () => {}, stop: async () => {} })) as never;
const SESSIE = { access_token: TOEGANG, refresh_token: VERNIEUW, expires_at: 1_764_489_600, user: { id: 'u1', email: ADRES } };

type Luisteraar = (gebeurtenis: string) => void;
function nepClient(o: { sessie?: unknown; fout?: unknown; toegang?: string } = {}) {
  const luisteraars: Luisteraar[] = [];
  const client = {
    auth: {
      getSession: async () => ({ data: { session: o.sessie ?? null }, error: o.fout ?? null }),
      signOut: async () => { luisteraars.forEach(f => f('SIGNED_OUT')); return { error: null }; },
      verifyOtp: async () => ({ data: { user: { id: 'u1', email: ADRES } }, error: null }),
      onAuthStateChange: (f: Luisteraar) => { luisteraars.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
    },
    rpc: async (naam: string) => {
      if (naam === 'mijn_toegang') return { data: o.toegang ?? 'ok', error: null };
      if (naam === 'mag_huishouden_maken') return { data: true, error: null };
      return { data: [], error: null };
    },
    from: () => {
      const q: Record<string, unknown> = {};
      const keten = () => q;
      Object.assign(q, { select: keten, eq: keten, in: keten, order: keten, then: (r: (x: unknown) => unknown) => r({ data: [], error: null }),
        maybeSingle: async () => ({ data: null, error: null }) });
      return q;
    },
  } as unknown as SupabaseClient;
  return { client, zend: (g: string) => luisteraars.forEach(f => f(g)) };
}
const maak = (n: ReturnType<typeof nepClient>, config = DIAGNOSE) => new Sessie(config, { maakClient: () => n.client, maakSync: nepSync });
const soorten = () => leesLogboek().map(r => r.soort === 'herstel' ? `herstel:${r.uitkomst}` : r.soort === 'afgemeld' ? `afgemeld:${r.reden}` : r.soort);
/** Geen token, geen e-mailadres, geen @ in het hele logboek (ook niet in de tekst voor Kopieer). */
function zonderGeheimen() {
  const ruw = localStorage.getItem(LOGBOEK_SLEUTEL) ?? '';
  for (const t of [ruw, logboekTekst()]) {
    expect(t).not.toContain(TOEGANG);
    expect(t).not.toContain(VERNIEUW);
    expect(t).not.toContain('geheim');
    expect(t).not.toContain('@');
  }
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe('het logboek zelf', () => {
  it('ringbuffer: hoogstens de laatste 50 regels, met tijd, versie, weergave en blijvende opslag', async () => {
    for (let i = 0; i < MAX_REGELS + 5; i++) await noteer({ soort: 'zichtbaar' }, localStorage, () => new Date(Date.UTC(2026, 10, 30, 7, 0, i)));
    const regels = leesLogboek();
    expect(regels).toHaveLength(MAX_REGELS);
    expect(regels[0].tijd).toBe('2026-11-30T07:00:05.000Z');
    expect(regels[0]).toMatchObject({ soort: 'zichtbaar', weergave: 'browser', blijvend: null });
    expect(typeof regels[0].versie).toBe('string');
  });
  it('de bewaarde sessie: alleen ja/nee en het verloopmoment, nooit een token of adres', () => {
    expect(bewaardeSessie(null)).toEqual({ sessie: false, verloopt: null });
    expect(bewaardeSessie(JSON.stringify(SESSIE))).toEqual({ sessie: true, verloopt: '2025-11-30T08:00:00.000Z' });
    expect(bewaardeSessie('{kapot')).toEqual({ sessie: true, verloopt: null });
    expect(JSON.stringify(bewaardeSessie(JSON.stringify(SESSIE)))).not.toMatch(/geheim|@/);
  });
  it('een foutcode: alleen een code en status van Supabase, nooit de melding (die kan een adres bevatten)', () => {
    expect(veiligeCode({ code: 'refresh_token_not_found', status: 400, message: `voor ${ADRES}` })).toBe('refresh_token_not_found 400');
    expect(veiligeCode({ name: 'AuthRetryableFetchError', status: 0 })).toBe('0');
    expect(veiligeCode({ code: ADRES, message: ADRES })).toBe('onbekend');
    expect(veiligeCode(null)).toBeNull();
  });
  it('de weergave: beginscherm-app (standalone) of browser', () => {
    expect(weergave({ matchMedia: () => ({ matches: true }) })).toBe('standalone');
    expect(weergave({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } })).toBe('standalone');
    expect(weergave({ matchMedia: () => ({ matches: false }), navigator: {} })).toBe('browser');
  });
  it('de leesbare regels', () => {
    const basis = { tijd: '2026-11-30T07:45:00.000Z', versie: 'abc1234', weergave: 'standalone' as const, blijvend: false };
    expect(regelTekst({ ...basis, soort: 'start', sessie: false, verloopt: null })).toBe('2026-11-30T07:45:00.000Z · abc1234 · standalone · start: geen sessie · blijvend: nee');
    expect(regelTekst({ ...basis, soort: 'herstel', uitkomst: 'geweigerd', foutcode: 'refresh_token_not_found 400' })).toContain('herstel: geweigerd (refresh_token_not_found 400)');
    expect(regelTekst({ ...basis, soort: 'blijvend', gekregen: null })).toContain('blijvende opslag aangevraagd: onbekend');
  });
  it('blijvende opslag aanvragen: de uitkomst staat in het logboek', async () => {
    const storage = { persist: vi.fn(async () => true), persisted: vi.fn(async () => true) };
    vi.stubGlobal('navigator', { ...navigator, storage });
    try {
      await vraagBlijvendeOpslag();
      expect(storage.persist).toHaveBeenCalledTimes(1);
      expect(leesLogboek()).toEqual([expect.objectContaining({ soort: 'blijvend', gekregen: true, blijvend: true })]);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('de haken in de sessie', () => {
  it('lege opslag: start zonder sessie, herstel geen', async () => {
    await maak(nepClient()).herstel();
    await vi.waitFor(() => expect(soorten()).toEqual(['start', 'herstel:geen']));
    expect(leesLogboek()[0]).toMatchObject({ soort: 'start', sessie: false, verloopt: null });
  });
  it('een bewaarde sessie: start met het verloopmoment, herstel sessie; geen token of adres in het logboek', async () => {
    localStorage.setItem('thuisplanner-auth', JSON.stringify(SESSIE));
    await maak(nepClient({ sessie: SESSIE })).herstel();
    await vi.waitFor(() => expect(soorten()).toEqual(['start', 'herstel:sessie']));
    expect(leesLogboek()[0]).toMatchObject({ sessie: true, verloopt: '2025-11-30T08:00:00.000Z' });
    zonderGeheimen();
  });
  it('vernieuwing geweigerd: herstel geweigerd met de foutcode, zonder de melding', async () => {
    localStorage.setItem('thuisplanner-auth', JSON.stringify(SESSIE));
    await maak(nepClient({ fout: { name: 'AuthApiError', status: 400, code: 'refresh_token_already_used', message: `Invalid Refresh Token for ${ADRES}` } })).herstel();
    await vi.waitFor(() => expect(soorten()).toEqual(['start', 'herstel:geweigerd']));
    expect(leesLogboek()[1]).toMatchObject({ foutcode: 'refresh_token_already_used 400' });
    zonderGeheimen();
  });
  it('netwerkfout: herstel netwerkfout (en de app wacht, logt niet uit)', async () => {
    localStorage.setItem('thuisplanner-auth', JSON.stringify(SESSIE));
    const s = maak(nepClient({ fout: { name: 'AuthRetryableFetchError', status: 0 } }));
    await s.herstel();
    await vi.waitFor(() => expect(soorten()).toEqual(['start', 'herstel:netwerkfout']));
    expect(s.momentopname().fase).toBe('verbinding');
  });
  it('vernieuwd en afgemeld door Supabase (SIGNED_OUT zonder eigen afmelding)', async () => {
    const n = nepClient();
    maak(n);
    n.zend('TOKEN_REFRESHED');
    n.zend('SIGNED_OUT');
    n.zend('SIGNED_IN');
    await vi.waitFor(() => expect(soorten()).toEqual(['vernieuwd', 'afgemeld:supabase']));
  });
  it('uitloggen en overal uitloggen: de reden is de gebruiker, niet Supabase', async () => {
    const s = maak(nepClient());
    await s.uitloggen();
    await s.uitloggenOveral();
    await vi.waitFor(() => expect(soorten()).toEqual(['afgemeld:gebruiker', 'afgemeld:gebruiker-overal']));
  });
  it('de toegangspoort: TPA01 (code nodig) en TPA02 (sessie ingetrokken)', async () => {
    for (const [toegang, reden] of [['code-nodig', 'TPA01'], ['sessie-ingetrokken', 'TPA02']] as const) {
      localStorage.clear();
      await maak(nepClient({ sessie: SESSIE, toegang })).herstel();
      await vi.waitFor(() => expect(soorten()).toEqual(['start', 'herstel:sessie', `afgemeld:${reden}`]));
    }
  });
  it('zichtbaar: de app komt terug uit de achtergrond', async () => {
    maak(nepClient());
    const zicht = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    zicht.mockRestore();
    await vi.waitFor(() => expect(soorten()).toContain('zichtbaar'));
  });
  it('na een geslaagde code-inlog: blijvende opslag aangevraagd en genoteerd', async () => {
    const storage = { persist: vi.fn(async () => false), persisted: vi.fn(async () => false) };
    vi.stubGlobal('navigator', { ...navigator, storage });
    try {
      const s = maak(nepClient());
      await s.controleerCode(ADRES, '123456');
      await vi.waitFor(() => expect(soorten()).toContain('blijvend'));
      expect(storage.persist).toHaveBeenCalledTimes(1);
      expect(leesLogboek().find(r => r.soort === 'blijvend')).toMatchObject({ gekregen: false, blijvend: false });
      zonderGeheimen();
    } finally { vi.unstubAllGlobals(); }
  });
  it('zonder VITE_SESSIEDIAGNOSE: geen logboek en geen aanvraag voor blijvende opslag', async () => {
    const storage = { persist: vi.fn(async () => true), persisted: vi.fn(async () => true) };
    vi.stubGlobal('navigator', { ...navigator, storage });
    try {
      const n = nepClient({ sessie: SESSIE });
      const s = maak(n, { ...DIAGNOSE, sessiediagnose: false });
      await s.herstel();
      await s.controleerCode(ADRES, '123456');
      n.zend('TOKEN_REFRESHED');
      await s.uitloggen();
      await new Promise(r => setTimeout(r, 20));
      expect(localStorage.getItem(LOGBOEK_SLEUTEL)).toBeNull();
      expect(storage.persist).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
