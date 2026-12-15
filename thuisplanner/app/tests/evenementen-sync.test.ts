// Evenementen en de lagen van werkpakket A (tests/boodschappen-afvinken-sync.test.ts): een ophaalronde die vóór het
// afvinken begon en daarna pas binnenkomt, mag een net afgevinkt item van een evenement niet weer open tonen. Deze test
// draait de synchronisatiemodule tegen een kleine nagebootste server, zonder netwerk.
import { expect, it } from 'vitest';
import { maakSync } from '../../sync/thuisplanner-sync.js';

const H = '00000000-0000-4000-8000-0000000000a1';
type Rij = Record<string, unknown>;

function nepServer() {
  const basis = { household_id: H, version: 1, deleted_at: null, created_at: '2026-12-13T08:00:00Z', updated_at: '2026-12-13T08:00:00Z' };
  const tabellen: Record<string, Rij[]> = {
    occasions: [{ ...basis, id: 'e1', name: 'Verjaardag Daan', occasion_date: '2026-12-24', description: null, archived_on: null }],
    occasion_lists: [{ ...basis, id: 'l1', occasion_id: 'e1', name: 'Traktatie', due_date: null, position: 1 }],
    occasion_items: [{ ...basis, id: 'i1', occasion_id: 'e1', list_id: 'l1', name: 'Bekers', done_at: null, done_by_member_id: null }],
  };
  // leesPoort: antwoorden met items komen pas binnen als de poort opengaat.
  const net: { leesPoort: Promise<void> | null; gelezen: number } = { leesPoort: null, gelezen: 0 };
  const keten = (tabel: string) => {
    let wijziging: Rij | null = null;
    let na = '';                                       // de paginering van de module: id groter dan
    const k: Record<string, unknown> = {};
    k.gt = (c: string, v: unknown) => { if (c === 'id') na = String(v); return k; };
    for (const m of ['select', 'eq', 'is', 'not', 'or', 'in', 'order', 'limit']) k[m] = () => k;
    k.update = (v: Rij) => { wijziging = v; return k; };
    const voer = async () => {
      if (wijziging) {
        const r = tabellen[tabel][0];
        Object.assign(r, wijziging, { version: (r.version as number) + 1 });
        return { data: [{ ...r }], error: null, status: 200 };
      }
      const data = (tabellen[tabel] ?? []).filter(r => String(r.id) > na).map(r => ({ ...r }));   // momentopname; het antwoord kan nog onderweg zijn
      if (tabel === 'occasion_items') net.gelezen++;
      if (tabel === 'occasion_items' && net.leesPoort) await net.leesPoort;
      return { data, error: null, status: 200 };
    };
    k.then = (ok: (r: unknown) => unknown, fout?: (e: unknown) => unknown) => voer().then(ok, fout);
    return k;
  };
  const kanaal = { state: 'joined', on: () => kanaal, subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; }, unsubscribe: async () => 'ok' };
  const supabase = {
    rpc: async (naam: string) => ({ error: null, data: naam === 'my_memberships' ? [{ household_id: H, member_id: 'm-1', role: 'owner' }]
      : naam === 'household_channel' ? `household:${H}:1` : [] }),
    from: keten, channel: () => kanaal, removeChannel: async () => 'ok', getChannels: () => [],
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u-1' }, access_token: 't' } } }) },
    realtime: { setAuth: async () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
  };
  return { supabase, net };
}

async function totdat(f: () => boolean) {
  const eind = Date.now() + 3000;
  while (Date.now() < eind) { if (f()) return; await new Promise(r => setTimeout(r, 5)); }
  throw new Error('niet op tijd');
}

it('een ophaalronde die vóór het afvinken begon, zet een item van een evenement niet terug', async () => {
  const { supabase, net } = nepServer();
  const verloop: boolean[] = [];
  const s = maakSync({ supabase: supabase as never, huishoudenId: H, evenementen: true, vangnetMs: 600_000, debounceMs: 5, geheugen: new Map(),
    opWijziging: t => { if (t.evenementItems.length) verloop.push(!!t.evenementItems[0].done_at); } });
  try {
    await s.start();
    await totdat(() => s.toestand.evenementItems.length === 1);
    let open!: () => void;
    net.leesPoort = new Promise<void>(r => { open = r; });
    const voor = net.gelezen;
    const oudeRonde = s.vernieuw();                  // leest het item nog open
    await totdat(() => net.gelezen > voor);
    const r = await s.acties.evenementItemAfvinken(s.toestand.evenementItems[0], true);
    expect(r.ok).toBe(true);
    net.leesPoort = null;
    open();                                          // nu pas komt de oude ronde binnen
    await oudeRonde;
    await new Promise(x => setTimeout(x, 50));
    const eerste = verloop.indexOf(true);
    expect(eerste).toBeGreaterThanOrEqual(0);
    expect(verloop.slice(eerste)).not.toContain(false);
    expect(s.toestand.evenementItems[0].done_at).toBeTruthy();
  } finally { await s.stop(); }
});
