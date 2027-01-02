// Herhalende taken (besluit 15) in de synchronisatiemodule, tegen een kleine nagebootste client (geen netwerk). Fictieve gegevens.
import { afterEach, describe, expect, it } from 'vitest';
import { maakSync } from '../../sync/thuisplanner-sync.js';

const H = '00000000-0000-4000-8000-0000000000a1', LID = '00000000-0000-4000-8000-0000000000b1', TAAK = '00000000-0000-4000-8000-0000000000c1';
type Rij = Record<string, unknown> & { id: string };
type Antwoord = { data: unknown; error: unknown; status: number };
const stoppen: (() => unknown)[] = [];
afterEach(() => { while (stoppen.length) stoppen.pop()!(); });

async function opstelling(opties: { herhaaltaken?: boolean }, keren: Rij[] = [], zonderMigratie = false) {
  const gevraagd: Record<string, string> = {};
  const rpcs: { naam: string; p: Record<string, unknown> }[] = [];
  const stand = { schrijf: (async () => ({ data: 1, error: null, status: 200 })) as () => Promise<Antwoord> };
  const rijen: Record<string, Rij[]> = {
    tasks: [{ id: TAAK, household_id: H, title: 'Stofzuigen', due_date: '2026-12-04', done_on: null, version: 1, recurrence_freq: 'weekly' }],
    task_occurrences: keren,
  };
  const keten = (tabel: string) => {
    let na = '';
    const k: Record<string, unknown> = {};
    k.select = (v: string) => { gevraagd[tabel] = v; return k; };
    k.gt = (_c: string, v: string) => { na = v; return k; };
    for (const m of ['eq', 'is', 'or', 'in', 'order', 'limit']) k[m] = () => k;
    k.then = (ok: (r: Antwoord) => unknown) => zonderMigratie && (tabel === 'task_occurrences' || (tabel === 'tasks' && gevraagd.tasks.includes('recurrence')))
      ? Promise.resolve({ data: null, error: tabel === 'task_occurrences' ? { code: 'PGRST205' } : { code: '42703' }, status: 400 }).then(ok)
      : Promise.resolve({ data: (rijen[tabel] ?? []).filter(r => r.id > na).map(r => ({ ...r })), error: null, status: 200 }).then(ok);
    return k;
  };
  const kanaal = { state: 'joined', on: () => kanaal, subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; } };
  const supabase = {
    from: keten,
    rpc: async (naam: string, p: Record<string, unknown>): Promise<Antwoord> => {
      if (naam === 'my_memberships') return { data: [{ household_id: H, member_id: LID }], error: null, status: 200 };
      if (naam === 'household_channel') return { data: `household:${H}:1`, error: null, status: 200 };
      rpcs.push({ naam, p });
      return stand.schrijf();
    },
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    channel: () => kanaal, getChannels: () => [], removeChannel: async () => 'ok',
    realtime: { setAuth: async () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
  };
  const sync = maakSync({ supabase: supabase as never, huishoudenId: H, geheugen: new Map(), vangnetMs: 1e6, ...opties });
  stoppen.push(() => sync.stop());
  await sync.start();
  return { sync, gevraagd, rpcs, stand, rijen, keren: () => sync.toestand.taakKeren.map(k => `${k.occurrence_date} ${k.state}`) };
}
const keer = (over: Partial<Rij> = {}): Rij => ({ id: '00000000-0000-4000-8000-0000000000d1', household_id: H, task_id: TAAK,
  occurrence_date: '2026-12-04', state: 'done', done_on: '2026-12-04', done_by_member_id: LID, version: 3, ...over });

describe('zonder de optie', () => {
  it('vraagt niets nieuws aan de server en schrijft niets', async () => {
    const o = await opstelling({});
    expect(o.gevraagd.tasks).not.toContain('recurrence');
    expect(o.gevraagd.task_occurrences).toBeUndefined();
    expect((await o.sync.acties.taakKeerZetten(TAAK, '2026-12-04', 'done')).ok).toBe(false);
    expect((await o.sync.acties.taakKeerWijzigen(TAAK, '2026-12-04', 'x', { title: 'x', due_date: null, assignee_member_id: null })).ok).toBe(false);
    expect(o.rpcs).toEqual([]);
  });
});

describe('met de optie', () => {
  it('haalt de herhaalvelden en de keren op', async () => {
    const o = await opstelling({ herhaaltaken: true }, [keer()]);
    expect(o.gevraagd.tasks).toContain('recurrence_freq');
    expect(o.keren()).toEqual(['2026-12-04 done']);
  });
  it('afvinken staat meteen op het scherm, en gaat zonder versie als er nog niets was vastgelegd', async () => {
    const o = await opstelling({ herhaaltaken: true });
    let laatLos!: () => void;
    o.stand.schrijf = () => new Promise(r => { laatLos = () => { o.rijen.task_occurrences = [keer({ version: 1 })]; r({ data: 1, error: null, status: 200 }); }; });
    const klaar = o.sync.acties.taakKeerZetten(TAAK, '2026-12-04', 'done', '2026-12-05');
    expect(o.keren()).toEqual(['2026-12-04 done']);
    expect(o.rpcs).toEqual([{ naam: 'set_task_occurrence', p: { p_task: TAAK, p_date: '2026-12-04', p_state: 'done', p_version: null, p_done_on: '2026-12-05' } }]);
    laatLos();
    expect((await klaar).ok).toBe(true);
    await o.sync.vernieuw();
    expect(o.keren()).toEqual(['2026-12-04 done']);
  });
  it('weer openzetten gaat met de versie van die keer', async () => {
    const o = await opstelling({ herhaaltaken: true }, [keer()]);
    await o.sync.acties.taakKeerZetten(TAAK, '2026-12-04', 'open');
    expect(o.rpcs[0].p).toMatchObject({ p_state: 'open', p_version: 3, p_done_on: null });
  });
  it.each([['een nieuwe keer', [] as Rij[], [] as string[]], ['een bestaande keer', [keer({ state: 'open', done_on: null })], ['2026-12-04 open']]])(
    'een geweigerde wijziging gaat terug: %s', async (_n, begin, verwacht) => {
      const o = await opstelling({ herhaaltaken: true }, begin);
      o.stand.schrijf = async () => ({ data: null, error: { code: '22023', message: 'x' }, status: 400 });
      const r = await o.sync.acties.taakKeerZetten(TAAK, '2026-12-04', 'done');
      expect(r.ok).toBe(false);
      expect(o.keren()).toEqual(verwacht);
    });
  it('alleen deze wijzigen stuurt het id van de app mee', async () => {
    const o = await opstelling({ herhaaltaken: true });
    await o.sync.acties.taakKeerWijzigen(TAAK, '2026-12-11', 'los-1', { title: 'Later stofzuigen', due_date: '2026-12-12', assignee_member_id: null });
    expect(o.rpcs).toEqual([{ naam: 'edit_task_occurrence', p: { p_task: TAAK, p_date: '2026-12-11', p_id: 'los-1', p_version: null,
      p_title: 'Later stofzuigen', p_due_date: '2026-12-12', p_assignee: null } }]);
  });
  it('twee telefoons: een ander deed al iets anders met deze keer. Dan een melding, en de stand van de server', async () => {
    const o = await opstelling({ herhaaltaken: true }, [keer({ version: 3 })]);
    o.stand.schrijf = async () => {
      o.rijen.task_occurrences = [keer({ state: 'skipped', done_on: null, done_by_member_id: null, version: 4 })];
      return { data: null, error: { code: 'PT409', message: 'x' }, status: 409 };
    };
    const r = await o.sync.acties.taakKeerZetten(TAAK, '2026-12-04', 'open');
    expect(r).toMatchObject({ ok: false, melding: { soort: 'conflict' } });
    await o.sync.vernieuw();
    expect(o.keren()).toEqual(['2026-12-04 skipped']);
  });
});

describe('nieuwe app, maar de migratie staat er nog niet', () => {
  it('met de optie: "wordt bijgewerkt", en geen lege lijst als waarheid', async () => {
    const o = await opstelling({ herhaaltaken: true }, [], true);
    expect(o.sync.toestand).toMatchObject({ status: 'offline', melding: { soort: 'bijwerken' }, laatstOpgehaald: null });
  });
  it('zonder de optie: alles werkt zoals nu', async () => {
    const o = await opstelling({}, [], true);
    expect(o.sync.toestand).toMatchObject({ melding: null, laatstOpgehaald: expect.any(String) });
    expect(o.sync.toestand.taken).toHaveLength(1);
  });
});
