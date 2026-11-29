// P7c, aanvulling van Bas (28 november 2026): kent de database iets nog niet wat de app vraagt (een migratie ontbreekt nog,
// bijvoorbeeld tijdens een uitrol), dan toont de app een eenvoudige melding in plaats van alleen "Geen verbinding". Zodra de
// database bij is, verdwijnt de melding vanzelf. Met een kleine nagebootste Supabase-client (geen netwerk); het echte gedrag
// tegen een database zonder de migratie staat in supabase/tests/integratie/vakantietaken-oude-database.test.mjs.
import { describe, expect, it } from 'vitest';
import { maakSync, meldingVoor, schemaAchter, STATUS } from '../../sync/thuisplanner-sync.js';

const H = '00000000-0000-4000-8000-000000000001';
const TEKST = 'Thuisplanner wordt bijgewerkt. Probeer het later opnieuw.';

/** Een client die op elke vraag een lege lijst geeft, behalve (zolang `achter`) op trips: kolom onbekend (42703). */
function nepClient() {
  const stand = { achter: true };
  const keten = (tabel: string) => {
    const k: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'gt', 'or', 'in', 'order', 'limit']) k[m] = () => k;
    k.then = (ok: (r: unknown) => void) => ok(stand.achter && tabel === 'trips'
      ? { data: null, error: { code: '42703', message: 'column trips.task_visibility does not exist' }, status: 400 }
      : { data: [], error: null, status: 200 });
    return k;
  };
  const kanaal = { state: 'joined', on: () => kanaal, subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; }, unsubscribe: async () => 'ok' };
  const supabase = {
    rpc: async (naam: string) => (naam === 'my_memberships' ? { data: [{ household_id: H, member_id: 'm-1' }], error: null }
      : naam === 'household_channel' ? { data: 'huishouden:x', error: null } : { data: [], error: null }),
    from: (t: string) => keten(t),
    channel: () => kanaal,
    removeChannel: async () => 'ok',
    getChannels: () => [],
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u-1' }, access_token: 't' } } }) },
    realtime: { setAuth: () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
  };
  return { supabase, stand };
}
const wacht = (ms: number) => new Promise(r => setTimeout(r, ms));
async function totdat(f: () => boolean, ms = 3000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) { if (f()) return; await wacht(20); }
  throw new Error('niet op tijd');
}

describe('de database loopt achter op de app (een migratie ontbreekt)', () => {
  it('herkent de codes van een onbekende kolom, tabel of functie; andere fouten niet', () => {
    for (const code of ['42703', '42P01', '42883', 'PGRST202', 'PGRST204', 'PGRST205']) expect(schemaAchter({ code })).toBe(true);
    for (const code of ['42501', '23505', 'PT409', 'PGRST301', '']) expect(schemaAchter({ code })).toBe(false);
    expect(schemaAchter(null)).toBe(false);
    expect(meldingVoor({ code: '42703' })).toEqual({ soort: 'bijwerken', tekst: TEKST });
    expect(meldingVoor({ code: '42501' })?.soort).toBe('toegang');
  });

  it('ophalen: de melding "wordt bijgewerkt", geen lijsten; daarna bij: de melding verdwijnt vanzelf', async () => {
    const { supabase, stand } = nepClient();
    const s = maakSync({ supabase: supabase as never, huishoudenId: H, vangnetMs: 60000 });
    await s.start();
    await totdat(() => s.toestand.melding?.soort === 'bijwerken');
    expect(s.toestand.melding?.tekst).toBe(TEKST);
    expect(s.toestand.status).toBe(STATUS.OFFLINE);
    expect(s.toestand.vakanties).toEqual([]);
    expect(s.toestand.taken).toEqual([]);
    // De migratie staat er nu: de volgende ronde slaagt en de melding is weg.
    stand.achter = false;
    await s.vernieuw();
    await totdat(() => s.toestand.status === STATUS.VERBONDEN);
    expect(s.toestand.melding).toBeNull();
    await s.stop();
  });

  it('een gewone geslaagde ronde: geen melding', async () => {
    const { supabase, stand } = nepClient();
    stand.achter = false;
    const s = maakSync({ supabase: supabase as never, huishoudenId: H, vangnetMs: 60000 });
    await s.start();
    await totdat(() => s.toestand.status === STATUS.VERBONDEN);
    expect(s.toestand.melding).toBeNull();
    await s.stop();
  });
});
