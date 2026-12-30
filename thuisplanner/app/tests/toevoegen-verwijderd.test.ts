// Codex-review #131: een toevoeging is opgeslagen, maar het antwoord ging verloren; daarna verwijdert een ander huishoudlid
// de rij. Dezelfde invoer opnieuw toevoegen mag dan niet als geslaagd tellen terwijl er niets staat.
// De echte synchronisatiemodule en de vaste UUID's samen, tegen een kleine nagebootste server (geen netwerk).
import { afterEach, describe, expect, it } from 'vitest';
import { maakSync, STATUS } from '../../sync/thuisplanner-sync.js';
import { maakVasteIds } from '../src/lib/vaste-id';

const H = '00000000-0000-4000-8000-0000000000a1';
type Rij = { id: string; version: number; deleted_at: string | null } & Record<string, unknown>;
const WEG = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };

const gestart: ReturnType<typeof maakSync>[] = [];
afterEach(() => { for (const s of gestart.splice(0)) void s.stop(); });

async function opzet() {
  const rijen = new Map<string, Rij>();
  const net = { verliesSchrijven: 0, verliesNakijken: 0 };
  const keten = (tabel: string) => {
    const eq: Record<string, unknown> = {};
    let nieuw: Rij | null = null, enkel = false;
    const k: Record<string, unknown> = {};
    for (const m of ['select', 'or', 'in', 'order', 'limit', 'is', 'gt']) k[m] = () => k;
    k.eq = (c: string, v: unknown) => { eq[c] = v; return k; };
    k.insert = (r: Rij) => { nieuw = r; return k; };
    k.maybeSingle = () => { enkel = true; return k; };
    k.then = (goed: (x: unknown) => unknown, fout: (e: unknown) => unknown) => Promise.resolve().then(() => {
      if (nieuw) {
        if (rijen.has(nieuw.id)) return { data: null, error: { code: '23505', message: 'duplicate key' }, status: 409 };
        rijen.set(nieuw.id, { ...nieuw, tabel, version: 1, deleted_at: null });
        if (net.verliesSchrijven-- > 0) return WEG;
        return { data: [{ id: nieuw.id, version: 1 }], error: null, status: 201 };
      }
      if (!enkel) return { data: [], error: null, status: 200 };
      if (net.verliesNakijken-- > 0) return WEG;
      return { data: [...rijen.values()].find(r => Object.entries(eq).every(([c, v]) => r[c] === v)) ?? null, error: null, status: 200 };
    }).then(goed, fout);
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
  const sync = maakSync({ supabase: supabase as never, huishoudenId: H, vangnetMs: 600_000, debounceMs: 5, geheugen: new Map(), plannen: true, spullen: true, evenementen: true });
  gestart.push(sync);
  await sync.start();
  await expect.poll(() => sync.toestand.status).toBe(STATUS.VERBONDEN);
  const ids = maakVasteIds();
  return {
    net, sync,
    actief: () => [...rijen.values()].filter(r => !r.deleted_at),
    alles: () => rijen.size,
    verwijderDoorAnder: () => { for (const r of rijen.values()) r.deleted_at = '2026-12-15T12:00:00Z'; },
    voegToe: (soort: Soort) => ids.met([soort], id => sync.acties[soort](id, VELDEN[soort])),
  };
}
const VELDEN = {
  planToevoegen: { title: 'Zolder' },
  onderdeelToevoegen: { plan_id: 'p1', name: 'Vloer', position: 1 },
  spulToevoegen: { name: 'Boormachine', owner_member_id: 'm-eva' },
  evenementToevoegen: { name: 'Verjaardag', occasion_date: '2026-12-20' },
  evenementLijstToevoegen: { occasion_id: 'e1', name: 'Boodschappen', position: 1 },
  evenementItemToevoegen: { occasion_id: 'e1', list_id: 'l1', name: 'Slingers' },
};
type Soort = keyof typeof VELDEN;

describe.each(Object.keys(VELDEN) as Soort[])('%s na een verloren antwoord', soort => {
  it('intussen door een ander verwijderd: dezelfde invoer komt er echt opnieuw bij', async () => {
    const o = await opzet();
    o.net.verliesSchrijven = 1;
    expect((await o.voegToe(soort)).r?.ok).toBe(false);
    o.verwijderDoorAnder();
    const { id, r } = await o.voegToe(soort);
    expect(r?.ok).toBe(true);
    expect(o.actief().map(x => x.id)).toEqual([id]);
    expect(o.sync.toestand.melding).toBeNull();
  });
  it('staat het er nog: geslaagd, en niets dubbel', async () => {
    const o = await opzet();
    o.net.verliesSchrijven = 1;
    await o.voegToe(soort);
    expect((await o.voegToe(soort)).r?.ok).toBe(true);
    expect(o.alles()).toBe(1);
  });
  it('het nakijken zelf mislukt: niet geslaagd, en de volgende poging maakt nog steeds niets dubbel', async () => {
    const o = await opzet();
    o.net.verliesSchrijven = 1;
    await o.voegToe(soort);
    o.net.verliesNakijken = 1;
    const { r } = await o.voegToe(soort);
    expect(r).toMatchObject({ ok: false, melding: { soort: 'onzeker' } });
    expect((await o.voegToe(soort)).r?.ok).toBe(true);
    expect(o.alles()).toBe(1);
  });
});
