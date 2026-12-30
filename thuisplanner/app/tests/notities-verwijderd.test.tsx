// Vervolg op de Codex-review van #131, voor Notities: een toevoeging is opgeslagen maar het antwoord ging verloren, en een ander
// verwijdert haar daarna. Dezelfde invoer opnieuw toevoegen mag dan niet als geslaagd tellen terwijl er niets staat.
// De echte app-laag (useLokaleStaat) op de echte sync-module, tegen een nagebootste server met de regels van de migratie.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { maakSync, STATUS } from '../../sync/thuisplanner-sync.js';
import { useLokaleStaat } from '../src/lib/lokaal/staat';
import type { Momentopname, Sessie } from '../src/lib/lokaal/sessie';
import type { Huishouden, NieuweNotitie } from '../src/lib/types';

const H = '00000000-0000-4000-8000-0000000000a1';
const HH: Huishouden = { naam: 'Test', ik: 'm-eva', leden: [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'x', heeftAccount: true }] };
type Rij = { id: string; tabel: string; version: number; deleted_at: string | null } & Record<string, unknown>;
const WEG = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
const fout = (code: string, status: number) => ({ data: null, error: { code, message: code }, status });

const gestart: ReturnType<typeof maakSync>[] = [];
afterEach(() => { for (const s of gestart.splice(0)) void s.stop(); });

async function opzet() {
  const rijen = new Map<string, Rij>();
  const net = { verlies: '', altijd: '' };   // tabel waarvan het eerstvolgende schrijfantwoord verloren gaat
  const koppelSleutel = (r: Record<string, unknown>) => [r.note_id, r.target, r.trip_id ?? r.plan_id ?? ''].join();
  const schrijf = (tabel: string, nieuw: Rij[]) => {
    for (const n of nieuw) if (n.note_id && rijen.get(n.note_id as string)?.deleted_at !== null) return fout('42501', 403);
    if (nieuw.some(n => rijen.has(n.id))) return fout('23505', 409);
    if (tabel === 'note_links' && [...rijen.values()].some(r => r.tabel === tabel && !r.deleted_at && koppelSleutel(r) === koppelSleutel(nieuw[0]))) return fout('23505', 409);
    for (const n of nieuw) rijen.set(n.id, { ...n, tabel, version: 1, deleted_at: null, created_at: '2026-12-15T10:00:00Z', updated_at: '2026-12-15T10:00:00Z' });
    if (net.verlies === tabel) { net.verlies = ''; return WEG; }
    if (net.altijd === tabel) return WEG;
    return { data: nieuw.map(n => ({ id: n.id, version: 1 })), error: null, status: 201 };
  };
  const keten = (tabel: string) => {
    const filters: ((r: Rij) => boolean)[] = [];
    let nieuw: Rij[] | null = null, enkel = false;
    const k: Record<string, unknown> = {};
    for (const m of ['select', 'or', 'order', 'limit']) k[m] = () => k;
    k.eq = (c: string, v: unknown) => { filters.push(r => r[c] === v); return k; };
    k.is = (c: string, v: unknown) => { filters.push(r => (r[c] ?? null) === v); return k; };
    k.in = (c: string, v: unknown[]) => { filters.push(r => v.includes(r[c])); return k; };
    k.gt = (c: string, v: string) => { filters.push(r => String(r[c]) > v); return k; };
    k.insert = (r: Rij | Rij[]) => { nieuw = [r].flat(); return k; };
    k.maybeSingle = () => { enkel = true; return k; };
    k.then = (goed: (x: unknown) => unknown, mis: (e: unknown) => unknown) => Promise.resolve().then(() => {
      if (nieuw) return schrijf(tabel, nieuw);
      const data = [...rijen.values()].filter(r => r.tabel === tabel && filters.every(f => f(r))).sort((a, b) => a.id.localeCompare(b.id)).map(r => ({ ...r }));
      return { data: enkel ? data[0] ?? null : data, error: null, status: 200 };
    }).then(goed, mis);
    return k;
  };
  const kanaal = { state: 'joined', on: () => kanaal, subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; }, unsubscribe: async () => 'ok' };
  const supabase = {
    rpc: async (naam: string) => ({ error: null, data: naam === 'my_memberships' ? [{ household_id: H, member_id: 'm-eva', role: 'owner' }]
      : naam === 'household_channel' ? `household:${H}:1` : [] }),
    from: keten, channel: () => kanaal, removeChannel: async () => 'ok', getChannels: () => [],
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u-1' }, access_token: 't' } } }) },
    realtime: { setAuth: async () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
  };
  const sync = maakSync({ supabase: supabase as never, huishoudenId: H, vangnetMs: 600_000, debounceMs: 5, geheugen: new Map(), notities: true });
  gestart.push(sync);
  await sync.start();
  await expect.poll(() => sync.toestand.status).toBe(STATUS.VERBONDEN);
  const sessie = { acties: sync.acties, syncObject: sync } as unknown as Sessie;
  const { result } = renderHook(() => useLokaleStaat(sessie, { toestand: sync.toestand } as unknown as Momentopname, '2026-12-15', HH));
  const doe = async <T,>(wat: (h: ReturnType<typeof useLokaleStaat>) => Promise<T>) => { let r!: T; await act(async () => { r = await wat(result.current); await sync.vernieuw(); }); return r; };
  const van = (tabel: string) => [...rijen.values()].filter(r => r.tabel === tabel);
  return {
    net, van,
    actief: (tabel: string) => van(tabel).filter(r => !r.deleted_at),
    /** Een ander verwijdert de rijen; dit toestel heeft dat nog niet opgehaald. */
    ander: (tabel: string, welke: (r: Rij) => boolean = () => true) => { for (const r of van(tabel)) if (welke(r)) r.deleted_at = '2026-12-15T12:00:00Z'; },
    notitie: (n: Partial<NieuweNotitie> = {}) => doe(h => h.notitieToevoegen({ titel: 'Camping', zichtbaarheid: 'huishouden', ...n } as NieuweNotitie)),
    regels: (id: string, namen: string[]) => doe(h => h.notitieRegelsToevoegen(id, namen)),
    /** Twee keer dezelfde regel, de tweede terwijl de eerste nog onderweg is. */
    regelTweeKeer: (id: string, naam: string) => doe(h => Promise.all([h.notitieRegelsToevoegen(id, [naam]), h.notitieRegelsToevoegen(id, [naam])])),
  };
}
const namen = (rijen: Rij[]) => rijen.map(r => r.name).sort();

describe('notitie na een verloren antwoord', () => {
  it.each([['zonder regels', {}], ['met regels en koppeling', { regels: ['Tent', 'Lamp'], doel: { soort: 'boodschappen' } }]])('%s, door een ander verwijderd: ze komt er echt opnieuw bij', async (_n, extra) => {
    const o = await opzet();
    o.net.verlies = 'notes';
    expect(await o.notitie(extra as Partial<NieuweNotitie>)).toBeNull();
    o.ander('notes');
    const id = await o.notitie(extra as Partial<NieuweNotitie>);
    expect(id).not.toBeNull();
    expect(o.actief('notes').map(r => r.id)).toEqual([id]);
    expect(o.actief('note_items').every(r => r.note_id === id)).toBe(true);
    expect(namen(o.actief('note_items'))).toEqual('regels' in extra ? ['Lamp', 'Tent'] : []);
    expect(o.actief('note_links').length).toBe('regels' in extra ? 1 : 0);
  });
  it('staat ze er nog: geslaagd, en niets dubbel', async () => {
    const o = await opzet();
    o.net.verlies = 'notes';
    await o.notitie({ regels: ['Tent'] });
    expect(await o.notitie({ regels: ['Tent'] })).not.toBeNull();
    expect([o.van('notes').length, o.van('note_items').length]).toEqual([1, 1]);
  });
});

describe('regels na een verloren antwoord', () => {
  async function metRegels() {
    const o = await opzet();
    const id = (await o.notitie())!;
    o.net.verlies = 'note_items';
    expect(await o.regels(id, ['Tent', 'Lamp'])).toBe(false);
    return { o, id };
  }
  it('alle regels door een ander verwijderd: ze komen er echt opnieuw bij', async () => {
    const { o, id } = await metRegels();
    o.ander('note_items');
    expect(await o.regels(id, ['Tent', 'Lamp'])).toBe(true);
    expect(namen(o.actief('note_items'))).toEqual(['Lamp', 'Tent']);
  });
  it('één regel door een ander verwijderd: alleen die komt erbij, de andere niet dubbel', async () => {
    const { o, id } = await metRegels();
    o.ander('note_items', r => r.name === 'Lamp');
    expect(await o.regels(id, ['Tent', 'Lamp'])).toBe(true);
    expect(namen(o.actief('note_items'))).toEqual(['Lamp', 'Tent']);
  });
  it('gaat ook het antwoord op de herhaling verloren, dan maakt een derde poging niets dubbel', async () => {
    const { o, id } = await metRegels();
    o.ander('note_items');
    o.net.verlies = 'note_items';
    await o.regels(id, ['Tent', 'Lamp']);
    expect(await o.regels(id, ['Tent', 'Lamp'])).toBe(true);
    expect(namen(o.actief('note_items'))).toEqual(['Lamp', 'Tent']);
  });
});

describe('twee keer dezelfde regel (Codex-review #127, 1b44fb8)', () => {
  it('bewust nog eens toegevoegd terwijl de eerste nog onderweg is: het blijven er twee', async () => {
    const o = await opzet();
    const id = (await o.notitie())!;
    expect(await o.regelTweeKeer(id, 'Tent')).toEqual([true, true]);
    expect(namen(o.actief('note_items'))).toEqual(['Tent', 'Tent']);
  });
  it('vallen beide antwoorden weg, dan houdt elke poging haar eigen UUID: opnieuw proberen maakt er geen drie van', async () => {
    const o = await opzet();
    const id = (await o.notitie())!;
    o.net.altijd = 'note_items';
    expect(await o.regelTweeKeer(id, 'Tent')).toEqual([false, false]);
    o.net.altijd = '';
    expect(await o.regelTweeKeer(id, 'Tent')).toEqual([true, true]);
    expect(namen(o.actief('note_items'))).toEqual(['Tent', 'Tent']);
  });
});

describe('koppeling na een verloren antwoord', () => {
  const BIJ = { doel: { soort: 'boodschappen' } } as Partial<NieuweNotitie>;
  it('door een ander ontkoppeld: de koppeling komt er echt opnieuw bij, zonder tweede notitie', async () => {
    const o = await opzet();
    o.net.verlies = 'note_links';
    expect(await o.notitie(BIJ)).toBeNull();
    o.ander('note_links');
    expect(await o.notitie(BIJ)).not.toBeNull();
    expect([o.actief('note_links').length, o.van('notes').length]).toEqual([1, 1]);
  });
  it('is ze er nog, of koppelde een ander haar al: geslaagd, één koppeling', async () => {
    const o = await opzet();
    o.net.verlies = 'note_links';
    await o.notitie(BIJ);
    const [k] = o.van('note_links');
    k.id = 'door-een-ander';   // dezelfde koppeling, gemaakt op de andere telefoon
    expect(await o.notitie(BIJ)).not.toBeNull();
    expect(o.actief('note_links').length).toBe(1);
  });
});
